import React,{useCallback,useEffect,useId,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {useLanguage} from './language'
import {edgeShape,graphSize,groupEdges,moveNode,nodeRadius,placeNodes,tickGraph} from './graphModel'

const defaultView={x:0,y:0,scale:1}
const noWake=()=>{}

function eventPoint(svg,event){
  return new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse())
}

function zoomAt(view,point,factor){
  const scale=Math.max(.45,Math.min(3,view.scale*factor))
  const ratio=scale/view.scale
  return {scale,x:point.x-(point.x-view.x)*ratio,y:point.y-(point.y-view.y)*ratio}
}

function keyboardActivate(event,action){
  if(event.key!=='Enter'&&event.key!==' ')return
  event.preventDefault()
  action()
}

export function GraphCanvas({
  graph,physics,directed,mode,selection,edgeFrom,arrangement,placement,viewCommand,
  onVertex,onEdge,onAdd,onClearSelection,
}){
  const {tr}=useLanguage()
  const arrow=useId()
  const svg=useRef(null),nodes=useRef(null),gesture=useRef(null),wake=useRef(noWake)
  const lastArrangement=useRef(arrangement),lastPlacement=useRef(null)
  const [view,setView]=useState(defaultView)
  const [positions,setPositions]=useState(()=>placeNodes(graph.vertices))
  const edges=useMemo(()=>groupEdges(graph.edges),[graph.edges])
  const redraw=useCallback(()=>{
    setPositions(new Map([...nodes.current].map(([label,{x,y}])=>[label,{x,y}])))
  },[])

  useLayoutEffect(()=>{
    const reuse=arrangement===lastArrangement.current
    nodes.current=placeNodes(graph.vertices,reuse?nodes.current??undefined:undefined)
    lastArrangement.current=arrangement
    if(placement&&placement!==lastPlacement.current&&nodes.current.has(placement.label)){
      moveNode(nodes.current.get(placement.label),placement.x,placement.y)
    }
    lastPlacement.current=placement
    redraw()
  },[graph.vertices,arrangement,placement,redraw])

  useLayoutEffect(()=>{
    if(!physics){wake.current=noWake;return}
    let frame,quiet=0,steps=0,lastTime=0
    function tick(time){
      frame=undefined
      if(time-lastTime>=1000/65){
        lastTime=time
        const pinned=gesture.current?.vertex
        const movement=tickGraph(nodes.current,graph.edges,pinned)
        quiet=!pinned&&movement<.15?quiet+1:0
        steps=pinned?0:steps+1
        redraw()
      }
      if(quiet<20&&steps<520)frame=requestAnimationFrame(tick)
    }
    function start(){
      if(frame!==undefined)return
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
  },[graph,physics,arrangement,redraw])

  useLayoutEffect(()=>{
    if(!viewCommand)return
    if(viewCommand.action==='reset')setView(defaultView)
    else setView(current=>zoomAt(current,{x:graphSize.width/2,y:graphSize.height/2},viewCommand.action==='in'?1.25:.8))
  },[viewCommand])

  useEffect(()=>{
    const canvas=svg.current
    function wheel(event){
      if(event.ctrlKey||event.metaKey||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY))return
      const point=eventPoint(canvas,event)
      if(point.x<0||point.y<0||point.x>graphSize.width||point.y>graphSize.height)return
      event.preventDefault()
      const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?graphSize.height:1)
      const factor=Math.exp(-Math.max(-.6,Math.min(.6,delta*.002)))
      setView(current=>zoomAt(current,point,factor))
    }
    canvas.addEventListener('wheel',wheel,{passive:false})
    return ()=>canvas.removeEventListener('wheel',wheel)
  },[])

  function start(event){
    if(mode!=='move'||event.button!==0||event.target.closest('[data-edge]'))return
    const vertex=event.target.closest('[data-vertex]')?.dataset.vertex
    const start=eventPoint(svg.current,event)
    const node=vertex==null?null:nodes.current.get(vertex)
    gesture.current={pointerId:event.pointerId,vertex,start,x:node?.x??view.x,y:node?.y??view.y}
    svg.current.setPointerCapture(event.pointerId)
    if(node){onVertex(vertex);wake.current()}
    else onClearSelection()
  }

  function move(event){
    const drag=gesture.current
    if(!drag||drag.pointerId!==event.pointerId)return
    const point=eventPoint(svg.current,event)
    const dx=point.x-drag.start.x,dy=point.y-drag.start.y
    if(drag.vertex!=null&&nodes.current.has(drag.vertex)){
      moveNode(nodes.current.get(drag.vertex),drag.x+dx/view.scale,drag.y+dy/view.scale)
      redraw()
      wake.current()
    }else if(drag.vertex==null){
      setView({...view,x:drag.x+dx,y:drag.y+dy})
    }
  }

  function stop(event){
    if(gesture.current?.pointerId!==event.pointerId)return
    gesture.current=null
    wake.current()
  }

  function addAt(event){
    if(mode!=='vertex')return
    const point=eventPoint(svg.current,event)
    if(point.x<0||point.y<0||point.x>graphSize.width||point.y>graphSize.height)return
    const x=(point.x-view.x)/view.scale,y=(point.y-view.y)/view.scale
    onAdd({x,y})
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
      <marker id={arrow+'-active'} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M0 0 8 4 0 8z" className="graph-arrow active"/>
      </marker>
    </defs>
    <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
      {edges.map(edge=>{
        const a=positions.get(edge.from),b=positions.get(edge.to)
        if(!a||!b)return null
        const shape=edgeShape(a,b,edge,directed)
        const active=selection?.kind==='edge'&&selection.id===edge.id
        return <g key={edge.id} className={'graph-edge'+(active?' active':'')} data-edge={edge.id} role="button" tabIndex={0}
          aria-pressed={active} aria-label={tr('Cạnh')+' '+edge.from+(directed?' → ':' — ')+edge.to}
          onClick={event=>{event.stopPropagation();onEdge(edge.id)}} onKeyDown={event=>keyboardActivate(event,()=>onEdge(edge.id))}>
          <path className="graph-edge-hit" d={shape.path}/>
          <path className="graph-edge-line" d={shape.path} markerEnd={directed?`url(#${arrow+(active?'-active':'')})`:undefined}/>
          {edge.weight&&<text className="graph-weight" x={shape.x} y={shape.y}>{edge.weight}</text>}
        </g>
      })}
      {graph.vertices.map(label=>{
        const point=positions.get(label)
        if(!point)return null
        const active=selection?.kind==='vertex'&&selection.id===label
        return <g key={label} data-vertex={label} className={'graph-vertex'+(active?' active':'')+(edgeFrom===label?' pending':'')}
          transform={`translate(${point.x} ${point.y})`} role="button" tabIndex={0} aria-pressed={active}
          aria-label={tr('Đỉnh')+' '+label} onClick={event=>{event.stopPropagation();onVertex(label)}}
          onKeyDown={event=>keyboardActivate(event,()=>onVertex(label))}>
          <circle className="graph-vertex-target" r={nodeRadius+7}/>
          <circle className="graph-vertex-ring" r={nodeRadius+4}/>
          <circle className="graph-vertex-body" r={nodeRadius}/>
          <text className="graph-vertex-label" y=".34em" fontSize={label.length>3?Math.max(7,44/label.length):17}>{label}</text>
        </g>
      })}
    </g>
  </svg>
}
