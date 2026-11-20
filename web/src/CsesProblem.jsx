import React from 'react'
import {useLanguage} from './language'
import {useLoad} from './api'
import {csesGroup,localizeProblem} from './problemMetadata'
import {Detail} from './Submission'
import {Alert,Empty} from './ui'

const statements=import.meta.glob('./cses-statements/*.json',{import:'default'})

export default function CsesProblem({id}){
  const {tr,language}=useLanguage()
  const group=csesGroup({cses_id:id})
  const load=statements['./cses-statements/'+group+'.json']
  const query=useLoad(()=>load?load():null,[group])
  if(query.loading&&load)return <Empty>{tr('Đang tải đề bài…')}</Empty>
  return <><Alert>{query.error}</Alert><Detail problem={localizeProblem(query.data?.[id],language)} readingOnly/></>
}
