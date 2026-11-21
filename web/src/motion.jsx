import React,{createContext,useContext,useEffect,useLayoutEffect,useState} from 'react'

const MotionContext=createContext(null)
const storageKey='mambo.motion'
const systemQuery='(prefers-reduced-motion: reduce)'

export function MotionProvider({children}){
  const [preference,setPreference]=useState(()=>localStorage.getItem(storageKey))
  const [systemReduced,setSystemReduced]=useState(()=>window.matchMedia(systemQuery).matches)
  const reduced=preference==='reduce'||(preference!=='full'&&systemReduced)

  useEffect(()=>{
    const media=window.matchMedia(systemQuery)
    function sync(){setSystemReduced(media.matches)}
    media.addEventListener('change',sync)
    sync()
    return ()=>media.removeEventListener('change',sync)
  },[])

  useLayoutEffect(()=>{
    document.documentElement.dataset.motion=reduced?'reduce':'full'
  },[reduced])

  function toggle(){
    const next=reduced?'full':'reduce'
    localStorage.setItem(storageKey,next)
    setPreference(next)
  }

  return <MotionContext.Provider value={{reduced,toggle}}>{children}</MotionContext.Provider>
}

export function useMotion(){return useContext(MotionContext)}
