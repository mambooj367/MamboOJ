import React,{lazy,Suspense,useRef,useState} from 'react'
import {useLanguage} from './language'
import {Alert,Empty,Icon,PageTitle} from './ui'
import {useDraftSave,useToolDraft} from './toolDraft'
import './problemWorkspace.css'

const Whiteboard=lazy(()=>import('./Whiteboard'))
const GraphEditor=lazy(()=>import('./GraphEditor'))
const tools=[
  ['whiteboard','Whiteboard','pen',Whiteboard],
  ['graph','Graph Editor','graph',GraphEditor],
]

function ResizeHandle({orientation,value,min,max,onResize,label}){
  const drag=useRef(null)
  const vertical=orientation==='vertical'
  const coordinate=event=>vertical?event.clientX:event.clientY
  const clamp=next=>Math.max(min,Math.min(max,next))

  return <div className="problem-resize-handle" role="separator" tabIndex={0}
    aria-label={label} aria-orientation={orientation} aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(value)}
    onPointerDown={event=>{
      if(event.button!==0||drag.current)return
      const handle=event.currentTarget
      const size=vertical?handle.parentElement.clientWidth-handle.offsetWidth:handle.parentElement.clientHeight-handle.offsetHeight
      if(!size)return
      drag.current={id:event.pointerId,start:coordinate(event),size,value}
      handle.focus({preventScroll:true})
      handle.setPointerCapture(event.pointerId)
    }}
    onPointerMove={event=>{
      const initial=drag.current
      if(initial?.id!==event.pointerId)return
      onResize(clamp(initial.value+(coordinate(event)-initial.start)/initial.size*100))
    }}
    onLostPointerCapture={()=>{drag.current=null}}
    onKeyDown={event=>{
      const increase=vertical?'ArrowRight':'ArrowDown'
      const decrease=vertical?'ArrowLeft':'ArrowUp'
      const next=event.key===increase?value+3:event.key===decrease?value-3:event.key==='Home'?min:event.key==='End'?max:null
      if(next==null)return
      event.preventDefault()
      onResize(clamp(next))
    }}>
    <span aria-hidden="true"/>
  </div>
}

export default function ProblemWorkspace({standalone=false,...props}){
  const {tr}=useLanguage()
  if(import.meta.env.MODE!=='desktop')return <div className="problem-workspace">{props.back}<PageTitle title={props.title} subtitle={props.subtitle} action={props.action}/>{props.children}</div>
  return <DesktopWorkspace standalone={standalone} {...props}/>
}

function DesktopWorkspace({standalone,...props}){
  const {tr}=useLanguage()
  const storage=useToolDraft('workspace',standalone)
  if(storage===undefined)return <Empty>{tr('Đang tải…')}</Empty>
  return <WorkspaceView {...props} standalone={standalone} storage={standalone?storage:undefined}/>
}

function WorkspaceView({title,subtitle,back,action,children,standalone,storage}){
  const {tr}=useLanguage()
  const restored=storage?.draft
  const [openTools,setOpenTools]=useState(()=>restored?.openTools??(standalone?{whiteboard:true,graph:true}:{}))
  const [columns,setColumns]=useState(restored?.columns??standalone)
  const [left,setLeft]=useState(restored?.left??52),[top,setTop]=useState(restored?.top??50),[enlarged,setEnlarged]=useState(restored?.enlarged??null)
  const [problemWidth,setProblemWidth]=useState(restored?.problemWidth??34),[toolWidth,setToolWidth]=useState(restored?.toolWidth??50)
  const [draftError,setDraftError]=useState(storage===null?'Không lưu được bản nháp trên trình duyệt này.':'')
  useDraftSave(storage,{openTools,columns,left,top,enlarged,problemWidth,toolWidth},setDraftError)
  const shown=tools.filter(([id])=>openTools[id]).length
  const focused=shown===2&&openTools[enlarged]?enlarged:null
  const splitColumns=columns&&shown===2&&!focused
  const leftWidth=splitColumns?problemWidth:left
  const picker=useRef(null)

  function toggle(id){
    setEnlarged(null)
    setOpenTools(current=>({...current,[id]:!current[id]}))
  }

  function closePicker(){
    picker.current.open=false
  }

  const toolPicker=<details className="problem-tool-picker" ref={picker}
    onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))closePicker()}}
    onKeyDown={event=>{
      if(event.key!=='Escape')return
      picker.current.querySelector('summary').focus()
      closePicker()
    }}>
    <summary className="button secondary"><Icon name="layers" size={18}/>{tr('Tiện ích')}</summary>
    <div className="panel problem-tool-options">
      {tools.map(([id,label,icon])=><button key={id} type="button" aria-pressed={Boolean(openTools[id])} onClick={()=>toggle(id)}>
        <Icon name={icon} size={17}/><span>{label}</span>{openTools[id]&&<Icon name="check" size={15}/>}
      </button>)}
      {shown<2&&<button type="button" onClick={()=>{
        setOpenTools({whiteboard:true,graph:true})
        picker.current.querySelector('summary').focus()
        closePicker()
      }}>{tr('Mở cả hai')}</button>}
      <div className="problem-tool-layout" role="group" aria-label={tr('Bố cục tiện ích')}>
        <button type="button" aria-pressed={columns} onClick={()=>{setColumns(true);setEnlarged(null)}}>
          <Icon name="columns" size={16}/>{tr('Chia dọc')}
        </button>
        <button type="button" aria-pressed={!columns} onClick={()=>{setColumns(false);setEnlarged(null)}}>
          <Icon name="restore" size={16}/>{tr('Xếp trên dưới')}
        </button>
      </div>
    </div>
  </details>

  return <div className="problem-workspace">
    {draftError&&<Alert>{tr(draftError)}</Alert>}
    <div className={'problem-workspace-layout'+(shown?' has-tools':'')+(standalone?' is-standalone':'')}
      style={{'--problem-left':leftWidth+'fr','--problem-right':(100-leftWidth)+'fr'}}>
      <div className="problem-workspace-heading">
        {back}
        <PageTitle title={title} subtitle={subtitle} action={standalone?toolPicker:action}/>
      </div>
      {!standalone&&<div className="problem-workspace-content">{children}</div>}
      {!standalone&&shown>0&&<ResizeHandle orientation="vertical" value={leftWidth} min={splitColumns?28:33} max={splitColumns?48:66}
        onResize={splitColumns?setProblemWidth:setLeft}
        label={tr('Đổi chiều rộng vùng tiện ích')}/>}
      <aside className={'problem-tools-area'+(shown===2&&!focused?' has-both':'')+(splitColumns?' tools-columns':'')} hidden={!shown} aria-label={tr('Tiện ích')}
        style={{'--tool-upper':top+'fr','--tool-lower':(100-top)+'fr','--tool-left':toolWidth+'fr','--tool-right':(100-toolWidth)+'fr'}}>
        {tools.map(([id,label,,Tool],index)=>openTools[id]!=null&&<React.Fragment key={id}>
          {index===1&&shown===2&&!focused&&<ResizeHandle orientation="horizontal" value={top} min={26} max={74} onResize={setTop}
            label={tr('Đổi chiều cao vùng tiện ích')}/>}
          {index===1&&splitColumns&&<ResizeHandle orientation="vertical" value={toolWidth} min={34} max={66} onResize={setToolWidth}
            label={tr('Đổi chiều rộng giữa hai công cụ')}/>}
          <section className="panel problem-tool" hidden={!openTools[id]||Boolean(focused&&focused!==id)} aria-label={label}>
            <header className="problem-tool-header">
              <h2>{label}</h2>
              <div className="problem-tool-actions">
                {shown===2&&<button className="icon-btn" type="button" aria-pressed={focused===id}
                  aria-label={tr(focused?'Khôi phục hai khung':'Mở rộng khung')+' '+label}
                  title={tr(focused?'Khôi phục hai khung':'Mở rộng khung')} onClick={()=>setEnlarged(focused?null:id)}>
                  <Icon name={focused?'restore':'fit'} size={16}/>
                </button>}
                <button className="icon-btn" type="button" aria-label={tr('Đóng')+' '+label} title={tr('Đóng')+' '+label} onClick={()=>{
                  toggle(id)
                  picker.current.querySelector('summary').focus({preventScroll:true})
                }}><Icon name="close" size={16}/></button>
              </div>
            </header>
            <div className="problem-tool-content">
              <Suspense fallback={<Empty>{tr('Đang tải…')}</Empty>}><Tool embedded persistDraft={standalone} active={openTools[id]&&(!focused||focused===id)}/></Suspense>
            </div>
          </section>
        </React.Fragment>)}
      </aside>
    </div>
  </div>
}
