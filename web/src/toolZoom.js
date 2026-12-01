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

export function useToolZoom(initialView,draw){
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

  const stopZoom=useCallback(()=>{
    if(animation.current)setView(visible.current)
    return visible.current
  },[setView])

  useLayoutEffect(()=>{
    draw(visible.current)
    return cancel
  },[cancel,draw])

  useLayoutEffect(()=>{
    if(reduced)stopZoom()
  },[reduced,stopZoom])

  const zoom=useCallback((point,factor,min,max)=>{
    const current=visible.current
    const pending=animation.current
    const target=Math.max(min,Math.min(max,(pending?.target??current.scale)*factor))
    if(target===(pending?.target??current.scale))return
    if(reduced){setView(scaleAt(current,point,target));return}
    if(pending){
      pending.point=point
      pending.target=target
      return
    }

    const run={point,target,time:performance.now(),frame:0}
    function tick(time){
      const current=visible.current
      const remaining=Math.log(run.target/current.scale)
      const elapsed=Math.max(0,Math.min(32,time-run.time))
      if(Math.abs(remaining)<.001){
        setView(scaleAt(current,run.point,run.target))
        return
      }
      const step=remaining*(1-Math.exp(-elapsed/52))
      visible.current=scaleAt(current,run.point,current.scale*Math.exp(step))
      // Update the SVG viewport during motion. React and draft storage get the
      // settled view, so a zoom doesn't rebuild the scene or queue draft writes.
      draw(visible.current)
      run.time=time
      run.frame=requestAnimationFrame(tick)
    }
    animation.current=run
    run.frame=requestAnimationFrame(tick)
  },[draw,reduced,setView])

  return {view,visible,setView,zoom,stopZoom}
}
