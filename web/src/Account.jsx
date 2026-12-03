import {useLanguage} from './language'
import React,{useState} from 'react'
import {db,go,rpc,useLoad,value} from './api'
import {Alert,Link,MemberName,PageTitle} from './ui'
import {SignupCaptcha,signupSiteKey} from './SignupCaptcha'
import {PolicyLinks} from './SitePolicies'
import {authStorage} from './authStorage'

const titles={
  login:'Đăng nhập', signup:'Đăng ký', activate:'Xác nhận tài khoản',
  reset:'Đặt lại mật khẩu', 'change-password':'Đổi mật khẩu', 'forgot-password':'Quên mật khẩu', 'forgot-username':'Quên tên đăng nhập',
  'resend-confirmation':'Gửi lại email xác nhận',
}
const notices={
  'forgot-password':'Nếu thông tin khớp với một tài khoản, bạn sẽ nhận được liên kết đặt lại mật khẩu qua email.',
  'forgot-username':'Nếu email này có tài khoản, hãy kiểm tra thư để xem tên đăng nhập.',
  'resend-confirmation':'Nếu tài khoản đang chờ xác nhận, bạn sẽ nhận được thư mới.',
  confirmation:'Nếu yêu cầu hợp lệ, bạn sẽ nhận được liên kết xác nhận để đặt mật khẩu. Hãy kiểm tra cả thư rác.',
  registered:'Đã tạo tài khoản. Bạn có thể đăng nhập ngay.',
  activated:'Đã tạo tài khoản. Bạn có thể đăng nhập và chờ quản trị viên duyệt quyền tham gia.',
  reset:'Đã cập nhật mật khẩu. Hãy đăng nhập bằng mật khẩu mới.',
  'email-linked':'Đã xác nhận email liên hệ. Dùng tên đăng nhập và email này để khôi phục mật khẩu.',
  'password-changed':'Đã đổi mật khẩu.',
}
const errors={
  invalid_login:'Tên đăng nhập hoặc mật khẩu không đúng.',
  invalid_input:'Hãy kiểm tra lại thông tin đã nhập.',
  email_already_linked:'Tài khoản này đã có email xác nhận.',
  email_link_invalid:'Liên kết không còn hiệu lực hoặc thuộc tài khoản khác. Hãy mở thư mới nhất và đăng nhập đúng tài khoản.',
  invalid_link:'Liên kết đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu liên kết mới.',
  invalid_password:'Mật khẩu cần có chữ cái, chữ số và ký tự đặc biệt, dài ít nhất 6 ký tự và tối đa 72 byte UTF-8.',
  weak_password:'Mật khẩu này dễ đoán. Hãy chọn một mật khẩu khác.',
  activation_failed:'Không thể tạo tài khoản. Hãy thử lại sau.',
  captcha_failed:'Xác minh CAPTCHA chưa thành công. Hãy thử lại.',
  submit_signin:'Hãy đăng nhập lại để nộp bài.',
  account_signin:'Hãy đăng nhập lại để xác nhận email.',
  reset_failed:'Không thể đặt lại mật khẩu. Hãy yêu cầu liên kết mới và thử mật khẩu khác.',
  mail_unavailable:'MamboOJ hiện chưa gửi được email. Hãy thử lại sau.',
  password_change_failed:'Không thể đổi mật khẩu. Hãy thử lại.',
  rate_limited:'Có quá nhiều yêu cầu. Hãy thử lại sau vài phút.',
  unavailable:'Dịch vụ tài khoản chưa phản hồi. Hãy thử lại sau.',
}
const knownModes=new Set(Object.keys(titles))
const modesWithToken=new Set(['activate','reset'])

export async function accountRequest(body,accessToken){
  const headers=accessToken?{Authorization:'Bearer '+accessToken}:undefined
  const {data,error}=await db.functions.invoke('mambo-account',{body,headers})
  if(!error)return data
  const details=await error.context?.json?.().catch(()=>null)
  throw new Error(Object.hasOwn(errors,details?.error)?errors[details.error]:errors.unavailable)
}

export function Account({session,profile,mode,params}){
 const {tr}=useLanguage()

  const current=knownModes.has(mode)?mode:'login'
  const finish=modesWithToken.has(current)
  const signup=current==='signup'
  const changePassword=current==='change-password'
  const needsNewPassword=finish||changePassword
  const login=current==='login'
  const requiresCaptcha=!finish
  const next=params.get('next')
  const safeNext=/^(submit|problems|submissions|contests|profile)(\/[A-Za-z0-9_-]+)?(\?[^#\r\n]*)?$/.test(next||'')||next==='account/change-password'||
    /^account\/confirm-email\?token=[a-f0-9]{64}$/.test(next||'')?next:'profile'
  const accountPath=target=>'account'+(target==='login'?'':'/'+target)+(next?'?next='+encodeURIComponent(safeNext):'')
  const [note,setNote]=useState(''),[pending,setPending]=useState(false)
  const [remember,setRemember]=useState(()=>authStorage.remember)
  const [captcha,setCaptcha]=useState(''),[captchaAttempt,setCaptchaAttempt]=useState(0)
  const signedInId=session?.user.id
  const username=useLoad(()=>signedInId&&db?rpc('my_username'):null,[signedInId])
  const token=finish?params.get('token'):null
  const hasToken=!finish||(current==='activate'?/^[a-f0-9]{64}$/:/^[a-f0-9]{40,128}$/).test(token||'')

  const checkActivation=current==='activate'&&hasToken&&Boolean(db)
  const activation=useLoad(()=>checkActivation?accountRequest({action:'activation-link-status',token}):null,
    [checkActivation,token])
  const canSubmit=hasToken&&(!checkActivation||activation.data?.available===true)

  async function submit(event){
    event.preventDefault()
    if(!canSubmit||pending||(requiresCaptcha&&!captcha))return
    const form=new FormData(event.currentTarget)
    if(needsNewPassword&&form.get('password')!==form.get('repeatPassword')){
      setNote(tr("Hai mật khẩu chưa khớp."))
      return
    }
    setPending(true)
    setNote('')
    const body={action:current}
    for(const field of ['identifier','username','password','email','currentPassword']){
      if(form.has(field))body[field]=form.get(field)
    }
    if(finish)body.token=token
    if(requiresCaptcha)body.captcha=captcha
    try{
      const result=await accountRequest(body,changePassword?session?.access_token:undefined)
      if(login){
        authStorage.setRemember(remember)
        await value(db.auth.setSession(result))
        go(safeNext)
      }else if(signup){
        go('account?result=confirmation'+(next?'&next='+encodeURIComponent(safeNext):''))
      }else if(changePassword){
        go('account?result=password-changed')
      }else if(finish){
        go('account?result='+(current==='activate'?'activated':'reset'),{replace:true})
      }else{
        setNote(notices[current])
      }
    }catch(error){
      if(checkActivation&&error.message===errors.invalid_link)activation.refresh()
      else setNote(error.message)
    }finally{
      if(requiresCaptcha){setCaptcha('');setCaptchaAttempt(n=>n+1)}
      setPending(false)
    }
  }

  async function logout(){
    try{await value(db.auth.signOut());go('')}
    catch(error){setNote(error.message)}
  }

  const result=params.get('result')
  const accountEmailRequest=signup||current==='forgot-password'||current==='resend-confirmation'
  return <><PageTitle title={tr("Tài khoản")}/><section className="panel narrow article">
    {!db?<Alert>{tr("Website chưa kết nối Supabase. Tài khoản và bài nộp khả dụng sau khi thiết lập kết nối.")}</Alert>:session&&!finish&&!changePassword?
      <><h2><MemberName member={profile} fallback={tr("Tài khoản MamboOJ")}/></h2>
        {['email-linked','password-changed','activated','reset'].includes(result)&&<Alert>{tr(notices[result])}</Alert>}
        {username.data&&<p>{tr("Tên đăng nhập")} <strong>{username.data}</strong></p>}
        <div className="inline"><Link className="button" to={safeNext}>{tr("Tiếp tục")}</Link><Link className="button secondary" to="account/change-password">{tr("Đổi mật khẩu")}</Link><button className="button secondary" onClick={logout}>{tr("Đăng xuất")}</button></div></>:
      changePassword&&!session?<><Alert>{tr("Hãy đăng nhập để đổi mật khẩu.")}</Alert>
        <Link className="button" to="account?next=account%2Fchange-password">{tr("Đăng nhập")}</Link></>:
      <>
        {(login||signup)?<div className="tabs">
          <Link className={login?'active':undefined} to={accountPath('login')}>{tr("Đăng nhập")}</Link>
          <Link className={signup?'active':undefined} to={accountPath('signup')}>{tr("Đăng ký")}</Link>
        </div>:<h2>{tr(titles[current])}</h2>}
        {result==='old-link'&&<Alert>{tr(errors.invalid_link)}</Alert>}
        {result==='old-link'&&current==='resend-confirmation'&&
          <Link className="textlink" to={accountPath('forgot-password')}>{tr("Quên mật khẩu")}</Link>}
        {['confirmation','registered','activated','reset'].includes(result)&&<Alert>{tr(notices[result])}</Alert>}
        {signup&&<><p>{tr("Xác nhận email để đặt mật khẩu. Quản trị viên sẽ duyệt quyền thành viên.")}</p><PolicyLinks/></>}
        {checkActivation&&activation.loading?<p role="status">{tr("Đang kiểm tra liên kết…")}</p>:
          checkActivation&&activation.error?<><Alert>{tr(activation.error)}</Alert>
            <button className="button secondary" type="button" onClick={activation.refresh}>{tr("Kiểm tra lại")}</button></>:
          canSubmit?<form className="form-stack" onSubmit={submit}>
          {login&&<label>{tr("Tên đăng nhập")}<input name="identifier" required maxLength={48}
            autoComplete="username" autoCapitalize="none" spellCheck={false}/></label>}
          {accountEmailRequest&&<label>{tr("Tên đăng nhập")}<input name="username" required maxLength={current==='forgot-password'?48:32} autoComplete="username" autoCapitalize="none" spellCheck={false}
              pattern={current==='forgot-password'?'[A-Za-z0-9][A-Za-z0-9_\\-]{2,47}':'[A-Za-z0-9][A-Za-z0-9_\\-]{2,31}'} aria-describedby={signup?'username-help':undefined}/>
            {signup&&<small id="username-help">{tr("3–32 ký tự, gồm chữ cái tiếng Anh, số, gạch dưới hoặc gạch ngang. Bắt đầu bằng chữ hoặc số.")}</small>}
          </label>}
          {!login&&!needsNewPassword&&<label>{tr("Email liên hệ")}<input name="email" type="email" maxLength={254} required autoComplete="email"/></label>}
          {changePassword&&<label>{tr("Mật khẩu hiện tại")}
            <input name="currentPassword" type="password" required autoComplete="current-password"/>
          </label>}
          {(login||needsNewPassword)&&<label>{needsNewPassword?tr("Mật khẩu mới"):tr("Mật khẩu")}
            <input name="password" type="password" minLength={login?undefined:6} required autoComplete={login?'current-password':'new-password'} aria-describedby={login?undefined:'password-help'}/>
            {!login&&<small id="password-help">{tr(errors.invalid_password)}</small>}
          </label>}
          {login&&<label className="remember-login inline"><input type="checkbox" checked={remember} disabled={pending} onChange={event=>setRemember(event.target.checked)}/><span>{tr('Ghi nhớ đăng nhập')}</span></label>}
          {needsNewPassword&&<label>{tr("Nhập lại mật khẩu")}<input name="repeatPassword" type="password" required autoComplete="new-password"/></label>}
          {requiresCaptcha&&(signupSiteKey?<SignupCaptcha action={current} onToken={setCaptcha} attempt={captchaAttempt}/>:<Alert>{tr('CAPTCHA chưa được cấu hình.')}</Alert>)}
          <button disabled={pending||(requiresCaptcha&&!captcha)} className="button">{pending?tr("Đang xử lý…"):login?tr("Đăng nhập"):current==='activate'?tr("Tạo tài khoản"):needsNewPassword?tr("Lưu mật khẩu"):tr("Gửi email")}</button>
        </form>:<Alert>{tr(errors.invalid_link)}</Alert>}
        <div className="inline account-links">
          {login?<><Link className="textlink" to={accountPath('forgot-password')}>{tr("Quên mật khẩu")}</Link><Link className="textlink" to={accountPath('forgot-username')}>{tr("Quên tên đăng nhập")}</Link></>:
            !signup&&<Link className="textlink" to={accountPath('login')}>{tr("Về đăng nhập")}</Link>}
          {(login||signup)&&<Link className="textlink" to={accountPath('resend-confirmation')}>{tr("Gửi lại email xác nhận")}</Link>}
          {finish&&<Link className="textlink" to={accountPath(current==='activate'?'resend-confirmation':'forgot-password')}>{tr("Yêu cầu liên kết mới")}</Link>}
        </div>
      </>}
    <Alert>{tr(note)}</Alert>
  </section></>
}
