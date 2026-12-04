import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {useLanguage} from '../web/src/language'
import {Alert,Icon} from '../web/src/ui'
import release from './release.json'
import {BrandLogo} from '../web/src/BrandLogo'
import brandIcon from '../branding/masters/icon.png'

const labels={
  idle:'Chưa kiểm tra',checking:'Đang kiểm tra…',current:'Đã là phiên bản mới nhất',
  available:'Có bản cập nhật',downloading:'Đang tải xuống…',verifying:'Đang xác minh…',
  ready:'Sẵn sàng cài đặt',failed:'Cập nhật thất bại',offline:'Ngoại tuyến',installing:'Đang chuẩn bị cài đặt…',
}

const errors={
  configuration:'Bản này chưa được cấu hình khóa cập nhật.',
  offline:'Không thể kết nối. Bạn vẫn có thể dùng ứng dụng ngoại tuyến.',
  server:'Máy chủ cập nhật chưa phản hồi. Hãy thử lại sau.',
  manifest:'Thông tin bản cập nhật không hợp lệ.',
  signature:'Chữ ký bản cập nhật không hợp lệ.',
  checksum:'Tệp tải về không khớp mã kiểm tra SHA-256.',
  install:'Không thể thay tệp ứng dụng. Kiểm tra quyền ghi vào thư mục chứa file EXE rồi thử lại.',
  restored:'Lần cập nhật trước không hoàn tất. Bạn đang dùng phiên bản trước.',
}

async function request(action,signal){
  const response=await fetch('/api/update/'+action,{
    method:action==='status'?'GET':'POST',signal,
    headers:{Authorization:'Bearer '+window.mamboUpdateSession},
  })
  if(!response.ok&&(response.status!==409||action==='store'))throw new Error('update request failed')
  return action==='status'?response.json():null
}

export function useSoftwareUpdate(){
  const channel=window.mamboDistribution||'portable'
  const [state,setState]=useState({status:channel==='portable'?'idle':channel,channel,current:release.version})
  const [error,setError]=useState(false)
  const [pending,setPending]=useState(false)
  async function action(command){
    if(!window.mamboUpdateSession||pending)return
    setPending(true)
    setError(false)
    try{
      await request(command)
      setState(await request('status'))
    }catch{setError(true)}
    finally{setPending(false)}
  }

  useEffect(()=>{
    if(!window.mamboUpdateSession||channel!=='portable')return
    const controller=new AbortController()
    let timer
    async function refresh(){
      let interval=1500
      try{
        const next=await request('status',controller.signal)
        setState(next)
        if(['checking','downloading','verifying','installing'].includes(next.status))interval=350
      }catch{
        // Status polling is local. A transient failure can recover on the next refresh.
      }
      if(!controller.signal.aborted)timer=setTimeout(refresh,interval)
    }
    void request('ready',controller.signal).catch(()=>{})
    void refresh()
    return ()=>{controller.abort();clearTimeout(timer)}
  },[channel])

  return {state,action,pending,error}
}

export function SoftwareUpdate({update,onClose}){
  const {tr,language}=useLanguage()
  const dialog=useRef(null)
  useLayoutEffect(()=>{
    const element=dialog.current
    element.showModal()
    // Apply the transparent starting style before starting the transition.
    getComputedStyle(element).opacity
    element.setAttribute('data-visible','')
  },[])

  function close(event){
    event.preventDefault()
    const element=dialog.current
    if(!element.hasAttribute('data-visible'))return

    element.removeAttribute('data-visible')
    const transitions=element.getAnimations()
    if(!transitions.length){
      element.close()
      return
    }
    void Promise.allSettled(transitions.map(transition=>transition.finished)).then(()=>element.close())
  }

  const {state,action,pending,error}=update
  const {current,latest,status,received=0,bytesPerSec=0}=state
  const hasUpdate=status==='available'||status==='downloading'||status==='verifying'||status==='ready'||status==='installing'
  const busy=['checking','downloading','verifying','installing','ready'].includes(status)
  const size=new Intl.NumberFormat(language,{maximumFractionDigits:1})
  const mib=bytes=>size.format(bytes/(1024*1024))+' MiB'
  const speed=bytes=>bytes<1024*1024?size.format(bytes/1024)+' KiB/s':mib(bytes)+'/s'
  const fraction=latest?.size?Math.min(1,received/latest.size):0
  const log=latest?.changelog?.[language]??latest?.changelog?.en??[]
  const storeEdition=state.channel==='store'
  const linuxEdition=state.channel==='linux'
  const portable=state.channel==='portable'

  return <dialog ref={dialog} className="panel article desktop-update-dialog"
    aria-labelledby="desktop-update-title" onCancel={close} onClose={onClose}>
    <div className="desktop-update">
      <div className="desktop-update-header">
        <div className="desktop-update-brand" aria-label="MamboOJ"><img src={brandIcon} className="desktop-update-brand-icon" alt=""/><BrandLogo/></div>
        <h2 id="desktop-update-title"><Icon name="refresh" size={18}/> {tr('Cập nhật phần mềm')}</h2>
        <button type="button" className="icon-btn" aria-label={tr('Đóng')} title={tr('Đóng')}
          onClick={close}><Icon name="close" size={18}/></button>
      </div>
      <dl>
        <dt>{tr('Bản phân phối')}</dt><dd>{linuxEdition?'Linux x64':storeEdition?'Microsoft Store':'Portable'}</dd>
        <dt>{tr('Phiên bản hiện tại')}</dt><dd>{current}</dd>
        {portable&&<><dt>{tr('Phiên bản mới nhất')}</dt><dd>{latest?.version??'—'}</dd></>}
        {hasUpdate&&latest&&<>
          <dt>{tr('Dung lượng bản cập nhật')}</dt><dd>{mib(latest.size)}</dd>
          <dt>{tr('Ngày phát hành')}</dt><dd>{new Date(latest.releasedAt).toLocaleDateString(language)}</dd>
        </>}
      </dl>
      {portable&&<p role="status">{tr(labels[status])}</p>}
      <Alert>{tr(error?(storeEdition?'Không mở được Microsoft Store. Hãy mở Store từ menu Start.':'Không thể liên lạc với trình cập nhật.'):errors[state.error])}</Alert>
      {hasUpdate&&log.length>0&&<div className="desktop-update-notes">
        <h3>{tr('Thay đổi trong bản cập nhật')}</h3>
        <ul>{log.map((entry,index)=><li key={index}>{entry}</li>)}</ul>
      </div>}
      {(status==='downloading'||status==='verifying')&&<div className="desktop-update-progress">
        <progress aria-label={tr('Tiến trình tải bản cập nhật')} value={fraction} max={1}/>
        <p>{Math.floor(fraction*100)}% · {mib(received)} / {mib(latest.size)} · {speed(bytesPerSec)}</p>
      </div>}
      <div className="inline">
        {linuxEdition?<a className="button" href="https://mambooj.io.vn/#/tools" target="_blank" rel="noreferrer">{tr('Tải bản Linux mới nhất')}</a>:
          storeEdition?<button type="button" className="button" disabled={pending} onClick={()=>action('store')}>{tr('Mở Microsoft Store')}</button>:
          <button type="button" className="button secondary" disabled={pending||busy} onClick={()=>action('check')}>{tr('Kiểm tra cập nhật')}</button>}
        {status==='available'&&<button type="button" className="button" disabled={pending} onClick={()=>action('download')}>{tr('Cập nhật ngay')}</button>}
        {status==='downloading'&&<button type="button" className="button secondary" disabled={pending} onClick={()=>action('cancel')}>{tr('Hủy tải xuống')}</button>}
        {status==='ready'&&<button type="button" className="button" disabled={pending} onClick={()=>action('install')}>{tr('Cài đặt và khởi động lại')}</button>}
        {portable&&(error||status==='failed'||status==='offline')&&<button type="button" className="button" disabled={pending} onClick={()=>action('retry')}>{tr('Thử lại')}</button>}
      </div>
    </div>
  </dialog>
}
