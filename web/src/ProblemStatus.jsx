import React from 'react'
import {useLanguage} from './language'
import {canonicalProblemSlug} from './problemMetadata'

const labels={
  solved:'Đã giải',
  active:'Đang chờ hoặc đang chấm',
  attempted:'Đã nộp, chưa AC',
}

export function ProblemStatus({slug,stats}){
  const {tr}=useLanguage()
  const id=canonicalProblemSlug(slug)
  const state=stats?.solved.has(id)?'solved'
    :stats?.active.has(id)?'active'
    :stats?.attempted.has(id)?'attempted':null
  if(!state)return null
  return <ProblemStatusIcon state={state} label={tr(labels[state])}/>
}

export function ProblemStatusIcon({state,label}){
  return <svg className="problem-status" data-state={state} role="img" aria-label={label} viewBox="0 0 20 20"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <title>{label}</title>
    {state==='active'?<circle cx="10" cy="10" r="5.5"/>:<>
      <circle cx="10" cy="10" r="9" fill="currentColor" stroke="none"/>
      <path className="problem-status-mark" d={state==='solved'?'m6.3 10 2.5 2.6 4.9-5':'M7.2 7.2l5.6 5.6M12.8 7.2l-5.6 5.6'}/>
    </>}
  </svg>
}
