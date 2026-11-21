import React,{useState} from 'react'
import {useLanguage} from './language'
import {Alert,Icon,Link,PageTitle} from './ui'
import {exampleGraph,graphLimits,graphText,parseGraph,treeRoot} from './graphModel'
import {GraphCanvas} from './GraphCanvas'
import './graphEditor.css'

const modes=[
  ['move','Di chuyển','move','Kéo đỉnh để di chuyển, kéo nền để dịch khung nhìn. Nhấp đúp để khóa hoặc mở khóa đỉnh trong mô phỏng.'],
  ['vertex','Thêm đỉnh','plus','Bấm vùng trống để thêm đỉnh.'],
  ['edge','Nối cạnh','connect','Chọn hai đỉnh để nối cạnh. Chọn cùng một đỉnh để tạo khuyên.'],
  ['delete','Xóa','trash','Bấm vào đỉnh hoặc cạnh để xóa.'],
]

const graphPalette=[
  [null,'Mặc định'],
  ['newbie','Xám'],
  ['grandmaster','Đỏ'],
  ['master','Cam'],
  ['gold','Vàng mật ong'],
  ['lime','Xanh chanh'],
  ['pupil','Xanh lá'],
  ['specialist','Xanh ngọc'],
  ['sky','Xanh da trời'],
  ['expert','Xanh dương'],
  ['indigo','Chàm'],
  ['candidate','Tím'],
  ['rose','Hồng phấn'],
]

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
    <PageTitle title={tr('Tiện ích')}/>
    <div className="tiles graph-tools">
      <Link className="panel tile graph-tool" to="tools/graph">
        <span className="square violet"><Icon name="graph" size={24}/></span>
        <div><h2>Graph Editor</h2><small>{tr('Vẽ và chỉnh sửa đồ thị với bố cục vật lý.')}</small></div>
        <Icon name="arrow" size={17}/>
      </Link>
    </div>
  </>
}

export default function GraphEditor(){
  const {tr}=useLanguage()
  const [graph,setGraph]=useState(()=>parseGraph(exampleGraph).graph)
  const [draft,setDraft]=useState(null),[error,setError]=useState(null)
  const [mode,setMode]=useState('move'),[selection,setSelection]=useState(null),[edgeFrom,setEdgeFrom]=useState(null)
  const [vertexColors,setVertexColors]=useState(()=>new Map())
  const [edgeColors,setEdgeColors]=useState(()=>new Map())
  const [physics,setPhysics]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [directed,setDirected]=useState(false)
  const [arrangement,setArrangement]=useState({kind:'free'}),[placement,setPlacement]=useState(null),[viewCommand,setViewCommand]=useState(null)
  const [root,setRoot]=useState(''),[rootError,setRootError]=useState(false)
  const isTree=arrangement.kind==='tree'
  const currentRoot=isTree?treeRoot(graph.vertices,arrangement.root):null

  function apply(event,kind=arrangement.kind){
    event.preventDefault()
    const result=draft==null?{graph}:parseGraph(draft)
    if(result.error){setError(result);return}
    const label=root.trim()
    if(kind==='tree'&&label&&!result.graph.vertices.includes(label)){setRootError(true);return}
    if(draft!=null&&vertexColors.size){
      const vertices=new Set(result.graph.vertices)
      setVertexColors(colors=>new Map([...colors].filter(([id])=>vertices.has(id))))
    }
    if(draft!=null&&edgeColors.size)setEdgeColors(colors=>retainEdgeColors(colors,graph.edges,result.graph.edges))
    setGraph(result.graph)
    setDraft(null)
    setError(null)
    setRootError(false)
    setSelection(null)
    setEdgeFrom(null)
    setPlacement(null)
    setArrangement({kind,root:kind==='tree'?label:null})
  }

  function addVertex(position){
    if(graph.vertices.length>=graphLimits.vertices)return
    const labels=new Set(graph.vertices)
    let number=1
    while(labels.has(String(number)))number++
    const label=String(number)
    setGraph({...graph,vertices:[...graph.vertices,label]})
    setPlacement(position?{...position,label}:null)
    setSelection({kind:'vertex',id:label})
  }

  function remove(target){
    const {kind,id}=target
    const vertices=kind==='vertex'?graph.vertices.filter(label=>label!==id):graph.vertices
    const edges=graph.edges.filter(edge=>kind==='edge'?edge.id!==id:edge.from!==id&&edge.to!==id)
    setGraph({vertices,edges})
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
    setGraph({...graph,edges:[...graph.edges,{id,from:edgeFrom,to:label,weight:''}]})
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
  const selectionLabel=selectedEdge?tr('Cạnh')+' '+selectedEdge.from+(directed?' → ':' — ')+selectedEdge.to
    :selectedVertex!=null?tr('Đỉnh')+' '+selectedVertex:''
  const modeTip=edgeFrom!=null?tr('Chọn đỉnh đích.')+' '+tr('Đỉnh đầu')+' '+edgeFrom
    :tr(modes.find(([id])=>id===mode)[3])
  const atLimit=(mode==='vertex'&&graph.vertices.length>=graphLimits.vertices)||(mode==='edge'&&graph.edges.length>=graphLimits.edges)

  return <>
    <Link to="tools" className="textlink">‹ {tr('Tiện ích')}</Link>
    <PageTitle title="Graph Editor"/>
    <div className="graph-editor"
      onKeyDown={event=>{
        if(event.target.closest('input,textarea,select'))return
        if(event.key==='Escape'){setEdgeFrom(null);setSelection(null)}
        if((event.key==='Delete'||event.key==='Backspace')&&selection){event.preventDefault();remove(selection)}
      }}>
      <section className="panel graph-workspace" aria-label={tr('Trình chỉnh sửa đồ thị')}>
        <div className="graph-toolbar">
          <div className="graph-modes" role="group" aria-label={tr('Công cụ đồ thị')}>
            {modes.map(([id,label,icon])=><button key={id} type="button" className={'graph-mode-button'+(mode===id?' active':'')}
              aria-pressed={mode===id}
              onClick={()=>{setMode(id);setEdgeFrom(null)}}>
              <Icon name={icon} size={16}/>{tr(label)}
            </button>)}
          </div>
          <label className="graph-switch">
            <input type="checkbox" checked={!isTree&&physics} disabled={isTree} onChange={event=>setPhysics(event.target.checked)}/>
            {tr('Mô phỏng lực')}
          </label>
        </div>
        <div className="graph-stage">
          {paletteLabel&&<ColorPalette label={paletteLabel} color={selectedColor}
            onColor={color=>setElementColor(selectedEdge?setEdgeColors:setVertexColors,selection.id,color)}/>}
          <GraphCanvas graph={graph} directed={directed} physics={!isTree&&physics} mode={mode} selection={selection} vertexColors={vertexColors} edgeColors={edgeColors}
            edgeFrom={edgeFrom} arrangement={arrangement} placement={placement} viewCommand={viewCommand}
            onVertex={vertexAction} onEdge={edgeAction} onAdd={addVertex} onClearSelection={()=>setSelection(null)}/>
          {!graph.vertices.length&&mode!=='vertex'&&<div className="graph-stage-empty">{tr('Chọn Thêm đỉnh hoặc nhập danh sách cạnh.')}</div>}
          <div className="graph-viewport-actions" role="group" aria-label={tr('Khung nhìn')}>
            {[['out','Thu nhỏ','−'],['in','Phóng to','+'],['reset','Đặt lại khung nhìn',null]].map(([action,label,character])=>
              <button key={action} type="button" className="icon-btn" aria-label={tr(label)} title={tr(label)} onClick={()=>setViewCommand({action})}>
                {character||<Icon name="fit" size={17}/>}
              </button>
            )}
          </div>
        </div>
        <div className="graph-footer">
          <small className="graph-tip">{atLimit?tr('Giới hạn 100 đỉnh và 400 cạnh.'):modeTip}</small>
          <small className="graph-count">{graph.vertices.length} {tr('đỉnh')} · {graph.edges.length} {tr('cạnh')}</small>
        </div>
      </section>
      <section className="panel graph-data">
        <div className="panel-title"><h2>{tr('Danh sách cạnh')}</h2></div>
        <form className="form-stack graph-data-form" onSubmit={apply}>
          <label className="graph-switch inline">
            <input type="checkbox" checked={directed} onChange={event=>setDirected(event.target.checked)}/>
            {tr('Đồ thị có hướng')}
          </label>
          <label>
            <span>{tr('Dữ liệu đồ thị')}</span>
            <textarea className="graph-input mono" spellCheck={false} autoCapitalize="off" maxLength={20000} rows={11}
              value={draft??graphText(graph)} onChange={event=>{setDraft(event.target.value);setError(null);setRootError(false)}}/>
          </label>
          <small>{tr('Mỗi dòng là u v hoặc u v w (có trọng số). Nhập riêng u cho đỉnh cô lập.')}</small>
          <Alert>{error?tr('Dòng')+' '+error.line+' · '+tr(error.error):''}</Alert>
          <div className="graph-data-actions">
            <button type="submit" className="button">{tr('Áp dụng')}</button>
            <button type="button" className="button secondary" onClick={()=>{setPlacement(null);setArrangement({kind:'free'});setRootError(false)}}>{tr(isTree?'Về bố cục tự do':'Sắp xếp lại')}</button>
          </div>
          <div className="graph-tree-controls">
            <label>
              <span>{tr('Gốc R')}</span>
              <input type="text" value={root} maxLength={12} autoComplete="off" className="mono"
                aria-invalid={rootError} aria-describedby="graph-tree-hint"
                onChange={event=>{setRoot(event.target.value);setRootError(false)}}
                onKeyDown={event=>{if(event.key==='Enter'&&!event.nativeEvent.isComposing)apply(event,'tree')}}/>
            </label>
            <small id="graph-tree-hint">{tr('Để trống để chọn đỉnh có chỉ số nhỏ nhất.')}</small>
            <Alert>{rootError?tr('Đỉnh gốc R không có trong đồ thị.'):''}</Alert>
            <div className="graph-data-actions">
              <button type="button" className="button secondary" onClick={event=>apply(event,'tree')}>{tr('Xếp dạng cây')}</button>
              {currentRoot!=null&&<small>{tr('Gốc hiện tại')}{' · '}{currentRoot}</small>}
            </div>
          </div>
        </form>
        {selectionLabel&&<div className="graph-selection" aria-live="polite">
          <strong>{selectionLabel}</strong>
          <button type="button" className="textlink danger" onClick={()=>remove(selection)}>{tr('Xóa phần tử')}</button>
        </div>}
      </section>
    </div>
  </>
}
