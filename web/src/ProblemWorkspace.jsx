import React,{lazy,Suspense,useRef,useState} from 'react'
import {useLanguage} from './language'
import {Alert,Empty,PageTitle} from './ui'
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

function WorkspaceView({standalone,storage}){
  const {tr}=useLanguage()
  const restored=storage?.draft
  const [toolWidth,setToolWidth]=useState(restored?.toolWidth??50)
  const [draftError,setDraftError]=useState(storage===null?'Không lưu được bản nháp trên trình duyệt này.':'')
  useDraftSave(storage,{...restored,openTools:{whiteboard:true,graph:true},columns:true,enlarged:null,toolWidth},setDraftError)
  return <div className="problem-workspace">
    {draftError&&<Alert>{tr(draftError)}</Alert>}
    <div className="problem-workspace-layout is-standalone has-tools">
      <aside className="problem-tools-area has-both tools-columns" aria-label={tr('Tiện ích')}
        style={{'--tool-left':toolWidth+'fr','--tool-right':(100-toolWidth)+'fr'}}>
        {tools.map(([id,label,,Tool],index)=><React.Fragment key={id}>
          {index===1&&<ResizeHandle orientation="vertical" value={toolWidth} min={34} max={66} onResize={setToolWidth}
            label={tr('Đổi chiều rộng giữa hai công cụ')}/>}
          <section className="panel problem-tool" aria-label={label}>
            <div className="problem-tool-content"><Suspense fallback={<Empty>{tr('Đang tải…')}</Empty>}>
              <Tool embedded persistDraft={standalone} active/>
            </Suspense></div>
          </section>
        </React.Fragment>)}
      </aside>
    </div>
  </div>
}
