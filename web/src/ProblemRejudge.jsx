import React,{useRef,useState} from 'react'
import {db} from './api'
import {useLanguage} from './language'

export function ProblemRejudge({slug,disabled=false,onQueued}){
  const {tr,language}=useLanguage()
  const dialog=useRef(null)
  const [busy,setBusy]=useState(false)
  const [preview,setPreview]=useState(null)
  const [message,setMessage]=useState('')

  async function request(confirming){
    if(busy)return
    if(!confirming){
      setPreview(null)
      dialog.current.showModal()
    }
    setBusy(true)
    setMessage('')
    try{
      const {data,error}=await db.rpc('mambo_rejudge_problem',{
        p_slug:slug,p_count:confirming?preview.total:null,p_revision:confirming?preview.revision:null,
      })
      if(error?.code==='PGRST202')throw new Error('Cần cập nhật cơ sở dữ liệu lên phiên bản 049.')
      if(error)throw error
      if(confirming){
        setPreview(null)
        setMessage(language==='en'?`Queued ${data.total} submissions for rejudging.`:`Đã xếp hàng chấm lại ${data.total} bài nộp.`)
        onQueued?.()
      }else if(data.total){
        setPreview(data)
      }else setMessage(tr('Chưa có bài nộp nào.'))
    }catch(error){
      setPreview(null)
      setMessage(tr(error.message))
    }finally{setBusy(false)}
  }

  return <>
    <button type="button" className="textlink" disabled={busy||disabled} aria-haspopup="dialog"
      onClick={()=>request(false)}>{tr('Chấm lại tất cả')}</button>
    <dialog ref={dialog} className="rejudge-dialog" aria-label={tr('Chấm lại tất cả')}
      onCancel={event=>{if(busy&&preview)event.preventDefault()}}>
      <h2>{tr('Chấm lại tất cả')} · {slug}</h2>
      <div role="status">
        {busy?tr('Đang xử lý…'):message|| (preview&&<>
          <p>{language==='en'?`Rejudge all ${preview.total} submissions using test revision ${preview.revision}?`:
            `Chấm lại toàn bộ ${preview.total} bài nộp bằng bộ test phiên bản ${preview.revision}?`}</p>
          <p>{tr('Bao gồm mọi người nộp và mọi kỳ thi. Kết quả và điểm có thể thay đổi.')}</p>
        </>)}
      </div>
      <div className="inline">
        <button type="button" className="button secondary" disabled={busy&&!!preview}
          onClick={()=>dialog.current.close()}>{preview?tr('Hủy'):tr('Đóng')}</button>
        {preview&&<button type="button" className="button" disabled={busy}
          onClick={()=>request(true)}>{tr('Xác nhận chấm lại')}</button>}
      </div>
    </dialog>
  </>
}
