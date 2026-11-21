import React,{useLayoutEffect,useRef} from 'react'

export function ContentMotion({revision,ready=true,className,children}){
  const target=useRef(null)
  const played=useRef(null)

  useLayoutEffect(()=>{
    if(!ready||played.current===revision)return
    played.current=revision

    const element=target.current
    if(!element?.animate||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const animation=element.animate([{opacity:.84},{opacity:1}],{duration:180,easing:'ease-out'})
    return ()=>animation.cancel()
  },[revision,ready])

  return <div className={className} ref={target}>{children}</div>
}
