import React,{lazy,Suspense,useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {readRoute} from '../web/src/route'
import {LanguageProvider,useLanguage} from '../web/src/language'
import {MotionProvider} from '../web/src/motion'
import {Empty,Icon,Link,MotionToggle} from '../web/src/ui'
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
  ['whiteboard','Whiteboard','pen'],
  ['graph','Graph Editor','graph'],
  ['workspace','Không gian tiện ích','columns'],
]

function currentTool(){
  const [page,tool]=readRoute().parts
  return page==='tools'&&tools.some(([id])=>id===tool)?tool:'workspace'
}

function Desktop(){
  const {language,setLanguage,tr}=useLanguage()
  const [tool,setTool]=useState(currentTool)
  const [settingsOpen,setSettingsOpen]=useState(false)
  const menu=useRef(null)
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
      <div className="desktop-topbar-start">
        <Link className="brand desktop-brand" to="tools/workspace" aria-label="MamboOJ"><BrandLogo/></Link>
        <nav aria-label={tr('Tiện ích')}>
          {tools.map(([id,label,icon])=><Link key={id} to={'tools/'+id} className="desktop-tab"
            aria-current={tool===id?'page':undefined} aria-label={tr(label)} title={tr(label)}><Icon name={icon} size={17}/><span>{tr(label)}</span></Link>)}
        </nav>
      </div>
      <div className="top-actions desktop-topbar-actions">
        <button type="button" className="icon-btn desktop-settings-button" title={tr('Cài đặt')} aria-label={tr('Cài đặt')} aria-haspopup="dialog" aria-expanded={settingsOpen}
          onClick={()=>setSettingsOpen(true)}>
          <Icon name="gear" size={18}/>{update.state.status==='available'&&<span className="desktop-update-dot" title={tr('Có bản cập nhật')}/>}
        </button>
        <details className="desktop-menu" ref={menu} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))menu.current.open=false}}
          onKeyDown={event=>{if(event.key==='Escape'){menu.current.querySelector('summary').focus();menu.current.open=false}}}>
          <summary className="icon-btn" title={tr('Tùy chọn')} aria-label={tr('Tùy chọn')}><Icon name="menu" size={18}/></summary>
          <div className="desktop-menu-panel panel">
            <label>{tr('Ngôn ngữ')}<select className="language-select" aria-label={tr('Ngôn ngữ')} value={language} onChange={event=>setLanguage(event.target.value)}>
              <option value="vi">Tiếng Việt</option><option value="en">English</option>
            </select></label>
            <MotionToggle/>
            <a href="/NOTICES.txt" download>{tr('Giấy phép thư viện')}</a>
          </div>
        </details>
      </div>
    </header>
    <main className={'main desktop-main'+(['whiteboard','graph'].includes(tool)?' desktop-'+tool:'')}>
      <Suspense fallback={<Empty>{tr('Đang tải…')}</Empty>}>
        {tool==='whiteboard'?<Whiteboard fillWindow active={!settingsOpen}/>:tool==='graph'?<GraphEditor hideHeading/>:
          <ProblemWorkspace standalone title={tr('Không gian tiện ích')}/>}
      </Suspense>
    </main>

    {settingsOpen&&<SoftwareUpdate update={update} onClose={()=>setSettingsOpen(false)}/>}
  </>
}

createRoot(document.getElementById('root')).render(
  <LanguageProvider><MotionProvider><Desktop/></MotionProvider></LanguageProvider>
)
