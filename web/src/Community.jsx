import {useLanguage} from './language'
import React,{useEffect,useRef,useState} from 'react'
import {rows,value,useLoad,dateText,profilePath,profileDisplayInfo,loadProblemTags,db} from './api'
import {Alert,Empty,Gate,Icon,Link,MemberName,MemberRating,PageTitle,Section} from './ui'
import {canonicalProblemSlug,localizeProblem} from './problemMetadata'
import {ProblemTagBadges} from './ProblemTags'
import {ProblemStatus} from './ProblemStatus'
import {ratingDemoContest} from './ratingDemo'

async function standingsPage(contestId,offset=0){
  const args={p_contest:contestId||null}
  const response=await db.rpc('mambo_standings_with_usernames',args).range(offset,offset+249)
  return value(response.error?.code==='PGRST202'?db.rpc('mambo_standings',args).range(offset,offset+249):response)
}

async function allPages(load){
  const entries=[]
  for(let offset=0;;offset+=250){
    const page=await load(offset)
    entries.push(...page)
    if(page.length<250)return entries
  }
}

async function rankings(contestId){
  const entries=await allPages(offset=>standingsPage(contestId,offset))
  const profiles=await profileDisplayInfo(entries.map(row=>row.user_id))
  return entries.map(row=>({
    ...row,
    banner_rank:profiles.get(row.user_id)?.banner_rank,
    rating:profiles.get(row.user_id)?.rating??0,
  }))
}

const ended=c=>Date.now()>=Date.parse(c.ends_at)
const phase=c=>ended(c)?'Đã kết thúc':Date.now()>=Date.parse(c.starts_at)?'Đang diễn ra':'Sắp diễn ra'

export function Contest({id,memberId,session,profile,stats}){
 const {tr,language}=useLanguage()

  const query=useLoad(async()=>{
    if(!profile?.enabled)return null
    if(!id){
      // Keep restricted contests in the list, but only offer virtual entry for visible problems.
      const contests=await value(rows('contests','*,lineup:mambo_contest_problems(problem:mambo_problems!inner(slug))')
        .eq('lineup.problem.archived',false).limit(1,{referencedTable:'lineup'}).order('starts_at',{ascending:false}))
      return {contests}
    }
    if(id.startsWith('rating-demo-'))return ratingDemoContest(id,profile)
    const contest=await value(rows('contests').eq('id',id).maybeSingle())
    if(!contest||Date.now()<Date.parse(contest.starts_at))return {contest}
    const links=await value(rows('contest_problems','slug').eq('contest_id',id).order('position'))
    if(!links.length)return {contest}
    const slugs=links.map(row=>row.slug)
    const [problems,tags]=await Promise.all([value(rows('problems','slug,info').in('slug',slugs).eq('archived',false)),loadProblemTags(slugs)])
    const bySlug=new Map(problems.map(row=>[row.slug,row.info]))
    return {contest,lineup:links.filter(l=>bySlug.has(l.slug)).map(l=>({...l,problem:bySlug.get(l.slug),tags:tags?.get(l.slug)}))}
  },[id,profile?.id,profile?.enabled,profile?.is_admin,profile?.banner_rank,profile?.username],20000)
  if(!profile?.enabled)return <><PageTitle title={tr("Kỳ thi")}/><Gate session={session} profile={profile}/></>
  const contest=query.data?.contest
  const demo=query.data?.demo
  if(id)return <><Link to={demo?profilePath(profile)+'?demo=1':'contests'} className="textlink">{tr(demo?'Về hồ sơ thử':'‹ Danh sách kỳ thi')}</Link><PageTitle title={contest?.title||tr("Kỳ thi")} subtitle={contest&&tr(demo?'Dữ liệu thử':phase(contest))+' · '+contest.mode}
    action={contest&&<Link to={'standings/'+id} className="button secondary"><Icon name="bars"/>{tr(" Bảng xếp hạng")}</Link>}/>
    <Alert>{query.error}</Alert>
    {contest?<><section className="panel article"><div className="form-row"><div><small>{tr("Bắt đầu")}</small><strong className="block">{dateText(contest.starts_at,language)}</strong></div><div><small>{tr("Kết thúc")}</small><strong className="block">{dateText(contest.ends_at,language)}</strong></div></div>
      {!demo&&ended(contest)&&query.data.lineup?.length>0&&<p>{tr('Chọn một đề để thi ảo. Bài nộp sẽ được chấm nhưng không ảnh hưởng đến bảng xếp hạng chính thức hay rating.')}</p>}
    </section>
    {!demo&&<Section title={tr("Đề thi")}>{query.data?.lineup?.length?<div className="list contest-lineup">
     {query.data.lineup.map(x=><Link key={x.slug} to={'problems/'+x.slug+'?contest='+id}>
       <span className="contest-code">{canonicalProblemSlug(x.slug).replace(/^DTQG2627_/i,'')}</span>
       <span>{localizeProblem(x.problem,language).title}<ProblemStatus slug={x.slug} stats={stats}/><ProblemTagBadges tags={x.tags}/></span>
     </Link>)}
    </div>:<Empty>{tr(Date.now()<Date.parse(contest.starts_at)?'Đề bài hiển thị khi kỳ thi bắt đầu.':'Không có đề thi khả dụng cho tài khoản này.')}</Empty>}</Section>}
    {memberId&&<Standings contestId={id} memberId={memberId} session={session} profile={profile} embedded/>}
    </>:<Empty>{query.loading?tr("Đang tải…"):tr("Kỳ thi không khả dụng.")}</Empty>}</>
  return <><PageTitle title={tr("Kỳ thi")}/><Alert>{query.error}</Alert>
    <div className="tiles">{query.data?.contests?.map(c=><Link key={c.id} to={'contests/'+c.id} className="panel tile">
      <div className="inline">
        <span className="badge subtle">{c.mode} · {tr(phase(c))}</span>
        {ended(c)&&c.lineup?.length>0&&<span className="badge easy">{tr('Thi ảo')}</span>}
      </div>
      <h2>{c.title}</h2><small>{dateText(c.starts_at,language)} – {dateText(c.ends_at,language)}</small>
    </Link>)}</div>
    {!query.data?.contests?.length&&<Empty>{query.loading?tr("Đang tải…"):tr("Chưa có kỳ thi nào.")}</Empty>}</>
}
export function Standings({contestId,memberId,session,profile,embedded=false}){
 const {tr,language}=useLanguage()

  const query=useLoad(async()=>{
    if(!profile?.enabled)return null
    if(contestId?.startsWith('rating-demo-'))return ratingDemoContest(contestId,profile)
    const [entries,contest]=await Promise.all([rankings(contestId),contestId?value(rows('contests','title,mode').eq('id',contestId).maybeSingle()):null])
    return {entries,contest}
  },[contestId,profile?.id,profile?.enabled,profile?.is_admin,profile?.username],20000)
  const focusRow=useRef(null)
  const [flash,setFlash]=useState(true)
  const {entries,contest,demo}=query.data||{}
  const hasFocusRow=Boolean(memberId&&entries?.some(row=>row.user_id===memberId))
  useEffect(()=>{
    if(!hasFocusRow)return
    focusRow.current?.scrollIntoView({block:'center'})
    const timer=setTimeout(()=>setFlash(false),1000)
    return ()=>clearTimeout(timer)
  },[hasFocusRow])
  if(!profile?.enabled)return <><PageTitle title={tr("Bảng xếp hạng")}/><Gate session={session} profile={profile}/></>
  return <>{!embedded&&<>{contestId&&<Link to={'contests/'+contestId} className="textlink">{tr("‹ Về kỳ thi")}</Link>}<PageTitle title={tr("Bảng xếp hạng")} subtitle={contest?(demo?contest.title+' · '+tr('Dữ liệu thử'):contest.title):!contestId?tr("Luyện tập"):null}/></>}
    <Alert>{query.error}</Alert><section className="panel">
    {embedded&&<div className="panel-title"><h2>{tr('Bảng xếp hạng')}</h2></div>}
    <div className="scroll"><table><thead><tr><th>{tr("Hạng")}</th><th>{tr("Thành viên")}</th><th>{tr("Bài đã giải")}</th><th>{tr("Điểm")}</th><th>Rating</th>{contest?.mode==='ICPC'&&<th>Penalty</th>}</tr></thead><tbody>
    {entries?.map(r=>{
      const focused=r.user_id===memberId
      return <tr key={r.user_id} ref={focused?focusRow:null} className={focused&&flash?'standing-highlight':undefined}>
        <td className="mono">#{r.place}</td><td><Link className="problem-link" to={profilePath({username:r.username,id:r.user_id})}><MemberName member={r}/></Link></td>
        <td>{r.solved}</td><td>{Number(r.points).toLocaleString(language==='en'?'en-US':'vi-VN')}</td><td><MemberRating value={r.rating}/></td>
        {contest?.mode==='ICPC'&&<td>{r.penalty}{tr(" phút")}</td>}
      </tr>
    })}
    </tbody></table></div>{!entries?.length&&<Empty>{query.loading?tr("Đang tải…"):tr("Chưa có kết quả để xếp hạng.")}</Empty>}</section></>
}


const memberMetrics=[['points','Điểm'],['solved','Bài đã giải'],['rating','Rating']]
const foldName=value=>value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replaceAll('đ','d')

export function Members({session,profile}){
  const {tr,language}=useLanguage()
  const [search,setSearch]=useState(''),[minimums,setMinimums]=useState({}),[sort,setSort]=useState('rating')
  const query=useLoad(async()=>{
    if(!profile?.enabled)return []
    const [profiles,practice]=await Promise.all([
      allPages(offset=>value(rows('profiles').eq('enabled',true).eq('is_admin',false).order('id').range(offset,offset+249))),
      allPages(offset=>standingsPage(null,offset)),
    ])
    const totals=new Map(practice.map(entry=>[entry.user_id,entry]))
    return profiles.map(member=>({...member,rating:member.rating??0,
      points:Number(totals.get(member.id)?.points??0),solved:totals.get(member.id)?.solved??0}))
  },[session?.user.id,profile?.enabled])
  if(!profile?.enabled)return <><PageTitle title={tr('Thành viên')}/><Gate session={session} profile={profile}/></>
  const searchText=foldName(search.trim().replace(/^@/,''))
  const members=(query.data||[]).filter(member=>
    (foldName(member.handle).includes(searchText)||foldName(member.username||'').includes(searchText))&&
    memberMetrics.every(([field])=>member[field]>=Number(minimums[field]||0))
  ).sort((a,b)=>b[sort]-a[sort]||a.handle.localeCompare(b.handle,language)||a.id.localeCompare(b.id))
  const format=new Intl.NumberFormat(language)
  return <>
    <PageTitle title={tr('Thành viên')}/>
    <Alert>{query.error}</Alert>
    <div className="member-directory">
      <aside className="panel article form-stack">
        <label>{tr('Tìm thành viên')}<input type="search" value={search} placeholder={tr('Tên hiển thị hoặc tên đăng nhập')} onChange={e=>setSearch(e.target.value)}/></label>
        {memberMetrics.map(([field,label])=><label key={field}>{tr(label)} {tr('tối thiểu')}
          <input type="number" min="0" step={field==='points'?'any':'1'} value={minimums[field]??''} placeholder="0"
            onChange={e=>setMinimums({...minimums,[field]:e.target.value})}/>
        </label>)}
        <label>{tr('Sắp xếp theo')}<select value={sort} onChange={e=>setSort(e.target.value)}>
          {memberMetrics.map(([field,label])=><option key={field} value={field}>{tr(label)}</option>)}
        </select></label>
      </aside>
      <section className="panel"><div className="scroll"><table>
        <thead><tr><th>{tr('Thành viên')}</th><th>{tr('Điểm')}</th><th>{tr('Bài đã giải')}</th><th>Rating</th></tr></thead>
        <tbody>{members.map(member=><tr key={member.id}>
          <td><Link className="problem-link" to={profilePath(member)}><MemberName member={member}/></Link>
            {member.username&&member.username!==member.handle&&<small>@{member.username}</small>}</td>
          <td>{format.format(member.points)}</td><td>{member.solved}</td><td><MemberRating value={member.rating}/></td>
        </tr>)}</tbody>
      </table></div>
      {!members.length&&<Empty>{tr(query.loading?'Đang tải…':'Không tìm thấy thành viên phù hợp.')}</Empty>}
      </section>
    </div>
  </>
}
