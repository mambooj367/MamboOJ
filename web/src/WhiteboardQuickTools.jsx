import React,{forwardRef,useCallback,useEffect,useImperativeHandle,useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {useLanguage} from './language'
import {Icon} from './ui'

const QuickTools=forwardRef(function QuickTools({tools,active,onChoose},ref){
  const {tr}=useLanguage()
  const popup=useRef(null),current=useRef(null)
  const [menu,setMenu]=useState({x:0,y:0,index:0})
  const [open,setOpen]=useState(false)

  const close=useCallback(apply=>{
    const selected=current.current
    if(!selected)return
    current.current=null
    setOpen(false)
    if(apply)onChoose(tools[selected.index][0])
  },[onChoose,tools])

  // Keep wheel updates inside this small menu so large drawings aren't rendered again.
  const cycle=useCallback((event,mode)=>{
    if(!active)return
    const delta=event.deltaY||event.deltaX
    if(!delta)return
    const now=performance.now()
    const pending=current.current
    const next=pending?{...pending}:{
      x:event.clientX,y:event.clientY,index:Math.max(0,tools.findIndex(([id])=>id===mode)),
      delta:0,time:now,
    }
    if(now-next.time>180||Math.sign(delta)!==Math.sign(next.delta))next.delta=0
    next.delta+=delta*(event.deltaMode===1?16:event.deltaMode===2?window.innerHeight:1)
    next.time=now
    if(!pending||Math.abs(next.delta)>=40){
      next.index=(next.index+Math.sign(next.delta)+tools.length)%tools.length
      next.delta=0
      setMenu(next)
      setOpen(true)
    }
    current.current=next
  },[active,tools])

  useImperativeHandle(ref,()=>({cycle,cancel:()=>close(false)}),[cycle,close])

  useLayoutEffect(()=>{
    if(!open)return
    const {width,height}=popup.current.getBoundingClientRect()
    const gap=14,edge=8
    const x=menu.x+gap+width<=window.innerWidth-edge?menu.x+gap:menu.x-width-gap
    popup.current.style.left=Math.max(edge,Math.min(x,window.innerWidth-width-edge))+'px'
    popup.current.style.top=Math.max(edge,Math.min(menu.y-20,window.innerHeight-height-edge))+'px'
  },[open,menu.x,menu.y])

  useEffect(()=>{
    if(!active)close(false)
  },[active,close])

  useEffect(()=>{
    function keyup(event){
      if(event.key==='Shift')close(true)
    }
    function keydown(event){
      if(!current.current)return
      if(event.key==='Escape'||event.key==='Enter'){
        event.preventDefault()
        event.stopPropagation()
        close(event.key==='Enter')
      }else if(event.key==='ArrowDown'||event.key==='ArrowUp'){
        event.preventDefault()
        event.stopPropagation()
        const next={...current.current}
        next.index=(next.index+(event.key==='ArrowDown'?1:-1)+tools.length)%tools.length
        current.current=next
        setMenu(next)
      }
    }
    function cancel(){close(false)}
    function outside(event){
      if(!popup.current.contains(event.target))cancel()
    }
    function wheel(event){
      event.preventDefault()
      if(event.shiftKey&&!event.ctrlKey&&!event.metaKey)cycle(event)
    }
    const element=popup.current
    element.addEventListener('wheel',wheel,{passive:false})
    window.addEventListener('keyup',keyup)
    window.addEventListener('keydown',keydown,true)
    window.addEventListener('blur',cancel)
    window.addEventListener('resize',cancel)
    document.addEventListener('pointerdown',outside,true)
    return ()=>{
      element.removeEventListener('wheel',wheel)
      window.removeEventListener('keyup',keyup)
      window.removeEventListener('keydown',keydown,true)
      window.removeEventListener('blur',cancel)
      window.removeEventListener('resize',cancel)
      document.removeEventListener('pointerdown',outside,true)
    }
  },[close,cycle,tools])

  return createPortal(<div ref={popup} className="whiteboard-quick-tools" data-open={open?'':undefined}
    role="toolbar" aria-label={tr('Chọn nhanh công cụ')} aria-orientation="vertical" aria-hidden={!open}>
    <span className="whiteboard-quick-highlight" aria-hidden="true" style={{transform:'translateY('+menu.index*40+'px)'}}/>
    {tools.map(([id,label,icon],index)=><button type="button" key={id} aria-label={tr(label)} title={tr(label)}
      aria-pressed={index===menu.index} onPointerMove={()=>{
        if(!current.current||current.current.index===index)return
        const next={...current.current,index,delta:0}
        current.current=next
        setMenu(next)
      }} onClick={()=>{
        if(!current.current)return
        current.current={...current.current,index}
        close(true)
      }}>
      <span aria-hidden="true">{index+1}.</span><Icon name={icon} size={18}/>
    </button>)}
  </div>,document.body)
})

export default QuickTools
