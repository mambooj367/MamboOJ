import React,{useEffect,useRef,useState} from 'react'
import {useLanguage} from './language'
import {Alert,Icon,Link,PageTitle} from './ui'

const endpoint='http://127.0.0.1:38947'
const keyPattern=/^[a-f0-9]{64}$/
const encoder=new TextEncoder()
const disconnect='Không kết nối được bộ khởi động cục bộ.'
const actionError='Bộ khởi động không đổi được trạng thái Judge Worker.'

// Remove the legacy plaintext copy. Pair again to save a non-extractable key.
try{localStorage.removeItem('mambo.judge-launcher-key')}catch{}

async function pairingStore(mode,operation){
  const database=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('mambo-judge-launcher',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('pairing')
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
  try{
    return await new Promise((resolve,reject)=>{
      const transaction=database.transaction('pairing',mode)
      const request=operation(transaction.objectStore('pairing'))
      transaction.oncomplete=()=>resolve(request.result)
      transaction.onabort=()=>reject(transaction.error)
    })
  }finally{database.close()}
}
function fromHex(hex){
  return Uint8Array.from(hex.match(/.{2}/g),byte=>parseInt(byte,16))
}
function toHex(bytes){
  return Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('')
}
function message(...fields){
  return encoder.encode(['mambo-judge-launcher-v1',...fields].join('\n'))
}

async function launcherRequest(key,path,credentials){
  const time=String(Date.now())
  const nonce=toHex(crypto.getRandomValues(new Uint8Array(16)))
  const signature=await crypto.subtle.sign('HMAC',key,message('request',path,time,nonce))
  const response=await fetch(endpoint+path,{
    method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
    targetAddressSpace:'loopback',signal:AbortSignal.timeout(credentials?100000:3000),
    headers:{'X-Mambo-Time':time,'X-Mambo-Nonce':nonce,'X-Mambo-Proof':toHex(new Uint8Array(signature)),...credentials},
  })
  const text=await response.text()
  const proof=response.headers.get('X-Mambo-Proof')
  if(!proof||!keyPattern.test(proof)||!await crypto.subtle.verify(
    'HMAC',key,fromHex(proof),message('response',nonce,String(response.status),text)
  ))throw new Error(disconnect)
  if(response.status===403)throw new Error('Tài khoản chưa được phép điều khiển trình chấm.')
  if(response.status===429)throw new Error('Chờ vài giây trước khi thử lại.')
  if(!response.ok)throw new Error(actionError)
  return JSON.parse(text).state
}

export function useJudgeLauncher({session,profile,health}){
  const owner=Boolean(session?.user.id&&profile?.id===session.user.id&&profile?.enabled&&profile?.is_admin&&
    profile?.username?.toLowerCase()==='mambo367')
  const [key,setKey]=useState(null),[device,setDevice]=useState(null)
  const [action,setAction]=useState(''),[pending,setPending]=useState(0),[note,setNote]=useState('')
  const activeRequest=useRef(false)
  const visible=Boolean(owner&&key&&device?.key===key)
  const online=Boolean(health.data?.online)

  useEffect(()=>{
    if(!owner){setKey(null);setDevice(null);return}
    let live=true
    pairingStore('readonly',store=>store.get('device')).then(stored=>{
      if(live&&stored instanceof CryptoKey&&!stored.extractable&&stored.algorithm.name==='HMAC'){
        setKey(current=>current||stored)
      }
    }).catch(()=>{})
    return ()=>{live=false}
  },[owner])

  useEffect(()=>{
    if(!owner||!key)return
    let live=true
    const check=async()=>{
      try{
        const state=await launcherRequest(key,'/status')
        if(live)setDevice({key,state})
      }catch{
        if(live)setDevice(null)
      }
    }
    const focused=()=>{if(!document.hidden)void check()}
    void check()
    window.addEventListener('focus',focused)
    const timer=setInterval(focused,15000)
    return ()=>{live=false;clearInterval(timer);window.removeEventListener('focus',focused)}
  },[owner,key])

  useEffect(()=>{
    if(!pending)return
    if(!visible){
      setPending(0)
      return
    }
    if(device.state==='failed'){
      setNote(actionError)
      setPending(0)
      return
    }
    const update=async()=>{
      health.refresh()
      try{
        const state=await launcherRequest(key,'/status')
        if(live)setDevice({key,state})
      }catch{}
    }
    if(online&&device.state==='running'){
      setPending(0)
      return
    }
    let live=true
    const poll=setInterval(update,3000)
    const timeout=setTimeout(()=>{
      setNote('Judge Worker chưa gửi tín hiệu sau khi bật.')
      setPending(0)
    },Math.max(0,pending-Date.now()))
    return ()=>{live=false;clearInterval(poll);clearTimeout(timeout)}
  },[pending,visible,online,device?.state,key])

  async function pair(code){
    if(!owner)throw new Error('Tài khoản chưa được phép điều khiển trình chấm.')
    if(!keyPattern.test(code))throw new Error('Mã ghép nối phải có 64 ký tự hệ thập lục phân.')
    const imported=await crypto.subtle.importKey('raw',fromHex(code),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
    let state
    try{state=await launcherRequest(imported,'/status')}catch{throw new Error(disconnect)}
    try{await pairingStore('readwrite',store=>store.put(imported,'device'))}catch{
      throw new Error('Trình duyệt không lưu được ghép nối.')
    }
    setDevice({key:imported,state})
    setKey(imported)
  }

  const running=device?.state==='running'
  const working=Boolean(action)||['starting','stopping'].includes(device?.state)
  async function toggle(){
    if(!visible||!session?.access_token||working||activeRequest.current)return
    const next=running?'stop':'start'
    activeRequest.current=true
    setAction(next)
    setNote('Chờ xác nhận trên Windows…')
    try{
      await launcherRequest(key,'/status')
      const state=await launcherRequest(key,'/'+next,{
        Authorization:'Bearer '+session.access_token,
        apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      })
      if(state==='declined'){
        setNote('Đã hủy thao tác trên Windows.')
        return
      }
      setDevice({key,state})
      setPending(next==='start'?Date.now()+90000:0)
      setNote(next==='stop'?'Đã tắt Judge Worker trên máy này.':'')
      health.refresh()
    }catch(error){
      setNote(error instanceof TypeError||error?.name==='TimeoutError'?disconnect:error.message||actionError)
    }finally{
      activeRequest.current=false
      setAction('')
    }
  }

  return {owner,visible,running,working,note,dismissNote:()=>setNote(''),toggle,pair}
}

export function JudgePowerButton({launcher}){
  const {tr}=useLanguage()
  if(!launcher.owner)return null
  if(!launcher.visible){
    const label=tr('Ghép nối trình chấm')
    return <Link className="icon-btn judge-power" to="judge-launcher" title={label} aria-label={label}>
      <Icon name="power" size={15}/>
    </Link>
  }
  const label=launcher.running?'Tắt trình chấm':'Bật trình chấm'
  return <button className="icon-btn judge-power" type="button" title={tr(label)} aria-label={tr(label)}
    aria-busy={launcher.working} aria-pressed={launcher.running} disabled={launcher.working}
    onClick={launcher.toggle}>
    <Icon name="power" size={15}/>
  </button>
}

export function JudgeLauncherSetup({launcher,loading}){
  const {tr}=useLanguage()
  const [code,setCode]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false)
  async function submit(event){
    event.preventDefault()
    if(busy)return
    setBusy(true)
    setNote('')
    try{
      await launcher.pair(code.trim().toLowerCase())
      setCode('')
      setNote('Đã ghép nối trình chấm trên thiết bị này.')
    }catch(error){setNote(error.message)}
    finally{setBusy(false)}
  }

  return <>
    <PageTitle title={tr('Ghép nối trình chấm')}/>
    {loading?<p>{tr('Đang tải…')}</p>:launcher.owner
      ?<form className="panel submit-panel form-stack" onSubmit={submit}>
        <p>{tr('Dán mã do bộ khởi động trên máy Windows này cấp. Nếu trình duyệt hỏi, hãy cho MamboOJ truy cập kết nối cục bộ.')}</p>
        <label>{tr('Mã ghép nối')}<input type="password" value={code} maxLength={64} autoComplete="off" spellCheck={false}
          required onChange={event=>setCode(event.target.value)}/></label>
        <div className="inline"><button type="submit" className="button" disabled={busy||!code.trim()}>{tr('Ghép nối')}</button>
          <Link className="textlink" to="">{tr('Về tổng quan')}</Link></div>
        <div role="status">{note&&tr(note)}</div>
      </form>
      :<Alert>{tr('Đăng nhập tài khoản quản trị Mambo367 để ghép nối thiết bị.')}</Alert>}
  </>
}
