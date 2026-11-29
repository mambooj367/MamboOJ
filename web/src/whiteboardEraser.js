import {boardBounds,strokePath} from './whiteboardModel.js'

const cutPaths=new WeakMap()
const clipPaths=new WeakMap()
const inkPaths=new WeakMap()
const inkComponents=new WeakMap()
const rasterMasks=new WeakMap()
const surfacePixelLimit=2_000_000
const cachePixelLimit=8_000_000
const hitSurfacePixelLimit=500_000
export const rasterMaskInterval=256
let selectionContext

function eraserPath({from:[x,y],to:[u,v],size,shape}){
  const r=size/2
  if(shape==='square'){
    const dx=u-x,dy=v-y
    // Sweep an axis-aligned square along the segment by connecting its outer corners.
    const sx=dx<0?-r:r,sy=dy<0?-r:r
    const corners=[[x-sx,y-sy],[x+sx,y-sy],[u+sx,v-sy],[u+sx,v+sy],[u-sx,v+sy],[x-sx,y+sy]]
    if(sx*sy<0)corners.reverse()
    return 'M '+corners.map(point=>point.join(' ')).join(' L ')+' Z'
  }
  const distance=Math.hypot(u-x,v-y)
  if(!distance)return `M ${x-r} ${y} a ${r} ${r} 0 1 1 ${size} 0 a ${r} ${r} 0 1 1 ${-size} 0 Z`
  const a=(v-y)*r/distance,b=(x-u)*r/distance
  return `M ${x+a} ${y+b} L ${u+a} ${v+b} A ${r} ${r} 0 0 1 ${u-a} ${v-b} L ${x-a} ${y-b} A ${r} ${r} 0 0 1 ${x+a} ${y+b} Z`
}

function cutPath(cut){
  if(!cutPaths.has(cut))cutPaths.set(cut,{d:eraserPath(cut)})
  return cutPaths.get(cut)
}

function canvasCutPath(cut){
  const path=cutPath(cut)
  return path.canvas??=new Path2D(path.d)
}

export function eraserMaskPaths(cuts){
  // Cuts with the same transform share a single SVG path. Consistent winding
  // makes their overlapping subpaths a union under the nonzero fill rule.
  const groups=new Map()
  for(const cut of cuts??[]){
    const transform=cut.transform?'matrix('+cut.transform.join(' ')+')':undefined
    if(!groups.has(transform))groups.set(transform,[])
    groups.get(transform).push(cutPath(cut).d)
  }
  return [...groups].map(([transform,paths])=>({transform,d:paths.join(' ')}))
}

export function localEraserCut(cut,transform){
  if(!transform)return cut
  const inverse=new DOMMatrix(transform).inverse().toFloat64Array()
  const matrix=[inverse[0],inverse[1],inverse[4],inverse[5],inverse[12],inverse[13]]
  return matrix.every(Number.isFinite)?{...cut,transform:matrix}:null
}

export function eraserBounds({from,to,size}){
  const r=size/2
  return {left:Math.min(from[0],to[0])-r,top:Math.min(from[1],to[1])-r,
    right:Math.max(from[0],to[0])+r,bottom:Math.max(from[1],to[1])+r}
}

function resizeScratch(context,width,height){
  const {canvas}=context
  if(canvas.width!==width||canvas.height!==height){
    canvas.width=width
    canvas.height=height
  }else{
    context.resetTransform()
    context.clearRect(0,0,width,height)
  }
  context.globalCompositeOperation='source-over'
}

function paintCut(context,cut){
  context.save()
  if(cut.transform)context.transform(...cut.transform)
  context.fill(canvasCutPath(cut))
  context.restore()
}

function eraserHits(context,item,cut,scale,area,surface,added){
  const width=area.right-area.left,height=area.bottom-area.top
  scale=Math.min(scale,2048/Math.max(width,height),Math.sqrt(surfacePixelLimit/(width*height)))
  const left=Math.floor(area.left*scale),top=Math.floor(area.top*scale)
  resizeScratch(context,Math.ceil(area.right*scale)-left,Math.ceil(area.bottom*scale)-top)
  context.setTransform(scale,0,0,scale,-left,-top)
  context.save()
  if(item.transform)context.transform(...item.transform)
  if(surface){
    const {context:ink,left,top,scale}=surface
    context.drawImage(ink.canvas,left/scale,top/scale,ink.canvas.width/scale,ink.canvas.height/scale)
  }else drawVisibleInk(context,item,added)
  context.restore()
  context.globalCompositeOperation='source-in'
  context.fill(canvasCutPath(cut))
  return hasInkPixels(context)
}

function drawVisibleInk(context,item,added){
  context.save()
  for(const layer of item.clipLayers??[]){
    if(!clipPaths.has(layer)){
      const clip=new Path2D()
      for(const rect of layer)clip.rect(...rect)
      clipPaths.set(layer,clip)
    }
    context.clip(clipPaths.get(layer))
  }
  context.lineWidth=item.width
  context.lineCap=context.lineJoin='round'
  context.stroke(inkPath(item))
  context.globalCompositeOperation='destination-out'
  for(const cut of item.cuts??[])paintCut(context,cut)
  for(const cut of added??[])paintCut(context,cut)
  context.restore()
}

export function inkClipPath(rects){
  return rects.map(([x,y,w,h])=>`M ${x} ${y} h ${w} v ${h} h ${-w} Z`).join(' ')
}

function hasInkPixels(context){
  const {canvas}=context
  const {data}=context.getImageData(0,0,canvas.width,canvas.height)
  for(let i=3;i<data.length;i+=4)if(data[i])return true
  return false
}

function surfaceGeometry(item,pixelLimit=surfacePixelLimit,minStrokePixels=1){
  const {x,y,width,height}=boardBounds([{...item,transform:undefined}])
  const scale=Math.min(4,4092/Math.max(width,height),Math.sqrt(pixelLimit/(width*height)))
  if(item.width*scale<minStrokePixels)return null
  const left=Math.floor(x*scale)-1,top=Math.floor(y*scale)-1
  return {left,top,scale,width:Math.ceil((x+width)*scale)-left+1,height:Math.ceil((y+height)*scale)-top+1}
}

export function rasterEraserMask(item,count){
  if(!count||typeof document==='undefined')return null
  const tail=item.cuts[count-1]
  const cached=rasterMasks.get(item.points)
  if(cached?.tail===tail&&cached.width===item.width)return cached.mask
  // Edited pieces of the same stroke can share the latest full mask.
  const sharedGeometry=surfaceGeometry({...item,clipLayers:undefined})
  const geometry=sharedGeometry??(item.clipLayers?.length?surfaceGeometry(item):null)
  if(!geometry)return null
  const {left,top,scale,width,height}=geometry
  const context=document.createElement('canvas').getContext('2d')
  if(!context)return null
  resizeScratch(context,width,height)
  context.fillStyle='white'
  context.fillRect(0,0,width,height)
  context.setTransform(scale,0,0,scale,-left,-top)
  context.globalCompositeOperation='destination-out'
  for(let index=0;index<count;index++)paintCut(context,item.cuts[index])
  const mask={x:left/scale,y:top/scale,width:width/scale,height:height/scale,
    href:context.canvas.toDataURL()}
  if(sharedGeometry)rasterMasks.set(item.points,{tail,width:item.width,mask})
  return mask
}

function drawSurface(context,item,{left,top,scale,width,height},added){
  resizeScratch(context,width,height)
  context.setTransform(scale,0,0,scale,-left,-top)
  drawVisibleInk(context,item,added)
}

function runRoot(run){
  while(run.parent!==run){
    run.parent=run.parent.parent
    run=run.parent
  }
  return run
}

function connectedRuns(data,{width,height,left,top,scale}){
  // Join horizontally adjacent pixels into runs, then link runs touching across rows.
  const runs=[]
  let previous=[]
  for(let y=0;y<height;y++){
    const current=[]
    let adjacent=0
    for(let x=0;x<width;){
      if(!data[4*(y*width+x)+3]){x++;continue}
      const start=x++
      while(x<width&&data[4*(y*width+x)+3])x++
      while(adjacent<previous.length&&previous[adjacent].end<start)adjacent++
      const above=previous[adjacent]
      if(above?.start===start&&above.end===x){
        above.height++
        current.push(above)
        continue
      }
      const run={start,end:x,y,height:1}
      run.parent=run
      runs.push(run)
      current.push(run)
      for(let index=adjacent;index<previous.length&&previous[index].start<=x;index++){
        runRoot(previous[index]).parent=runRoot(run)
      }
    }
    previous=current
  }
  const components=new Map()
  for(const run of runs){
    const root=runRoot(run)
    if(!components.has(root))components.set(root,[])
    components.get(root).push([(left+run.start)/scale,(top+run.y)/scale,(run.end-run.start)/scale,run.height/scale])
  }
  return [...components.values()]
}

function visibleComponents(item){
  if(item.kind!=='ink'||!item.cuts?.length&&!item.clipLayers?.length)return null
  if(inkComponents.has(item))return inkComponents.get(item)
  // Read the visible ink only when selecting, so erasing never splits a stroke.
  const geometry=surfaceGeometry(item,surfacePixelLimit,0)
  if(!geometry)return null
  selectionContext??=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  if(!selectionContext)return null
  drawSurface(selectionContext,item,geometry)
  const {data}=selectionContext.getImageData(0,0,geometry.width,geometry.height)
  const parts=connectedRuns(data,geometry)
  inkComponents.set(item,parts)
  return parts
}

function selectComponents(item,components,chosen){
  if(!chosen.size)return null
  if(chosen.size===components.length)return {item}
  const keep=[],rest=[]
  for(const rects of components){
    const target=chosen.has(rects)?keep:rest
    for(const rect of rects)target.push(rect)
  }
  return {
    source:item,
    item:{...item,clipLayers:[...(item.clipLayers??[]),keep]},
    remainder:{...item,id:crypto.randomUUID(),clipLayers:[...(item.clipLayers??[]),rest]},
  }
}

export function selectAtPoint(item,point){
  const components=visibleComponents(item)
  if(!components)return {item}
  const {x,y}=item.transform?new DOMMatrix(item.transform).inverse().transformPoint({x:point[0],y:point[1]}):{x:point[0],y:point[1]}
  let closest=null,distance=Infinity
  for(const rects of components){
    for(const [left,top,width,height] of rects){
      const dx=Math.max(left-x,0,x-left-width),dy=Math.max(top-y,0,y-top-height)
      const squared=dx*dx+dy*dy
      if(squared<distance){distance=squared;closest=rects}
      if(!distance)break
    }
    if(!distance)break
  }
  return selectComponents(item,components,new Set(closest?[closest]:[]))
}

export function selectInArea(item,area){
  const right=area.x+area.width,bottom=area.y+area.height
  const contains=box=>area.x<=box.x&&right>=box.x+box.width&&area.y<=box.y&&bottom>=box.y+box.height
  const bounds=boardBounds([item])
  if(contains(bounds))return {item}
  if(bounds.x>right||bounds.y>bottom||bounds.x+bounds.width<area.x||bounds.y+bounds.height<area.y)return null
  const components=visibleComponents(item)
  if(!components)return null
  const chosen=new Set(components.filter(rects=>contains(boardBounds([{...item,clipLayers:[rects]}]))))
  return selectComponents(item,components,chosen)
}

// Visible-ink bitmaps are temporary. Saved strokes and undo entries keep vector cuts.
export class EraserCache{
  constructor(context){
    this.scratch=context
    this.surfaces=new Map()
    this.pixels=0
  }

  getSurface(item,added){
    const surface=this.surfaces.get(item)
    if(surface&&(surface.draft===added||!surface.draft&&!added.length)){
      this.surfaces.delete(item)
      this.surfaces.set(item,surface)
      return surface
    }
    this.discard(item)
    const geometry=surfaceGeometry(item,hitSurfacePixelLimit)
    if(!geometry)return null
    const pixels=geometry.width*geometry.height
    while(this.pixels+pixels>cachePixelLimit&&this.surfaces.size){
      this.discard(this.surfaces.keys().next().value)
    }
    const context=document.createElement('canvas').getContext('2d')
    if(!context)return null
    drawSurface(context,item,geometry,added)
    const next={...geometry,context,pixels,draft:added.length?added:null}
    this.surfaces.set(item,next)
    this.pixels+=pixels
    return next
  }

  hit(item,added,cut,scale,area){
    return eraserHits(this.scratch,item,cut,scale,area,this.getSurface(item,added),added)
  }

  addCut(item,added,cut){
    added.push(cut)
    const surface=this.surfaces.get(item)
    if(!surface)return
    surface.draft=added
    surface.context.globalCompositeOperation='destination-out'
    paintCut(surface.context,cut)
  }

  finish(item,added){
    const updated={...item,cuts:[...(item.cuts??[]),...added]}
    const surface=this.getSurface(item,added)
    if(surface){
      this.discard(item)
      if(!hasInkPixels(surface.context)){
        // A reduced hit bitmap can miss very small pieces of vector ink.
        const geometry=surfaceGeometry(updated)
        if(geometry){
          drawSurface(this.scratch,updated,geometry)
          if(!hasInkPixels(this.scratch))return []
        }
        return [updated]
      }
      surface.draft=null
      this.surfaces.set(updated,surface)
      this.pixels+=surface.pixels
    }
    return [updated]
  }

  discard(item){
    const surface=this.surfaces.get(item)
    if(!surface)return
    this.surfaces.delete(item)
    this.pixels-=surface.pixels
  }
}

export function eraserCovers(bounds,cut){
  const r=cut.size/2
  const [x,y]=cut.from,[u,v]=cut.to
  const dx=u-x,dy=v-y
  const length=dx*dx+dy*dy
  const corners=[[bounds.x,bounds.y],[bounds.x+bounds.width,bounds.y],[bounds.x,bounds.y+bounds.height],[bounds.x+bounds.width,bounds.y+bounds.height]]
  return corners.every(([a,b])=>{
    if(cut.shape==='round'){
      const t=length?Math.max(0,Math.min(1,((a-x)*dx+(b-y)*dy)/length)):0
      return Math.hypot(a-x-dx*t,b-y-dy*t)<=r
    }
    return a>=Math.min(x,u)-r&&a<=Math.max(x,u)+r&&b>=Math.min(y,v)-r&&b<=Math.max(y,v)+r&&
      Math.abs(dx*(b-y)-dy*(a-x))<=r*(Math.abs(dx)+Math.abs(dy))
  })
}

function inkPath(item){
  if(!inkPaths.has(item.points))inkPaths.set(item.points,new Path2D(strokePath(item.points)))
  return inkPaths.get(item.points)
}

export function insideErasedArea(item,point){
  if(item?.clipLayers?.length){
    const local=item.transform?new DOMMatrix(item.transform).inverse().transformPoint({x:point[0],y:point[1]}):{x:point[0],y:point[1]}
    if(item.clipLayers.some(layer=>!layer.some(([x,y,w,h])=>local.x>=x&&local.x<=x+w&&local.y>=y&&local.y<=y+h)))return true
  }
  if(!item?.cuts?.length)return false
  const context=document.createElement('canvas').getContext('2d')
  if(!context)return false
  return item.cuts.some(cut=>{
    context.resetTransform()
    if(item.transform)context.transform(...item.transform)
    if(cut.transform)context.transform(...cut.transform)
    return context.isPointInPath(canvasCutPath(cut),...point)
  })
}
