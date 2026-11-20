import React,{createContext,useContext,useEffect,useMemo,useState} from 'react'
import english from './english.json'

const LanguageContext=createContext(null)

export function LanguageProvider({children}){
  const [language,setLanguage]=useState(()=>localStorage.getItem('mambo.language')==='en'?'en':'vi')
  useEffect(()=>{
    document.documentElement.lang=language
    localStorage.setItem('mambo.language',language)
  },[language])
  const value=useMemo(()=>({
    language,setLanguage,
    tr:text=>{
      if(language!=='en'||typeof text!=='string')return text
      const key=text.trim()
      return Object.hasOwn(english,key)?text.replace(key,english[key]):text
    },
  }),[language])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage(){return useContext(LanguageContext)}
