import React,{useEffect,useState} from 'react'
import {accountRequest} from './Account'
import {db,go,value} from './api'
import {SignupCaptcha,signupSiteKey} from './SignupCaptcha'
import {useLanguage} from './language'
import {Alert,Link,PageTitle} from './ui'

export function AccountEmail({session,token,checking,failed,refresh}){
  const {tr}=useLanguage()
  const [sent,setSent]=useState(false)
  const [pending,setPending]=useState(false)
  const [note,setNote]=useState('')
  const [captcha,setCaptcha]=useState(''),[captchaAttempt,setCaptchaAttempt]=useState(0)
  const confirming=token!==null
  const validToken=confirming&&/^[a-f0-9]{64}$/.test(token)

  useEffect(()=>{
    if(!session||confirming)return
    function check(){if(!document.hidden)refresh()}
    window.addEventListener('focus',check)
    document.addEventListener('visibilitychange',check)
    const timer=setInterval(check,15000)
    return ()=>{
      window.removeEventListener('focus',check)
      document.removeEventListener('visibilitychange',check)
      clearInterval(timer)
    }
  },[session,confirming,refresh])

  async function verify(event){
    event.preventDefault()
    if(pending||!confirming&&!captcha)return
    const form=new FormData(event.currentTarget)
    const address=String(form.get('email')??'').trim().toLowerCase()
    if(!confirming&&address!==String(form.get('repeatEmail')).trim().toLowerCase()){
      setNote('Hai địa chỉ email chưa khớp.')
      return
    }
    setNote('')
    setPending(true)
    try{
      await accountRequest(confirming?{action:'confirm-email',token}:{action:'link-email',email:address,captcha},session?.access_token)
      if(confirming){
        refresh()
        go('account?result=email-linked',{replace:true})
      }else{
        setSent(true)
        setNote('Đã gửi thư xác nhận. Mở liên kết trong thư để tiếp tục. Hãy kiểm tra cả thư rác.')
      }
    }catch(error){
      setNote(error.message)
      if(!confirming)refresh()
    }finally{
      if(!confirming){setCaptcha('');setCaptchaAttempt(n=>n+1)}
      setPending(false)
    }
  }

  async function signOut(){
    try{
      await value(db.auth.signOut())
      if(!confirming)go('account')
    }catch(error){setNote(error.message)}
  }

  return <main className="main account-email">
    <PageTitle title={tr('Xác nhận email')}/>
    <section className="panel article">
      {checking?<p role="status">{tr('Đang tải…')}</p>:confirming&&!validToken?
        <Alert>{tr('Liên kết không còn hiệu lực hoặc thuộc tài khoản khác. Hãy mở thư mới nhất và đăng nhập đúng tài khoản.')}</Alert>
        :confirming&&!session?<><p>{tr('Đăng nhập bằng tài khoản đã yêu cầu liên kết email để tiếp tục.')}</p>
          <Link className="button" to={'account?next='+encodeURIComponent('account/confirm-email?token='+token)}>{tr('Đăng nhập')}</Link>
        </>:<>
          <p>{tr(confirming?'Xác nhận để dùng email này cho tài khoản đang đăng nhập.':'Thêm và xác nhận email để tiếp tục sử dụng MamboOJ.')}</p>
          <form className="form-stack" onSubmit={verify}>
            {!confirming&&<>
              <label>Email<input name="email" type="email" required maxLength={254} autoComplete="email" disabled={pending}
                onChange={()=>{setSent(false);setNote('')}}/></label>
              <label>{tr('Nhập lại email')}<input name="repeatEmail" type="email" required maxLength={254} autoComplete="off" disabled={pending}/></label>
            </>}
            {!confirming&&(signupSiteKey?
              <SignupCaptcha action="link-email" onToken={setCaptcha} attempt={captchaAttempt}/>:
              <Alert>{tr('CAPTCHA chưa được cấu hình.')}</Alert>)}
            <button className="button" disabled={pending||!confirming&&!captcha}>{tr(pending?'Đang xử lý…':confirming?'Xác nhận email':sent?'Gửi lại thư xác nhận':'Gửi thư xác nhận')}</button>
          </form>
        </>}
      {failed&&!confirming&&<><Alert>{tr('Không kiểm tra được trạng thái email. Hãy thử lại.')}</Alert>
        <button className="button secondary" type="button" onClick={refresh}>{tr('Kiểm tra lại')}</button></>}
      <Alert>{tr(note)}</Alert>
      {(session||confirming&&!validToken)&&<div className="inline">
        {confirming&&<Link className="textlink" to="account">{tr('Về trang tài khoản')}</Link>}
        {session&&<button className="textlink" type="button" onClick={signOut}>{tr('Đăng xuất')}</button>}
      </div>}
    </section>
  </main>
}
