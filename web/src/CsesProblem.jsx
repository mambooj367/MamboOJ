import React from 'react'
import {useLanguage} from './language'
import {useLoad} from './api'
import {csesGroup,csesProblemRating,localizeProblem} from './problemMetadata'
import {Detail} from './Submission'
import {Alert,Empty} from './ui'
import {ContentMotion} from './ContentMotion'

const statements=import.meta.glob('./cses-statements/*.json',{import:'default'})

export default function CsesProblem({id,stats,session,profile,fromFolder}){
  const {tr,language}=useLanguage()
  const group=csesGroup({cses_id:id})
  const load=statements['./cses-statements/'+group+'.json']
  const query=useLoad(async()=>load?{group,problems:await load()}:null,[group])
  const problems=query.data?.group===group?query.data?.problems:null
  if(load&&!problems&&!query.error)return <Empty>{tr('Đang tải đề bài…')}</Empty>
  const problem=localizeProblem(problems?.[id],language)
  const rating=csesProblemRating(id)
  return <ContentMotion revision={id} className="problem-content">
    <Alert>{query.error}</Alert><Detail problem={problem&&{...problem,rating,points:rating}} stats={stats} session={session} profile={profile} fromFolder={fromFolder} readingOnly/>
  </ContentMotion>
}
