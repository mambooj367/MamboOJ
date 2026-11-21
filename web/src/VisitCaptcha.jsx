import React,{useState} from 'react'
import {accountRequest} from './Account'
import {captchaProtection,SignupCaptcha,signupSiteKey,readVisitProof,validVisitProof,visitProofKey} from './SignupCaptcha'
import {useLanguage} from './language'
import {Alert} from './ui'

export function VisitCaptcha({children}){
  const {tr}=useLanguage()
  const [passed,setPassed]=useState(()=>Boolean(readVisitProof()))
  const [token,setToken]=useState(''),[attempt,setAttempt]=useState(0)
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  if(!captchaProtection||passed)return children

  async function verify(event){
    event.preventDefault()
    if(!token||busy)return
    setBusy(true);setError('')
    try{
      const result=await accountRequest({action:'visit',captcha:token})
      if(!result?.ok||!validVisitProof(result.visitProof))throw new Error('Xác minh CAPTCHA chưa thành công. Hãy thử lại.')
      sessionStorage.setItem(visitProofKey,result.visitProof)
      setPassed(true)
    }catch(error){
      setError(error.message);setToken('');setAttempt(value=>value+1)
    }finally{setBusy(false)}
  }

  return <main className="visit-gate">
    <form className="panel article form-stack" onSubmit={verify}>
      <h1>MamboOJ</h1>
      <p>{tr('Xác minh CAPTCHA để vào MamboOJ.')}</p>
      {signupSiteKey?<SignupCaptcha onToken={setToken} attempt={attempt} action="visit"/>:<Alert>{tr('CAPTCHA chưa được cấu hình.')}</Alert>}
      <Alert>{tr(error)}</Alert>
      <button className="button" disabled={!token||busy}>{tr(busy?'Đang xử lý…':'Vào MamboOJ')}</button>
    </form>
  </main>
}
