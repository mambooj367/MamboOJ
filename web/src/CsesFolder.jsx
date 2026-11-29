import React from 'react'
import {csesCategories,csesGroup,csesProblemRating} from './problemMetadata'
import {useLanguage} from './language'
import {go} from './api'
import {Icon,Link,PageTitle,Rating,Section} from './ui'
import {ProblemStatus} from './ProblemStatus'
import {useProblemReturn} from './problemReturn'

const folderPath='problems?folder=cses'
const groupPath=id=>folderPath+'&group='+id

function CsesRows({children}){
  const {tr}=useLanguage()
  return <div className="scroll"><table>
    <thead><tr>
      <th scope="col">{tr('STT')}</th>
      <th scope="col">{tr('Bài tập')}</th>
      <th scope="col">Rating</th>
    </tr></thead>
    <tbody>{children}</tbody>
  </table></div>
}

export function CsesFolder({problems,groupId,stats,returnTo,fromProblemset=false}){
  const {tr,language}=useLanguage()
  const returnedRow=useProblemReturn(returnTo)
  const group=fromProblemset?csesCategories[0]:csesCategories.find(item=>item.id===groupId)
  const taskIds=new Set(group?.tasks.map(([,,id])=>id))
  const groupProblems=group?problems.filter(problem=>csesGroup(problem)===group.id&&!taskIds.has(problem.cses_id)):[]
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
      <CsesRows>
        {groupProblems.map((problem,index)=><tr key={problem.slug} {...returnedRow(problem.slug)}>
          <td className="mono">{index+1}</td>
          <td><Link className="problem-link" to={'problems/'+problem.slug}>{problem.title}</Link><ProblemStatus slug={problem.slug} stats={stats}/></td>
          <td><Rating value={problem.rating}/></td>
        </tr>)}
      </CsesRows>
    </Section>}
    <Section title={tr('Danh sách bài CSES')} link={tr('Xem tất cả nhóm')} to={folderPath}>
      <div className="filters cses-filter">
        <label className="inline">{tr('Nhóm CSES')}
          <select value={group.id} onChange={event=>go(groupPath(event.target.value))}>
            {csesCategories.map(item=><option key={item.id} value={item.id}>{item[language]} ({item.tasks.length})</option>)}
          </select>
        </label>
      </div>
      <CsesRows>{group.tasks.map(([english,vietnamese,id],index)=>{
        const title=language==='en'?english:vietnamese
        const local=linked.get(id)
        const slug=local?.slug||'CSES'+id
        return <tr key={id} {...returnedRow(slug)}>
          <td className="mono">{index+1}</td>
          <td><Link className="problem-link" to={'problems/'+slug}>{local?.title||title}</Link><ProblemStatus slug={slug} stats={stats}/></td>
          <td><Rating value={local?.rating??csesProblemRating(id)}/>{!local&&<small className="block">{tr('Chưa mở nộp')}</small>}</td>
        </tr>
      })}</CsesRows>
    </Section>
  </>
}
