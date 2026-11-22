import {useLanguage} from './language'
import React,{useEffect,useRef,useState} from 'react'

export const signupSiteKey=import.meta.env.VITE_TURNSTILE_SITE_KEY
export const captchaProtection=import.meta.env.VITE_TURNSTILE_PROTECTION==='true'
export const visitProofKey='mambo.visit-proof'
export function validVisitProof(proof){
  return typeof proof==='string'&&/^\d{13}\.[0-9a-f-]{36}\.[a-f0-9]{64}$/.test(proof)&&Number(proof.split('.')[0])>Date.now()
}
export function readVisitProof(){
  try{
    const proof=sessionStorage.getItem(visitProofKey)
    return validVisitProof(proof)?proof:null
  }catch{return null}
}
let scriptPromise

function loadTurnstile(){
  if(window.turnstile)return Promise.resolve(window.turnstile)
  if(!scriptPromise){
    scriptPromise=new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async=true
      script.onload=()=>resolve(window.turnstile)
      script.onerror=()=>{script.remove();reject(new Error('Turnstile unavailable'))}
      document.head.append(script)
    }).catch(error=>{
      scriptPromise=undefined
      throw error
    })
  }
  return scriptPromise
}

export function SignupCaptcha({onToken,attempt,action='signup'}){
 const {tr}=useLanguage()

  const container=useRef(null)
  const [failed,setFailed]=useState(false)
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let active=true,widget
    onToken('')
    loadTurnstile().then(turnstile=>{
      if(!active)return
      widget=turnstile.render(container.current,{
        sitekey:signupSiteKey,action,size:window.matchMedia('(max-width: 380px)').matches?'compact':'flexible',
        callback:token=>{setFailed(false);onToken(token)},
        'expired-callback':()=>onToken(''),
        'error-callback':()=>{onToken('');setFailed(true)},
      })
    }).catch(()=>{if(active)setFailed(true)})
    return ()=>{
      active=false
      if(widget!==undefined)window.turnstile.remove(widget)
    }
  },[onToken,attempt,retry,action])
  return <div><div ref={container}/>{failed&&<button type="button" className="textlink" onClick={()=>{onToken('');setFailed(false);setRetry(n=>n+1)}}>{tr("Thử lại xác minh CAPTCHA")}</button>}</div>
}
