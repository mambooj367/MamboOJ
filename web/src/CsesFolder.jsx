import React from 'react'
import {csesCategories,csesGroup} from './problemMetadata'
import {useLanguage} from './language'
import {Empty,Icon,Link,PageTitle,Rating,Section} from './ui'

const folderPath='problems?folder=cses'
const originalCatalog='https://cses.fi/problemset/list/'
const taskUrl=id=>'https://cses.fi/problemset/task/'+id

export function CsesFolder({problems,groupId,solved}){
  const {tr,language}=useLanguage()
  const group=csesCategories.find(item=>item.id===groupId)
  const groupProblems=group?problems.filter(problem=>csesGroup(problem)===group.id):[]
  const linked=new Map(problems.filter(problem=>problem.cses_id).map(problem=>[problem.cses_id,problem]))
  const showOfficial=<a href={originalCatalog} className="button secondary" target="_blank" rel="noreferrer">{tr('Kho đề CSES gốc')}</a>

  if(!group)return <>
    <Link to="problems" className="textlink">‹ {tr('Kho bài tập')}</Link>
    <div className="cses-heading"><PageTitle title={tr('Thư mục CSES')} subtitle={csesCategories.length+' '+tr('nhóm bài')} action={showOfficial}/></div>
    <div className="tiles cses-folders">{csesCategories.map(item=><Link className="panel tile cses-folder" key={item.id} to={folderPath+'&group='+item.id}>
      <span className="square violet"><Icon name="folder"/></span>
      <div><h2>{item[language]}</h2><small>{item.tasks.length} {tr('bài CSES')}</small></div>
    </Link>)}</div>
  </>

  return <>
    <Link to={folderPath} className="textlink">‹ {tr('Thư mục CSES')}</Link>
    <div className="cses-heading"><PageTitle title={group[language]} subtitle="CSES" action={showOfficial}/></div>
    <Section title={tr('Bài trên MamboOJ')}>
      {groupProblems.length?<div className="list">
        {groupProblems.map(problem=><Link key={problem.slug} to={'problems/'+problem.slug}>
          <span>{problem.title}{solved.includes(problem.slug)&&<span className="passed" aria-label={tr('Đã giải')}> ✓</span>}</span>
          <Rating value={problem.rating}/>
        </Link>)}
      </div>:<Empty>{tr('Nhóm này chưa có bài trên MamboOJ.')}</Empty>}
    </Section>
    <Section title={tr('Danh sách bài CSES')}>
      <div className="list">{group.tasks.map(([english,vietnamese,id])=>{
        const title=language==='en'?english:vietnamese
        const local=linked.get(id)
        return <div key={english}>
          {id?<a href={taskUrl(id)} target="_blank" rel="noreferrer">{title}</a>:<span>{title}</span>}
          {local&&<Link className="textlink" to={'problems/'+local.slug}>{tr('Làm trên MamboOJ')}</Link>}
        </div>
      })}</div>
    </Section>
  </>
}
