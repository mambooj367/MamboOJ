import {useLanguage} from './language'
import React,{useState} from 'react'
import {rows,rpc,value,useLoad,dateText} from './api'
import {Alert,Empty,Gate,Icon,Link,PageTitle,Section} from './ui'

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
     {query.data.lineup.map(x=><Link key={x.slug} to={'problems/'+x.slug+'?contest='+id}><span>{x.position}. {x.problem.title}</span><small>{x.slug}</small></Link>)}
    </div>:<Empty>{tr("Đề bài hiển thị khi kỳ thi bắt đầu.")}</Empty>}</Section></>:<Empty>{query.loading?tr("Đang tải…"):tr("Kỳ thi không khả dụng.")}</Empty>}</>
  return <><PageTitle title={tr("Kỳ thi")}/><Alert>{query.error}</Alert>
    <div className="tiles">{query.data?.contests?.map(c=><Link key={c.id} to={'contests/'+c.id} className="panel tile"><span className="badge subtle">{c.mode} · {tr(phase(c))}</span><h2>{c.title}</h2><small>{dateText(c.starts_at,language)} – {dateText(c.ends_at,language)}</small></Link>)}</div>
    {!query.data?.contests?.length&&<Empty>{query.loading?tr("Đang tải…"):tr("Chưa có kỳ thi nào.")}</Empty>}</>
}
export function Standings({contestId,session,profile}){
 const {tr,language}=useLanguage()

  const query=useLoad(async()=>{
    if(!profile?.enabled)return null
    const [entries,contest]=await Promise.all([rpc('standings',{p_contest:contestId||null}),contestId?value(rows('contests','title,mode').eq('id',contestId).maybeSingle()):null])
    return {entries,contest}
  },[contestId,profile?.enabled],20000)
  if(!profile?.enabled)return <><PageTitle title={tr("Bảng xếp hạng")}/><Gate session={session} profile={profile}/></>
  const {entries,contest}=query.data||{}
  return <>{contestId&&<Link to={'contests/'+contestId} className="textlink">{tr("‹ Về kỳ thi")}</Link>}<PageTitle title={tr("Bảng xếp hạng")} subtitle={contest?.title||(!contestId?tr("Luyện tập"):null)}/>
    <Alert>{query.error}</Alert><section className="panel"><div className="scroll"><table><thead><tr><th>{tr("Hạng")}</th><th>{tr("Thành viên")}</th><th>{tr("Bài đã giải")}</th><th>{tr("Điểm")}</th>{contest?.mode==='ICPC'&&<th>Penalty</th>}</tr></thead><tbody>
    {entries?.map(r=><tr key={r.user_id}><td className="mono">#{r.place}</td><td><Link className="problem-link" to={'profile/'+r.user_id}>{r.handle}</Link></td><td>{r.solved}</td><td>{Number(r.points).toLocaleString(language==='en'?'en-US':'vi-VN')}</td>{contest?.mode==='ICPC'&&<td>{r.penalty}{tr(" phút")}</td>}</tr>)}
    </tbody></table></div>{!entries?.length&&<Empty>{query.loading?tr("Đang tải…"):tr("Chưa có kết quả để xếp hạng.")}</Empty>}</section></>
}
export function Profile({userId,session,profile,problems,refresh}){
 const {tr,language}=useLanguage()

  const id=userId||session?.user.id
  const own=id===session?.user.id
  const query=useLoad(async()=>{
    if(!profile?.enabled||!id)return null
    const [member,stats]=await Promise.all([value(rows('profiles','handle,created_at').eq('id',id).maybeSingle()),rpc('stats',{p_user:id})])
    return member?{member,stats}:null
  },[profile?.enabled,id])
  const [note,setNote]=useState('')
  if(!profile?.enabled)return <><PageTitle title={tr("Hồ sơ")}/><Gate session={session} profile={profile}/></>
  const {member,stats}=query.data||{}
  const solved=stats?.solved||[]
  const progress={}
  for(const p of problems)for(const tag of p.tags){
    const counts=progress[tag]||[0,0]
    counts[0]+=Number(solved.includes(p.slug));counts[1]++
    progress[tag]=counts
  }
  async function rename(e){
    e.preventDefault()
    try{await rpc('rename',{p_handle:new FormData(e.currentTarget).get('handle')});setNote(tr("Đã cập nhật tên."));query.refresh();refresh()}
    catch(e){setNote(e.message)}
  }
  return <><PageTitle title={member?.handle||tr("Hồ sơ")} subtitle={member&&tr('Tham gia ') + dateText(member.created_at,language)}/><Alert>{query.error||note}</Alert>
    {member?<div className="split">
      <Section title={tr("Tiến độ theo chủ đề")}><div className="progress-list">{Object.entries(progress).sort().map(([tag,[done,total]])=><div key={tag}><label><span>{tag}</span><small>{done}/{total}</small></label><progress max={total} value={done}/></div>)}</div></Section>
      <div className="right-panels">
        <Section title={tr("Kết quả nộp bài")}><div className="verdict-counts">{Object.entries(stats.verdicts).map(([v,n])=><span className="badge subtle" key={v}>{v} · {n}</span>)}</div>{!Object.keys(stats.verdicts).length&&<Empty>{tr("Chưa có bài nộp.")}</Empty>}</Section>
        <Section title={tr("Bài đã giải · ")+solved.length}><div className="list">{solved.map(slug=><Link key={slug} to={'problems/'+slug}>{problems.find(p=>p.slug===slug)?.title||slug}</Link>)}</div>{!solved.length&&<Empty>{tr("Chưa có bài AC.")}</Empty>}</Section>
        {own&&<Section title={tr("Hồ sơ cá nhân")}><form className="form-stack padded" onSubmit={rename}><label>{tr("Tên hiển thị")}<input name="handle" defaultValue={member.handle} maxLength={60} required/></label><button className="button secondary">{tr("Lưu tên")}</button></form></Section>}
      </div>
    </div>:<Empty>{query.loading?tr("Đang tải…"):tr("Hồ sơ không khả dụng.")}</Empty>}
  </>
}
