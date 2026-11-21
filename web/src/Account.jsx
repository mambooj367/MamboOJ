import {useLanguage} from './language'
import React,{useState} from 'react'
import {db,go,rpc,useLoad,value} from './api'
import {Alert,Link,MemberName,PageTitle} from './ui'
import {captchaProtection,readVisitProof,SignupCaptcha,signupSiteKey,visitProofKey} from './SignupCaptcha'

const titles={
  login:'Đăng nhập', signup:'Đăng ký', activate:'Xác nhận tài khoản',
  reset:'Đặt lại mật khẩu', 'forgot-password':'Quên mật khẩu', 'forgot-username':'Quên tên đăng nhập',
}
const notices={
  'forgot-password':'Nếu tên đăng nhập và email khớp, bạn sẽ nhận được liên kết đặt lại mật khẩu.',
  'forgot-username':'Nếu email này có tài khoản, bạn sẽ nhận được danh sách tên đăng nhập.',
  registered:'Đã tạo tài khoản. Bạn có thể đăng nhập ngay. Tài khoản sẽ tự xóa nếu chưa được duyệt sau 7 ngày.',
  activated:'Đã tạo tài khoản. Bạn có thể đăng nhập và chờ quản trị viên duyệt quyền tham gia.',
  reset:'Đã cập nhật mật khẩu. Hãy đăng nhập bằng mật khẩu mới.',
}
const errors={
  invalid_login:'Tên đăng nhập hoặc mật khẩu không đúng.',
  invalid_input:'Hãy kiểm tra lại thông tin đã nhập.',
  username_taken:'Tên đăng nhập đã được sử dụng.',
  invalid_link:'Liên kết đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu liên kết mới.',
  invalid_password:'Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte khi mã hóa UTF-8.',
  activation_failed:'Không thể tạo tài khoản. Hãy thử lại sau.',
  captcha_failed:'Xác minh CAPTCHA chưa thành công. Hãy thử lại.',
  visit_expired:'Vui lòng tải lại trang để xác minh CAPTCHA khi vào web.',
  submit_signin:'Hãy đăng nhập lại để nộp bài.',
  reset_failed:'Không thể đặt lại mật khẩu. Hãy yêu cầu liên kết mới và thử mật khẩu khác.',
  mail_unavailable:'MamboOJ hiện chưa gửi được email. Hãy thử lại sau.',
  rate_limited:'Có quá nhiều yêu cầu. Hãy thử lại sau vài phút.',
  unavailable:'Dịch vụ tài khoản chưa phản hồi. Hãy thử lại sau.',
}
const knownModes=new Set(Object.keys(titles))
const modesWithToken=new Set(['activate','reset'])

export async function accountRequest(body){
  const {data,error}=await db.functions.invoke('mambo-account',{body})
  if(!error)return data
  const details=await error.context?.json?.().catch(()=>null)
  throw new Error(Object.hasOwn(errors,details?.error)?errors[details.error]:errors.unavailable)
}

export function Account({session,profile,mode,params}){
 const {tr}=useLanguage()

  const current=knownModes.has(mode)?mode:'login'
  const finish=modesWithToken.has(current)
  const signup=current==='signup'
  const showSignupCaptcha=signup&&!captchaProtection&&Boolean(signupSiteKey)
  const login=current==='login'
  const next=params.get('next')
  const safeNext=/^(submit|problems|submissions|contests|profile)(\/[A-Za-z0-9_-]+)?(\?contest=[A-Za-z0-9_-]+)?$/.test(next||'')?next:'profile'
  const accountPath=target=>'account'+(target==='login'?'':'/'+target)+(next?'?next='+encodeURIComponent(safeNext):'')
  const [note,setNote]=useState(''),[pending,setPending]=useState(false)
  const [captcha,setCaptcha]=useState(''),[captchaAttempt,setCaptchaAttempt]=useState(0)
  const signedInId=session?.user.id
  const username=useLoad(()=>signedInId&&db?rpc('my_username'):null,[signedInId])
  const token=finish?params.get('token'):null
  const hasToken=!finish||/^[a-f0-9]{40,128}$/.test(token||'')

  async function submit(event){
    event.preventDefault()
    if(pending||(showSignupCaptcha&&!captcha))return
    const form=new FormData(event.currentTarget)
    if((finish||signup)&&form.get('password')!==form.get('repeatPassword')){
      setNote(tr("Hai mật khẩu chưa khớp."))
      return
    }
    const visitProof=signup&&captchaProtection?readVisitProof():null
    if(signup&&captchaProtection&&!visitProof){setNote(errors.visit_expired);return}
    setPending(true)
    setNote('')
    const body={action:current}
    for(const field of ['username','password','email']){
      if(form.has(field))body[field]=form.get(field)
    }
    if(finish)body.token=token
    if(visitProof)body.visitProof=visitProof
    if(showSignupCaptcha)body.captcha=captcha
    try{
      const result=await accountRequest(body)
      if(login){
        await value(db.auth.setSession(result))
        go(safeNext)
      }else if(signup){
        go('account?result=registered'+(next?'&next='+encodeURIComponent(safeNext):''))
      }else if(finish){
        go('account?result='+(current==='activate'?'activated':'reset'))
      }else{
        setNote(notices[current])
      }
    }catch(error){
      setNote(error.message)
      if(error.message===errors.visit_expired)sessionStorage.removeItem(visitProofKey)
      if(showSignupCaptcha){setCaptcha('');setCaptchaAttempt(n=>n+1)}
    }finally{setPending(false)}
  }

  async function logout(){
    try{await value(db.auth.signOut());go('')}
    catch(error){setNote(error.message)}
  }

  const result=params.get('result')
  const showUsername=login||signup||current==='forgot-password'
  return <><PageTitle title={tr("Tài khoản")}/><section className="panel narrow article">
    {!db?<Alert>{tr("Website chưa kết nối Supabase. Tài khoản và bài nộp khả dụng sau khi thiết lập kết nối.")}</Alert>:session&&!finish?
      <><h2><MemberName member={profile} fallback={tr("Tài khoản MamboOJ")}/></h2>
        {username.data&&<p>{tr("Tên đăng nhập ")}<strong>{username.data}</strong></p>}
        <div className="inline"><Link className="button" to={safeNext}>{tr("Tiếp tục")}</Link><button className="button secondary" onClick={logout}>{tr("Đăng xuất")}</button></div></>:
      <>
        {(login||signup)?<div className="tabs">
          <Link className={login?'active':undefined} to={accountPath('login')}>{tr("Đăng nhập")}</Link>
          <Link className={signup?'active':undefined} to={accountPath('signup')}>{tr("Đăng ký")}</Link>
        </div>:<h2>{tr(titles[current])}</h2>}
        {(result==='registered'||result==='activated'||result==='reset')&&<Alert>{tr(notices[result])}</Alert>}
        {signup&&<p>{tr("Tài khoản cần được quản trị viên duyệt trong 7 ngày. Hãy lưu mật khẩu vì tài khoản này không có email khôi phục.")}</p>}
        {hasToken?<form className="form-stack" onSubmit={submit}>
          {showUsername&&<label>{tr("Tên đăng nhập ")}<input name="username" required maxLength={signup?32:48} autoComplete="username" autoCapitalize="none" spellCheck={false}
              pattern={signup?'[A-Za-z0-9][A-Za-z0-9_\\-]{2,31}':undefined} aria-describedby={signup?'username-help':undefined}/>
            {signup&&<small id="username-help">{tr("3–32 ký tự, gồm chữ cái tiếng Anh, số, gạch dưới hoặc gạch ngang. Bắt đầu bằng chữ hoặc số.")}</small>}
          </label>}
          {!login&&!finish&&!signup&&<label>Email<input name="email" type="email" maxLength={254} required autoComplete="email"/></label>}
          {(login||finish||signup)&&<label>{finish?tr("Mật khẩu mới"):tr("Mật khẩu")}
            <input name="password" type="password" minLength={finish||signup?8:undefined} required autoComplete={login?'current-password':'new-password'}/>
          </label>}
          {(finish||signup)&&<label>{tr("Nhập lại mật khẩu")}<input name="repeatPassword" type="password" required autoComplete="new-password"/></label>}
          {showSignupCaptcha&&<SignupCaptcha onToken={setCaptcha} attempt={captchaAttempt}/>}
          <button disabled={pending||(showSignupCaptcha&&!captcha)} className="button">{pending?tr("Đang xử lý…"):login?tr("Đăng nhập"):finish?tr("Lưu mật khẩu"):signup?tr("Tạo tài khoản"):tr("Gửi email")}</button>
        </form>:<Alert>{tr(errors.invalid_link)}</Alert>}
        <div className="inline account-links">
          {login?<><Link className="textlink" to={accountPath('forgot-password')}>{tr("Quên mật khẩu")}</Link><Link className="textlink" to={accountPath('forgot-username')}>{tr("Quên tên đăng nhập")}</Link></>:
            !signup&&<Link className="textlink" to={accountPath('login')}>{tr("Về đăng nhập")}</Link>}
          {finish&&<Link className="textlink" to={accountPath(current==='activate'?'signup':'forgot-password')}>{tr("Yêu cầu liên kết mới")}</Link>}
        </div>
      </>}
    <Alert>{tr(note)}</Alert>
  </section></>
}
