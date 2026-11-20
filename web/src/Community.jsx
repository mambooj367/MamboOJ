import {useLanguage} from './language'
import React from 'react'
import {rows,rpc,value,useLoad,dateText,profilePath,profileDisplayInfo,db} from './api'
import {Alert,Empty,Gate,Icon,Link,MemberName,PageTitle,Section} from './ui'
import {localizeProblem} from './problemMetadata'

async function rankings(contestId){
  const args={p_contest:contestId||null}
  const response=await db.rpc('mambo_standings_with_usernames',args)
  const entries=await (response.error?.code==='PGRST202'?rpc('standings',args):value(response))
  const profiles=await profileDisplayInfo(entries.map(row=>row.user_id))
  const excluded=entries.filter(row=>profiles.get(row.user_id)?.is_admin)
  return entries.filter(row=>!profiles.get(row.user_id)?.is_admin).map(row=>({
    ...row,
    place:Number(row.place)-excluded.filter(admin=>Number(admin.place)<Number(row.place)).length,
    banner_rank:profiles.get(row.user_id)?.banner_rank,
  }))
}

const active=c=>Date.parse(c.starts_at)<=Date.now()&&Date.now()<Date.parse(c.ends_at)
const phase=c=>active(c)?'Đang diễn ra':Date.now()>=Date.parse(c.ends_at)?'Đã kết thúc':'Sắp diễn ra'

export function Contest({id,session,profile}){
 const {tr,language}=useLanguage()

  const query=useLoad(async()=>{
    if(!profile?.enabled)return null
    if(!id)return {contests:await value(rows('contests').order('starts_at',{ascending:false}))}
    const contest=await value(rows('contests').eq('id',id).maybeSingle())
    if(!contest||Date.now()<Date.parse(contest.starts_at))return {contest}
    const links=await value(rows('contest_problems','slug,position').eq('contest_id',id).order('position'))
    const problems=links.length?await value(rows('problems','slug,info').in('slug',links.map(r=>r.slug))):[]
    return {contest,lineup:links.map(l=>({...l,problem:problems.find(p=>p.slug===l.slug)?.info})).filter(l=>l.problem)}
  },[id,profile?.enabled],20000)
  if(!profile?.enabled)return <><PageTitle title={tr("Kỳ thi")}/><Gate session={session} profile={profile}/></>
  const contest=query.data?.contest
  if(id)return <><Link to="contests" className="textlink">{tr("‹ Danh sách kỳ thi")}</Link><PageTitle title={contest?.title||tr("Kỳ thi")} subtitle={contest&&tr(phase(contest))+' · '+contest.mode}
    action={contest&&<Link to={'standings/'+id} className="button secondary"><Icon name="bars"/>{tr(" Bảng xếp hạng")}</Link>}/>
    <Alert>{query.error}</Alert>
    {contest?<><section className="panel article"><div className="form-row"><div><small>{tr("Bắt đầu")}</small><strong className="block">{dateText(contest.starts_at,language)}</strong></div><div><small>{tr("Kết thúc")}</small><strong className="block">{dateText(contest.ends_at,language)}</strong></div></div></section>
    <Section title={tr("Đề thi")}>{query.data?.lineup?.length?<div className="list">
     {query.data.lineup.map(x=><Link key={x.slug} to={'problems/'+x.slug+'?contest='+id}><span>{x.position}. {localizeProblem(x.problem,language).title}</span><small>{x.slug}</small></Link>)}
    </div>:<Empty>{tr("Đề bài hiển thị khi kỳ thi bắt đầu.")}</Empty>}</Section></>:<Empty>{query.loading?tr("Đang tải…"):tr("Kỳ thi không khả dụng.")}</Empty>}</>
  return <><PageTitle title={tr("Kỳ thi")}/><Alert>{query.error}</Alert>
    <div className="tiles">{query.data?.contests?.map(c=><Link key={c.id} to={'contests/'+c.id} className="panel tile"><span className="badge subtle">{c.mode} · {tr(phase(c))}</span><h2>{c.title}</h2><small>{dateText(c.starts_at,language)} – {dateText(c.ends_at,language)}</small></Link>)}</div>
    {!query.data?.contests?.length&&<Empty>{query.loading?tr("Đang tải…"):tr("Chưa có kỳ thi nào.")}</Empty>}</>
}
export function Standings({contestId,session,profile}){
 const {tr,language}=useLanguage()

  const query=useLoad(async()=>{
    if(!profile?.enabled)return null
    const [entries,contest]=await Promise.all([rankings(contestId),contestId?value(rows('contests','title,mode').eq('id',contestId).maybeSingle()):null])
    return {entries,contest}
  },[contestId,profile?.enabled],20000)
  if(!profile?.enabled)return <><PageTitle title={tr("Bảng xếp hạng")}/><Gate session={session} profile={profile}/></>
  const {entries,contest}=query.data||{}
  return <>{contestId&&<Link to={'contests/'+contestId} className="textlink">{tr("‹ Về kỳ thi")}</Link>}<PageTitle title={tr("Bảng xếp hạng")} subtitle={contest?.title||(!contestId?tr("Luyện tập"):null)}/>
    <Alert>{query.error}</Alert><section className="panel"><div className="scroll"><table><thead><tr><th>{tr("Hạng")}</th><th>{tr("Thành viên")}</th><th>{tr("Bài đã giải")}</th><th>{tr("Điểm")}</th>{contest?.mode==='ICPC'&&<th>Penalty</th>}</tr></thead><tbody>
    {entries?.map(r=><tr key={r.user_id}><td className="mono">#{r.place}</td><td><Link className="problem-link" to={profilePath({username:r.username,id:r.user_id})}><MemberName member={r}/></Link></td><td>{r.solved}</td><td>{Number(r.points).toLocaleString(language==='en'?'en-US':'vi-VN')}</td>{contest?.mode==='ICPC'&&<td>{r.penalty}{tr(" phút")}</td>}</tr>)}
    </tbody></table></div>{!entries?.length&&<Empty>{query.loading?tr("Đang tải…"):tr("Chưa có kết quả để xếp hạng.")}</Empty>}</section></>
}
