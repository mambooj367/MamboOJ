import React,{useCallback,useEffect,useId,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {useLanguage} from './language'
import {useToolViewport,viewTransform,wheelZoomFactor} from './toolViewport'
import {edgeShape,graphSize,groupEdges,moveNode,nodeRadius,placeNodes,placeTree,tickGraph} from './graphModel'

const defaultView={x:0,y:0,scale:1}
const noWake=()=>{}

function eventPoint(svg,event){
  return new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse())
}

function fitView(bounds){
  const scale=Math.min(graphSize.width/bounds.width,graphSize.height/bounds.height)
  return {scale,x:(graphSize.width-bounds.width*scale)/2,y:(graphSize.height-bounds.height*scale)/2}
}

function keyboardActivate(event,action){
  if(event.key!=='Enter'&&event.key!==' ')return
  event.preventDefault()
  action()
}

function elementTone(kind,color){
  if(!color)return {className:kind}
  if(color.startsWith('#'))return {className:kind,'data-tone':color,style:{color}}
  return {className:`${kind} rating-${color}`,'data-tone':color}
}

export function GraphCanvas({
  graph,directed,mode,selection,vertexColors,edgeColors,edgeFrom,arrangement,placement,viewCommand,lockCommand,
  initialDraft,draftRef,onDraftChange,
  onVertex,onEdge,onAdd,onClearSelection,
}){
  const {tr}=useLanguage()
  const arrow=useId()
  const svg=useRef(null),nodes=useRef(null),gesture=useRef(null),wake=useRef(noWake)
  const bounds=useRef(graphSize),scene=useRef(null)
  const lastArrangement=useRef(arrangement),lastPlacement=useRef(null),lastViewCommand=useRef(null)
  const loaded=useRef(initialDraft)

  useEffect(()=>()=>cancelAnimationFrame(gesture.current?.frame??0),[])
  const drawView=useCallback(next=>scene.current?.setAttribute('transform',viewTransform(next)),[])
  const {view,setView,zoom,panTo,stopMotion}=useToolViewport(initialDraft?.view??defaultView,drawView)
  const [positions,setPositions]=useState(()=>placeNodes(graph.vertices))
  const edges=useMemo(()=>groupEdges(graph.edges),[graph.edges])
  const redraw=useCallback(()=>{
    setPositions(new Map([...nodes.current].map(([label,{x,y,locked}])=>[label,{x,y,locked}])))
  },[])

  useLayoutEffect(()=>{
    const reuse=arrangement===lastArrangement.current
    const previous=nodes.current
    const layout=arrangement.kind==='tree'?placeTree(graph,arrangement.root):{
      nodes:placeNodes(graph.vertices,reuse?previous??undefined:undefined),bounds:graphSize,
    }
    let {width,height}=layout.bounds
    const restored=loaded.current
    if(restored){
      for(const [label,point] of restored.positions){
        if(!layout.nodes.has(label))continue
        layout.nodes.set(label,{...point,vx:0,vy:0})
        width=Math.max(width,point.x+nodeRadius+5)
        height=Math.max(height,point.y+nodeRadius+5)
      }
      loaded.current=null
    }else if(!reuse&&arrangement.kind==='tree'){
      for(const node of layout.nodes.values())node.locked=true
    }else{
      for(const label of graph.vertices){
        const node=previous?.get(label)
        if(!node?.locked)continue
        layout.nodes.set(label,node)
        width=Math.max(width,node.x+nodeRadius+5)
        height=Math.max(height,node.y+nodeRadius+5)
      }
    }
    const resize=width!==bounds.current.width||height!==bounds.current.height
    bounds.current={width,height}
    nodes.current=layout.nodes
    lastArrangement.current=arrangement
    if(placement&&placement!==lastPlacement.current&&nodes.current.has(placement.label)){
      moveNode(nodes.current.get(placement.label),placement.x,placement.y,bounds.current)
    }
    lastPlacement.current=placement
    if(!restored&&(!reuse||resize))setView(fitView(bounds.current))
    redraw()
  },[graph,arrangement,placement,redraw,setView])

  useLayoutEffect(()=>{
    if(!draftRef)return
    draftRef.current={positions,view}
    onDraftChange()
  },[draftRef,onDraftChange,positions,view])

  useLayoutEffect(()=>{
    let frame,quiet=0,steps=0,lastTime=0
    const hasFreeVertex=()=>[...nodes.current.values()].some(node=>!node.locked)
    function tick(time){
      frame=undefined
      if(!hasFreeVertex())return
      if(time-lastTime>=1000/65){
        lastTime=time
        const pinned=gesture.current?.vertex
        const movement=tickGraph(nodes.current,graph.edges,pinned,bounds.current)
        quiet=!pinned&&movement<.15?quiet+1:0
        steps=pinned?0:steps+1
        redraw()
      }
      if(quiet<20&&steps<520)frame=requestAnimationFrame(tick)
    }
    function start(){
      if(frame!==undefined||!hasFreeVertex())return
      quiet=0
      steps=0
      frame=requestAnimationFrame(tick)
    }
    wake.current=start
    start()
    return ()=>{
      if(frame!==undefined)cancelAnimationFrame(frame)
      wake.current=noWake
    }
  },[graph,arrangement,redraw])

  useLayoutEffect(()=>{
    if(!lockCommand)return
    for(const node of nodes.current.values()){
      node.locked=lockCommand.locked
      node.vx=node.vy=0
    }
    redraw()
    wake.current()
  },[lockCommand,redraw])

  useLayoutEffect(()=>{
    if(!viewCommand||lastViewCommand.current===viewCommand)return
    lastViewCommand.current=viewCommand
    const fitted=fitView(bounds.current)
    if(viewCommand.action==='reset')setView(fitted)
    else zoom({x:graphSize.width/2,y:graphSize.height/2},viewCommand.action==='in'?1.25:.8,Math.min(.45,fitted.scale),3)
  },[viewCommand,setView,zoom])

  useEffect(()=>{
    const canvas=svg.current
    function wheel(event){
      if(event.ctrlKey||event.metaKey||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY))return
      const point=eventPoint(canvas,event)
      if(point.x<0||point.y<0||point.x>graphSize.width||point.y>graphSize.height)return
      event.preventDefault()
      if(gesture.current)return
      zoom(point,wheelZoomFactor(event,canvas.clientHeight),Math.min(.45,fitView(bounds.current).scale),3)
    }
    canvas.addEventListener('wheel',wheel,{passive:false})
    return ()=>canvas.removeEventListener('wheel',wheel)
  },[zoom])

  function start(event){
    const middle=event.button===1
    if(gesture.current||(!middle&&(mode!=='move'||event.button!==0||event.target.closest('[data-edge]'))))return
    if(middle)event.preventDefault()
    const vertexElement=middle?null:event.target.closest('[data-vertex]')
    const vertex=vertexElement?.dataset.vertex
    const start=eventPoint(svg.current,event)
    const node=vertex==null?null:nodes.current.get(vertex)
    const view=stopMotion()
    gesture.current={pointerId:event.pointerId,vertex,start,view,x:node?.x??view.x,y:node?.y??view.y}
    const pointerTarget=vertexElement??svg.current
    pointerTarget.setPointerCapture(event.pointerId)
    if(node){onVertex(vertex);wake.current()}
    else if(!middle)onClearSelection()
  }

  function moveTo(drag,point){
    const dx=point.x-drag.start.x,dy=point.y-drag.start.y
    if(drag.vertex!=null&&nodes.current.has(drag.vertex)){
      moveNode(nodes.current.get(drag.vertex),drag.x+dx/drag.view.scale,drag.y+dy/drag.view.scale,bounds.current)
      redraw()
      wake.current()
    }else if(drag.vertex==null){
      panTo(drag.x+dx,drag.y+dy)
    }
  }

  function move(event){
    const drag=gesture.current
    if(!drag||drag.pointerId!==event.pointerId)return
    drag.point=eventPoint(svg.current,event)
    if(drag.vertex==null){moveTo(drag,drag.point);return}
    if(drag.frame==null)drag.frame=requestAnimationFrame(()=>{
      drag.frame=null
      moveTo(drag,drag.point)
    })
  }

  function stop(event){
    const drag=gesture.current
    if(drag?.pointerId!==event.pointerId)return
    if(drag.frame!=null)cancelAnimationFrame(drag.frame)
    if(event.type==='pointerup'&&(drag.vertex==null||drag.point))moveTo(drag,eventPoint(svg.current,event))
    else if(drag.vertex==null)stopMotion()
    gesture.current=null
    wake.current()
  }

  function addAt(event){
    if(mode!=='vertex')return
    const point=eventPoint(svg.current,event)
    if(point.x<0||point.y<0||point.x>graphSize.width||point.y>graphSize.height)return
    const view=stopMotion()
    const x=(point.x-view.x)/view.scale,y=(point.y-view.y)/view.scale
    onAdd({x,y})
  }

  function toggleLock(label){
    const node=nodes.current.get(label)
    node.locked=!node.locked
    node.vx=node.vy=0
    redraw()
    wake.current()
  }

  return <svg ref={svg} className={'graph-canvas graph-mode-'+mode} viewBox={`0 0 ${graphSize.width} ${graphSize.height}`}
    role="group" aria-label={tr('Khung đồ thị')} tabIndex={0}
    onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
    onClick={addAt} onKeyDown={event=>{
      if(mode==='vertex'&&event.target===event.currentTarget)keyboardActivate(event,()=>onAdd())
    }}>
    <defs>
      <marker id={arrow} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M0 0 8 4 0 8z" className="graph-arrow"/>
      </marker>
    </defs>
    <g ref={scene}>
      {edges.map(edge=>{
        const a=positions.get(edge.from),b=positions.get(edge.to)
        if(!a||!b)return null
        const shape=edgeShape(a,b,edge,directed)
        const active=selection?.kind==='edge'&&selection.id===edge.id
        const {className,...tone}=elementTone('graph-edge',edgeColors.get(edge.id))
        return <g key={edge.id} {...tone} data-edge={edge.id} className={className+(active?' active':'')} role="button" tabIndex={0}
          aria-pressed={active} aria-label={tr('Cạnh')+' '+edge.from+(directed?' → ':' — ')+edge.to}
          onClick={event=>{event.stopPropagation();onEdge(edge.id)}} onKeyDown={event=>keyboardActivate(event,()=>onEdge(edge.id))}>
          <path className="graph-edge-hit" d={shape.path}/>
          <path className="graph-edge-line" d={shape.path} markerEnd={directed?`url(#${arrow})`:undefined}/>
          {edge.weight&&<text className="graph-weight" x={shape.x} y={shape.y} dominantBaseline="central">{edge.weight}</text>}
        </g>
      })}
      {graph.vertices.map(label=>{
        const point=positions.get(label)
        if(!point)return null
        const active=selection?.kind==='vertex'&&selection.id===label
        const {className,...tone}=elementTone('graph-vertex',vertexColors.get(label))
        return <g key={label} {...tone} data-vertex={label} className={className+(active?' active':'')+(edgeFrom===label?' pending':'')+(point.locked?' locked':'')}
          transform={`translate(${point.x} ${point.y})`} role="button" tabIndex={0} aria-pressed={active}
          aria-label={tr('Đỉnh')+' '+label+(point.locked?' · '+tr('Đã khóa'):'')}
          aria-keyshortcuts={mode==='move'?'L':undefined}
          onClick={event=>{event.stopPropagation();onVertex(label)}}
          onDoubleClick={()=>{if(mode==='move')toggleLock(label)}}
          onKeyDown={event=>{
            if(mode==='move'&&event.key.toLowerCase()==='l'&&!event.repeat)toggleLock(label)
            else keyboardActivate(event,()=>onVertex(label))
          }}>
          <circle className="graph-vertex-target" r={nodeRadius+7}/>
          <circle className="graph-vertex-ring" r={nodeRadius+4}/>
          <circle className="graph-vertex-body" r={nodeRadius}/>
          <text className="graph-vertex-label" y=".34em" fontSize={label.length>3?Math.max(7,44/label.length):17}>{label}</text>
        </g>
      })}
    </g>
  </svg>
}
