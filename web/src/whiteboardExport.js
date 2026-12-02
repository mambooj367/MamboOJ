import {boardBounds} from './whiteboardModel'

const svgNamespace='http://www.w3.org/2000/svg'
const maxEdge=8192
const maxPixels=16*1024*1024
const noContent='Whiteboard chưa có nội dung để xuất.'

function imageScale(width,height){
  return Math.min(2,maxEdge/width,maxEdge/height,Math.sqrt(maxPixels/(width*height)))
}

function createSurface(width,height,read=false){
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,width)
  canvas.height=Math.max(1,height)
  return canvas.getContext('2d',{willReadFrequently:read})
}

function wrapLine(context,text,width){
  const lines=[]
  let line=''
  for(const word of text.match(/\s+|\S+/gu)??[]){
    if(context.measureText(line+word).width<=width){
      line+=word
      continue
    }
    if(line){lines.push(line.trimEnd());line=''}
    if(!word.trim())continue
    for(const char of word){
      if(line&&context.measureText(line+char).width>width){lines.push(line);line=''}
      line+=char
    }
  }
  lines.push(line)
  return lines
}

async function renderNote({node,text,color,colors,font,lineHeight},scale){
  if(!text.trim()){node.remove();return}

  const width=Number(node.getAttribute('width')),height=Number(node.getAttribute('height'))
  const padding=4
  const context=createSurface(1,1)
  await document.fonts.load(font,text)
  context.font=font
  const lines=text.split(/\r?\n/).flatMap(line=>wrapLine(context,line,Math.max(1,width-2*padding)))
  const drawHeight=Math.min(height,lines.length*lineHeight+2*padding)
  const ratio=Math.min(scale,imageScale(width,drawHeight))
  context.canvas.width=Math.ceil(width*ratio)
  context.canvas.height=Math.ceil(drawHeight*ratio)
  context.scale(ratio,ratio)
  context.font=font
  context.fillStyle=color
  context.textBaseline='middle'
  const maxLines=Math.min(lines.length,Math.ceil(drawHeight/lineHeight))
  let offset=0
  for(let index=0;index<maxLines;index++){
    const line=lines[index]
    const found=text.indexOf(line,offset)
    if(found>=0)offset=found
    for(let start=0;start<line.length;){
      const tone=colors[offset+start]??color
      let end=start+1
      while(end<line.length&&(colors[offset+end]??color)===tone)end++
      context.fillStyle=tone
      context.fillText(line.slice(start,end),padding+context.measureText(line.slice(0,start)).width,padding+(index+.5)*lineHeight)
      start=end
    }
    offset+=line.length
  }

  const image=document.createElementNS(svgNamespace,'image')
  for(const name of ['x','y','width'])image.setAttribute(name,node.getAttribute(name))
  image.setAttribute('height',drawHeight)
  image.setAttribute('preserveAspectRatio','none')
  image.setAttribute('href',context.canvas.toDataURL('image/png'))
  node.replaceWith(image)
}

async function rasterize(svg,context){
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}))
  try{
    const image=new Image()
    image.src=url
    await image.decode()
    context.drawImage(image,0,0)
  }finally{URL.revokeObjectURL(url)}
}

function cropToInk(context){
  const {width,height}=context.canvas
  const {data}=context.getImageData(0,0,width,height)
  let left=width,top=height,right=-1,bottom=-1
  for(let y=0,offset=3;y<height;y++){
    for(let x=0;x<width;x++,offset+=4){
      if(!data[offset])continue
      left=Math.min(left,x);right=Math.max(right,x)
      top=Math.min(top,y);bottom=Math.max(bottom,y)
    }
  }
  if(right<0)throw new Error(noContent)
  const cropped=createSurface(right-left+5,bottom-top+5)
  cropped.drawImage(context.canvas,left,top,right-left+1,bottom-top+1,2,2,right-left+1,bottom-top+1)
  return cropped.canvas
}

export async function exportWhiteboardPNG(artwork,items){
  if(!items.length)throw new Error(noContent)
  // Include the outer border of tables, including their local transformations.
  const bounds=boardBounds(items.map(item=>{
    if(item.kind!=='table')return item
    const pad=item.lineWidth/2
    return {...item,x:item.x-pad,y:item.y-pad,width:item.width+2*pad,height:item.height+2*pad}
  }))
  const {x,y,width,height}=bounds
  const scale=imageScale(width+4,height+4)
  const context=createSurface(Math.ceil((width+4)*scale),Math.ceil((height+4)*scale),true)
  const svg=document.createElementNS(svgNamespace,'svg')
  svg.setAttribute('viewBox',`${x-2} ${y-2} ${width+4} ${height+4}`)
  svg.setAttribute('width',context.canvas.width)
  svg.setAttribute('height',context.canvas.height)
  const clone=artwork.cloneNode(true)
  clone.querySelectorAll('.whiteboard-erase-hit').forEach(hit=>hit.remove())

  const selector='.whiteboard-ink,.whiteboard-table'
  const originals=artwork.querySelectorAll(selector)
  clone.querySelectorAll(selector).forEach((node,index)=>{
    const style=getComputedStyle(originals[index])
    node.setAttribute('fill','none')
    node.setAttribute('stroke',style.stroke)
    node.setAttribute('stroke-linecap',style.strokeLinecap)
    node.setAttribute('stroke-linejoin',style.strokeLinejoin)
  })

  const textBoxes=artwork.querySelectorAll('foreignObject')
  const notes=Array.from(clone.querySelectorAll('foreignObject'),(node,index)=>{
    const content=textBoxes[index].querySelector('.whiteboard-text-content')
    const style=getComputedStyle(content)
    return {
      node,text:content.textContent,color:style.color,
      colors:Array.from(content.children).flatMap(span=>Array(span.textContent.length).fill(getComputedStyle(span).color)),
      font:`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,lineHeight:parseFloat(style.lineHeight),
    }
  })
  // SVG images containing foreignObject can't safely be read back from Canvas.
  for(const note of notes)await renderNote(note,scale)

  svg.append(clone)
  await rasterize(svg,context)
  const cropped=cropToInk(context)
  return new Promise((resolve,reject)=>cropped.toBlob(blob=>{
    if(blob)resolve(blob)
    else reject(new Error('Không thể xuất ảnh Whiteboard.'))
  },'image/png'))
}
