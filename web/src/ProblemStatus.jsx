import React from 'react'
import {useLanguage} from './language'
import {canonicalProblemSlug} from './problemMetadata'

const labels={
  solved:'Đã giải',
  active:'Đang chờ hoặc đang chấm',
  attempted:'Đã nộp, chưa AC',
  new:'Chưa nộp',
}

export function ProblemStatus({slug,stats}){
  const {tr}=useLanguage()
  const id=canonicalProblemSlug(slug)
  const state=stats?.solved.has(id)?'solved'
    :stats?.active.has(id)?'active'
    :stats?.attempted.has(id)?'attempted':'new'
  const label=tr(labels[state])

  return <td className="problem-status-cell">
    <svg className="problem-status" data-state={state} role="img" aria-label={label} viewBox="0 0 20 20"
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <title>{label}</title>
      {state==='solved'&&<>
        <circle cx="10" cy="10" r="9" fill="currentColor" stroke="none"/>
        <path className="problem-status-check" d="m6.3 10 2.5 2.6 4.9-5"/>
      </>}
      {state==='active'&&<circle cx="10" cy="10" r="5.5"/>}
      {state==='attempted'&&<path d="m6 6 8 8m0-8-8 8"/>}
      {state==='new'&&<path d="M5.5 10h9"/>}
    </svg>
  </td>
}
