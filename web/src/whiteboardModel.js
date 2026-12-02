import {isCustomColor,toolColors} from './toolColors.js'

const fileFormat='mambo-whiteboard'
const colorCookie='mambo_whiteboard_colors'
const presets=new Set(toolColors.map(([name])=>name))
const imageType=/^image\/(png|jpeg|webp|gif)$/
const imageSource=/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/
export const boardFileLimit=40*1024*1024
export const imageFileLimit=8*1024*1024
export const slotCount=6
export const tableGridLimit=50
export const historyLimit=20
export const desktopHistoryLimit=512
const desktopHistoryReferences=2_000_000
export const blankHistory={past:[],items:[],future:[]}
export const textFonts=new Map([
  ['Inter','Inter,system-ui,sans-serif'],
  ['Arial','Arial,sans-serif'],
  ['Georgia','Georgia,serif'],
  ['Consolas','Consolas,monospace'],
])
export const textSize={min:8,max:128,default:20}

export function validTextSize(size){
  return Number.isInteger(size)&&size>=textSize.min&&size<=textSize.max
}

export function boardHistory(state,action,limit=historyLimit){
  const {items,past,future}=state
  if(action.type==='undo'){
    return past.length?{past:past.slice(0,-1),items:past.at(-1),future:[items,...future]}:state
  }
  if(action.type==='redo'){
    return future.length?{past:[...past,items],items:future[0],future:future.slice(1)}:state
  }
  let next=items
  if(action.type==='open')next=action.items
  if(action.type==='add')next=[...items,action.item]
  if(action.type==='append')next=[...items,...action.items]
  if(action.type==='remove')next=items.filter(item=>!action.ids.has(item.id))
  if(action.type==='update')next=items.map(item=>item.id===action.item.id?action.item:item)
  if(action.type==='replace')next=items.flatMap(item=>action.items.get(item.id)??item)
  if(next===items)return state
  let start=Math.max(0,past.length+1-limit)
  if(limit===desktopHistoryLimit){
    // Snapshots share their items. Bound the number of references in retained arrays
    // when the same large board is edited many times.
    let references=items.length
    for(let index=past.length-1;index>=start;index--){
      references+=past[index].length
      if(references>desktopHistoryReferences){start=index+1;break}
    }
  }
  return {past:[...past.slice(start),items],items:next,future:[]}
}

export function encodeBoard(items){
  return JSON.stringify({format:fileFormat,version:1,items})
}

export function decodeBoard(source){
  const invalid=()=>new Error('Tệp Whiteboard không hợp lệ.')
  let board
  try {board=JSON.parse(source)}catch{throw invalid()}
  if(board?.format!==fileFormat||board.version!==1||!Array.isArray(board.items))throw invalid()
  const ids=new Set()
  const coordinate=value=>Number.isFinite(value)&&Math.abs(value)<=1e8
  const dimension=value=>Number.isFinite(value)&&value>0&&value<=16000
  const point=value=>Array.isArray(value)&&value.length===2&&value.every(coordinate)
  const matrix=value=>Array.isArray(value)&&value.length===6&&value.every(Number.isFinite)
  const validColor=color=>presets.has(color)||isCustomColor(color)
  for(const item of board.items){
    if(!item||typeof item.id!=='string'||!item.id||ids.has(item.id))throw invalid()
    ids.add(item.id)
    if(item.transform!=null&&(!Array.isArray(item.transform)||item.transform.length!==6||!item.transform.every(coordinate)))throw invalid()
    if(item.kind==='ink'){
      if(!validColor(item.color)||!dimension(item.width)||!Array.isArray(item.points)||!item.points.length||
        !item.points.every(point))throw invalid()
      if(item.cuts!=null&&(!Array.isArray(item.cuts)||!item.cuts.every(cut=>cut&&point(cut.from)&&point(cut.to)&&
        dimension(cut.size)&&['round','square'].includes(cut.shape)&&(cut.transform==null||matrix(cut.transform)))))throw invalid()
      if(item.clipLayers!=null&&(!Array.isArray(item.clipLayers)||!item.clipLayers.every(layer=>
        Array.isArray(layer)&&layer.length&&layer.every(rect=>Array.isArray(rect)&&rect.length===4&&rect.every(coordinate)&&rect[2]>0&&rect[3]>0))))throw invalid()
    }else{
      if(!coordinate(item.x)||!coordinate(item.y)||!dimension(item.width)||!dimension(item.height))throw invalid()
      if(item.kind==='table'){
        if(!validTableSize(item.rows,item.columns)||!validColor(item.color)||!dimension(item.lineWidth))throw invalid()
      }else if(item.kind==='text'){
        if(typeof item.text!=='string'||item.text.length>4000||!validColor(item.color)||
          (item.textColors!=null&&(!Array.isArray(item.textColors)||item.textColors.length!==item.text.length||
            !item.textColors.every(color=>color===null||validColor(color))))||
          (item.fontFamily!=null&&!textFonts.has(item.fontFamily))||
          (item.fontSize!=null&&!validTextSize(item.fontSize)))throw invalid()
      }else if(item.kind!=='image'||typeof item.src!=='string'||!imageSource.test(item.src))throw invalid()
    }
  }
  return board.items
}

export function selectionBox([x,y],[right,bottom]){
  return {x:Math.min(x,right),y:Math.min(y,bottom),width:Math.abs(x-right),height:Math.abs(y-bottom)}
}

export function boardBounds(items){
  if(!items.length)return null
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for(const item of items){
    let box=item
    if(item.kind==='ink'){
      let x=Infinity,y=Infinity,endX=-Infinity,endY=-Infinity
      const clip=item.clipLayers?.at(-1)
      for(const [px,py,w=0,h=0] of clip??item.points){
        x=Math.min(x,px);y=Math.min(y,py);endX=Math.max(endX,px+w);endY=Math.max(endY,py+h)
      }
      const padding=clip?0:item.width/2
      box={x:x-padding,y:y-padding,width:endX-x+2*padding,height:endY-y+2*padding}
    }
    const [a,b,c,d,e,f]=item.transform??[1,0,0,1,0,0]
    for(const x of [box.x,box.x+box.width])for(const y of [box.y,box.y+box.height]){
      const px=a*x+c*y+e,py=b*x+d*y+f
      left=Math.min(left,px);top=Math.min(top,py);right=Math.max(right,px);bottom=Math.max(bottom,py)
    }
  }
  return {x:left,y:top,width:right-left,height:bottom-top}
}

export function transformItem(item,[a,b,c,d,e,f]){
  const [g,h,i,j,k,l]=item.transform??[1,0,0,1,0,0]
  return {...item,transform:[a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f]}
}

export function moveItem(item,dx,dy){
  return item.kind==='ink'||item.transform?transformItem(item,[1,0,0,1,dx,dy]):{...item,x:item.x+dx,y:item.y+dy}
}

export function flipItems(items,axis){
  const bounds=boardBounds(items)
  if(!bounds)return []
  const matrix=axis==='horizontal'
    ?[-1,0,0,1,2*bounds.x+bounds.width,0]
    :[1,0,0,-1,0,2*bounds.y+bounds.height]
  return items.map(item=>transformItem(item,matrix))
}

export function validTableSize(rows,columns){
  return [rows,columns].every(value=>Number.isInteger(value)&&value>=1&&value<=tableGridLimit)
}

export function resizeBox(item,dx,dy){
  return {...item,width:Math.max(24,Math.min(16000,item.width+dx)),height:Math.max(24,Math.min(16000,item.height+dy))}
}

export function readColorSlots(){
  const value=document.cookie.split('; ').find(cookie=>cookie.startsWith(colorCookie+'='))?.split('=')[1]
  let slots
  try {slots=JSON.parse(decodeURIComponent(value??''))}catch{slots=[]}
  return Array.from({length:slotCount},(_,index)=>isCustomColor(slots?.[index])?slots[index]:null)
}

export function saveColorSlots(slots){
  const secure=location.protocol==='https:'?'; Secure':''
  document.cookie=colorCookie+'='+encodeURIComponent(JSON.stringify(slots))+'; Path=/; Max-Age=31536000; SameSite=Lax'+secure
}

export function strokePath(points){
  const [[x,y]]=points
  let path='M '+x+' '+y
  if(points.length===1)return path+' l .001 0'
  for(let index=1;index<points.length-1;index++){
    const [x,y]=points[index], [nextX,nextY]=points[index+1]
    path+=' Q '+x+' '+y+' '+(x+nextX)/2+' '+(y+nextY)/2
  }
  return path+' L '+points.at(-1).join(' ')
}

export function resizeImage(image,factor){
  const maximum=16000/Math.max(image.width,image.height)
  const minimum=Math.min(16/Math.min(image.width,image.height),maximum)
  const scale=Math.max(minimum,Math.min(maximum,factor))
  return {...image,width:image.width*scale,height:image.height*scale}
}

export async function readBoardImage(file){
  if(!imageType.test(file.type))throw new Error('Dùng ảnh PNG, JPEG, WebP hoặc GIF.')
  if(file.size>imageFileLimit)throw new Error('Ảnh vượt quá 8 MiB.')
  const src=await new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(new Error('Không mở được ảnh.'))
    reader.readAsDataURL(file)
  })
  const image=new Image()
  image.src=src
  try {await image.decode()}catch{throw new Error('Không mở được ảnh.')}
  return {src,width:image.naturalWidth,height:image.naturalHeight}
}
