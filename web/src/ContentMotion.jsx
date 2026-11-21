import React,{useLayoutEffect,useRef} from 'react'
import {useMotion} from './motion'

export function ContentMotion({revision,ready=true,className,children}){
  const {reduced}=useMotion()
  const target=useRef(null)
  const played=useRef(null)

  useLayoutEffect(()=>{
    if(!ready||played.current===revision)return
    played.current=revision

    const element=target.current
    if(reduced||!element?.animate)return
    const animation=element.animate([{opacity:.84},{opacity:1}],{duration:180,easing:'ease-out'})
    return ()=>animation.cancel()
  },[revision,ready,reduced])

  return <div className={className} ref={target}>{children}</div>
}
