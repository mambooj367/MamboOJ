import {useLanguage} from './language'
import React,{useState} from 'react'
import {href,rpc,useLoad} from './api'
import {Icon,Link,Empty,Section,PageTitle,Rating} from './ui'
import {CsesFolder} from './CsesFolder'
import {ProblemStatus} from './ProblemStatus'
import {useProblemReturn} from './problemReturn'
import {canonicalProblemSlug,examFolder,meetInMiddleFolder,meetInMiddleSlugs,meetInMiddleTitle,nctFolder,nctSlugs,nctTitle,schoolTeamFolder,tddlFolder,tddlFolders,tddlProblemFolder,tddlRoot,validRating} from './problemMetadata'

// The TDDL26 handout assigns these labels independently of search and filters.
const tddlOrder=[
 'TIMELAG','LONECOLOR','CROSSMASS','PAIRAREA','TRIFUSE','ARCHPAIR','COLORGROUP','FACEZONE','FACEZONE2',
 'WORKORDER','TEAMROOM','CHARGESHIFT','EVENNET','LOOPLOG','FLIPJOIN','ERASEMARK','BLOCKTAKE','CUTGAIN',
 'SPAREHUB','EVENZONE','FARCOVER','GIFTCOUNT','FIELDGAPS','HILLPICKS','RINGPOST','HUMO',
]
const tddlLabels=new Map(tddlOrder.map((name,index)=>['TDDL_THAI_'+name,String.fromCharCode(65+index)]))

export function ProblemRows({items,stats,labels,labelTitle="A–Z",returnTo,fromFolder}){
 const {tr}=useLanguage()
 const returnedRow=useProblemReturn(returnTo)
 return <div className="scroll">
   <table>
     <thead><tr>
       {labels&&<th scope="col">{labelTitle}</th>}
       <th scope="col">{tr('Mã bài')}</th><th scope="col">{tr('Bài tập')}</th>
       <th scope="col">Rating</th><th scope="col" className="align-r">{tr('Điểm')}</th>
     </tr></thead>
     <tbody>{items.map(p=>{
       const slug=canonicalProblemSlug(p.slug)
       return <tr key={p.slug} {...returnedRow(slug)}>
         {labels&&<td className="mono">{labels.get(slug)??'—'}</td>}
         <td className="mono id">{slug}</td>
         <td><Link className="problem-link" to={'problems/'+slug+(fromFolder?'?folder='+encodeURIComponent(fromFolder):'')}>{p.title}</Link><ProblemStatus slug={slug} stats={stats}/></td>
         <td><Rating value={p.rating}/></td><td className="mono align-r">{p.points||100}</td>
       </tr>
     })}</tbody>
   </table>
   {!items.length&&<Empty>{tr('Không tìm thấy bài phù hợp.')}</Empty>}
 </div>
}

export function Problemset({problems:catalog,stats,params,loading,canViewTddl,canViewNct,signedIn}){
 const {tr,language}=useLanguage()
 const [q,setQ]=useState(''),[rating,setRating]=useState(''),[tag,setTag]=useState(params.get('topic')||''),[status,setStatus]=useState('')
 const folder=params.get('folder')
 const returnTo=params.get('returnTo')
 const inTddl=tddlFolders.includes(folder)
 const inMeetInMiddle=folder===meetInMiddleFolder
 const inNct=folder===nctFolder
 const orderedSlugs=inMeetInMiddle?meetInMiddleSlugs:inNct?nctSlugs:null
 const numbered=Boolean(orderedSlugs)||inTddl&&folder!==tddlFolder
 const listed=orderedSlugs?new Map(catalog.map(problem=>[problem.slug,problem])):null
 const problems=orderedSlugs?orderedSlugs.map(slug=>listed.get(slug)).filter(Boolean)
   :inTddl?catalog.filter(problem=>tddlProblemFolder(problem.slug)===folder):catalog
 const title=inNct?nctTitle:inMeetInMiddle?meetInMiddleTitle:inTddl||folder===tddlRoot?folder:tr('Kho bài tập')
 if(folder===tddlFolder)problems.sort((a,b)=>(tddlLabels.get(canonicalProblemSlug(a.slug))??'ZZ').localeCompare(tddlLabels.get(canonicalProblemSlug(b.slug))??'ZZ'))
 const labels=numbered?new Map((inNct?nctSlugs:problems.map(problem=>problem.slug)).map((slug,index)=>[slug,index+1])):folder===tddlFolder?tddlLabels:undefined
 if(folder==='cses')return <CsesFolder problems={problems} groupId={params.get('group')} stats={stats} returnTo={returnTo}/>
 if(loading)return <><PageTitle title={title}/><Empty>{tr('Đang tải…')}</Empty></>
 const tddlLink=canViewTddl&&<Link className="button secondary" to={'problems?folder='+tddlRoot}><Icon name="folder"/>{tddlRoot}</Link>
 const meetInMiddleLink=signedIn&&<Link className="button secondary" to={'problems?folder='+meetInMiddleFolder}><Icon name="folder"/>{meetInMiddleTitle}</Link>
 const examLink=signedIn&&<Link className="button secondary" to={'problems?folder='+examFolder}><Icon name="folder"/>{tr('Đề thi')}</Link>
 if(folder===examFolder||folder===schoolTeamFolder){
   const atRoot=folder===examFolder
   const child=atRoot?schoolTeamFolder:nctFolder
   const childTitle=atRoot?tr('Chọn Đội Tuyển Cấp Trường'):nctTitle
   return <>
     <Link className="textlink" to={atRoot?'problems':'problems?folder='+examFolder}>‹ {tr(atRoot?'Kho bài tập':'Đề thi')}</Link>
     <PageTitle title={tr(atRoot?'Đề thi':'Chọn Đội Tuyển Cấp Trường')}/>
     {atRoot||canViewNct?<div className="tiles"><Link className="panel tile cses-folder" to={'problems?folder='+child}>
       <span className="square violet"><Icon name="folder"/></span>
       <div><h2>{childTitle}</h2>{!atRoot&&<small>{catalog.filter(problem=>nctSlugs.includes(problem.slug)).length} {tr('Bài tập')}</small>}</div>
     </Link></div>:<Empty>{tr('Chưa có đề thi khả dụng.')}</Empty>}
   </>
 }
 if(folder===tddlRoot)return <>
   <PageTitle title={tddlRoot} action={<Link className="button secondary" to="problems">{tr('Kho bài tập')}</Link>}/>
   <div className="tiles">{tddlFolders.map(child=><Link className="panel tile cses-folder" key={child} to={'problems?folder='+child}>
     <span className="square violet"><Icon name="folder"/></span>
     <div><h2>{child}</h2><small>{catalog.filter(problem=>tddlProblemFolder(problem.slug)===child).length} {tr('Bài tập')}</small></div>
   </Link>)}</div>
 </>
 if(!inTddl&&!orderedSlugs&&!problems.length)return <>{tddlLink}{meetInMiddleLink}{examLink}<CsesFolder problems={problems} stats={stats} returnTo={returnTo} fromProblemset/></>

 const topics=[...new Set(problems.flatMap(p=>p.tags))].sort((a,b)=>a.localeCompare(b,language))
 const ratings=[...new Set(problems.map(p=>p.rating).filter(validRating))].sort((a,b)=>a-b)
 const fold=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[đĐ]/g,'d').toLowerCase()
 const query=fold(q.trim())
 const items=problems.filter(p=>(!query||fold([p.slug,canonicalProblemSlug(p.slug),p.title,...p.tags].join(' ')).includes(query))
   &&(!rating||Number(rating)===p.rating)&&(!tag||p.tags.includes(tag))&&(!status||(status==='ac')===Boolean(stats?.solved.has(canonicalProblemSlug(p.slug)))))
 return <>
   <PageTitle title={title} subtitle={problems.length+tr(" bài tập · ")+topics.length+tr(" chủ đề")}
     action={inNct?<Link className="button secondary" to={'problems?folder='+schoolTeamFolder}>{tr('Chọn Đội Tuyển Cấp Trường')}</Link>
       :inMeetInMiddle?<Link className="button secondary" to="problems">{tr('Kho bài tập')}</Link>:inTddl?tddlLink:<div className="inline">
       <Link className="button secondary" to="problems?folder=cses"><Icon name="folder"/>{tr('Thư mục CSES')}</Link>
       {examLink}
       {tddlLink}
       {meetInMiddleLink}
     </div>}/>
   <div className="panel">
     <div className="filters">
       <label className="search"><Icon name="search"/><input aria-label={tr("Tìm bài")} placeholder={tr("Tìm theo tên hoặc mã bài")} value={q} onChange={e=>setQ(e.target.value)}/></label>
       <select aria-label="Rating" value={rating} onChange={e=>setRating(e.target.value)}><option value="">{tr("Mọi rating")}</option>{ratings.map(value=><option key={value} value={value}>*{value}</option>)}</select>
       <select aria-label={tr("Chủ đề")} value={tag} onChange={e=>setTag(e.target.value)}><option value="">{tr("Mọi chủ đề")}</option>{topics.map(t=><option key={t}>{t}</option>)}</select>
       <select aria-label={tr("Trạng thái")} value={status} onChange={e=>setStatus(e.target.value)}><option value="">{tr("Mọi trạng thái")}</option><option value="ac">{tr("Đã giải")}</option><option value="other">{tr("Chưa giải")}</option></select>
     </div>
     <ProblemRows items={items} stats={stats} labels={labels} labelTitle={numbered?tr("STT"):undefined} returnTo={returnTo}
       fromFolder={orderedSlugs?folder:undefined}/>
   </div>
 </>
}
const showHomeBanners=false

function HomeBanner({rank,isAdmin,username}){
 const {tr}=useLanguage()
 const [slide,setSlide]=useState(()=>({orz:username?.toLowerCase()==='mambo367',direction:null}))
 const canSwitch=rank==='admin'&&isAdmin
 const orz=rank==='orz'||canSwitch&&slide.orz
 const canLoad=rank==='orz'||canSwitch
 const portrait=useLoad(()=>canLoad?rpc('orz_banner_image'):null,[canLoad])
 const switchBanner=direction=>setSlide(current=>({orz:!current.orz,direction}))
 if(rank!=='admin'&&rank!=='tester'&&!orz)return null
 return <div className={orz?'hero hero--orz':'hero'} data-direction={canSwitch?slide.direction:undefined}>
   {(canSwitch?[false,true]:[orz]).map(isOrz=><div key={String(isOrz)} className={'hero-slide'+(isOrz?' hero-slide--orz':'')}
     data-active={isOrz===orz} inert={isOrz===orz?undefined:''}>
     <Link className="hero-logo" to="problems" aria-label={tr("Vào kho bài")}>
       <img src="/assets/mambo-oj-logo.png" width="753" height="290" alt=""/>
     </Link>
     {isOrz&&portrait.data&&<img className="hero-portrait" src={portrait.data} alt=""/>}
   </div>)}
   {canSwitch&&<div className="hero-controls" role="group" aria-label={tr('Chuyển banner')}>
     <button type="button" aria-label={tr('Banner trước')} onClick={()=>switchBanner('previous')} disabled={!portrait.data}>‹</button>
     <button type="button" aria-label={tr('Banner sau')} onClick={()=>switchBanner('next')} disabled={!portrait.data}>›</button>
   </div>}
 </div>
}

export function Home({problems,stats,health,profile}){
 const {tr}=useLanguage()

 const counts={};problems.forEach(p=>p.tags.forEach(t=>counts[t]=(counts[t]||0)+1))
 const topics=Object.entries(counts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'vi'))
 return <>
 {showHomeBanners&&<HomeBanner key={profile?.id} rank={profile?.banner_rank} isAdmin={profile?.is_admin} username={profile?.username}/>}
 <div className="stat-grid">{[[problems.length,tr("Bài tập"),'book','violet'],[topics.length,tr("Chủ đề"),'layers','aqua'],[stats?.solved.size??'—',tr("Bài đã giải"),'flag','gold']].map(([v,t,icon,c])=><div className="stat" key={t}><span className={'square '+c}><Icon name={icon}/></span><div><strong>{v}</strong><small>{t}</small></div></div>)}</div>
 <div className="split"><Section title={tr("Bài tập luyện")} link={tr("Xem tất cả")} to="problems"><ProblemRows items={problems.slice(0,6)} stats={stats}/></Section><div className="right-panels"><Section title={tr("Theo chủ đề")}><div className="topics">{topics.slice(0,5).map(([t,n])=><a key={t} href={href('problems?topic='+encodeURIComponent(t))}><span>{t}</span><span className="count">{n}</span></a>)}</div></Section><div className="panel judge-box"><span className="square aqua"><Icon name="pulse"/></span><div><h3>Judge Worker</h3><small>{health?.online?tr("Đang hoạt động"):health?tr("Đang ngoại tuyến"):tr("Chưa có tín hiệu")}</small></div></div></div></div></>
}
