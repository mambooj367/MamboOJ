import {useEffect,useRef,useState} from 'react'
import {canonicalProblemSlug} from './problemMetadata'

export function useProblemReturn(returnTo){
  const [row,setRow]=useState(null)
  const [highlighted,setHighlighted]=useState(null)
  const lastReturned=useRef(null)
  const slug=canonicalProblemSlug(returnTo)

  useEffect(()=>{
    if(!row||lastReturned.current===slug)return
    let timer
    const frame=requestAnimationFrame(()=>{
      lastReturned.current=slug
      row.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
      setHighlighted(row)
      timer=setTimeout(()=>setHighlighted(null),1000)
    })
    return ()=>{cancelAnimationFrame(frame);clearTimeout(timer)}
  },[row,slug])

  return problemSlug=>slug&&canonicalProblemSlug(problemSlug)===slug
    ?{ref:setRow,'data-returned-problem':row&&highlighted===row?'':undefined}:{}
}
