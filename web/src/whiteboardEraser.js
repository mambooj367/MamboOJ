import {boardBounds,strokePath} from './whiteboardModel.js'

export function eraserPath({from:[x,y],to:[u,v],size,shape}){
  const r=size/2
  if(shape==='square'){
    const dx=u-x,dy=v-y
    // Sweep an axis-aligned square along the segment by connecting its outer corners.
    const sx=dx<0?-r:r,sy=dy<0?-r:r
    return `M ${x-sx} ${y-sy} L ${x+sx} ${y-sy} ${u+sx} ${v-sy} ${u+sx} ${v+sy} ${u-sx} ${v+sy} ${x-sx} ${y+sy} Z`
  }
  const distance=Math.hypot(u-x,v-y)
  if(!distance)return `M ${x-r} ${y} a ${r} ${r} 0 1 0 ${size} 0 a ${r} ${r} 0 1 0 ${-size} 0 Z`
  const a=(v-y)*r/distance,b=(x-u)*r/distance
  return `M ${x+a} ${y+b} L ${u+a} ${v+b} A ${r} ${r} 0 0 1 ${u-a} ${v-b} L ${x-a} ${y-b} A ${r} ${r} 0 0 1 ${x+a} ${y+b} Z`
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
  context.fill(new Path2D(eraserPath(cut)))
  const {data}=context.getImageData(0,0,canvas.width,canvas.height)
  for(let i=3;i<data.length;i+=4)if(data[i])return true
  return false
}

function drawVisibleInk(context,item,path){
  context.save()
  for(const layer of item.clipLayers??[]){
    const clip=new Path2D()
    for(const rect of layer)clip.rect(...rect)
    context.clip(clip)
  }
  context.lineWidth=item.width
  context.lineCap=context.lineJoin='round'
  context.stroke(path)
  context.globalCompositeOperation='destination-out'
  for(const previous of item.cuts??[]){
    context.save()
    if(previous.transform)context.transform(...previous.transform)
    context.fill(new Path2D(eraserPath(previous)))
    context.restore()
  }
  context.restore()
}

export function inkClipPath(rects){
  return rects.map(([x,y,w,h])=>`M ${x} ${y} h ${w} v ${h} h ${-w} Z`).join(' ')
}

// Label the visible ink itself so touching loops or branches stay in the same fragment.
function inkComponents(data,width,height){
  const labels=new Uint32Array(width*height)
  const queue=new Uint32Array(labels.length)
  let count=0
  for(let i=0;i<labels.length;i++){
    if(labels[i]||!data[i*4+3])continue
    labels[i]=++count
    queue[0]=i
    let end=1
    for(let start=0;start<end;start++){
      const pixel=queue[start],x=pixel%width,y=Math.floor(pixel/width)
      for(let row=Math.max(0,y-1);row<=Math.min(height-1,y+1);row++){
        for(let col=Math.max(0,x-1);col<=Math.min(width-1,x+1);col++){
          const next=row*width+col
          if(labels[next]||!data[next*4+3])continue
          labels[next]=count
          queue[end++]=next
        }
      }
    }
  }
  return {labels,count}
}

function componentRects(labels,count,width,height){
  const layers=Array.from({length:count},()=>[])
  let previous=new Map()
  for(let y=0;y<height;y++){
    const runs=new Map()
    for(let x=0;x<width;){
      const label=labels[y*width+x],start=x++
      while(x<width&&labels[y*width+x]===label)x++
      if(!label)continue
      const key=start*width+x-1
      const rect=previous.get(key)
      if(rect){rect[3]++;runs.set(key,rect)}
      else{
        const next=[start,y,x-start,1]
        layers[label-1].push(next)
        runs.set(key,next)
      }
    }
    previous=runs
  }
  return layers
}

export function splitErasedInk(item,context){
  const {x,y,width,height}=boardBounds([{...item,transform:undefined}])
  const scale=Math.min(4,4094/Math.max(width,height),Math.sqrt(2_000_000/(width*height)))
  // An extremely large drawing can exceed the useful resolution of the scratch canvas.
  if(item.width*scale<1)return [item]
  const left=Math.floor(x*scale)-1,top=Math.floor(y*scale)-1
  const {canvas}=context
  canvas.width=Math.ceil((x+width)*scale)-left+1
  canvas.height=Math.ceil((y+height)*scale)-top+1
  context.setTransform(scale,0,0,scale,-left,-top)
  drawVisibleInk(context,item,inkPath(item))
  const {data}=context.getImageData(0,0,canvas.width,canvas.height)
  const {labels,count}=inkComponents(data,canvas.width,canvas.height)
  if(count<=1)return count?[item]:[]
  return componentRects(labels,count,canvas.width,canvas.height).map((rects,index)=>({
    ...item,
    id:index?crypto.randomUUID():item.id,
    // Keep the original vector path and cuts. Only the clip separates these shapes.
    clipLayers:[...(item.clipLayers??[]),rects.map(([bx,by,w,h])=>[
      (left+bx)/scale,(top+by)/scale,w/scale,h/scale,
    ])],
  }))
}

export function separateLegacyInk(items){
  if(!items.some(item=>item.kind==='ink'&&item.cuts?.length&&!item.clipLayers))return items
  const context=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  if(!context)return items
  return items.flatMap(item=>item.kind==='ink'&&item.cuts?.length&&!item.clipLayers?splitErasedInk(item,context):item)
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
    return context.isPointInPath(new Path2D(eraserPath(cut)),...point)
  })
}
