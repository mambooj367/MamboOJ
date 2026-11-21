import React from 'react'
import {csesCategories,csesGroup} from './problemMetadata'
import {useLanguage} from './language'
import {go} from './api'
import {Icon,Link,PageTitle,Rating,Section} from './ui'

const folderPath='problems?folder=cses'
const groupPath=id=>folderPath+'&group='+id

export function CsesFolder({problems,groupId,solved,attempted=[],fromProblemset=false}){
  const {tr,language}=useLanguage()
  const group=fromProblemset?csesCategories[0]:csesCategories.find(item=>item.id===groupId)
  const taskIds=new Set(group?.tasks.map(([,,id])=>id))
  const groupProblems=group?problems.filter(problem=>csesGroup(problem)===group.id&&!taskIds.has(problem.cses_id)):[]
  function progress(slug){
    if(solved.includes(slug))return {'data-progress':'solved',title:tr('Đã giải')}
    if(attempted.includes(slug))return {'data-progress':'attempted',title:tr('Đã nộp')}
    return {}
  }
  const linked=new Map(problems.filter(problem=>problem.cses_id).map(problem=>[problem.cses_id,problem]))

  if(!group)return <>
    <Link to="problems" className="textlink">‹ {tr('Kho bài tập')}</Link>
    <PageTitle title={tr('Thư mục CSES')} subtitle={csesCategories.length+' '+tr('nhóm bài')}/>
    <div className="tiles cses-folders">{csesCategories.map(item=><Link className="panel tile cses-folder" key={item.id} to={groupPath(item.id)}>
      <span className="square violet"><Icon name="folder"/></span>
      <div><h2>{item[language]}</h2><small>{item.tasks.length} {tr('bài CSES')}</small></div>
    </Link>)}</div>
  </>

  return <>
    {!fromProblemset&&<Link to={folderPath} className="textlink">‹ {tr('Thư mục CSES')}</Link>}
    <PageTitle
      title={fromProblemset?tr('Kho bài tập'):group[language]}
      subtitle={fromProblemset?tr('Thư mục CSES'):'CSES'}/>
    {groupProblems.length>0&&<Section title={tr('Bài trên MamboOJ')}>
      <div className="list">
        {groupProblems.map(problem=><Link key={problem.slug} to={'problems/'+problem.slug}>
          <span className="problem-link" {...progress(problem.slug)}>{problem.title}</span>
          <Rating value={problem.rating}/>
        </Link>)}
      </div>
    </Section>}
    <Section title={tr('Danh sách bài CSES')} link={tr('Xem tất cả nhóm')} to={folderPath}>
      <div className="filters cses-filter">
        <label className="inline">{tr('Nhóm CSES')}
          <select value={group.id} onChange={event=>go(groupPath(event.target.value))}>
            {csesCategories.map(item=><option key={item.id} value={item.id}>{item[language]} ({item.tasks.length})</option>)}
          </select>
        </label>
      </div>
      <div className="list">{group.tasks.map(([english,vietnamese,id])=>{
        const title=language==='en'?english:vietnamese
        const local=linked.get(id)
        return <div key={english}>
          <Link className={local?'problem-link':undefined} {...progress(local?.slug)} to={'problems/'+(local?.slug||'CSES'+id)}>{local?.title||title}</Link>
          {local?<Rating value={local.rating}/>:<small>{tr('Chưa mở nộp')}</small>}
        </div>
      })}</div>
    </Section>
  </>
}
