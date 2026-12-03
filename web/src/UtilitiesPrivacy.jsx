import React,{useEffect,useLayoutEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {LanguageProvider,useLanguage} from './language'
import {MotionProvider} from './motion'
import {MotionToggle} from './ui'
import './style.css'
import './interface.css'
import './website.css'
import './utilitiesPrivacy.css'

function PolicySettings(){
  const {language,setLanguage,tr}=useLanguage()
  useLayoutEffect(()=>{
    const requested=new URLSearchParams(location.search).get('lang')
    if(requested==='en'||requested==='vi')setLanguage(requested)
  },[setLanguage])
  useEffect(()=>{
    document.title=language==='vi'?'Quyền riêng tư · MamboOJ Utilities':'Privacy Policy · MamboOJ Utilities'
  },[language])
  return <>
    <select className="language-select" aria-label={tr('Ngôn ngữ')} value={language} onChange={event=>{
      setLanguage(event.target.value)
      const url=new URL(location.href)
      url.searchParams.set('lang',event.target.value)
      history.replaceState(null,'',url)
    }}>
      <option value="vi">Tiếng Việt</option><option value="en">English</option>
    </select>
    <MotionToggle/>
  </>
}

createRoot(document.getElementById('policy-settings')).render(
  <LanguageProvider><MotionProvider><PolicySettings/></MotionProvider></LanguageProvider>
)
