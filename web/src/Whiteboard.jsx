import React,{memo,useCallback,useEffect,useId,useMemo,useReducer,useRef,useState} from 'react'
import {useLanguage} from './language'
import {Alert,Icon,Link,PageTitle} from './ui'
import {isCustomColor,toolColors} from './toolColors'
import {
  blankHistory,boardBounds,boardFileLimit,boardHistory,decodeBoard,desktopHistoryLimit,encodeBoard,readBoardImage,
  moveItem,readColorSlots,resizeBox,resizeImage,saveColorSlots,selectionBox,strokePath,tableGridLimit,transformItem,validTableSize,
  textFonts,textSize,validTextSize,flipItems,
} from './whiteboardModel'
import {useDraftSave,useToolDraft} from './toolDraft'
import {exportWhiteboardPNG} from './whiteboardExport'
import WhiteboardQuickTools from './WhiteboardQuickTools'
import {useToolViewport,viewTransform,wheelZoomFactor} from './toolViewport'
import {
  EraserCache,eraserBounds,eraserCovers,eraserMaskPaths,inkClipPath,insideErasedArea,localEraserCut,rasterEraserMask,rasterMaskInterval,
  selectAtPoint,selectInArea,
} from './whiteboardEraser'
import './whiteboard.css'

const initialView={x:0,y:0,scale:1}
const minZoom=.12,maxZoom=5
const clipboardPrefix='mambo-whiteboard:'
const desktop=import.meta.env.MODE==='desktop'
const reduceHistory=desktop?(state,action)=>boardHistory(state,action,desktopHistoryLimit):boardHistory

function paintFrame(drag,paint){
  if(drag.frame!=null)return
  drag.frame=requestAnimationFrame(()=>{
    drag.frame=null
    paint()
  })
}

function stopFrame(drag){
  if(drag?.frame!=null)cancelAnimationFrame(drag.frame)
}
const tools=[['pen','Bút vẽ','pen'],['eraser','Tẩy nét','eraser'],['select','Chọn đối tượng','select'],['text','Chèn ô chữ','text'],['pan','Kéo bảng','move']]
const quickTools=tools.slice(0,4)

function usesNativeClipboard(target){
  return target?.closest?.('input,textarea,select')||target?.isContentEditable
}

function ToolButton({icon,label,children,...props}){
  return <button type="button" className="whiteboard-button" title={label} aria-label={label} {...props}>
    <Icon name={icon} size={16}/>{children&&<span className="whiteboard-tool-label">{children}</span>}
  </button>
}

function PenPalette({color,setColor,width,setWidth,showWidth=true}){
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
    <details className="whiteboard-memory-menu" open={!desktop}>
      <summary className="whiteboard-button" title={tr('Ô nhớ màu')} aria-label={tr('Ô nhớ màu')}><Icon name="palette" size={16}/></summary>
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
    </details>
    {showWidth&&<label className="whiteboard-width">{tr('Nét bút')}
      <input type="range" min="1" max="24" value={width} onChange={event=>setWidth(Number(event.target.value))}/>
      <span>{width} px</span>
    </label>}
  </div>
}

const Ink=memo(function Ink({item,addedCuts}){
  const custom=isCustomColor(item.color)
  const path=useMemo(()=>strokePath(item.points),[item.points])
  const maskId=useId()
  // New cuts append to the stroke. Reuse the rasterized prefix until the next block.
  const rasterCount=Math.floor((item.cuts?.length??0)/rasterMaskInterval)*rasterMaskInterval
  const rasterTail=item.cuts?.[rasterCount-1]
  const rasterMask=useMemo(()=>rasterEraserMask(item,rasterCount),[item.points,item.width,item.clipLayers,rasterCount,rasterTail])
  const maskPaths=useMemo(()=>eraserMaskPaths(rasterMask?item.cuts.slice(rasterCount):item.cuts),[rasterMask,rasterCount,item.cuts])
  const addedPaths=useMemo(()=>eraserMaskPaths(addedCuts),[addedCuts])
  const masked=rasterMask||maskPaths.length>0||addedPaths.length>0
  const bounds=useMemo(()=>boardBounds([{...item,transform:undefined}]),[item.points,item.width,item.clipLayers])
  const clips=useMemo(()=>item.clipLayers?.map(inkClipPath)??[],[item.clipLayers])
  const visibleInk=<path className="whiteboard-ink" d={path} strokeWidth={item.width} mask={masked?'url(#'+maskId+')':undefined}/>
  return <g data-ink={item.id} data-object={item.id} data-tone={item.color} className={custom?undefined:'rating-'+item.color} style={custom?{color:item.color}:undefined}>
    {masked&&<mask id={maskId} maskUnits="userSpaceOnUse" {...bounds}>
      {rasterMask?<image {...rasterMask} preserveAspectRatio="none"/>:<rect {...bounds} fill="white"/>}
      {maskPaths.map(({d,transform})=><path key={transform??'local'} d={d} fill="black" transform={transform}/>)}
      {addedPaths.map(({d,transform})=><path key={'added-'+(transform??'local')} d={d} fill="black" transform={transform}/>)}
    </mask>}
    {clips.map((path,index)=><clipPath key={index} id={maskId+'-clip-'+index}><path d={path}/></clipPath>)}
    <path className="whiteboard-erase-hit" d={path} strokeWidth={Math.max(item.width,18)}/>
    {clips.reduceRight((ink,path,index)=><g clipPath={'url(#'+maskId+'-clip-'+index+')'}>{ink}</g>,visibleInk)}
  </g>
})

function LiveInk({item}){
  const custom=isCustomColor(item.color)
  return <path className={'whiteboard-ink'+(custom?'':' rating-'+item.color)}
    data-tone={item.color} style={custom?{color:item.color}:undefined}
    d={strokePath(item.points)} strokeWidth={item.width}/>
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

function updateText(item,text){
  if(!item.textColors)return {...item,text}
  let start=0,end=0
  while(start<item.text.length&&start<text.length&&item.text[start]===text[start])start++
  while(end<item.text.length-start&&end<text.length-start&&item.text.at(-1-end)===text.at(-1-end))end++
  const added=text.length-start-end
  return {...item,text,textColors:[...item.textColors.slice(0,start),...Array(added).fill(null),
    ...item.textColors.slice(item.text.length-end)]}
}

function TextContent({item}){
  const runs=[]
  for(let index=0;index<item.text.length;){
    const color=item.textColors?.[index]
    let end=index+1
    while(end<item.text.length&&item.textColors?.[end]===color)end++
    runs.push(<span key={index} className={color&&!isCustomColor(color)?'rating-'+color:undefined}
      style={isCustomColor(color)?{color}:undefined}>{item.text.slice(index,end)}</span>)
    index=end
  }
  return runs
}

function TextBox({item,editing,onChange,onKeyDown,inputRef,label}){
  const custom=isCustomColor(item.color)
  const style={
    color:custom?item.color:undefined,
    fontFamily:textFonts.get(item.fontFamily)??textFonts.get('Inter'),
    fontSize:validTextSize(item.fontSize)?item.fontSize:textSize.default,
  }
  return <foreignObject data-object={item.id} data-tone={item.color} className={custom?undefined:'rating-'+item.color}
    style={style} x={item.x} y={item.y} width={item.width} height={item.height}>
    {editing?<div className="whiteboard-text-editing">
      <div className="whiteboard-text-content" aria-hidden="true"><TextContent item={item}/></div>
      <textarea className="whiteboard-text-editor" ref={inputRef} maxLength={4000} value={item.text} spellCheck={false}
      aria-label={label} onChange={event=>onChange(event.target.value)} onKeyDown={onKeyDown}
      onScroll={event=>{
        const backdrop=event.currentTarget.previousElementSibling
        backdrop.scrollTop=event.currentTarget.scrollTop
        backdrop.scrollLeft=event.currentTarget.scrollLeft
      }}/></div>
      :<div className="whiteboard-text-content"><TextContent item={item}/></div>}
  </foreignObject>
}

function TextFormat({item,onChange}){
  const {tr}=useLanguage()
  const [size,setSize]=useState(null)
  return <div className="whiteboard-text-format">
    <label>{tr('Phông chữ')}
      <select value={item.fontFamily??'Inter'} onChange={event=>onChange({fontFamily:event.target.value})}>
        {Array.from(textFonts.keys(),name=><option key={name}>{name}</option>)}
      </select>
    </label>
    <label>{tr('Cỡ chữ (px)')}
      <input type="number" min={textSize.min} max={textSize.max} value={size??item.fontSize??textSize.default}
        onChange={event=>setSize(event.currentTarget.value)}
        onBlur={event=>{
          const value=event.currentTarget.valueAsNumber
          if(validTextSize(value)&&value!==(item.fontSize??textSize.default)){
            const height=Math.max(item.height,Math.ceil(value*1.25)+10)
            onChange({fontSize:value,height})
          }
          setSize(null)
        }}
        onKeyDown={event=>{
          if(event.key==='Enter'){event.preventDefault();event.currentTarget.blur()}
          if(event.key==='Escape')setSize(null)
        }}/>
    </label>
  </div>
}

const BoardItems=memo(function BoardItems({items,editingId,erased}){
  return items.filter(item=>item.id!==editingId).map(item=><g key={item.id}
    transform={item.transform?'matrix('+item.transform.join(' ')+')':undefined}>
    {item.kind==='ink'?<Ink item={item} addedCuts={erased?.get(item.id)}/>
      :item.kind==='table'?<TableGrid item={item}/>
      :item.kind==='text'?<TextBox item={item}/>
      :<image data-object={item.id} href={item.src} x={item.x} y={item.y} width={item.width} height={item.height} preserveAspectRatio="none"/>}
  </g>)
})

function transformSelection(drag,point,proportional){
  const {items,box,handle}=drag
  const dx=point[0]-drag.point[0],dy=point[1]-drag.point[1]
  const single=items.length===1?items[0]:null
  let updated
  if(handle==='rotate'){
    const x=box.x+box.width/2,y=box.y+box.height/2
    const angle=Math.atan2(point[1]-y,point[0]-x)-Math.atan2(drag.point[1]-y,drag.point[0]-x)
    const cos=Math.cos(angle),sin=Math.sin(angle)
    updated=items.map(item=>transformItem(item,[cos,sin,-sin,cos,x-cos*x+sin*y,y-sin*x-cos*y]))
  }else if(handle==='resize'){
    const width=Math.max(.01,box.width),height=Math.max(.01,box.height)
    const factor=1+(dx*width+dy*height)/(width**2+height**2)
    if(single&&!single.transform&&single.kind!=='ink'){
      updated=[proportional?resizeImage(single,factor):resizeBox(single,dx,dy)]
    }else{
      const clamp=value=>Math.max(.05,Math.min(20,value))
      const sx=clamp(proportional?factor:1+dx/width)
      const sy=clamp(proportional?factor:1+dy/height)
      updated=items.map(item=>transformItem(item,[sx,0,0,sy,box.x*(1-sx),box.y*(1-sy)]))
    }
  }else{
    updated=items.map(item=>moveItem(item,dx,dy))
  }
  return new Map(updated.map(item=>[item.id,item]))
}

export default function Whiteboard({persistDraft=true,...props}){
  const {tr}=useLanguage()
  const storage=useToolDraft('whiteboard',persistDraft)
  if(storage===undefined)return <p className="empty" role="status">{tr('Đang tải…')}</p>
  return <WhiteboardEditor {...props} storage={persistDraft?storage:undefined}/>
}

function WhiteboardEditor({embedded=false,active=true,fillWindow=false,storage}){
  const restored=storage?.draft
  const {tr}=useLanguage()
  const [history,dispatch]=useReducer(reduceHistory,restored?.history??{...blankHistory,items:restored?.items??[]})
  const [mode,setMode]=useState(restored?.mode??(restored?.editing?'select':'pen'))
  const [color,setColor]=useState(restored?.color??'expert'),[width,setWidth]=useState(restored?.width??4)
  const [eraserSize,setEraserSize]=useState(restored?.eraserSize??24)
  const [eraserShape,setEraserShape]=useState(restored?.eraserShape??'round')
  const [eraserCursor,setEraserCursor]=useState(null)
  const showShapes=mode==='line'
  const [showPenColors,setShowPenColors]=useState(restored?.showPenColors??false)
  const [preview,setPreview]=useState(null)
  const [selected,setSelected]=useState(()=>restored?.selected instanceof Map
    ?restored.selected:new Map(Array.from(restored?.selected??[],id=>[id,null])))
  const [editing,setEditing]=useState(restored?.editing??null)
  const textInput=useRef(null),artwork=useRef(null),saveMenu=useRef(null)
  const quickMenu=useRef(null)
  const [exporting,setExporting]=useState(false)
  const [error,setError]=useState(''),[filename,setFilename]=useState(restored?.filename??'whiteboard')
  const [draftError,setDraftError]=useState(storage===null?'Không lưu được bản nháp trên trình duyệt này.':'')
  const board=useRef(null),canvas=useRef(null),fileInput=useRef(null),gesture=useRef(null),documentVersion=useRef(0)
  const eraserCache=useRef(null),cursorFrame=useRef({})
  const scene=useRef(null),zoomLabel=useRef(null)
  const drawView=useCallback(next=>{
    scene.current?.setAttribute('transform',viewTransform(next))
    if(canvas.current){
      const step=(28*next.scale)+'px'
      canvas.current.style.backgroundSize=step+' '+step
      canvas.current.style.backgroundPosition=next.x+'px '+next.y+'px'
    }
    if(zoomLabel.current){
      const label=Math.round(next.scale*100)+'%'
      if(zoomLabel.current.textContent!==label)zoomLabel.current.textContent=label
    }
  },[])
  const {view,visible:liveView,setView,zoom,panTo,stopMotion}=useToolViewport(restored?.view??initialView,drawView)
  const {items,past,future}=history
  // The desktop can keep a much deeper live history without serializing it on every edit.
  const savedHistory=useMemo(()=>({...blankHistory,items}),[items])
  useDraftSave(storage,{history:desktop?savedHistory:history,editing,filename,view,mode,color,width,eraserSize,eraserShape,showShapes,showPenColors,selected},setDraftError)
  const selection=useMemo(()=>items.flatMap(item=>{
    if(!selected.has(item.id))return []
    const part=selected.get(item.id)
    return part?.source===item?part.item:item
  }),[items,selected])
  const object=selection.length===1?selection[0]:null

  useEffect(()=>{
    if(editing)textInput.current?.focus({preventScroll:true})
  },[editing?.id])

  useEffect(()=>()=>{
    stopFrame(gesture.current)
    stopFrame(cursorFrame.current)
  },[])

  const completeText=useCallback(()=>{
    if(!editing)return
    const original=items.find(item=>item.id===editing.id)
    if(editing.text.trim()){
      if(editing!==original)dispatch({type:original?'update':'add',item:editing})
      setSelected(new Map([[editing.id,null]]))
    }else if(original){
      dispatch({type:'remove',ids:new Set([editing.id])})
      setSelected(new Map())
    }
    setEditing(null)
  },[editing,items])

  function changeTool(next){
    completeText()
    clearEraserCursor()
    setMode(next)
    if(next!=='select')setSelected(new Map())
  }

  function chooseQuickTool(next){
    changeTool(next)
    canvas.current.focus({preventScroll:true})
  }

  function editTextAtPoint(event){
    if(mode!=='select'||editing)return
    // Pointer capture sends double clicks to the SVG, including over the selection outline.
    const hit=document.elementsFromPoint(event.clientX,event.clientY)
      .find(node=>node.matches('[data-object],[data-rotate],[data-resize]'))
    const item=items.find(item=>item.id===hit?.dataset.object)
    if(item?.kind==='text'){
      setSelected(new Map([[item.id,null]]))
      setEditing(item)
    }
  }

  function insertTable(rows,columns){
    const view=stopMotion()
    const box=canvas.current.getBoundingClientRect()
    const tableWidth=Math.min(44*columns,box.width*.76/view.scale)
    const tableHeight=Math.min(32*rows,box.height*.76/view.scale)
    const item={kind:'table',id:crypto.randomUUID(),color,lineWidth:Math.min(width,4),rows,columns,width:tableWidth,height:tableHeight,
      x:(box.width/2-view.x)/view.scale-tableWidth/2,y:(box.height/2-view.y)/view.scale-tableHeight/2}
    dispatch({type:'add',item})
    changeTool('select')
    setSelected(new Map([[item.id,null]]))
  }

  function worldPoint(event,box=canvas.current.getBoundingClientRect()){
    const view=liveView.current
    return [(event.clientX-box.left-view.x)/view.scale,(event.clientY-box.top-view.y)/view.scale]
  }

  function zoomCenter(factor){
    if(gesture.current)return
    const box=canvas.current.getBoundingClientRect()
    zoom({x:box.width/2,y:box.height/2},factor,minZoom,maxZoom)
  }

  useEffect(()=>{
    const element=canvas.current
    function wheel(event){
      if(active&&event.shiftKey&&!event.ctrlKey&&!event.metaKey){
        event.preventDefault()
        if(!gesture.current&&!editing){
          stopMotion()
          quickMenu.current.cycle(event,mode)
        }
        return
      }
      if(mode==='pen'&&event.ctrlKey){
        event.preventDefault()
        if(event.deltaY)setWidth(size=>Math.max(1,Math.min(24,size-Math.sign(event.deltaY))))
        return
      }
      if(mode==='eraser'&&event.ctrlKey){
        event.preventDefault()
        if(event.deltaY)setEraserSize(size=>Math.max(4,Math.min(160,size-4*Math.sign(event.deltaY))))
        return
      }
      if(event.ctrlKey||event.metaKey||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY))return
      event.preventDefault()
      if(gesture.current)return
      const box=element.getBoundingClientRect()
      zoom({x:event.clientX-box.left,y:event.clientY-box.top},wheelZoomFactor(event,box.height),minZoom,maxZoom)
    }
    element.addEventListener('wheel',wheel,{passive:false})
    return ()=>element.removeEventListener('wheel',wheel)
  },[active,editing,mode,stopMotion,zoom])

  function fitBoard(elements=items){
    if(!elements.length){setView(initialView);return}
    const bounds=boardBounds(elements)
    const box=canvas.current.getBoundingClientRect()
    const scale=Math.max(minZoom,Math.min(1,(box.width-48)/Math.max(1,bounds.width),(box.height-48)/Math.max(1,bounds.height)))
    setView({scale,x:box.width/2-(bounds.x+bounds.width/2)*scale,y:box.height/2-(bounds.y+bounds.height/2)*scale})
  }

  const addImage=useCallback(async file=>{
    setError('')
    const version=documentVersion.current
    try {
      const bitmap=await readBoardImage(file)
      if(version!==documentVersion.current)return
      const view=stopMotion()
      const box=canvas.current.getBoundingClientRect()
      const scale=Math.min(1,box.width*.64/view.scale/bitmap.width,box.height*.64/view.scale/bitmap.height,16000/Math.max(bitmap.width,bitmap.height))
      const width=bitmap.width*scale,height=bitmap.height*scale
      const item={kind:'image',id:crypto.randomUUID(),src:bitmap.src,width,height,
        x:(box.width/2-view.x)/view.scale-width/2,y:(box.height/2-view.y)/view.scale-height/2}
      dispatch({type:'add',item})
      setMode('select')
      setSelected(new Map([[item.id,null]]))
      canvas.current.focus({preventScroll:true})
    }catch(error){setError(error.message)}
  },[stopMotion])

  useEffect(()=>{
    if(!active)return
    function paste(event){
      if(event.defaultPrevented||gesture.current||usesNativeClipboard(event.target))return
      if(embedded&&!board.current?.contains(document.activeElement))return
      const content=event.clipboardData?.getData('text/plain')
      if(content?.startsWith(clipboardPrefix)){
        event.preventDefault()
        let copied
        try{copied=decodeBoard(content.slice(clipboardPrefix.length))}catch(error){setError(error.message);return}
        if(!copied.length)return

        const bounds=boardBounds(copied),anchor=boardBounds(selection)??bounds
        const view=stopMotion()
        const {width,height}=canvas.current.getBoundingClientRect()
        const x=(anchor.x+anchor.width/2)*view.scale+view.x+24
        const y=(anchor.y+anchor.height/2)*view.scale+view.y+24
        const visible=x>0&&x<width&&y>0&&y<height
        const dx=((visible?x:width/2)-view.x)/view.scale-(bounds.x+bounds.width/2)
        const dy=((visible?y:height/2)-view.y)/view.scale-(bounds.y+bounds.height/2)
        const pasted=copied.map(item=>moveItem({...item,id:crypto.randomUUID()},dx,dy))

        completeText()
        dispatch({type:'append',items:pasted})
        setEraserCursor(null)
        setMode('select')
        setSelected(new Map(pasted.map(item=>[item.id,null])))
        setError('')
        canvas.current.focus({preventScroll:true})
        return
      }

      const img=Array.from(event.clipboardData?.files||[]).find(file=>file.type.startsWith('image/'))
      if(img){
        event.preventDefault()
        completeText()
        void addImage(img)
        return
      }
      if(!content)return
      event.preventDefault()
      if(content.length>4000){setError('Văn bản vượt quá 4000 ký tự.');return}
      completeText()
      const view=stopMotion()
      const box=canvas.current.getBoundingClientRect()
      const width=Math.min(400,box.width*.8/view.scale),height=Math.min(220,box.height*.8/view.scale)
      const item={kind:'text',id:crypto.randomUUID(),text:content.replace(/\r\n?/g,'\n'),color,width,height,
        x:(box.width/2-view.x)/view.scale-width/2,y:(box.height/2-view.y)/view.scale-height/2}
      dispatch({type:'add',item})
      setMode('select')
      setSelected(new Map([[item.id,null]]))
      setEraserCursor(null)
      setError('')
      canvas.current.focus({preventScroll:true})
    }
    window.addEventListener('paste',paste)
    return ()=>window.removeEventListener('paste',paste)
  },[active,addImage,color,completeText,embedded,selection,stopMotion])

  async function openFile(event){
    const file=event.target.files[0]
    event.target.value=''
    if(!file)return
    setError('')
    const version=++documentVersion.current
    try {
      if(file.size>boardFileLimit)throw new Error('Tệp Whiteboard vượt quá 40 MiB.')
      const content=await file.text()
      if(version!==documentVersion.current)return
      const items=decodeBoard(content)
      dispatch({type:'open',items})
      setSelected(new Map())
      setEditing(null)
      setFilename(file.name.replace(/\.(mambo-board|json)$/i,''))
      fitBoard(items)
    }catch(error){if(version===documentVersion.current)setError(error.message)}
  }

  function documentItems(){
    let content=items
    if(editing){
      if(!editing.text.trim())content=items.filter(item=>item.id!==editing.id)
      else if(items.some(item=>item.id===editing.id))content=items.map(item=>item.id===editing.id?editing:item)
      else content=[...items,editing]
    }
    return content
  }

  function downloadFile(file,extension){
    const url=URL.createObjectURL(file)
    const link=document.createElement('a')
    link.href=url
    link.download=(filename||'whiteboard')+extension
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }

  function saveFile(){
    const file=new Blob([encodeBoard(documentItems())],{type:'application/json'})
    if(file.size>boardFileLimit){setError('Tệp Whiteboard vượt quá 40 MiB.');return}
    setError('')
    downloadFile(file,'.mambo-board')
  }

  async function savePNG(){
    if(exporting||gesture.current)return
    setExporting(true)
    setError('')
    try{
      const layer=artwork.current
      const content=documentItems()
      const file=await exportWhiteboardPNG(layer,content)
      downloadFile(file,'.png')
    }catch(error){
      setError(error.message==='Whiteboard chưa có nội dung để xuất.'?error.message:'Không thể xuất ảnh Whiteboard.')
    }finally{setExporting(false)}
  }

  function eraseAt(drag,{point:to,size,shape,wholeStroke}){
    const from=drag.last??to
    drag.last=to
    const cut={from,to,size,shape}
    const {left,right,top,bottom}=eraserBounds(cut)
    let changed=false
    for(const candidate of drag.inks){
      const {item,bounds,added,removed}=candidate
      if(removed)continue
      const area={left:Math.max(left,bounds.x),top:Math.max(top,bounds.y),
        right:Math.min(right,bounds.x+bounds.width),bottom:Math.min(bottom,bounds.y+bounds.height)}
      if(area.right<=area.left||area.bottom<=area.top||!drag.cache.hit(item,added,cut,drag.scale,area))continue
      if(wholeStroke||eraserCovers(bounds,cut))candidate.removed=true
      else{
        const local=localEraserCut(cut,item.transform)
        if(!local)continue
        drag.cache.addCut(item,added,local)
      }
      drag.changed.add(candidate)
      changed=true
    }
    return changed
  }

  function showErasePreview(drag){
    const erased=new Map()
    for(const candidate of drag.changed){
      if(candidate.removed)erased.set(candidate.item.id,null)
      else{
        if(candidate.preview?.length!==candidate.added.length)candidate.preview=candidate.added.slice()
        erased.set(candidate.item.id,candidate.preview)
      }
    }
    setPreview({erased})
  }

  function eraseSample(event,box,wholeStroke=event.shiftKey){
    return {point:worldPoint(event,box),size:eraserSize/liveView.current.scale,shape:eraserShape,wholeStroke}
  }

  function flushErase(drag){
    let changed=false
    for(const sample of drag.samples)if(eraseAt(drag,sample))changed=true
    drag.samples=[]
    return changed
  }

  function trackEraser(event){
    if(mode!=='eraser')return
    const cursor=cursorFrame.current
    const box=canvas.current.getBoundingClientRect()
    const x=event.clientX-box.left,y=event.clientY-box.top
    cursor.point=x>=0&&x<box.width&&y>=0&&y<box.height?{x,y}:null
    paintFrame(cursor,()=>setEraserCursor(cursor.point))
  }

  function clearEraserCursor(){
    const cursor=cursorFrame.current
    stopFrame(cursor)
    cursor.frame=null
    setEraserCursor(null)
  }

  function start(event){
    if(event.target.closest('textarea')||gesture.current||(event.button!==0&&event.button!==1))return
    if(editing){completeText();return}
    const target=event.currentTarget
    const pointerId=event.pointerId
    const view=stopMotion()
    const point=worldPoint(event)
    target.focus({preventScroll:true})
    if(event.button===1||mode==='pan'){
      event.preventDefault()
      gesture.current={kind:'pan',pointerId,view,x:event.clientX,y:event.clientY}
    }else if(mode==='pen'||mode==='line'){
      const item={kind:'ink',id:crypto.randomUUID(),color,width,points:[point]}
      gesture.current={kind:'ink',pointerId,item,points:[point],straight:mode==='line'}
      setPreview({item})
    }else if(mode==='eraser'){
      trackEraser(event)
      if(!eraserCache.current){
        const context=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
        if(!context)return
        eraserCache.current=new EraserCache(context)
      }
      const inks=items.filter(item=>item.kind==='ink').map(item=>({item,bounds:boardBounds([item]),added:[]}))
      const drag={kind:'erase',pointerId,inks,cache:eraserCache.current,scale:view.scale,samples:[],changed:new Set()}
      gesture.current=drag
      if(eraseAt(drag,eraseSample(event)))showErasePreview(drag)
    }else if(mode==='text'){
      event.preventDefault()
      const box=target.getBoundingClientRect()
      const width=Math.min(220,box.width*.9/view.scale),height=Math.min(90,box.height*.9/view.scale)
      const x=Math.min(point[0],(box.width-view.x)/view.scale-width),y=Math.min(point[1],(box.height-view.y)/view.scale-height)
      setSelected(new Map())
      setEditing({kind:'text',id:crypto.randomUUID(),text:'',color,x,y,width,height})
      setMode('select')
      return
    }else{
      const handle=event.target.hasAttribute('data-rotate')?'rotate':event.target.hasAttribute('data-resize')?'resize':null
      const moveBox=event.target.hasAttribute('data-selection-move')
      let id=event.target.closest('[data-object]')?.dataset.object
      if((moveBox&&selection.some(item=>selected.get(item.id)?.item===item))||insideErasedArea(items.find(item=>item.id===id),point)){
        id=document.elementsFromPoint(event.clientX,event.clientY)
          .map(element=>element.closest('[data-object]')?.dataset.object)
          .find(candidate=>candidate&&candidate!==id&&!insideErasedArea(items.find(item=>item.id===candidate),point))
      }
      const item=items.find(item=>item.id===id)
      const currentPart=selected.get(id)
      const otherPart=currentPart&&currentPart.source===item&&insideErasedArea(currentPart.item,point)
      const keep=handle||!otherPart&&(moveBox||selected.has(id))
      const part=!keep&&item?selectAtPoint(item,point):null
      const chosen=keep?selection:part?[part.item]:[]
      const chosenParts=keep?selected:new Map(part?[[id,part.source?part:null]]:[])
      if(chosen.length){
        const remainders=new Map()
        for(const item of chosen){
          const part=chosenParts.get(item.id)
          if(part?.item===item&&part.remainder)remainders.set(item.id,part.remainder)
        }
        setSelected(chosenParts)
        gesture.current={kind:'selection',pointerId,items:chosen,remainders,point,handle,box:boardBounds(chosen)}
      }else{
        setSelected(new Map())
        gesture.current={kind:'marquee',pointerId,point}
      }
    }
    target.setPointerCapture(pointerId)
  }

  function movePan(drag,event){
    panTo(drag.view.x+event.clientX-drag.x,drag.view.y+event.clientY-drag.y)
  }

  function move(event){
    trackEraser(event)
    const drag=gesture.current
    if(!drag||drag.pointerId!==event.pointerId)return
    if(drag.kind==='pan'){
      movePan(drag,event)
    }else if(drag.kind==='ink'){
      const coalesced=event.nativeEvent.getCoalescedEvents?.()??[]
      const box=canvas.current.getBoundingClientRect()
      for(const sample of coalesced.length?coalesced:[event]){
        drag.lastPoint=worldPoint(sample,box)
        if(!drag.straight)drag.points.push(drag.lastPoint)
      }
      drag.shift=event.shiftKey
      paintFrame(drag,()=>{
        const points=drag.straight||drag.shift?[drag.points[0],drag.lastPoint]:drag.points.slice()
        setPreview({item:{...drag.item,points}})
      })
    }else if(drag.kind==='erase'){
      const samples=event.nativeEvent.getCoalescedEvents?.()??[]
      const box=canvas.current.getBoundingClientRect()
      for(const sample of samples.length?samples:[event]){
        drag.samples.push(eraseSample(sample,box,event.shiftKey))
      }
      paintFrame(drag,()=>{if(flushErase(drag))showErasePreview(drag)})
    }else{
      drag.lastPoint=worldPoint(event)
      drag.shift=event.shiftKey
      paintFrame(drag,()=>{
        if(drag.kind==='marquee')setPreview({marquee:selectionBox(drag.point,drag.lastPoint)})
        else{
          const updates=transformSelection(drag,drag.lastPoint,drag.shift)
          setPreview({updates,remainders:drag.remainders})
        }
      })
    }
  }

  function finish(event,commit){
    const drag=gesture.current
    if(!drag||drag.pointerId!==event.pointerId)return
    gesture.current=null
    stopFrame(drag)
    if(drag.kind==='pan'){
      if(commit)movePan(drag,event)
      else stopMotion()
      return
    }
    if(drag.kind==='erase'){
      if(commit){
        flushErase(drag)
        const sample=eraseSample(event)
        if(sample.point.some((value,index)=>value!==drag.last[index]))eraseAt(drag,sample)
        if(drag.changed.size){
          const replacements=new Map()
          for(const {item,added,removed} of drag.changed){
            if(removed)drag.cache.discard(item)
            replacements.set(item.id,removed?[]:drag.cache.finish(item,added))
          }
          dispatch({type:'replace',items:replacements})
        }
      }else{
        for(const {item} of drag.changed)drag.cache.discard(item)
      }
    }
    setPreview(null)
    if(!commit)return
    if(drag.kind==='ink'){
      const end=worldPoint(event)
      const points=drag.straight||event.shiftKey?[drag.points[0],end]:drag.points
      if(points.at(-1).some((value,index)=>value!==end[index]))points.push(end)
      dispatch({type:'add',item:{...drag.item,points}})
    }
    if(drag.kind==='selection'&&drag.lastPoint){
      const updates=transformSelection(drag,worldPoint(event),event.shiftKey)
      const replacements=new Map(Array.from(updates,([id,item])=>[id,drag.remainders.has(id)?[drag.remainders.get(id),item]:[item]]))
      dispatch({type:'replace',items:replacements})
      setSelected(new Map(Array.from(updates.keys(),id=>[id,null])))
    }
    if(drag.kind==='marquee'){
      const area=selectionBox(drag.point,worldPoint(event))
      if(area.width*liveView.current.scale<3&&area.height*liveView.current.scale<3)return
      const enclosed=new Map()
      for(const item of items){
        const part=selectInArea(item,area)
        if(part)enclosed.set(item.id,part.source?part:null)
      }
      setSelected(enclosed)
    }
  }

  function flipSelection(axis){
    if(!selection.length||editing||gesture.current)return
    const updates=flipItems(selection,axis)
    const replacements=new Map(updates.map(item=>{
      const part=selected.get(item.id)
      return [item.id,part?.remainder?[part.remainder,item]:[item]]
    }))
    dispatch({type:'replace',items:replacements})
    setSelected(new Map(updates.map(item=>[item.id,null])))
  }

  function deleteObject(){
    if(!selection.length)return
    const replacements=new Map(selection.map(item=>{
      const part=selected.get(item.id)
      return [item.id,part?.item===item&&part.remainder?[part.remainder]:[]]
    }))
    dispatch({type:'replace',items:replacements})
    setSelected(new Map())
  }

  function copySelection(event,cut){
    if(!active||event.defaultPrevented||usesNativeClipboard(event.target)||gesture.current||!selection.length||!event.clipboardData)return
    try{
      event.clipboardData.setData('text/plain',clipboardPrefix+encodeBoard(selection))
    }catch{
      setError('Không thể sao chép đối tượng vào clipboard.')
      return
    }
    event.preventDefault()
    setError('')
    if(cut){
      deleteObject()
      canvas.current.focus({preventScroll:true})
    }
  }

  function previewShiftResize(event){
    const drag=gesture.current
    if(event.key!=='Shift'||drag?.handle!=='resize'||!drag.lastPoint)return
    drag.shift=event.shiftKey
    const updates=transformSelection(drag,drag.lastPoint,drag.shift)
    setPreview({updates,remainders:drag.remainders})
  }

  function replayHistory(type){
    const restored=type==='undo'?past.at(-1):future[0]
    if(!restored)return
    if(selection.some(item=>item.kind==='ink'&&item.clipLayers!==restored.find(next=>next.id===item.id)?.clipLayers)){
      setSelected(new Map())
    }
    dispatch({type})
  }

  function keyboard(event){
    if(!active||usesNativeClipboard(event.target))return
    if(event.shiftKey&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
      const index=['Digit1','Digit2','Digit3','Digit4'].indexOf(event.code)
      if(index>=0){
        event.preventDefault()
        quickMenu.current.cancel()
        chooseQuickTool(quickTools[index][0])
        return
      }
    }
    const key=event.key.toLowerCase()
    if(event.ctrlKey||event.metaKey){
      if(key==='a'&&!event.altKey&&!event.shiftKey&&!gesture.current&&!editing){
        event.preventDefault()
        changeTool('select')
        setSelected(new Map(items.map(item=>[item.id,null])))
        canvas.current.focus({preventScroll:true})
      }else if(key==='z'||key==='y'){
        event.preventDefault()
        replayHistory(key==='y'||event.shiftKey?'redo':'undo')
      }else if(key==='s'){
        event.preventDefault()
        saveFile()
      }
    }else if(key==='delete'||key==='backspace'){
      if(selection.length){event.preventDefault();deleteObject()}
    }else if(key==='escape')setSelected(new Map())
  }

  const erased=preview?.erased,transformed=preview?.updates,remainders=preview?.remainders
  const displayed=useMemo(()=>erased||transformed
    ?items.flatMap(item=>{
      if(erased?.get(item.id)===null)return []
      const update=transformed?.get(item.id)
      if(!update)return item
      return remainders?.has(item.id)?[remainders.get(item.id),update]:update
    })
    :items,[items,erased,transformed,remainders])
  const selectionBounds=mode==='select'&&!editing?boardBounds(preview?.updates?[...preview.updates.values()]:selection):null
  const textBox=editing??(object?.kind==='text'&&mode==='select'?object:null)

  function changeTextFormat(format){
    if(editing)setEditing({...editing,...format})
    else dispatch({type:'update',item:{...textBox,...format}})
  }

  function changeColor(next){
    setColor(next)
    if(editing){
      const input=textInput.current
      const start=input.selectionStart,end=input.selectionEnd
      if(start!==end){
        const textColors=editing.textColors?.slice()??Array(editing.text.length).fill(null)
        textColors.fill(next,start,end)
        setEditing({...editing,textColors})
        requestAnimationFrame(()=>{input.focus({preventScroll:true});input.setSelectionRange(start,end)})
      }else setEditing({...editing,color:next,textColors:undefined})
    }
    else if(mode==='select'){
      const replacements=new Map()
      for(const item of selection){
        if(item.kind==='image')continue
        const updated={...item,color:next,textColors:undefined}
        const part=selected.get(item.id)
        replacements.set(item.id,part?.item===item&&part.remainder?[part.remainder,updated]:[updated])
      }
      if(replacements.size){
        dispatch({type:'replace',items:replacements})
        setSelected(new Map(selection.map(item=>[item.id,null])))
      }
    }
    else if(!['text','line'].includes(mode))changeTool('pen')
  }

  return <>
    <WhiteboardQuickTools ref={quickMenu} tools={quickTools} active={active} onChoose={chooseQuickTool}/>
    {!embedded&&!fillWindow&&<><Link to="tools" className="textlink">‹ {tr('Tiện ích')}</Link>
    <PageTitle title="Whiteboard"/></>}
    <section ref={board} className={'panel whiteboard'+(desktop?' whiteboard-clean':'')} onKeyDown={event=>{keyboard(event);previewShiftResize(event)}} onKeyUp={previewShiftResize}
      onCopy={event=>copySelection(event,false)} onCut={event=>copySelection(event,true)}>
      <div className="whiteboard-toolbar">
        <div className="whiteboard-actions whiteboard-tools" role="group" aria-label={tr('Công cụ bảng trắng')}>
          {tools.map(([id,label,icon])=><ToolButton key={id} icon={icon} label={tr(label)} aria-pressed={mode===id}
            onClick={()=>changeTool(id)}>{tr(label)}</ToolButton>)}
          <ToolButton icon="shapes" label={tr('Hình')} aria-expanded={showShapes} aria-controls="whiteboard-shapes"
            onClick={()=>changeTool(showShapes?'pen':'line')}>{tr('Hình')}</ToolButton>
          {embedded&&<ToolButton icon="palette" label={tr('Màu bút')} aria-expanded={showPenColors} aria-controls="whiteboard-pen-settings"
            onClick={()=>setShowPenColors(value=>!value)}/>}
        </div>
        <div className="whiteboard-actions whiteboard-file-actions">
          <ToolButton icon="undo" label={tr('Hoàn tác')} disabled={!past.length} onClick={()=>replayHistory('undo')}/>
          <ToolButton icon="redo" label={tr('Làm lại')} disabled={!future.length} onClick={()=>replayHistory('redo')}/>
          <ToolButton icon="folder" label={tr('Mở tệp')} onClick={()=>fileInput.current.click()}>{tr('Mở tệp')}</ToolButton>
          <div className="whiteboard-save">
            <details ref={saveMenu} onBlur={event=>{
              if(!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false
            }} onKeyDown={event=>{
              if(event.key!=='Escape'||!event.currentTarget.open)return
              event.stopPropagation()
              event.currentTarget.querySelector('summary').focus()
              event.currentTarget.open=false
            }}>
              <summary className="whiteboard-button" data-primary title={tr('Định dạng tải xuống')}
                aria-label={tr('Định dạng tải xuống')}><Icon name="download" size={16}/><span aria-hidden="true">▾</span></summary>
              <div className="whiteboard-save-options">
                <button type="button" className="whiteboard-button" onClick={()=>{saveMenu.current.querySelector('summary').focus();saveMenu.current.open=false;saveFile()}}>{tr('Lưu tệp')}</button>
                <button type="button" className="whiteboard-button" disabled={exporting} onClick={()=>{
                  saveMenu.current.querySelector('summary').focus()
                  saveMenu.current.open=false
                  void savePNG()
                }}>{tr('Xuất PNG nền trong suốt')}</button>
              </div>
            </details>
          </div>
          <input ref={fileInput} type="file" accept=".mambo-board,.json,application/json" hidden onChange={openFile}/>
        </div>
      </div>
      <div className="whiteboard-shapes" id="whiteboard-shapes" hidden={mode==='eraser'||!showShapes}>
        <ToolButton icon="line" label={tr('Đường thẳng')} aria-pressed={mode==='line'} onClick={()=>changeTool('line')}>{tr('Đường thẳng')}</ToolButton>
        <TableForm action="Chèn bảng" onSubmit={insertTable}/>
      </div>
      <div id="whiteboard-pen-settings" hidden={['eraser','text','pan'].includes(mode)||(embedded&&!showPenColors)}>
        <PenPalette color={editing?.color??(object?.color??color)} setColor={changeColor} width={width} showWidth={mode!=='select'}
          setWidth={next=>{setWidth(next);if(mode!=='line')changeTool('pen')}}/>
      </div>
      {mode==='eraser'&&<div className="whiteboard-palette whiteboard-eraser-settings">
        <label>{tr('Đầu tẩy')}
          <select value={eraserShape} onChange={event=>setEraserShape(event.target.value)}>
            <option value="round">{tr('Tẩy tròn')}</option>
            <option value="square">{tr('Tẩy vuông')}</option>
          </select>
        </label>
        <label className="whiteboard-width" title={tr('Ctrl + lăn chuột để chỉnh kích thước tẩy')}>{tr('Kích thước tẩy')}
          <input type="range" min="4" max="160" value={eraserSize} onChange={event=>setEraserSize(Number(event.target.value))}/>
          <span>{eraserSize} px</span>
        </label>
        <small>{tr('Giữ Shift để xóa cả nét')}</small>
      </div>}
      <Alert>{tr(error||draftError)}</Alert>
      <div className="whiteboard-stage">
        <svg ref={canvas} className={'whiteboard-canvas whiteboard-'+mode} role="group" tabIndex={0} aria-label={tr('Bảng vẽ')}
          aria-keyshortcuts="Control+A Meta+A Control+C Meta+C Control+X Meta+X Control+V Meta+V"
          data-eraser-cursor={mode==='eraser'&&eraserCursor?'':undefined}
          onPointerEnter={trackEraser} onPointerDown={start} onPointerMove={move} onPointerUp={event=>finish(event,true)}
          onPointerLeave={clearEraserCursor} onDoubleClick={editTextAtPoint}
          onPointerCancel={event=>finish(event,false)} onLostPointerCapture={event=>finish(event,false)}>
          <g ref={scene}>
            <g ref={artwork}>
              <BoardItems items={displayed} editingId={editing?.id} erased={erased}/>
              {editing&&<g transform={editing.transform?'matrix('+editing.transform.join(' ')+')':undefined}>
                <TextBox item={editing} editing inputRef={textInput} label={tr('Nội dung ô chữ')}
                  onChange={text=>setEditing(updateText(editing,text))} onKeyDown={event=>{
                    if(event.key==='Tab'&&!event.shiftKey&&!event.ctrlKey&&!event.altKey&&!event.metaKey){
                      event.preventDefault()
                      const input=event.currentTarget
                      const start=input.selectionStart,end=input.selectionEnd
                      if(input.value.length-(end-start)+4>input.maxLength)return
                      input.setRangeText('    ',start,end,'end')
                      setEditing(updateText(editing,input.value))
                    }
                    if(event.key==='Escape'){event.preventDefault();setEditing(null);canvas.current.focus()}
                    if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();completeText();canvas.current.focus()}
                  }}/>
              </g>}
            </g>
            {preview?.item?.kind==='ink'&&<LiveInk item={preview.item}/>}
            {selectionBounds&&<g className="whiteboard-object-selection">
              <rect {...selectionBounds} data-selection-move=""/>
              <line x1={selectionBounds.x+selectionBounds.width/2} x2={selectionBounds.x+selectionBounds.width/2}
                y1={selectionBounds.y} y2={selectionBounds.y-22/view.scale}/>
              <circle data-rotate="" cx={selectionBounds.x+selectionBounds.width/2} cy={selectionBounds.y-22/view.scale} r={7/view.scale}/>
              <circle data-resize="" cx={selectionBounds.x+selectionBounds.width} cy={selectionBounds.y+selectionBounds.height} r={8/view.scale}/>
            </g>}
            {preview?.marquee&&<rect className="whiteboard-marquee" {...preview.marquee}/>}
          </g>
          {mode==='eraser'&&eraserCursor&&<rect className="whiteboard-eraser-cursor" aria-hidden="true"
            x={eraserCursor.x-eraserSize/2} y={eraserCursor.y-eraserSize/2} width={eraserSize} height={eraserSize}
            rx={eraserShape==='round'?eraserSize/2:0}/>}
        </svg>
        {!items.length&&!preview&&!editing&&<span className="whiteboard-empty">{tr('Vẽ hoặc dán ảnh để bắt đầu.')}</span>}
      </div>
      <div className="whiteboard-footer">
        <div className="whiteboard-context">
        {selection.length>0&&mode==='select'&&!editing&&<div className="whiteboard-actions" role="group" aria-label={tr('Lật vùng chọn')}>
          <ToolButton icon="flipHorizontal" label={tr('Lật ngang')} onClick={()=>flipSelection('horizontal')}>{tr('Lật ngang')}</ToolButton>
          <ToolButton icon="flipVertical" label={tr('Lật dọc')} onClick={()=>flipSelection('vertical')}>{tr('Lật dọc')}</ToolButton>
        </div>}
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
        {textBox&&<div className="whiteboard-actions">
          <TextFormat key={textBox.id} item={textBox} onChange={changeTextFormat}/>
          {editing?<ToolButton icon="check" label={tr('Lưu chữ')} onClick={completeText}>{tr('Lưu chữ')}</ToolButton>
            :<><ToolButton icon="text" label={tr('Sửa ô chữ')} onClick={()=>setEditing(object)}>{tr('Sửa ô chữ')}</ToolButton>
              <ToolButton icon="trash" label={tr('Xóa ô chữ')} onClick={deleteObject}/></>}
        </div>}
        {selection.length>1&&<div className="whiteboard-actions">
          <span>{selection.length} {tr('đối tượng đã chọn')}</span>
          <ToolButton icon="trash" label={tr('Xóa vùng chọn')} onClick={deleteObject}/>
        </div>}
        </div>
        <div className="whiteboard-actions whiteboard-zoom" role="group" aria-label={tr('Khung nhìn')}>
          <ToolButton icon="minus" label={tr('Thu nhỏ')} onClick={()=>zoomCenter(.8)}/>
          <span ref={zoomLabel}/>
          <ToolButton icon="plus" label={tr('Phóng to')} onClick={()=>zoomCenter(1.25)}/>
          <ToolButton icon="fit" label={tr('Vừa khung')} onClick={()=>fitBoard()}/>
        </div>
      </div>
    </section>
  </>
}
