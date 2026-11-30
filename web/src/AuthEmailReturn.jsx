import React,{useState} from 'react'
import {accountRequest} from './Account'
import {db,href} from './api'
import {useLanguage} from './language'
import {Alert,PageTitle} from './ui'

export function AuthEmailReturn({proof}){
  const {tr}=useLanguage()
  const [pending,setPending]=useState(false)
  const [note,setNote]=useState('')
  const [complete,setComplete]=useState(false)
  const [username,setUsername]=useState('')
  const {purpose,accessToken,refreshToken}=proof
  const usernameOnly=purpose==='username'
  const signup=purpose==='signup'

  async function submit(event){
    event.preventDefault()
    if(pending)return
    const form=new FormData(event.currentTarget)
    const password=form.get('password')
    if(!usernameOnly&&password!==form.get('repeatPassword')){
      setNote('Hai mật khẩu chưa khớp.')
      return
    }
    setPending(true)
    setNote('')
    try{
      const result=await accountRequest({action:'finish-email-auth',purpose,refreshToken,password},accessToken)
      if(usernameOnly)setUsername(result.username)
      setComplete(true)
    }catch(error){setNote(error.message)}
    finally{setPending(false)}
  }

  const heading=usernameOnly?'Quên tên đăng nhập':signup?'Xác nhận tài khoản':'Đặt lại mật khẩu'
  const retry=signup?'resend-confirmation':usernameOnly?'forgot-username':'forgot-password'
  const result=signup?'Đã xác nhận email và lưu mật khẩu. Quản trị viên sẽ duyệt quyền thành viên.':
    'Đã cập nhật mật khẩu. Hãy đăng nhập bằng mật khẩu mới.'
  return <main className="main account-email">
    <PageTitle title={tr(heading)}/>
    <section className="panel article">
      {complete?usernameOnly?<p>{tr('Tên đăng nhập')} <strong>{username}</strong></p>:<Alert>{tr(result)}</Alert>:
        db&&accessToken&&refreshToken?<form className="form-stack" onSubmit={submit}>
          {!usernameOnly&&<>
            <label>{tr('Mật khẩu mới')}<input name="password" type="password" minLength={6} autoComplete="new-password" required/></label>
            <label>{tr('Nhập lại mật khẩu')}<input name="repeatPassword" type="password" autoComplete="new-password" required/></label>
            <small>{tr('Mật khẩu cần có chữ cái, chữ số và ký tự đặc biệt, dài ít nhất 6 ký tự và tối đa 72 byte UTF-8.')}</small>
          </>}
          <button className="button" disabled={pending}>{tr(pending?'Đang xử lý…':usernameOnly?'Hiển thị tên đăng nhập':'Lưu mật khẩu')}</button>
        </form>:<Alert>{tr('Liên kết đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu liên kết mới.')}</Alert>}
      <Alert>{tr(note)}</Alert>
      <div className="inline">
        <a className="textlink" href={href('account')}>{tr('Về đăng nhập')}</a>
        {!complete&&<a className="textlink" href={href('account/'+retry)}>{tr('Yêu cầu liên kết mới')}</a>}
        {!complete&&signup&&<a className="textlink" href={href('account/forgot-password')}>{tr('Quên mật khẩu')}</a>}
      </div>
    </section>
  </main>
}
