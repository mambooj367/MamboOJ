import {useCallback,useLayoutEffect,useRef,useState} from 'react'
import {useMotion} from './motion'

export function wheelZoomFactor(event,pageHeight){
  const unit=event.deltaMode===1?16:event.deltaMode===2?pageHeight:1
  const step=Math.max(-.45,Math.min(.45,-event.deltaY*unit*.00125))
  return Math.exp(step)
}

export function viewTransform({x,y,scale}){
  return `translate(${x} ${y}) scale(${scale})`
}

function scaleAt(view,{x,y},scale){
  const ratio=scale/view.scale
  return {scale,x:x+(view.x-x)*ratio,y:y+(view.y-y)*ratio}
}

function nextFrame(current,run,elapsed){
  if(run.kind==='pan'){
    const dx=run.point.x-current.x,dy=run.point.y-current.y
    const settled=Math.hypot(dx,dy)<.35
    const step=settled?1:1-Math.exp(-elapsed/32)
    return {view:{...current,x:current.x+dx*step,y:current.y+dy*step},settled}
  }

  const remaining=Math.log(run.scale/current.scale)
  const settled=Math.abs(remaining)<.001
  const step=remaining*(1-Math.exp(-elapsed/52))
  const scale=settled?run.scale:current.scale*Math.exp(step)
  return {view:scaleAt(current,run.point,scale),settled}
}

export function useToolViewport(initialView,draw){
  const {reduced}=useMotion()
  const [view,commitView]=useState(initialView)
  const visible=useRef(view)
  const animation=useRef(null)

  const cancel=useCallback(()=>{
    if(!animation.current)return
    cancelAnimationFrame(animation.current.frame)
    animation.current=null
  },[])

  const setView=useCallback(next=>{
    cancel()
    visible.current=next
    draw(next)
    commitView(next)
  },[cancel,draw])

  const stopMotion=useCallback(()=>{
    if(animation.current)setView(visible.current)
    return visible.current
  },[setView])

  useLayoutEffect(()=>{
    draw(visible.current)
    return cancel
  },[cancel,draw])

  useLayoutEffect(()=>{
    if(reduced)stopMotion()
  },[reduced,stopMotion])

  const animate=useCallback(target=>{
    const pending=animation.current
    if(pending?.kind===target.kind){
      pending.point=target.point
      pending.scale=target.scale
      return
    }

    cancel()
    const run={...target,time:performance.now(),frame:0}
    function tick(time){
      const elapsed=Math.max(0,Math.min(32,time-run.time))
      const {view:next,settled}=nextFrame(visible.current,run,elapsed)
      if(settled){setView(next);return}

      // Let React and draft storage see the settled view, leaving the scene
      // intact while the SVG viewport moves.
      visible.current=next
      draw(next)
      run.time=time
      run.frame=requestAnimationFrame(tick)
    }
    animation.current=run
    run.frame=requestAnimationFrame(tick)
  },[cancel,draw,setView])

  const zoom=useCallback((point,factor,min,max)=>{
    const current=visible.current
    const pending=animation.current
    const base=pending?.kind==='zoom'?pending.scale:current.scale
    const scale=Math.max(min,Math.min(max,base*factor))
    if(scale===base)return
    if(reduced){setView(scaleAt(current,point,scale));return}
    animate({kind:'zoom',point,scale})
  },[animate,reduced,setView])

  const panTo=useCallback((x,y)=>{
    const current=visible.current
    if(!animation.current&&current.x===x&&current.y===y)return
    if(reduced){setView({...current,x,y});return}
    animate({kind:'pan',point:{x,y}})
  },[animate,reduced,setView])

  return {view,visible,setView,zoom,panTo,stopMotion}
}
