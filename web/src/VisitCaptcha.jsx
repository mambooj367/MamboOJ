import React,{useEffect,useState} from 'react'
import {accountRequest} from './Account'
import {BrandLogo} from './BrandLogo'
import {captchaProtection,SignupCaptcha,signupSiteKey,readVisitProof,validVisitProof,visitProofKey} from './SignupCaptcha'
import {useLanguage} from './language'
import {Alert,Link} from './ui'
import {readRoute} from './api'
import {PolicyLinks,SitePolicy,policyTitles} from './SitePolicies'

function readPolicyPage(){
  const [page]=readRoute().parts
  return Object.hasOwn(policyTitles,page)?page:null
}

export function VisitCaptcha({children}){
  const {tr}=useLanguage()
  const [passed,setPassed]=useState(()=>Boolean(readVisitProof()))
  const [policyPage,setPolicyPage]=useState(readPolicyPage)
  const [token,setToken]=useState(''),[attempt,setAttempt]=useState(0)
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  useEffect(()=>{
    const update=()=>setPolicyPage(readPolicyPage())
    window.addEventListener('hashchange',update)
    window.addEventListener('popstate',update)
    return ()=>{
      window.removeEventListener('hashchange',update)
      window.removeEventListener('popstate',update)
    }
  },[])
  if(!captchaProtection||passed)return children
  if(policyPage)return <main className="main">
    <Link className="textlink" to="">‹ {tr('Về tổng quan')}</Link>
    <SitePolicy page={policyPage}/>
    <footer><PolicyLinks/></footer>
  </main>

  async function verify(event){
    event.preventDefault()
    if(!token||busy)return
    setBusy(true);setError('')
    try{
      const result=await accountRequest({action:'visit',captcha:token})
      if(!result?.ok||!validVisitProof(result.visitProof))throw new Error('Xác minh CAPTCHA chưa thành công. Hãy thử lại.')
      try{sessionStorage.setItem(visitProofKey,result.visitProof)}catch{}
      setPassed(true)
    }catch(error){
      setError(error.message);setToken('');setAttempt(value=>value+1)
    }finally{setBusy(false)}
  }

  return <main className="visit-gate">
    <form className="panel article form-stack" onSubmit={verify}>
      <h1><BrandLogo/></h1>
      <p>{tr('Xác minh CAPTCHA để vào MamboOJ.')}</p>
      {signupSiteKey?<SignupCaptcha onToken={setToken} attempt={attempt} action="visit"/>:<Alert>{tr('CAPTCHA chưa được cấu hình.')}</Alert>}
      <Alert>{tr(error)}</Alert>
      <button className="button" disabled={!token||busy}>{tr(busy?'Đang xử lý…':'Vào MamboOJ')}</button>
      <PolicyLinks/>
    </form>
  </main>
}
