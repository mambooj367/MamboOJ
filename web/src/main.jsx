import {BrandLogo} from './BrandLogo'
import {LanguageProvider,useLanguage} from './language'
import React,{lazy,Suspense,useEffect,useMemo,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {db,profilePath,readRoute,rows,rpc,useLoad,value} from './api'
import {Alert,Empty,Icon,Link,MemberName,MotionToggle,Theme} from './ui'
import {Home,Problemset} from './Problems'
import {Contest,Members,Standings} from './Community'
import {Account} from './Account'
import {AccountEmail} from './AccountEmail'
import {Admin} from './Admin'
import {VisitCaptcha} from './VisitCaptcha'
import {PolicyLinks,SitePolicy,policyTitles} from './SitePolicies'
import {ContentMotion} from './ContentMotion'
import {MotionProvider} from './motion'
import {JudgeLauncherSetup,JudgePowerButton,useJudgeLauncher} from './JudgeLauncher'
import {canonicalProblemSlug,examFolders,isNctProblem,isTddlProblem,localizeProblem,meetInMiddleFolder,nctFolder,problemSlugAliases,tddlDongFolder,tddlFolders,tddlNDungFolder,tddlProblemFolder,tddlRoot,tddlThuanFolder} from './problemMetadata'
import './style.css'
import './interface.css'

const nav=[['','Tổng quan','home'],['problems','Kho bài','book'],['submissions','Bài nộp','code'],['contests','Kỳ thi','cup'],['standings','Xếp hạng','bars'],['members','Thành viên','search'],['tools','Tiện ích','layers']]
const labels=Object.fromEntries(nav.map(([path,label])=>[path,label]))
const validId=s=>/^[A-Za-z0-9_-]{1,48}$/.test(s||'')
const loadProfile=()=>import('./Profile')
const loadSubmission=()=>import('./Submission')
const loadGraph=()=>import('./GraphEditor')
const loadWhiteboard=()=>import('./Whiteboard')
const loadWorkspace=()=>import('./ProblemWorkspace')
const catalogFolders=[tddlDongFolder,tddlThuanFolder,tddlNDungFolder]
const Profile=lazy(()=>loadProfile().then(module=>({default:module.Profile})))
const Detail=lazy(()=>loadSubmission().then(module=>({default:module.Detail})))
const Submit=lazy(()=>loadSubmission().then(module=>({default:module.Submit})))
const Submissions=lazy(()=>loadSubmission().then(module=>({default:module.Submissions})))
const CsesProblem=lazy(()=>import('./CsesProblem'))
const GraphEditor=lazy(loadGraph)
const Whiteboard=lazy(loadWhiteboard)
const ProblemWorkspace=lazy(loadWorkspace)
const Utilities=lazy(()=>loadGraph().then(module=>({default:module.Utilities})))

async function activeProblems(userId){
 const active=new Set()
 const pageSize=500
 let lastId
 while(true){
   let query=rows('submissions','id,slug').eq('user_id',userId).in('state',['Pending','Running']).order('id').limit(pageSize)
   if(lastId)query=query.gt('id',lastId)
   const batch=await value(query)
   for(const {slug} of batch)active.add(canonicalProblemSlug(slug))
   if(batch.length<pageSize)return active
   lastId=batch.at(-1).id
 }
}

function App(){
 const {tr,language,setLanguage}=useLanguage()

 const [route,setRoute]=useState(readRoute),[session,setSession]=useState(null),[expanded,setExpanded]=useState(false)
 const [compact,setCompact]=useState(()=>window.matchMedia('(max-width:825px)').matches)
 const [sidebarOpen,setSidebarOpen]=useState(true)
 const navigationOpen=compact?expanded:sidebarOpen
 const [authError,setAuthError]=useState('')
 const [authReady,setAuthReady]=useState(!db)
 const [page='',id]=route.parts, contestId=route.params.get('contest')
 const folder=route.params.get('folder')
 const userId=session?.user.id
 const emailStatus=useLoad(async()=>userId?{userId,verified:await rpc('my_email_verified')}:null,[userId],0,{keepData:true})
 const member=useLoad(()=>userId?value(rows('profiles').eq('id',userId).maybeSingle()):null,[userId])
 const profile=member.data?.id===userId?member.data:null
 const canViewTddl=Boolean(profile?.enabled&&profile.is_admin)
 const canViewNct=Boolean(profile?.enabled&&(profile.is_admin||profile.banner_rank==='orz'))
 const tddlRoute=folder===tddlRoot||tddlFolders.includes(folder)||isTddlProblem(id)
 const nctRoute=(!id&&folder===nctFolder)||isNctProblem(id)
 const isCses=/^CSES[1-9][0-9]{0,6}$/.test(id??'')
 const showFolderCatalog=canViewTddl&&page==='problems'&&!id&&(folder===tddlRoot||catalogFolders.includes(folder))
 const detailFolder=tddlProblemFolder(id)
 const showFolderDetail=canViewTddl&&(page==='problems'||page==='submit')&&!contestId&&catalogFolders.includes(detailFolder)
 const statementFolder=showFolderCatalog?folder:showFolderDetail?detailFolder:null
 useEffect(()=>{
   const media=window.matchMedia('(max-width:825px)')
   function resize(){setCompact(media.matches);setExpanded(false)}
   media.addEventListener('change',resize)
   return ()=>media.removeEventListener('change',resize)
 },[])
 useEffect(()=>{
  function change(){
    const next=readRoute()
    if(next.parts.length!==1||next.parts[0]!=='problems'||!next.params.has('returnTo'))window.scrollTo(0,0)
    setRoute(next)
  }
  window.addEventListener('hashchange',change)
  window.addEventListener('popstate',change)
  return ()=>{
    window.removeEventListener('hashchange',change)
    window.removeEventListener('popstate',change)
  }
 },[])
 useEffect(()=>{
   void Promise.allSettled([loadProfile(),loadSubmission(),loadGraph(),loadWhiteboard(),loadWorkspace()])
 },[])
 useEffect(()=>{
   if(!db)return
   let alive=true
   db.auth.getSession().then(({data,error})=>{
     if(!alive)return
     if(error)setAuthError(error.message);else setSession(data.session)
     setAuthReady(true)
   })
   const {data:{subscription}}=db.auth.onAuthStateChange((event)=>{
     // Broadcasts may come from a different tab with a session-only login.
     // Read this tab's actual session outside the SDK callback/lock.
     setTimeout(()=>{
       if(!alive)return
       db.auth.getSession().then(({data,error})=>{
         if(!alive)return
         if(error)setAuthError(error.message)
         else{setSession(data.session);if(event==='SIGNED_OUT')setAuthError('')}
         setAuthReady(true)
       })
     },0)
   })
   return ()=>{alive=false;subscription.unsubscribe()}
 },[])
 const list=useLoad(async()=>{
   if(!db||!authReady)return []
   const problems=[]
   let lastSlug
   for(;;){
     let query=rows('problems','slug,info').eq('published',true).eq('archived',false).order('slug').limit(100)
     if(!userId)query=query.like('slug','CSES%')
     if(lastSlug)query=query.gt('slug',lastSlug)
     const page=await value(query)
     if(!page.length)return problems
     problems.push(...page.map(row=>row.info))
     lastSlug=page.at(-1).slug
   }
 },[authReady,userId,canViewTddl,canViewNct])
 const problems=useMemo(()=>(list.data??[]).filter(problem=>(canViewNct||!isNctProblem(problem.slug))&&
   (canViewTddl||(!isTddlProblem(problem.slug)&&(userId||/^CSES[1-9][0-9]{0,6}$/.test(problem.slug)))))
   .map(problem=>localizeProblem(problem,language)),[list.data,language,canViewTddl,canViewNct,userId])
 const catalog=useLoad(async()=>{
   if(!statementFolder)return null
   const folders=statementFolder===tddlRoot?catalogFolders:[statementFolder]
   const records=await value(rows('problem_catalogs','folder,entries').in('folder',folders).order('folder'))
   const entries=Object.fromEntries(records.flatMap(row=>row.entries.map(problem=>[problem.slug,problem])))
   return {folder:statementFolder,userId,entries}
 },[statementFolder,userId])
 const statements=catalog.data?.folder===statementFolder&&catalog.data?.userId===userId?catalog.data.entries:null
 const problemset=useMemo(()=>{
   if(!showFolderCatalog||!statements)return problems
   const listed=new Map(problems.map(problem=>[problem.slug,problem]))
   const ordered=Object.values(statements).map(problem=>listed.get(problem.slug)??problem)
   return [...ordered,...problems.filter(problem=>!Object.hasOwn(statements,problem.slug))]
 },[problems,statements,showFolderCatalog])
 const health=useLoad(()=>db?rpc('health'):null,[],30000,{keepData:true})
 const launcher=useJudgeLauncher({session,profile,health})
 const progressUser=profile?.enabled&&(!page||page==='problems'&&(!tddlRoute||canViewTddl)||showFolderDetail)?userId:null
 const progress=useLoad(async()=>{
   if(!progressUser)return null
   const [{problems:activity={}},active]=await Promise.all([
     rpc('profile_activity',{p_user:progressUser}),activeProblems(progressUser),
   ])
   const entries=Object.entries(activity)
   return {userId:progressUser,active,
     attempted:new Set(Object.keys(activity).map(canonicalProblemSlug)),
     solved:new Set(entries.filter(([,attempt])=>attempt.solved).map(([slug])=>canonicalProblemSlug(slug))),
   }
 },[progressUser],progressUser?8000:0,{keepData:true})
 const stats=progress.data?.userId===progressUser?progress.data:null
 const judgeStatus=!db?tr('Chưa kết nối'):health.data?.online?'Judge Online':health.data?'Judge Offline':tr('Chưa có tín hiệu')
 const refreshLabel=tr('Làm mới trạng thái trình chấm')
 const shouldLoadDetail=!!db&&authReady&&(page==='problems'||page==='submit')&&validId(id)
   &&(!tddlRoute||canViewTddl)&&(!nctRoute||canViewNct)&&(!!userId||page==='problems'&&isCses)
 const selected=useLoad(async()=>{
   if(!shouldLoadDetail)return null
   let selectedProblem
   for(const slug of problemSlugAliases(id)){
     selectedProblem=await rows('problems','info,published,archived').eq('slug',slug).maybeSingle()
     if(selectedProblem.data||selectedProblem.error)break
   }
   const {data,error}=selectedProblem
   return {id,userId,info:data?.info,published:data?.published,archived:data?.archived,error:error?.message}
 },[userId,shouldLoadDetail,id])
 const detail=selected.data?.id===id&&selected.data?.userId===userId?selected.data:null
 const problemError=detail?.error||selected.error
 const loadingProblem=shouldLoadDetail&&!detail&&!problemError
 const localProblem=id?problems.find(p=>canonicalProblemSlug(p.slug)===canonicalProblemSlug(id)):null
 const problem=shouldLoadDetail?(detail?.info?.slug&&canonicalProblemSlug(detail.info.slug)===canonicalProblemSlug(id)?localizeProblem(detail.info,language):problemError?localProblem:null):localProblem
 const staticStatement=showFolderDetail?statements?.[id]:null
 const readOnlyFolder=showFolderDetail&&(!problem&&!!staticStatement||detail?.published===false||detail?.archived)
 const loadingFolder=showFolderDetail&&!problem&&!statements&&!catalog.error
 const loadingProblemset=page==='problems'&&!id&&route.params.get('folder')!=='cses'&&list.loading
 const csesId=page==='problems'&&!problem&&!contestId?/^CSES([1-9][0-9]{0,6})$/.exec(id)?.[1]:null
 const shared={session,profile}
 const title=page==='tools'&&id==='whiteboard'?'Whiteboard':page==='tools'&&id==='graph'?'Graph Editor':tr(labels[page]??({account:"Tài khoản",profile:"Hồ sơ",admin:"Quản trị",submit:"Nộp bài","judge-launcher":"Ghép nối trình chấm",...policyTitles}[page]||'MamboOJ'))
 useEffect(()=>{document.title=page?title+' · MamboOJ':'Mambo Online Judge'},[page,title])
 const routeKey=route.parts.join('/')+route.params.toString()
 const motionRevision=JSON.stringify([route.parts,page==='profile'?'':route.params.toString()])
 const accountTarget=session?'account':'account?next='+encodeURIComponent(route.parts.join('/')+(route.params.toString()?'?'+route.params:''))
 function content(){
   if((page==='problems'||page==='submit')&&tddlRoute&&!canViewTddl){
     if(!authReady||userId&&member.loading)return <Empty>{tr('Đang tải…')}</Empty>
     return <Empty>{tr('Không tìm thấy bài hoặc bài chưa mở.')}</Empty>
   }
   if(!userId&&(page==='submit'||page==='problems'&&(id?!isCses:folder===meetInMiddleFolder||examFolders.includes(folder)))){
     if(!authReady)return <Empty>{tr('Đang tải…')}</Empty>
     return <div className="panel callout">
       <h2>{tr('Đăng nhập để xem kho bài')}</h2>
       <Link className="button" to={accountTarget}>{tr('Đăng nhập')}</Link>
     </div>
   }
   if((page==='problems'||page==='submit')&&nctRoute&&!canViewNct){
     if(member.loading)return <Empty>{tr('Đang tải…')}</Empty>
     return <Empty>{tr('Bộ đề này dành cho quản trị viên và thành viên rank Orz.')}</Empty>
   }
   switch(page){
     case '':return <Home profile={profile} problems={problems} stats={stats} health={health.data}/>
     case 'problems': {
       if(!id)return <><Alert>{statementFolder&&catalog.error}</Alert><Problemset key={routeKey} problems={problemset} stats={stats} params={route.params} canViewTddl={canViewTddl} canViewNct={canViewNct} signedIn={Boolean(userId)}
         loading={list.loading||(showFolderCatalog&&!statements&&!catalog.error)}/></>
       if(loadingProblem||loadingFolder)return <Empty>{tr('Đang tải đề bài…')}</Empty>
       return <><Alert>{problemError}</Alert>{csesId?<CsesProblem {...shared} id={csesId} stats={stats} fromFolder={folder}/>:<Detail {...shared} problem={problem||staticStatement} contest={contestId} health={health.data} stats={stats} fromFolder={folder} readingOnly={Boolean(readOnlyFolder)}/>}</>
     }
     case 'submit': {
       if(loadingProblem||loadingFolder)return <Empty>{tr('Đang tải đề bài…')}</Empty>
       if(readOnlyFolder)return <Detail {...shared} problem={problem||staticStatement} stats={stats} readingOnly/>
       if(!problem)return <><Alert>{problemError}</Alert><Empty>{tr(id?'Không tìm thấy bài hoặc bài chưa mở.':'Mở đề bài để nộp code.')}</Empty><Link className="button secondary" to="problems">{tr('Kho bài tập')}</Link></>
       return <Submit key={routeKey+':'+userId} {...shared} problem={problem} contest={contestId} from={route.params.get('from')} health={health.data}/>
     }
     case 'submissions':return <Submissions key={routeKey+':'+userId} {...shared} id={id} problems={problems}/>
     case 'contests':return <Contest key={routeKey+':'+userId} {...shared} id={id} memberId={route.params.get('member')}/>
     case 'standings':return <Standings key={routeKey+':'+userId} {...shared} contestId={id} memberId={route.params.get('member')}/>
     case 'members':return <Members key={userId} {...shared}/>
     case 'tools':return id==='graph'?<GraphEditor/>:id==='whiteboard'?<Whiteboard/>:id==='workspace'
       ?<ProblemWorkspace standalone title={tr('Không gian tiện ích')} back={<Link to="tools" className="textlink">‹ {tr('Tiện ích')}</Link>}/>
       :<Utilities/>
     case 'profile':return <Profile key={String(id)+':'+userId} {...shared} identifier={id} params={route.params} problems={problems} refresh={member.refresh}/>
     case 'account':return <Account key={routeKey} {...shared} mode={id} params={route.params}/>
     case 'about':case 'credits':case 'privacy':case 'terms':return <SitePolicy page={page}/>
     case 'judge-launcher':return <JudgeLauncherSetup launcher={launcher} loading={Boolean(userId&&member.loading&&!profile)}/>
     case 'admin':return <Admin key={userId} {...shared} health={health.data} reloadCatalog={list.refresh}/>
     default:return <><Empty>{tr("Trang không tồn tại.")}</Empty><Link className="button" to="">{tr("Về tổng quan")}</Link></>
   }
 }
 const links=[...nav,[profilePath(profile),'Hồ sơ','user'],...(profile?.is_admin?[['admin','Quản trị','gear']]:[]),['credits',policyTitles.credits,'list']]
 const confirmingEmail=page==='account'&&id==='confirm-email'
 const finishingEmail=page==='account'&&['activate','reset','change-password'].includes(id)
 const ownEmailStatus=emailStatus.data?.userId===userId?emailStatus.data:null
 if(confirmingEmail||!finishingEmail&&userId&&ownEmailStatus?.verified!==true){
   return <AccountEmail key={userId??'guest'} session={session}
     token={confirmingEmail?route.params.get('token')??'':null}
     checking={!authReady||!confirmingEmail&&!ownEmailStatus&&!emailStatus.error}
     failed={Boolean(emailStatus.error)} refresh={emailStatus.refresh}/>
 }
 return <div className={'shell'+(navigationOpen?'':' navigation-closed')}>
   <a className="skip" href="#main-content" onClick={e=>{e.preventDefault();document.getElementById('main-content').focus()}}>{tr("Chuyển đến nội dung")}</a>
   <header className="topbar">
    <div className="topbar-start">
      <Link className="brand" to=""><BrandLogo/></Link>
      <button type="button" className="icon-btn navigation-toggle" aria-label={tr(navigationOpen?'Đóng điều hướng':'Mở điều hướng')}
        title={tr(navigationOpen?'Đóng điều hướng':'Mở điều hướng')} aria-controls="navigation" aria-expanded={navigationOpen}
        onClick={()=>compact?setExpanded(value=>!value):setSidebarOpen(value=>!value)}><Icon name="menu"/></button>
      <span className="breadcrumb"><strong>{title}</strong></span>
    </div>
    <div className="top-actions">
      <select className="language-select" aria-label={tr('Ngôn ngữ')} value={language} onChange={e=>setLanguage(e.target.value)}><option value="vi">Tiếng Việt</option><option value="en">English</option></select>
      <Theme/><MotionToggle/>
      <Link className="button secondary account-button" to={accountTarget} title={session?tr('Tài khoản'):tr('Đăng nhập')}><Icon name="user" size={17}/><MemberName member={profile} fallback={session?tr("Tài khoản"):tr("Đăng nhập")}/></Link>
    </div>
   </header>
   <aside className="sidebar" id="navigation" inert={navigationOpen?undefined:''}>
    <nav aria-label={tr("Điều hướng chính")}>{links.map(([path,label,icon])=>{
      const current=page===path||page==='profile'&&path.startsWith('profile/')
      return <Link className={current?'nav-link selected':'nav-link'} aria-current={current?'page':undefined} key={path} to={path}
        onClick={event=>{if(event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey)setExpanded(false)}}><Icon name={icon}/><span>{tr(label)}</span></Link>
    })}</nav>
    <div className="sidebar-bottom">
      <div className={'state-dot '+(health.data?.online?'online':'')}/>
      <span role="status">{judgeStatus}</span>
      <div className="judge-actions">
        <button type="button" className="icon-btn judge-refresh" onClick={health.refresh} disabled={!db||health.loading}
          aria-label={refreshLabel} title={health.loading&&db?tr('Đang tải…'):refreshLabel} aria-busy={health.loading&&Boolean(db)}><Icon name="refresh" size={15}/></button>
        <JudgePowerButton launcher={launcher}/>
      </div>
      {health.error?<small className="judge-note" role="status">{tr('Không kiểm tra được trình chấm.')}</small>:
        launcher.visible&&launcher.note&&<div className="judge-note">
          <small role="status">{tr(launcher.note)}</small>
          <button type="button" className="icon-btn judge-note-close" onClick={launcher.dismissNote}
            aria-label={tr('Đóng thông báo')} title={tr('Đóng thông báo')}><Icon name="close" size={14}/></button>
        </div>}
    </div>
   </aside>
   {compact&&<button type="button" aria-label={tr("Đóng điều hướng")} inert={expanded?undefined:''} onClick={()=>setExpanded(false)} className="mobile-overlay"/>}
   <div className="content">
    <main id="main-content" className="main" tabIndex={-1}>
     <Alert>{authError||member.error||(list.error?tr("Không tải được kho bài. Hãy thử lại sau."):'')}</Alert>
     <Suspense fallback={<Empty>{tr("Đang tải…")}</Empty>}>
      <ContentMotion revision={motionRevision} ready={!loadingProblem&&!loadingProblemset&&!csesId} className="route-content">{content()}</ContentMotion>
     </Suspense>
     <footer><PolicyLinks/></footer>
    </main>
   </div>
 </div>
}

// A modifier used for a pointer gesture should not switch the page to keyboard focus styling.
const focusRoot=document.documentElement
const modifierKeys=new Set(['Shift','Control','Alt','AltGraph','Meta'])
document.addEventListener('pointerdown',()=>{focusRoot.dataset.pointerFocus=''},{capture:true,passive:true})
document.addEventListener('keydown',event=>{
 if(event.isComposing||event.ctrlKey||event.altKey||event.metaKey||modifierKeys.has(event.key))return
 delete focusRoot.dataset.pointerFocus
},true)

createRoot(document.getElementById('root')).render(<LanguageProvider><MotionProvider>
  <VisitCaptcha><App/></VisitCaptcha>
</MotionProvider></LanguageProvider>)
