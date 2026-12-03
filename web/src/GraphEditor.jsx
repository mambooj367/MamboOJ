import React,{useRef,useState} from 'react'
import {useLanguage} from './language'
import {Alert,Icon,Link,PageTitle} from './ui'
import {exampleGraph,graphLimits,graphText,parseGraph,treeRoot} from './graphModel'
import {GraphCanvas} from './GraphCanvas'
import {toolColors} from './toolColors'
import {useDraftSave,useToolDraft} from './toolDraft'
import './graphEditor.css'

const modes=[
  ['move','Di chuyển','move'],
  ['vertex','Thêm đỉnh','plus'],
  ['edge','Nối cạnh','connect'],
  ['delete','Xóa','trash'],
]

const graphPalette=[[null,'Mặc định'],...toolColors]

function ColorPalette({label,color,onColor}){
  const {tr}=useLanguage()
  const custom=color?.startsWith('#')?color:null
  return <div className="graph-palette" role="group" aria-labelledby="graph-palette-label">
    <span className="graph-palette-label" id="graph-palette-label" title={label}>{label}</span>
    <div className="graph-swatches">
      {graphPalette.map(([tone,name])=>{
        const selected=(color??null)===tone
        return <button key={name} type="button" className={'graph-swatch'+(tone?' rating-'+tone:'')}
          data-tone={tone??undefined} aria-pressed={selected} aria-label={tr(name)} title={tr(name)} onClick={()=>onColor(tone)}>
          <span className="graph-swatch-chip">{selected&&<Icon name="check" size={13}/>}</span>
        </button>
      })}
    </div>
    <label className={'graph-custom-color'+(custom?' active':'')} title={tr('Màu tùy chỉnh')}>
      <span className="graph-custom-preview" style={custom?{background:custom}:undefined}/>
      <span>{custom?custom.toUpperCase():tr('Tùy chỉnh')}</span>
      <input type="color" value={custom??'#9b7fe4'} aria-label={tr('Màu tùy chỉnh')} onChange={event=>onColor(event.currentTarget.value)}/>
    </label>
  </div>
}

function retainEdgeColors(colors,previous,next){
  const key=({from,to,weight})=>JSON.stringify([from,to,weight])
  const groups=new Map()
  for(const edge of previous){
    const signature=key(edge)
    if(!groups.has(signature))groups.set(signature,[])
    groups.get(signature).push(colors.get(edge.id))
  }
  const retained=new Map()
  for(const edge of next){
    const color=groups.get(key(edge))?.shift()
    if(color)retained.set(edge.id,color)
  }
  return retained
}

export function Utilities(){
  const {tr}=useLanguage()
  return <>
    <PageTitle title={tr('Tiện ích')} action={<a className="button"
      href="/downloads/MamboOJ-Utilities-win-x64.exe" download>
      <Icon name="download" size={18}/>{tr('Tải bản Windows (.exe)')}
    </a>}/>
    <div className="tiles graph-tools">
      <Link className="panel tile graph-tool" to="tools/graph">
        <span className="square violet"><Icon name="graph" size={24}/></span>
        <div><h2>Graph Editor</h2><small>{tr('Vẽ và chỉnh sửa đồ thị với bố cục vật lý.')}</small></div>
        <Icon name="arrow" size={17}/>
      </Link>
      <Link className="panel tile graph-tool" to="tools/whiteboard">
        <span className="square violet"><Icon name="pen" size={24}/></span>
        <div><h2>Whiteboard</h2><small>{tr('Vẽ, ghi chú và chèn ảnh trên bảng trắng.')}</small></div>
        <Icon name="arrow" size={17}/>
      </Link>
      <Link className="panel tile graph-tool" to="tools/workspace">
        <span className="square violet"><Icon name="columns" size={24}/></span>
        <div><h2>{tr('Không gian tiện ích')}</h2><small>{tr('Mở Whiteboard và Graph Editor cùng lúc.')}</small></div>
        <Icon name="arrow" size={17}/>
      </Link>
    </div>
  </>
}

export default function GraphEditor({embedded=false,persistDraft=true,hideHeading=false}){
  const {tr}=useLanguage()
  const compact=import.meta.env.MODE==='desktop'
  const storage=useToolDraft('graph',persistDraft)
  if(storage===undefined)return <p className="empty" role="status">{tr('Đang tải…')}</p>
  return <GraphEditorView embedded={embedded||compact} hideHeading={hideHeading} startBlank={!persistDraft} storage={persistDraft?storage:undefined}/>
}

function GraphEditorView({embedded,hideHeading,startBlank,storage}){
  const restored=storage?.draft
  const canvasDraft=useRef(restored?.canvas)
  const [draftSaveError,setDraftSaveError]=useState(storage===null?'Không lưu được bản nháp trên trình duyệt này.':'')
  const {tr}=useLanguage()
  const [showData,setShowData]=useState(restored?.showData??false),[showPalette,setShowPalette]=useState(restored?.showPalette??false)
  const [graph,setGraph]=useState(()=>restored?.graph??parseGraph(startBlank?'':exampleGraph).graph)
  const [draft,setDraft]=useState(restored?.draft??null),[error,setError]=useState(()=>{
    const parsed=restored?.draft!=null&&parseGraph(restored.draft)
    return parsed?.error?parsed:null
  })
  const [mode,setMode]=useState(restored?.mode??'move'),[selection,setSelection]=useState(restored?.selection??null),[edgeFrom,setEdgeFrom]=useState(restored?.edgeFrom??null)
  const [vertexColors,setVertexColors]=useState(()=>restored?.vertexColors??new Map())
  const [edgeColors,setEdgeColors]=useState(()=>restored?.edgeColors??new Map())
  const [lockCommand,setLockCommand]=useState(()=>!restored&&window.matchMedia('(prefers-reduced-motion: reduce)').matches?{locked:true}:null)
  const [directed,setDirected]=useState(restored?.directed??false)
  const [arrangement,setArrangement]=useState(restored?.arrangement??{kind:'free'}),[placement,setPlacement]=useState(null),[viewCommand,setViewCommand]=useState(null)
  const [root,setRoot]=useState(restored?.root??''),[rootError,setRootError]=useState(restored?.rootError??false)
  const scheduleDraft=useDraftSave(storage,{graph,draft,vertexColors,edgeColors,directed,arrangement,root,rootError,
    mode,selection,edgeFrom,showData,showPalette},setDraftSaveError,canvasDraft)
  const isTree=arrangement.kind==='tree'
  const currentRoot=isTree?treeRoot(graph.vertices,arrangement.root):null

  function editGraph(source){
    setDraft(source)
    setRootError(false)
    const result=parseGraph(source)
    setError(result.error?result:null)
    const next=result.graph
    if(!next||graphText(next)===graphText(graph))return
    if(vertexColors.size){
      const vertices=new Set(next.vertices)
      setVertexColors(colors=>new Map([...colors].filter(([id])=>vertices.has(id))))
    }
    if(edgeColors.size)setEdgeColors(colors=>retainEdgeColors(colors,graph.edges,next.edges))
    setGraph(next)
    setSelection(null)
    setEdgeFrom(null)
    setPlacement(null)
  }

  function updateCanvasGraph(next){
    setGraph(next)
    if(!error)setDraft(null)
  }

  function arrangeTree(event){
    event.preventDefault()
    if(error)return
    const label=root.trim()
    if(label&&!graph.vertices.includes(label)){setRootError(true);return}
    setRootError(false)
    setMode('move')
    setEdgeFrom(null)
    setPlacement(null)
    setArrangement({kind:'tree',root:label})
  }

  function addVertex(position){
    if(graph.vertices.length>=graphLimits.vertices)return
    const labels=new Set(graph.vertices)
    let number=1
    while(labels.has(String(number)))number++
    const label=String(number)
    updateCanvasGraph({...graph,vertices:[...graph.vertices,label]})
    setPlacement(position?{...position,label}:null)
    setSelection({kind:'vertex',id:label})
  }

  function remove(target){
    const {kind,id}=target
    const vertices=kind==='vertex'?graph.vertices.filter(label=>label!==id):graph.vertices
    const edges=graph.edges.filter(edge=>kind==='edge'?edge.id!==id:edge.from!==id&&edge.to!==id)
    updateCanvasGraph({vertices,edges})
    if(kind==='vertex'&&vertexColors.has(id))setElementColor(setVertexColors,id,null)
    if(edgeColors.size){
      const remaining=new Set(edges.map(edge=>edge.id))
      setEdgeColors(colors=>new Map([...colors].filter(([edgeId])=>remaining.has(edgeId))))
    }
    if(kind==='vertex'&&id===root.trim())setRoot('')
    setSelection(null)
    setEdgeFrom(null)
  }

  function vertexAction(label){
    if(mode==='delete'){remove({kind:'vertex',id:label});return}
    setSelection({kind:'vertex',id:label})
    if(mode!=='edge'||graph.edges.length>=graphLimits.edges)return
    if(edgeFrom==null){setEdgeFrom(label);return}
    const id=crypto.randomUUID()
    updateCanvasGraph({...graph,edges:[...graph.edges,{id,from:edgeFrom,to:label,weight:''}]})
    setEdgeFrom(null)
    setSelection({kind:'edge',id})
  }

  function edgeAction(id){
    if(mode==='delete')remove({kind:'edge',id})
    else setSelection({kind:'edge',id})
  }

  function setElementColor(setColors,id,color){
    setColors(colors=>{
      const next=new Map(colors)
      if(color==null)next.delete(id)
      else next.set(id,color)
      return next
    })
  }

  const selectedVertex=selection?.kind==='vertex'?selection.id:null
  const selectedEdge=selection?.kind==='edge'?graph.edges.find(edge=>edge.id===selection.id):null
  const paletteLabel=selectedEdge?tr('Màu cạnh')+' '+selectedEdge.from+(directed?' → ':' — ')+selectedEdge.to
    :selectedVertex!=null?tr('Màu đỉnh')+' '+selectedVertex:''
  const selectedColor=selectedEdge?edgeColors.get(selectedEdge.id):vertexColors.get(selectedVertex)

  return <>
    {!embedded&&!hideHeading&&<><Link to="tools" className="textlink">‹ {tr('Tiện ích')}</Link>
    <PageTitle title="Graph Editor"/></>}
    <div className="graph-editor"
      onKeyDown={event=>{
        if(event.target.closest('input,textarea,select'))return
        if(event.key==='Escape'){setEdgeFrom(null);setSelection(null);setShowData(false);setShowPalette(false)}
        if((event.key==='Delete'||event.key==='Backspace')&&selection){event.preventDefault();remove(selection)}
      }}>
      <section className="panel graph-workspace" aria-label={tr('Trình chỉnh sửa đồ thị')}>
        <div className="graph-toolbar">
          <div className="graph-modes" role="group" aria-label={tr('Công cụ đồ thị')}>
            {modes.map(([id,label,icon])=><button key={id} type="button" className={'graph-mode-button'+(mode===id?' active':'')}
              aria-pressed={mode===id} aria-label={tr(label)} title={tr(label)}
              onClick={()=>{setMode(id);setEdgeFrom(null)}}>
              <Icon name={icon} size={16}/><span>{tr(label)}</span>
            </button>)}
          </div>
          <div className="graph-modes" role="group" aria-label={tr('Khóa đỉnh')}>
            <button type="button" className="graph-mode-button" disabled={!graph.vertices.length} aria-label={tr('Khóa tất cả')} title={tr('Khóa tất cả')} onClick={()=>setLockCommand({locked:true})}>
              <Icon name="lock" size={16}/><span>{tr('Khóa tất cả')}</span>
            </button>
            <button type="button" className="graph-mode-button" disabled={!graph.vertices.length} aria-label={tr('Mở khóa tất cả')} title={tr('Mở khóa tất cả')} onClick={()=>setLockCommand({locked:false})}>
              <Icon name="unlock" size={16}/><span>{tr('Mở khóa tất cả')}</span>
            </button>
            {embedded&&<>
              <button type="button" className="graph-mode-button" aria-label={tr('Danh sách cạnh')} title={tr('Danh sách cạnh')}
                aria-expanded={showData} aria-controls="graph-tool-data" onClick={()=>{setShowData(value=>!value);setShowPalette(false)}}>
                <Icon name="list" size={16}/>
              </button>
              <button type="button" className="graph-mode-button" aria-label={tr('Màu của phần tử')} title={tr('Màu của phần tử')}
                aria-expanded={showPalette&&Boolean(paletteLabel)} disabled={!paletteLabel}
                onClick={()=>{setShowPalette(value=>!value);setShowData(false)}}><Icon name="palette" size={16}/></button>
            </>}
          </div>
        </div>
        {draftSaveError&&<Alert>{tr(draftSaveError)}</Alert>}
        <div className="graph-stage">
          {paletteLabel&&(!embedded||showPalette)&&<ColorPalette label={paletteLabel} color={selectedColor}
            onColor={color=>setElementColor(selectedEdge?setEdgeColors:setVertexColors,selection.id,color)}/>}
          <GraphCanvas graph={graph} directed={directed} mode={mode} selection={selection} vertexColors={vertexColors} edgeColors={edgeColors}
            draftRef={storage?canvasDraft:undefined} onDraftChange={scheduleDraft} initialDraft={restored?.canvas}
            edgeFrom={edgeFrom} arrangement={arrangement} placement={placement} viewCommand={viewCommand} lockCommand={lockCommand}
            onVertex={vertexAction} onEdge={edgeAction} onAdd={addVertex} onClearSelection={()=>{setSelection(null);setShowPalette(false)}}/>
          {!graph.vertices.length&&mode!=='vertex'&&<div className="graph-stage-empty">{tr('Chọn Thêm đỉnh hoặc nhập danh sách cạnh.')}</div>}
          <div className="graph-viewport-actions" role="group" aria-label={tr('Khung nhìn')}>
            {[['out','Thu nhỏ','−'],['in','Phóng to','+'],['reset','Đặt lại khung nhìn',null]].map(([action,label,character])=>
              <button key={action} type="button" className="icon-btn" aria-label={tr(label)} title={tr(label)} onClick={()=>setViewCommand({action})}>
                {character||<Icon name="fit" size={17}/>}
              </button>
            )}
          </div>
        </div>
      </section>
      <section className="panel graph-data" id={embedded?'graph-tool-data':undefined} hidden={embedded&&!showData}>
        <div className="panel-title"><h2>{tr('Danh sách cạnh')}</h2>{embedded&&
          <button type="button" className="icon-btn" aria-label={tr('Đóng danh sách cạnh')} onClick={()=>setShowData(false)}><Icon name="close" size={16}/></button>}
        </div>
        <div className="form-stack graph-data-form">
          <label className="graph-switch inline">
            <input type="checkbox" checked={directed} onChange={event=>setDirected(event.target.checked)}/>
            {tr('Đồ thị có hướng')}
          </label>
          <label>
            <span>{tr('Dữ liệu đồ thị')}</span>
            <textarea className="graph-input mono" spellCheck={false} autoCapitalize="off" maxLength={20000} rows={11}
              value={draft??graphText(graph)} aria-invalid={Boolean(error)} onChange={event=>editGraph(event.target.value)}/>
            <small>{tr('Ví dụ nhập 1 2 "1 2" để đặt trọng số 1 2 cho cạnh nối đỉnh 1 và 2.')}</small>
          </label>
          <Alert>{error?tr('Dòng')+' '+error.line+' · '+tr(error.error):''}</Alert>
          <div className="graph-tree-controls">
            <label>
              <span>{tr('Gốc R')}</span>
              <input type="text" value={root} maxLength={12} autoComplete="off" className="mono"
                aria-invalid={rootError} aria-describedby="graph-tree-hint"
                onChange={event=>{setRoot(event.target.value);setRootError(false)}}
                onKeyDown={event=>{if(event.key==='Enter'&&!event.nativeEvent.isComposing)arrangeTree(event)}}/>
            </label>
            <small id="graph-tree-hint">{tr('Để trống để chọn đỉnh có chỉ số nhỏ nhất.')}</small>
            <Alert>{rootError?tr('Đỉnh gốc R không có trong đồ thị.'):''}</Alert>
            <div className="graph-data-actions">
              <button type="button" className="button secondary" disabled={Boolean(error)} onClick={arrangeTree}>{tr('Xếp dạng cây')}</button>
              {currentRoot!=null&&<small>{tr('Gốc hiện tại')}{' · '}{currentRoot}</small>}
            </div>
          </div>
        </div>
      </section>
    </div>
  </>
}
