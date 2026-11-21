import React,{useCallback,useEffect,useReducer,useRef,useState} from 'react'
import {useLanguage} from './language'
import {Alert,Icon,Link,PageTitle} from './ui'
import {isCustomColor,toolColors} from './toolColors'
import {
  blankHistory,boardFileLimit,boardHistory,decodeBoard,encodeBoard,readBoardImage,
  readColorSlots,resizeImage,resizeTable,saveColorSlots,strokePath,tableGridLimit,validTableSize,
} from './whiteboardModel'
import './whiteboard.css'

const initialView={x:0,y:0,scale:1}
const minZoom=.12,maxZoom=5
const tools=[['pen','Bút vẽ','pen'],['eraser','Tẩy nét','eraser'],['select','Chọn đối tượng','select'],['pan','Kéo bảng','move']]

function ToolButton({icon,label,children,...props}){
  return <button type="button" className="whiteboard-button" title={label} aria-label={label} {...props}>
    <Icon name={icon} size={16}/>{children&&<span className="whiteboard-tool-label">{children}</span>}
  </button>
}

function PenPalette({color,setColor,width,setWidth}){
  const {tr}=useLanguage()
  const [slots,setSlots]=useState(readColorSlots)
  const [saving,setSaving]=useState(false)
  const custom=isCustomColor(color)

  function selectColor(next){
    setColor(next)
    setSaving(false)
  }

  function pickSlot(index){
    if(custom&&(saving||!slots[index])){
      const next=slots.map((value,i)=>i===index?color:value)
      setSlots(next)
      saveColorSlots(next)
      setSaving(false)
    }else if(slots[index])selectColor(slots[index])
  }

  return <div className="whiteboard-palette">
    <div className="whiteboard-swatches" role="group" aria-label={tr('Màu bút')}>
      {toolColors.map(([tone,label])=><button type="button" key={tone} className={'whiteboard-swatch rating-'+tone} data-tone={tone}
        title={tr(label)} aria-label={tr(label)} aria-pressed={color===tone} onClick={()=>selectColor(tone)}>
        <span>{color===tone&&<Icon name="check" size={12}/>}</span>
      </button>)}
      <label className="whiteboard-picker" title={tr('Màu tùy chỉnh')}>
        <span style={custom?{background:color}:undefined}/>
        <input type="color" aria-label={tr('Màu tùy chỉnh')} value={custom?color:'#8974da'}
          onChange={event=>{setColor(event.currentTarget.value);setSaving(false)}}/>
      </label>
    </div>
    <div className="whiteboard-memory" role="group" aria-label={tr('Ô nhớ màu')}>
      {slots.map((slot,index)=><button type="button" key={index} className="whiteboard-swatch" style={slot?{color:slot}:undefined}
        disabled={!slot&&!custom} aria-pressed={Boolean(slot&&color===slot&&!saving)}
        title={tr('Ô nhớ màu')+' '+(index+1)+(slot?' · '+slot.toUpperCase():'')}
        aria-label={tr('Ô nhớ màu')+' '+(index+1)+(slot?' · '+slot.toUpperCase():'')} onClick={()=>pickSlot(index)}>
        <span className={slot?undefined:'empty-slot'}>{!slot&&<Icon name="plus" size={12}/>}</span>
      </button>)}
      {custom&&<button type="button" className="whiteboard-button" aria-pressed={saving} onClick={()=>setSaving(value=>!value)}>
        {tr(saving?'Chọn ô để lưu':'Lưu màu')}
      </button>}
    </div>
    <label className="whiteboard-width">{tr('Nét bút')}
      <input type="range" min="1" max="24" value={width} onChange={event=>setWidth(Number(event.target.value))}/>
      <span>{width} px</span>
    </label>
  </div>
}

function Ink({item,eraser}){
  const custom=isCustomColor(item.color)
  const path=strokePath(item.points)
  return <g data-ink={item.id} data-tone={item.color} className={custom?undefined:'rating-'+item.color} style={custom?{color:item.color}:undefined}>
    {eraser&&<path className="whiteboard-erase-hit" d={path} strokeWidth={Math.max(item.width,18)}/>}
    <path className="whiteboard-ink" d={path} strokeWidth={item.width}/>
  </g>
}

function TableGrid({item}){
  const {x,y,width,height,rows,columns,color}=item
  const custom=isCustomColor(color)
  const lines=[]
  for(let row=1;row<rows;row++)lines.push('M '+x+' '+(y+row*height/rows)+' h '+width)
  for(let column=1;column<columns;column++)lines.push('M '+(x+column*width/columns)+' '+y+' v '+height)
  return <g className={'whiteboard-table'+(custom?'':' rating-'+color)} data-object={item.id} data-tone={color}
    style={custom?{color}:undefined} strokeWidth={item.lineWidth}>
    <rect x={x} y={y} width={width} height={height}/>
    <path d={lines.join(' ')}/>
  </g>
}

function TableForm({rows=3,columns=4,action,onSubmit}){
  const {tr}=useLanguage()
  return <form className="whiteboard-table-form" onSubmit={event=>{
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    const rows=Number(fields.get('rows')),columns=Number(fields.get('columns'))
    if(validTableSize(rows,columns))onSubmit(rows,columns)
  }}>
    <label>{tr('Số hàng')} <input type="number" name="rows" min="1" max={tableGridLimit} defaultValue={rows} required/></label>
    <label>{tr('Số cột')} <input type="number" name="columns" min="1" max={tableGridLimit} defaultValue={columns} required/></label>
    <button type="submit" className="whiteboard-button whiteboard-table-action">{tr(action)}</button>
  </form>
}

export default function Whiteboard({embedded=false,active=true}){
  const {tr}=useLanguage()
  const [history,dispatch]=useReducer(boardHistory,blankHistory)
  const [mode,setMode]=useState('pen'),[color,setColor]=useState('expert'),[width,setWidth]=useState(4)
  const [showShapes,setShowShapes]=useState(false)
  const [showPenColors,setShowPenColors]=useState(false)
  const [view,setView]=useState(initialView),[selected,setSelected]=useState(null),[preview,setPreview]=useState(null)
  const [error,setError]=useState(''),[filename,setFilename]=useState('whiteboard')
  const board=useRef(null),canvas=useRef(null),fileInput=useRef(null),gesture=useRef(null),documentVersion=useRef(0)
  const {items,past,future}=history
  const object=items.find(item=>item.kind!=='ink'&&item.id===selected)

  function changeTool(next){
    setMode(next)
    if(next!=='select')setSelected(null)
  }

  function insertTable(rows,columns){
    const box=canvas.current.getBoundingClientRect()
    const tableWidth=Math.min(44*columns,box.width*.76/view.scale)
    const tableHeight=Math.min(32*rows,box.height*.76/view.scale)
    const item={kind:'table',id:crypto.randomUUID(),color,lineWidth:Math.min(width,4),rows,columns,width:tableWidth,height:tableHeight,
      x:(box.width/2-view.x)/view.scale-tableWidth/2,y:(box.height/2-view.y)/view.scale-tableHeight/2}
    dispatch({type:'add',item})
    changeTool('select')
    setSelected(item.id)
  }

  function worldPoint(event,box=canvas.current.getBoundingClientRect()){
    return [(event.clientX-box.left-view.x)/view.scale,(event.clientY-box.top-view.y)/view.scale]
  }

  function zoomAt(x,y,factor){
    setView(current=>{
      const scale=Math.max(minZoom,Math.min(maxZoom,current.scale*factor))
      const ratio=scale/current.scale
      return {scale,x:x-(x-current.x)*ratio,y:y-(y-current.y)*ratio}
    })
  }

  function zoomCenter(factor){
    const box=canvas.current.getBoundingClientRect()
    zoomAt(box.width/2,box.height/2,factor)
  }

  useEffect(()=>{
    const element=canvas.current
    function wheel(event){
      if(event.ctrlKey||event.metaKey)return
      event.preventDefault()
      if(gesture.current)return
      const box=element.getBoundingClientRect()
      const units=event.deltaMode===1?16:event.deltaMode===2?box.height:1
      zoomAt(event.clientX-box.left,event.clientY-box.top,Math.exp(Math.max(-.6,Math.min(.6,-event.deltaY*units*.002))))
    }
    element.addEventListener('wheel',wheel,{passive:false})
    return ()=>element.removeEventListener('wheel',wheel)
  },[])

  function fitBoard(elements=items){
    if(!elements.length){setView(initialView);return}
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
    function include(x,y){
      left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)
    }
    for(const item of elements){
      if(item.kind==='ink'){
        for(const [x,y] of item.points)include(x,y)
      }else{
        include(item.x,item.y)
        include(item.x+item.width,item.y+item.height)
      }
    }
    const box=canvas.current.getBoundingClientRect()
    const scale=Math.max(minZoom,Math.min(1,(box.width-48)/Math.max(1,right-left),(box.height-48)/Math.max(1,bottom-top)))
    setView({scale,x:box.width/2-(left+right)*scale/2,y:box.height/2-(top+bottom)*scale/2})
  }

  const addImage=useCallback(async file=>{
    setError('')
    const version=documentVersion.current
    try {
      const bitmap=await readBoardImage(file)
      if(version!==documentVersion.current)return
      const box=canvas.current.getBoundingClientRect()
      const scale=Math.min(1,box.width*.64/view.scale/bitmap.width,box.height*.64/view.scale/bitmap.height,16000/Math.max(bitmap.width,bitmap.height))
      const width=bitmap.width*scale,height=bitmap.height*scale
      const item={kind:'image',id:crypto.randomUUID(),src:bitmap.src,width,height,
        x:(box.width/2-view.x)/view.scale-width/2,y:(box.height/2-view.y)/view.scale-height/2}
      dispatch({type:'add',item})
      setMode('select')
      setSelected(item.id)
      canvas.current.focus({preventScroll:true})
    }catch(error){setError(error.message)}
  },[view])

  useEffect(()=>{
    if(!active)return
    function paste(event){
      if(embedded&&!board.current?.contains(document.activeElement))return
      const img=Array.from(event.clipboardData?.files||[]).find(file=>file.type.startsWith('image/'))
      if(!img)return
      event.preventDefault()
      void addImage(img)
    }
    window.addEventListener('paste',paste)
    return ()=>window.removeEventListener('paste',paste)
  },[active,addImage,embedded])

  async function pasteImage(){
    try {
      const entries=await navigator.clipboard.read()
      for(const entry of entries){
        const type=entry.types.find(type=>/^image\/(png|jpeg|webp|gif)$/.test(type))
        if(type){await addImage(await entry.getType(type));return}
      }
      setError('Clipboard chưa có ảnh.')
    }catch{setError('Bấm Ctrl+V hoặc ⌘+V để dán ảnh.')}
  }

  async function openFile(event){
    const file=event.target.files[0]
    event.target.value=''
    if(!file)return
    setError('')
    const version=++documentVersion.current
    try {
      if(file.size>boardFileLimit)throw new Error('Tệp Whiteboard vượt quá 40 MiB.')
      const items=decodeBoard(await file.text())
      if(version!==documentVersion.current)return
      dispatch({type:'open',items})
      setSelected(null)
      setFilename(file.name.replace(/\.(mambo-board|json)$/i,''))
      fitBoard(items)
    }catch(error){if(version===documentVersion.current)setError(error.message)}
  }

  function saveFile(){
    const file=new Blob([encodeBoard(items)],{type:'application/json'})
    if(file.size>boardFileLimit){setError('Tệp Whiteboard vượt quá 40 MiB.');return}
    setError('')
    const url=URL.createObjectURL(file)
    const link=document.createElement('a')
    link.href=url
    link.download=(filename||'whiteboard')+'.mambo-board'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }

  function eraseAt(drag,event){
    const first=drag.last??event
    const count=Math.max(1,Math.ceil(Math.hypot(event.clientX-first.clientX,event.clientY-first.clientY)/6))
    const previousSize=drag.ids.size
    for(let i=0;i<=count;i++){
      const x=first.clientX+(event.clientX-first.clientX)*i/count
      const y=first.clientY+(event.clientY-first.clientY)*i/count
      for(const target of document.elementsFromPoint(x,y)){
        const ink=target.closest('[data-ink]')
        if(ink)drag.ids.add(ink.dataset.ink)
      }
    }
    drag.last={clientX:event.clientX,clientY:event.clientY}
    if(previousSize!==drag.ids.size)setPreview({hidden:new Set(drag.ids)})
  }

  function start(event){
    if(gesture.current||(event.button!==0&&event.button!==1))return
    const target=event.currentTarget
    const pointerId=event.pointerId
    const point=worldPoint(event)
    target.focus({preventScroll:true})
    if(event.button===1||mode==='pan'){
      event.preventDefault()
      gesture.current={kind:'pan',pointerId,view,x:event.clientX,y:event.clientY}
    }else if(mode==='pen'||mode==='line'){
      const item={kind:'ink',id:crypto.randomUUID(),color,width,points:[point]}
      gesture.current={kind:'ink',pointerId,item,straight:mode==='line'}
      setPreview({item})
    }else if(mode==='eraser'){
      const drag={kind:'erase',pointerId,ids:new Set()}
      gesture.current=drag
      eraseAt(drag,event)
    }else{
      const id=event.target.closest('[data-object]')?.dataset.object
      const item=items.find(item=>item.kind!=='ink'&&item.id===id)
      setSelected(item?.id??null)
      if(!item)return
      gesture.current={kind:'object',pointerId,item,point,resize:event.target.hasAttribute('data-resize'),next:item}
    }
    target.setPointerCapture(pointerId)
  }

  function move(event){
    const drag=gesture.current
    if(!drag||drag.pointerId!==event.pointerId)return
    if(drag.kind==='pan'){
      setView({...drag.view,x:drag.view.x+event.clientX-drag.x,y:drag.view.y+event.clientY-drag.y})
    }else if(drag.kind==='ink'){
      const coalesced=event.nativeEvent.getCoalescedEvents?.()??[]
      const box=canvas.current.getBoundingClientRect()
      const points=(coalesced.length?coalesced:[event]).map(sample=>worldPoint(sample,box))
      if(!drag.straight)drag.item={...drag.item,points:[...drag.item.points,...points]}
      const item=drag.straight||event.shiftKey?{...drag.item,points:[drag.item.points[0],points.at(-1)]}:drag.item
      setPreview({item})
    }else if(drag.kind==='erase'){
      eraseAt(drag,event)
    }else{
      const [x,y]=worldPoint(event)
      const dx=x-drag.point[0],dy=y-drag.point[1]
      const {item}=drag
      if(!drag.resize)drag.next={...item,x:item.x+dx,y:item.y+dy}
      else if(item.kind==='table')drag.next=resizeTable(item,dx,dy)
      else drag.next=resizeImage(item,1+(dx*item.width+dy*item.height)/(item.width**2+item.height**2))
      setPreview({item:drag.next})
    }
  }

  function finish(event,commit){
    const drag=gesture.current
    if(!drag||drag.pointerId!==event.pointerId)return
    gesture.current=null
    setPreview(null)
    if(!commit)return
    if(drag.kind==='ink'){
      const item=drag.straight||event.shiftKey?{...drag.item,points:[drag.item.points[0],worldPoint(event)]}:drag.item
      dispatch({type:'add',item})
    }
    if(drag.kind==='erase'&&drag.ids.size)dispatch({type:'remove',ids:drag.ids})
    if(drag.kind==='object'&&drag.next!==drag.item)dispatch({type:'update',item:drag.next})
  }

  function deleteObject(){
    if(!object)return
    dispatch({type:'remove',ids:new Set([object.id])})
    setSelected(null)
  }

  function keyboard(event){
    if(event.target.closest('input,textarea,select'))return
    const key=event.key.toLowerCase()
    if(event.ctrlKey||event.metaKey){
      if(key==='z'||key==='y'){
        event.preventDefault()
        dispatch({type:key==='y'||event.shiftKey?'redo':'undo'})
      }else if(key==='s'){
        event.preventDefault()
        saveFile()
      }
    }else if(key==='delete'||key==='backspace'){
      if(object){event.preventDefault();deleteObject()}
    }else if(key==='escape')setSelected(null)
  }

  const displayed=items.filter(item=>!preview?.hidden?.has(item.id))
    .map(item=>item.id===preview?.item?.id?preview.item:item)
  const selectedObject=preview?.item&&preview.item.kind!=='ink'?preview.item:object

  return <>
    {!embedded&&<><Link to="tools" className="textlink">‹ {tr('Tiện ích')}</Link>
    <PageTitle title="Whiteboard"/></>}
    <section ref={board} className="panel whiteboard" onKeyDown={keyboard}>
      <div className="whiteboard-toolbar">
        <div className="whiteboard-actions" role="group" aria-label={tr('Công cụ bảng trắng')}>
          {tools.map(([id,label,icon])=><ToolButton key={id} icon={icon} label={tr(label)} aria-pressed={mode===id}
            onClick={()=>changeTool(id)}>{tr(label)}</ToolButton>)}
          <ToolButton icon="shapes" label={tr('Hình')} aria-expanded={showShapes} aria-controls="whiteboard-shapes"
            onClick={()=>setShowShapes(value=>!value)}>{tr('Hình')}</ToolButton>
          {embedded&&<ToolButton icon="palette" label={tr('Màu bút')} aria-expanded={showPenColors} aria-controls="whiteboard-pen-settings"
            onClick={()=>setShowPenColors(value=>!value)}/>}
        </div>
        <div className="whiteboard-actions">
          <ToolButton icon="undo" label={tr('Hoàn tác')} disabled={!past.length} onClick={()=>dispatch({type:'undo'})}/>
          <ToolButton icon="redo" label={tr('Làm lại')} disabled={!future.length} onClick={()=>dispatch({type:'redo'})}/>
          <ToolButton icon="image" label={tr('Dán ảnh')} onClick={pasteImage}>{tr('Dán ảnh')}</ToolButton>
          <ToolButton icon="folder" label={tr('Mở tệp')} onClick={()=>fileInput.current.click()}>{tr('Mở tệp')}</ToolButton>
          <ToolButton icon="download" label={tr('Lưu tệp')} data-primary onClick={saveFile}>{tr('Lưu tệp')}</ToolButton>
          <input ref={fileInput} type="file" accept=".mambo-board,.json,application/json" hidden onChange={openFile}/>
        </div>
      </div>
      <div className="whiteboard-shapes" id="whiteboard-shapes" hidden={!showShapes}>
        <ToolButton icon="line" label={tr('Đường thẳng')} aria-pressed={mode==='line'} onClick={()=>changeTool('line')}>{tr('Đường thẳng')}</ToolButton>
        <TableForm action="Chèn bảng" onSubmit={insertTable}/>
      </div>
      <div id="whiteboard-pen-settings" hidden={embedded&&!showPenColors}>
        <PenPalette color={color} setColor={next=>{setColor(next);if(mode!=='line')changeTool('pen')}} width={width}
          setWidth={next=>{setWidth(next);if(mode!=='line')changeTool('pen')}}/>
      </div>
      <Alert>{error&&tr(error)}</Alert>
      <div className="whiteboard-stage">
        <svg ref={canvas} className={'whiteboard-canvas whiteboard-'+mode} role="group" tabIndex={0} aria-label={tr('Bảng vẽ')}
          style={{backgroundSize:(28*view.scale)+'px '+(28*view.scale)+'px',backgroundPosition:view.x+'px '+view.y+'px'}}
          onPointerDown={start} onPointerMove={move} onPointerUp={event=>finish(event,true)}
          onPointerCancel={event=>finish(event,false)} onLostPointerCapture={event=>finish(event,false)}>
          <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
            {displayed.map(item=>item.kind==='ink'?<Ink key={item.id} item={item} eraser={mode==='eraser'}/>
              :item.kind==='table'?<TableGrid key={item.id} item={item}/>
              :<image key={item.id} data-object={item.id} href={item.src} x={item.x} y={item.y} width={item.width} height={item.height}/>)}
            {preview?.item?.kind==='ink'&&<Ink item={preview.item}/>}
            {selectedObject&&mode==='select'&&<g className="whiteboard-object-selection" data-object={selectedObject.id}>
              <rect x={selectedObject.x} y={selectedObject.y} width={selectedObject.width} height={selectedObject.height}/>
              <circle data-resize="" cx={selectedObject.x+selectedObject.width} cy={selectedObject.y+selectedObject.height} r={8/view.scale}/>
            </g>}
          </g>
        </svg>
        {!items.length&&!preview&&<span className="whiteboard-empty">{tr('Vẽ hoặc dán ảnh để bắt đầu.')}</span>}
      </div>
      <div className="whiteboard-footer">
        {object?.kind==='image'&&mode==='select'&&<div className="whiteboard-actions" role="group" aria-label={tr('Ảnh đã chọn')}>
          <ToolButton icon="minus" label={tr('Thu nhỏ ảnh')} onClick={()=>dispatch({type:'update',item:resizeImage(object,.8)})}/>
          <ToolButton icon="plus" label={tr('Phóng to ảnh')} onClick={()=>dispatch({type:'update',item:resizeImage(object,1.25)})}/>
          <ToolButton icon="trash" label={tr('Xóa ảnh')} onClick={deleteObject}/>
          <span>{Math.round(object.width)} × {Math.round(object.height)} px</span>
        </div>}
        {object?.kind==='table'&&mode==='select'&&<div className="whiteboard-actions" role="group" aria-label={tr('Bảng đã chọn')}>
          <TableForm key={object.id+':'+object.rows+':'+object.columns} rows={object.rows} columns={object.columns} action="Cập nhật bảng"
            onSubmit={(rows,columns)=>dispatch({type:'update',item:{...object,rows,columns}})}/>
          <ToolButton icon="trash" label={tr('Xóa bảng')} onClick={deleteObject}/>
        </div>}
        <div className="whiteboard-actions whiteboard-zoom" role="group" aria-label={tr('Khung nhìn')}>
          <ToolButton icon="minus" label={tr('Thu nhỏ')} onClick={()=>zoomCenter(.8)}/>
          <span>{Math.round(view.scale*100)}%</span>
          <ToolButton icon="plus" label={tr('Phóng to')} onClick={()=>zoomCenter(1.25)}/>
          <ToolButton icon="fit" label={tr('Vừa khung')} onClick={()=>fitBoard()}/>
        </div>
      </div>
    </section>
  </>
}
