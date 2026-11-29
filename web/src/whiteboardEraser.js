import {boardBounds,strokePath} from './whiteboardModel.js'

const cutPaths=new WeakMap()
const clipPaths=new WeakMap()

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

export function eraserHits(context,item,path,cut,view){
  const r=cut.size/2
  const left=Math.floor(Math.min(cut.from[0],cut.to[0])*view.scale-r*view.scale)
  const top=Math.floor(Math.min(cut.from[1],cut.to[1])*view.scale-r*view.scale)
  const right=Math.ceil(Math.max(cut.from[0],cut.to[0])*view.scale+r*view.scale)
  const bottom=Math.ceil(Math.max(cut.from[1],cut.to[1])*view.scale+r*view.scale)
  const {canvas}=context
  canvas.width=right-left
  canvas.height=bottom-top
  context.setTransform(view.scale,0,0,view.scale,-left,-top)
  context.save()
  if(item.transform)context.transform(...item.transform)
  drawVisibleInk(context,item,path)
  context.restore()
  context.globalCompositeOperation='source-in'
  context.fill(canvasCutPath(cut))
  return hasInkPixels(context)
}

function drawVisibleInk(context,item,path){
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
  context.stroke(path)
  context.globalCompositeOperation='destination-out'
  for(const previous of item.cuts??[]){
    context.save()
    if(previous.transform)context.transform(...previous.transform)
    context.fill(canvasCutPath(previous))
    context.restore()
  }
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

export function hasVisibleInk(item,context){
  const {x,y,width,height}=boardBounds([{...item,transform:undefined}])
  const scale=Math.min(4,4094/Math.max(width,height),Math.sqrt(2_000_000/(width*height)))
  // An extremely large drawing can exceed the useful resolution of the scratch canvas.
  if(item.width*scale<1)return true
  const left=Math.floor(x*scale)-1,top=Math.floor(y*scale)-1
  const {canvas}=context
  canvas.width=Math.ceil((x+width)*scale)-left+1
  canvas.height=Math.ceil((y+height)*scale)-top+1
  context.setTransform(scale,0,0,scale,-left,-top)
  drawVisibleInk(context,item,inkPath(item))
  return hasInkPixels(context)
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

export function inkPath(item){return new Path2D(strokePath(item.points))}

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
