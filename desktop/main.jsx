import React,{lazy,Suspense,useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {readRoute} from '../web/src/route'
import {LanguageProvider,useLanguage} from '../web/src/language'
import {MotionProvider} from '../web/src/motion'
import {Empty,Link,MotionToggle,Theme} from '../web/src/ui'
import {SoftwareUpdate,useSoftwareUpdate} from './SoftwareUpdate'
import {BrandLogo} from '../web/src/BrandLogo'
import ProblemWorkspace from '../web/src/ProblemWorkspace'
import '../web/public/assets/fonts.css'
import '../web/src/style.css'
import '../web/src/interface.css'
import './desktop.css'

const GraphEditor=lazy(()=>import('../web/src/GraphEditor'))
const Whiteboard=lazy(()=>import('../web/src/Whiteboard'))

const tools=[
  ['whiteboard','Whiteboard'],
  ['graph','Graph Editor'],
  ['workspace','Không gian tiện ích'],
]

function currentTool(){
  const [page,tool]=readRoute().parts
  return page==='tools'&&tools.some(([id])=>id===tool)?tool:'workspace'
}

function Desktop(){
  const {language,setLanguage,tr}=useLanguage()
  const [tool,setTool]=useState(currentTool)
  const [settingsOpen,setSettingsOpen]=useState(false)
  const update=useSoftwareUpdate()
  useEffect(()=>{
    function preventPageZoom(event){
      if(event.ctrlKey)event.preventDefault()
    }
    window.addEventListener('wheel',preventPageZoom,{passive:false})
    return ()=>window.removeEventListener('wheel',preventPageZoom)
  },[])
  useEffect(()=>{
    const update=()=>setTool(currentTool())
    window.addEventListener('hashchange',update)
    window.addEventListener('popstate',update)
    return ()=>{
      window.removeEventListener('hashchange',update)
      window.removeEventListener('popstate',update)
    }
  },[])

  return <>
    <header className="topbar desktop-topbar">
      <nav aria-label={tr('Tiện ích')}>
        {tools.map(([id,label])=><Link key={id} to={'tools/'+id} className="button secondary"
          aria-current={tool===id?'page':undefined}>{tr(label)}</Link>)}
      </nav>
      <div className="top-actions">
        <select className="language-select" aria-label={tr('Ngôn ngữ')} value={language} onChange={event=>setLanguage(event.target.value)}>
          <option value="vi">Tiếng Việt</option><option value="en">English</option>
        </select>
        <Theme/><MotionToggle/>
        <button type="button" className="button secondary" aria-haspopup="dialog" aria-expanded={settingsOpen}
          onClick={()=>setSettingsOpen(true)}>
          {tr('Cài đặt')}{update.state.status==='available'&&<span className="desktop-update-badge">{tr('Có bản cập nhật')}</span>}
        </button>
      </div>
    </header>
    <div className="desktop-brand-row"><span className="brand desktop-brand"><BrandLogo/></span></div>
    <main className={'main desktop-main'+(['whiteboard','graph'].includes(tool)?' desktop-'+tool:'')}>
      <Suspense fallback={<Empty>{tr('Đang tải…')}</Empty>}>
        {tool==='whiteboard'?<Whiteboard fillWindow active={!settingsOpen}/>:tool==='graph'?<GraphEditor hideHeading/>:
          <ProblemWorkspace standalone title={tr('Không gian tiện ích')}/>}
      </Suspense>
    </main>
    {tool==='workspace'&&<footer className="desktop-notices"><a href="/NOTICES.txt" download>{tr('Giấy phép thư viện')}</a></footer>}
    {settingsOpen&&<SoftwareUpdate update={update} onClose={()=>setSettingsOpen(false)}/>}
  </>
}

createRoot(document.getElementById('root')).render(
  <LanguageProvider><MotionProvider><Desktop/></MotionProvider></LanguageProvider>
)
