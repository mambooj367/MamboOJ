import {useLanguage} from './language'
import React,{useState} from 'react'
import {href,rpc,useLoad} from './api'
import {Icon,Link,Empty,Section,PageTitle,Level} from './ui'
export function ProblemRows({items,solved=[]}){
 const {tr}=useLanguage()
 return <div className="scroll"><table><thead><tr><th>{tr("Mã bài")}</th><th>{tr("Bài tập")}</th><th>{tr("Độ khó")}</th><th className="align-r">{tr("Điểm")}</th></tr></thead><tbody>{items.map(p=><tr key={p.slug}><td className="mono id">{p.slug}</td><td><Link className="problem-link" to={'problems/'+p.slug}>{p.title} {solved.includes(p.slug)&&<span className="passed" aria-label={tr("Đã giải")}>✓</span>}</Link></td><td><Level value={p.difficulty}/></td><td className="mono align-r">{p.points||100}</td></tr>)}</tbody></table>{!items.length&&<Empty>{tr("Không tìm thấy bài phù hợp.")}</Empty>}</div>}
export function Problemset({problems,stats,params}){
 const {tr}=useLanguage()

 const [q,setQ]=useState(''),[level,setLevel]=useState(''),[tag,setTag]=useState(params.get('topic')||''),[status,setStatus]=useState('')
 const solved=stats?.solved||[]
 const topics=[...new Set(problems.flatMap(p=>p.tags))].sort((a,b)=>a.localeCompare(b,'vi'))
 const fold=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[đĐ]/g,'d').toLowerCase()
 const items=problems.filter(p=>(!q||fold([p.slug,p.title,...p.tags].join(' ')).includes(fold(q)))&&(!level||level===p.difficulty)&&(!tag||p.tags.includes(tag))&&(!status||(status==='ac')===solved.includes(p.slug)))
 return <><PageTitle title={tr("Kho bài tập")} subtitle={problems.length+tr(" bài tập · ")+topics.length+tr(" chủ đề")}/><div className="panel"><div className="filters"><label className="search"><Icon name="search"/><input aria-label={tr("Tìm bài")} placeholder={tr("Tìm theo tên hoặc mã bài")} value={q} onChange={e=>setQ(e.target.value)}/></label><select aria-label={tr("Độ khó")} value={level} onChange={e=>setLevel(e.target.value)}><option value="">{tr("Mọi độ khó")}</option>{['Dễ','Trung bình','Khó'].map(x=><option key={x} value={x}>{tr(x)}</option>)}</select><select aria-label={tr("Chủ đề")} value={tag} onChange={e=>setTag(e.target.value)}><option value="">{tr("Mọi chủ đề")}</option>{topics.map(t=><option key={t}>{t}</option>)}</select><select aria-label={tr("Trạng thái")} value={status} onChange={e=>setStatus(e.target.value)}><option value="">{tr("Mọi trạng thái")}</option><option value="ac">{tr("Đã giải")}</option><option value="other">{tr("Chưa giải")}</option></select></div><ProblemRows items={items} solved={solved}/></div></>
}
function HomeBanner({rank,isAdmin}){
 const {tr}=useLanguage()
 const [showOrz,setShowOrz]=useState(false)
 const canSwitch=rank==='admin'&&isAdmin
 const orz=rank==='orz'||canSwitch&&showOrz
 const canLoad=rank==='orz'||canSwitch
 const portrait=useLoad(()=>canLoad?rpc('orz_banner_image'):null,[canLoad])
 const switchBanner=()=>setShowOrz(current=>!current)
 if(rank!=='admin'&&rank!=='tester'&&!orz)return null
 return <div className={orz?'hero hero--orz':'hero'}>
   <Link className="hero-logo" to="problems" aria-label={tr("Vào kho bài")}>
     <img src="/assets/mambo-oj-logo.png" width="753" height="290" alt=""/>
   </Link>
   {orz&&portrait.data&&<img className="hero-portrait" src={portrait.data} alt=""/>}
   {canSwitch&&<div className="hero-controls" role="group" aria-label={tr('Chuyển banner')}>
     <button type="button" aria-label={tr('Banner trước')} onClick={switchBanner} disabled={!portrait.data}>‹</button>
     <button type="button" aria-label={tr('Banner sau')} onClick={switchBanner} disabled={!portrait.data}>›</button>
   </div>}
 </div>
}

export function Home({problems,stats,health,profile}){
 const {tr}=useLanguage()

 const counts={};problems.forEach(p=>p.tags.forEach(t=>counts[t]=(counts[t]||0)+1))
 const topics=Object.entries(counts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'vi'))
 const solved=stats?.solved||[]
 return <>
 <HomeBanner key={profile?.id} rank={profile?.banner_rank} isAdmin={profile?.is_admin}/>
 <div className="stat-grid">{[[problems.length,tr("Bài tập"),'book','violet'],[topics.length,tr("Chủ đề"),'layers','aqua'],[stats?solved.length:'—',tr("Bài đã giải"),'flag','gold']].map(([v,t,icon,c])=><div className="stat" key={t}><span className={'square '+c}><Icon name={icon}/></span><div><strong>{v}</strong><small>{t}</small></div></div>)}</div>
 <div className="split"><Section title={tr("Bài tập luyện")} link={tr("Xem tất cả")} to="problems"><ProblemRows items={problems.slice(0,6)} solved={solved}/></Section><div className="right-panels"><Section title={tr("Theo chủ đề")}><div className="topics">{topics.slice(0,5).map(([t,n])=><a key={t} href={href('problems?topic='+encodeURIComponent(t))}><span>{t}</span><span className="count">{n}</span></a>)}</div></Section><div className="panel judge-box"><span className="square aqua"><Icon name="pulse"/></span><div><h3>Judge Worker</h3><small>{health?.online?tr("Đang hoạt động"):health?tr("Đang ngoại tuyến"):tr("Chưa có tín hiệu")}</small></div></div></div></div></>
}
