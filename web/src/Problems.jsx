import {BrandLogo} from './BrandLogo'
import {useLanguage} from './language'
import React,{useState} from 'react'
import {href,rpc,useLoad} from './api'
import {Icon,Link,Empty,Section,PageTitle,Rating} from './ui'
import {ProblemStatus} from './ProblemStatus'
import {ProblemTagBadges} from './ProblemTags'
import {useProblemReturn} from './problemReturn'
import {canonicalProblemSlug,dtqgFolder,dtqgSlugs,dtqgTitle,examFolder,meetInMiddleFolder,meetInMiddleSlugs,meetInMiddleTitle,nctExams,nctFolder,schoolTeamFolder,tddlFolder,tddlFolders,tddlProblemFolder,tddlRoot,validRating} from './problemMetadata'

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
 const acStats=useLoad(()=>rpc('problem_ac_stats'),[],30000,{keepData:true})
 const acBySlug=new Map()
 for(const row of acStats.data||[]){
   const key=canonicalProblemSlug(row.slug)
   const prev=acBySlug.get(key)||{acUsers:0,acSubs:0,totalSubs:0}
   acBySlug.set(key,{
     acUsers:prev.acUsers+Number(row.ac_users||0),
     acSubs:prev.acSubs+Number(row.ac_submissions||0),
     totalSubs:prev.totalSubs+Number(row.total_submissions||0),
   })
 }
 return <div className="scroll">
   <table>
     <thead><tr>
       {labels&&<th scope="col">{labelTitle}</th>}
       <th scope="col">{tr('Mã bài')}</th><th scope="col">{tr('Bài tập')}</th>
       <th scope="col">Rating</th><th scope="col" className="align-r">{tr('Số người AC')}</th><th scope="col" className="align-r">{tr('Tỉ lệ AC')}</th><th scope="col" className="align-r">{tr('Điểm')}</th>
     </tr></thead>
     <tbody>{items.map(p=>{
       const slug=canonicalProblemSlug(p.slug)
       const ac=acBySlug.get(slug)
       return <tr key={p.slug} {...returnedRow(slug)}>
         {labels&&<td className="mono">{labels.get(slug)??'—'}</td>}
         <td className="mono id">{slug}</td>
         <td><Link className="problem-link" to={'problems/'+slug+(fromFolder?'?folder='+encodeURIComponent(fromFolder):'')}>{p.title}</Link><ProblemStatus slug={slug} stats={stats}/><ProblemTagBadges tags={p.tags} links/></td>
         <td><Rating value={p.rating}/></td>
         <td className="mono align-r">{ac?ac.acUsers:'—'}</td>
         <td className="mono align-r">{ac&&ac.totalSubs?Math.round((ac.acSubs/ac.totalSubs)*100)+'%':'—'}</td>
         <td className="mono align-r">{p.points||100}</td>
       </tr>
     })}</tbody>
   </table>
   {!items.length&&<Empty>{tr('Không tìm thấy bài phù hợp.')}</Empty>}
 </div>
}

export function Problemset({problems:catalog,stats,params,loading,canViewTddl,canViewNct,signedIn}){
 const {tr,language}=useLanguage()
 const [q,setQ]=useState(params.get('q')||''),[rating,setRating]=useState(''),[tag,setTag]=useState(params.get('topic')||''),[status,setStatus]=useState('')
 const folder=params.get('folder')
 const returnTo=params.get('returnTo')
 const inTddl=tddlFolders.includes(folder)
 const inMeetInMiddle=folder===meetInMiddleFolder
 const inDtqg=folder===dtqgFolder
 const nctExam=Object.hasOwn(nctExams,folder)?nctExams[folder]:null
 const orderedSlugs=inMeetInMiddle?meetInMiddleSlugs:(nctExam?.slugs??(inDtqg?dtqgSlugs:undefined))
 const numbered=Boolean(orderedSlugs)||inTddl&&folder!==tddlFolder
 const listed=orderedSlugs?new Map(catalog.map(problem=>[problem.slug,problem])):null
 const problems=orderedSlugs?orderedSlugs.map(slug=>listed.get(slug)).filter(Boolean)
   :inTddl?catalog.filter(problem=>tddlProblemFolder(problem.slug)===folder):catalog
 const title=inDtqg?dtqgTitle:nctExam?.title??(inMeetInMiddle?meetInMiddleTitle:inTddl||folder===tddlRoot?folder:tr('Kho bài tập'))
 if(folder===tddlFolder)problems.sort((a,b)=>(tddlLabels.get(canonicalProblemSlug(a.slug))??'ZZ').localeCompare(tddlLabels.get(canonicalProblemSlug(b.slug))??'ZZ'))
 const labels=inDtqg?new Map(dtqgSlugs.map(slug=>[slug,slug.slice('DTQG2627_'.length)]))
   :numbered?new Map((nctExam?.slugs??problems.map(problem=>problem.slug)).map((slug,index)=>[slug,index+1]))
   :folder===tddlFolder?tddlLabels:undefined
 if(loading)return <><PageTitle title={title}/><Empty>{tr('Đang tải…')}</Empty></>
 const tddlLink=canViewTddl&&<Link className="button secondary" to={'problems?folder='+tddlRoot}><Icon name="folder"/>{tddlRoot}</Link>
 if(folder===examFolder||folder===schoolTeamFolder){
   const atRoot=folder===examFolder
   const children=atRoot?[[schoolTeamFolder,tr('Chọn Đội Tuyển Cấp Trường'),null],
     [dtqgFolder,dtqgTitle,catalog.filter(p=>dtqgSlugs.includes(p.slug)).length]]:
     Object.entries(nctExams).map(([key,exam])=>[key,exam.title,catalog.filter(p=>exam.slugs.includes(p.slug)).length])
       .filter(([key,,count])=>key===nctFolder||count>0)
   return <>
     <Link className="textlink" to={atRoot?'problems':'problems?folder='+examFolder}>‹ {tr(atRoot?'Kho bài tập':'Đề thi')}</Link>
     <PageTitle title={tr(atRoot?'Đề thi':'Chọn Đội Tuyển Cấp Trường')}/>
     {atRoot||canViewNct?<div className="tiles">{children.map(([child,childTitle,count])=><Link key={child} className="panel tile problem-folder" to={'problems?folder='+child}>
       <span className="square violet"><Icon name="folder"/></span>
       <div><h2>{childTitle}</h2>{count!==null&&<small>{count} {tr('Bài tập')}</small>}</div>
     </Link>)}</div>:<Empty>{tr('Chưa có đề thi khả dụng.')}</Empty>}
   </>
 }
 if(folder===tddlRoot)return <>
   <PageTitle title={tddlRoot} action={<Link className="button secondary" to="problems">{tr('Kho bài tập')}</Link>}/>
   <div className="tiles">{tddlFolders.map(child=><Link className="panel tile problem-folder" key={child} to={'problems?folder='+child}>
     <span className="square violet"><Icon name="folder"/></span>
     <div><h2>{child}</h2><small>{catalog.filter(problem=>tddlProblemFolder(problem.slug)===child).length} {tr('Bài tập')}</small></div>
   </Link>)}</div>
 </>

 const topics=[...new Set(problems.flatMap(p=>p.tags))].sort((a,b)=>a.localeCompare(b,language))
 const ratings=[...new Set(problems.map(p=>p.rating).filter(validRating))].sort((a,b)=>a-b)
 const fold=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[đĐ]/g,'d').toLowerCase()
 const query=fold(q.trim())
 const items=problems.filter(p=>(!query||fold([p.slug,canonicalProblemSlug(p.slug),p.title,...p.tags].join(' ')).includes(query))
   &&(!rating||Number(rating)===p.rating)&&(!tag||p.tags.includes(tag))&&(!status||(status==='ac')===Boolean(stats?.solved.has(canonicalProblemSlug(p.slug)))))
 return <>
   <PageTitle title={title} subtitle={problems.length+tr(" bài tập · ")+topics.length+tr(" chủ đề")}
     action={nctExam?<Link className="button secondary" to={'problems?folder='+schoolTeamFolder}>{tr('Chọn Đội Tuyển Cấp Trường')}</Link>
       :inMeetInMiddle?<Link className="button secondary" to="problems">{tr('Kho bài tập')}</Link>
       :inDtqg?<Link className="button secondary" to={'problems?folder='+examFolder}>{tr('Đề thi')}</Link>
       :inTddl?tddlLink:undefined}/>
   <div className="panel">
     <div className="filters">
       <label className="search"><Icon name="search"/><input aria-label={tr("Tìm bài")} placeholder={tr("Tìm theo tên hoặc mã bài")} value={q} onChange={e=>setQ(e.target.value)}/></label>
       <select aria-label="Rating" value={rating} onChange={e=>setRating(e.target.value)}><option value="">{tr("Mọi rating")}</option>{ratings.map(value=><option key={value} value={value}>*{value}</option>)}</select>
       <select aria-label={tr("Chủ đề")} value={tag} onChange={e=>setTag(e.target.value)}><option value="">{tr("Mọi chủ đề")}</option>{topics.map(t=><option key={t}>{t}</option>)}</select>
       <select aria-label={tr("Trạng thái")} value={status} onChange={e=>setStatus(e.target.value)}><option value="">{tr("Mọi trạng thái")}</option><option value="ac">{tr("Đã giải")}</option><option value="other">{tr("Chưa giải")}</option></select>
     </div>
     <ProblemRows items={items} stats={stats} labels={labels} labelTitle={inDtqg?tr("Mã"):numbered?tr("STT"):undefined} returnTo={returnTo}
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
       <BrandLogo alt=""/>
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
 return <div className="home-feed">
   {showHomeBanners&&<HomeBanner key={profile?.id} rank={profile?.banner_rank} isAdmin={profile?.is_admin} username={profile?.username}/>}
   <section className="home-intro">
     <div className="home-eyebrow">MAMBO ONLINE JUDGE</div>
     <div className="inline"><Link className="button" to="problems">{tr('Vào kho bài')}<Icon name="arrow" size={16}/></Link><Link className="textlink" to="contests">{tr('Kỳ thi')}</Link></div>
   </section>
   <div className="stat-grid">{[[problems.length,tr("Bài tập"),'book'],[topics.length,tr("Chủ đề"),'layers'],[stats?.solved.size??'—',tr("Bài đã giải"),'check']].map(([v,t,icon])=><div className="stat" key={t}><Icon name={icon} size={19}/><div><strong>{v}</strong><small>{t}</small></div></div>)}</div>
   <Section title={tr("Bài tập luyện")} link={tr("Xem tất cả")} to="problems"><ProblemRows items={problems.slice(0,10)} stats={stats}/></Section>
   <section className="panel home-workspace"><div><h2>OnlyNho</h2><p>{tr('Vẽ bảng, nhập ký hiệu toán học và chỉnh sửa đồ thị trên Windows và Linux.')}</p></div><Link className="button secondary" to="tools">{tr('Tải OnlyNho')}<Icon name="arrow" size={16}/></Link></section>
 </div>
}
