import React,{useState} from 'react'
import {db,value} from './api'
import {useLanguage} from './language'
import {Alert} from './ui'

const mib=1024*1024

async function readPackage(file){
  if(file.size>8*mib)throw new Error('Gói CSES vượt quá 8 MiB.')
  const reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const chunks=[]
  let bytes=0
  try{
    while(true){
      const {value:chunk,done}=await reader.read()
      if(done)break
      bytes+=chunk.byteLength
      if(bytes>32*mib)throw new Error('Nội dung giải nén vượt quá 32 MiB.')
      chunks.push(chunk)
    }
  }finally{
    await reader.cancel()
  }
  const bundle=JSON.parse(await new Blob(chunks).text())
  if(bundle?.format!=='mambo-cses-1'||!Array.isArray(bundle.problems)||!bundle.problems.length||bundle.problems.length>400){
    throw new Error('Gói CSES không hợp lệ.')
  }
  const slugs=new Set()
  for(const item of bundle.problems){
    const {info,cases}=item||{}
    if(!/^[1-9][0-9]{0,6}$/.test(info?.cses_id)||info.slug!=='CSES'+info.cses_id||slugs.has(info.slug)||!Array.isArray(cases)||!cases.length||cases.length>64){
      throw new Error('Gói CSES không hợp lệ.')
    }
    slugs.add(info.slug)
  }
  return bundle.problems
}

export function CsesImport({reload}){
  const {tr}=useLanguage()
  const [file,setFile]=useState(null),[busy,setBusy]=useState(false),[progress,setProgress]=useState(null),[note,setNote]=useState('')

  async function importPackage(event){
    event.preventDefault()
    if(!file||busy)return
    setBusy(true)
    setProgress(null)
    setNote('')
    let added=0,skipped=0,slug=''
    try{
      const problems=await readPackage(file)
      setProgress({done:0,total:problems.length})
      for(const {info,cases} of problems){
        slug=info.slug
        const response=await db.rpc('mambo_import_cses_problem',{p_info:info,p_tests:cases})
        if(response.error?.code==='PGRST202')throw new Error('Cần chạy migration 019 và 020 trong Supabase để nhập gói CSES.')
        if(await value(response))added++
        else skipped++
        setProgress({done:added+skipped,total:problems.length})
      }
      setNote(`${tr('Đã nhập')} ${added} · ${tr('Đã có')} ${skipped}`)
    }catch(error){
      setNote((slug?slug+' · ':'')+tr(error.message))
    }finally{
      if(added)reload()
      setBusy(false)
    }
  }

  return <details className="problem-translation">
    <summary>{tr('Nhập bộ đề CSES')}</summary>
    <form className="form-stack" onSubmit={importPackage}>
      <label>{tr('Gói đề và test CSES')}<input type="file" accept=".gz,application/gzip" disabled={busy} required
        onChange={event=>{setFile(event.target.files[0]||null);setNote('');setProgress(null)}}/></label>
      <button className="button" type="submit" disabled={!file||busy}>{tr(busy?'Đang nhập…':'Nhập và công bố')}</button>
      {progress&&<progress aria-label={tr('Tiến độ nhập bài')} value={progress.done} max={progress.total}/>}
      <Alert>{note}</Alert>
    </form>
  </details>
}
