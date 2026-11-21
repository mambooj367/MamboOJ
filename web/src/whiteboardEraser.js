import {strokePath} from './whiteboardModel.js'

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
  context.globalCompositeOperation='source-in'
  context.fill(new Path2D(eraserPath(cut)))
  const {data}=context.getImageData(0,0,canvas.width,canvas.height)
  for(let i=3;i<data.length;i+=4)if(data[i])return true
  return false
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
