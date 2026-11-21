import {useCallback,useEffect,useRef,useState} from 'react'

const cookieName='mambo_tool_draft'
const databaseName='mambo-tools-local'
const storeName='drafts'
const saveError='Không lưu được bản nháp trên trình duyệt này.'
let database

function openDatabase(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(databaseName,1)
    request.onupgradeneeded=()=>request.result.createObjectStore(storeName)
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(new Error(saveError))
  })
}

function draftId(){
  const cookie=document.cookie.split('; ').find(value=>value.startsWith(cookieName+'='))?.slice(cookieName.length+1)
  if(cookie&&/^[0-9a-f-]{36}$/i.test(cookie))return cookie
  const id=crypto.randomUUID()
  const secure=location.protocol==='https:'?'; Secure':''
  document.cookie=cookieName+'='+id+'; Path=/; Max-Age=31536000; SameSite=Lax'+secure
  if(!document.cookie.split('; ').includes(cookieName+'='+id))throw new Error(saveError)
  return id
}

async function openDraft(tool){
  const id=draftId()
  const db=await (database??=openDatabase())
  const draft=await new Promise((resolve,reject)=>{
    const request=db.transaction(storeName).objectStore(storeName).get(tool)
    request.onsuccess=()=>resolve(request.result?.id===id?request.result.snapshot:null)
    request.onerror=()=>reject(new Error(saveError))
  })
  return {
    draft,
    put(next){
      return new Promise((resolve,reject)=>{
        const transaction=db.transaction(storeName,'readwrite')
        const store=transaction.objectStore(storeName)
        store.put({id,snapshot:next},tool)
        transaction.oncomplete=resolve
        transaction.onabort=()=>reject(new Error(saveError))
      })
    },
  }
}


export function useToolDraft(tool,enabled){
  const [storage,setStorage]=useState(undefined)
  useEffect(()=>{
    if(!enabled)return
    let mounted=true
    openDraft(tool).then(store=>{
      if(mounted)setStorage(store)
    }).catch(()=>{
      if(mounted)setStorage(null)
    })
    return ()=>{mounted=false}
  },[tool,enabled])
  return enabled?storage:null
}

export function useDraftSave(storage,snapshot,onError,canvasRef){
  const latest=useRef(snapshot)
  const saved=useRef(canvasRef?{...snapshot,canvas:canvasRef.current}:snapshot)
  const timer=useRef(null)
  latest.current=snapshot

  const flush=useCallback(()=>{
    if(!storage)return
    const next=canvasRef?{...latest.current,canvas:canvasRef.current}:latest.current
    const previous=saved.current
    if(Object.keys(next).every(key=>next[key]===previous[key]))return
    saved.current=next
    storage.put(next).catch(()=>{
      if(saved.current===next)saved.current=previous
      onError(saveError)
    })
  },[storage,onError,canvasRef])

  const schedule=useCallback(()=>{
    if(!storage||timer.current!=null)return
    timer.current=setTimeout(()=>{timer.current=null;flush()},260)
  },[storage,flush])

  useEffect(()=>{schedule()},[schedule,snapshot])

  useEffect(()=>{
    if(!storage)return
    const onVisibility=()=>{if(document.hidden)flush()}
    window.addEventListener('pagehide',flush)
    document.addEventListener('visibilitychange',onVisibility)
    return ()=>{
      clearTimeout(timer.current)
      window.removeEventListener('pagehide',flush)
      document.removeEventListener('visibilitychange',onVisibility)
      flush()
    }
  },[storage,flush])
  return schedule
}
