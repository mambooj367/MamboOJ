import React,{useState} from 'react'
import {db,rows,value} from './api'
import {useLanguage} from './language'
import {Alert} from './ui'
import {canonicalProblemSlug,problemSlugAliases,tddlDongFolder,tddlFolder,tddlFolders,tddlNDungFolder,tddlProblemFolder,tddlThuanFolder} from './problemMetadata'

const mib=1024*1024

const packageLimits={
  [tddlFolder]:{format:'mambo-tddl26-1',maxProblems:26,maxGroups:4},
  [tddlDongFolder]:{format:'mambo-tddl26-dong-1',maxProblems:29,maxGroups:50},
  [tddlThuanFolder]:{format:'mambo-tddl26-thuan-1',maxProblems:18,maxGroups:6},
  [tddlNDungFolder]:{format:'mambo-tddl26-ndung-1',maxProblems:15,maxGroups:7},
}
const csesLimits={format:'mambo-cses-1',maxProblems:400}

async function readPackage(file,folder){
  const isTddl=Boolean(folder)
  const {format,maxProblems,maxGroups}=isTddl?packageLimits[folder]:csesLimits
  if(file.size>(isTddl?24:8)*mib)throw new Error(isTddl?'Gói đề và test vượt quá 24 MiB.':'Gói CSES vượt quá 8 MiB.')
  const reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const chunks=[]
  let bytes=0
  try{
    while(true){
      const {value:chunk,done}=await reader.read()
      if(done)break
      bytes+=chunk.byteLength
      if(bytes>(isTddl?64:32)*mib)throw new Error(isTddl?'Nội dung giải nén vượt quá 64 MiB.':'Nội dung giải nén vượt quá 32 MiB.')
      chunks.push(chunk)
    }
  }finally{
    await reader.cancel()
  }
  const bundle=JSON.parse(await new Blob(chunks).text())
  const invalid=new Error(isTddl?'Gói đề và test không hợp lệ.':'Gói CSES không hợp lệ.')
  if(bundle?.format!==format||!Array.isArray(bundle.problems)||!bundle.problems.length||bundle.problems.length>maxProblems){
    throw invalid
  }
  const slugs=new Set()
  for(const item of bundle.problems){
    const {info,cases,weights,published}=item||{}
    if(!info||slugs.has(info.slug)||!Array.isArray(cases)||!cases.length||cases.length>64)throw invalid
    if(isTddl){
      if(tddlProblemFolder(info.slug)!==folder||(folder===tddlFolder&&info.author!=='thai9cdb1')||cases.length!==50||
        typeof published!=='boolean'||!validTddlGroups(weights,cases,maxGroups))throw invalid
    }else if(!/^[1-9][0-9]{0,6}$/.test(info.cses_id)||info.slug!=='CSES'+info.cses_id)throw invalid
    slugs.add(info.slug)
  }
  return bundle.problems
}

function validTddlGroups(weights,cases,maxGroups){
  if(!weights||typeof weights!=='object'||Array.isArray(weights))return false
  const groups=Object.entries(weights)
  if(!groups.length||groups.length>maxGroups||groups.some(([id,weight],i)=>id!==String(i+1)||!Number.isInteger(weight)||weight<1)||
    groups.reduce((sum,[,weight])=>sum+weight,0)!==100)return false
  if(cases.some(c=>!c||typeof c.input!=='string'||typeof c.expected!=='string'||!Object.hasOwn(weights,c.group_no)))return false
  let remaining=50
  return groups.every(([id,weight],i)=>{
    const count=i===groups.length-1?remaining:Math.ceil(weight/2)
    remaining-=count
    return count>0&&cases.filter(c=>String(c.group_no)===id).length===count
  })
}

export function CsesImport({reload}){return <ProblemImport reload={reload}/>}
export function TddlImport({reload,folder=tddlFolder}){return <ProblemImport reload={reload} folder={folder}/>}

function ProblemImport({reload,folder}){
  const {tr}=useLanguage()
  const isTddl=Boolean(folder)
  const multiple=tddlFolders.includes(folder)&&folder!==tddlFolder
  const [files,setFiles]=useState([]),[busy,setBusy]=useState(false),[progress,setProgress]=useState(null),[note,setNote]=useState('')

  const [errors,setErrors]=useState([])

  async function importPackages(event){
    event.preventDefault()
    if(!files.length||busy)return
    setBusy(true)
    setProgress(null)
    setNote('')
    setErrors([])
    let added=0,skipped=0
    const errors=[]
    const imported=new Set()
    try{
      for(const file of files){
        let slug=''
        setProgress({file:file.name,done:0,total:0})
        try{
          const problems=await readPackage(file,folder)
          const existing=isTddl?new Set((await value(rows('problems','slug').in('slug',problems.flatMap(({info})=>problemSlugAliases(info.slug))))).map(row=>canonicalProblemSlug(row.slug))):null
          setProgress({file:file.name,done:0,total:problems.length})
          for(const [index,{info,cases,weights,published}] of problems.entries()){
            slug=canonicalProblemSlug(info.slug)
            if(existing?.has(slug)||imported.has(slug))skipped++
            else if(isTddl){
              await value(db.rpc('mambo_save_rated_problem',{p_info:{...info,slug},p_tests:cases,p_weights:weights,p_publish:published}))
              imported.add(slug)
              added++
            }else{
              const response=await db.rpc('mambo_import_cses_problem',{p_info:info,p_tests:cases})
              if(response.error?.code==='PGRST202')throw new Error('Cần chạy migration 019 và 020 trong Supabase để nhập gói CSES.')
              if(await value(response))added++
              else skipped++
            }
            setProgress({file:file.name,done:index+1,total:problems.length})
          }
        }catch(error){
          errors.push([file.name,slug,tr(error.message)].filter(Boolean).join(' · '))
        }
      }
      setNote(`${tr('Đã nhập')} ${added} · ${tr('Đã có')} ${skipped}`)
    }finally{
      setErrors(errors)
      if(added)reload()
      setBusy(false)
    }
  }

  return <details className="problem-translation">
    <summary>{isTddl?tr('Nhập bộ đề')+' '+folder:tr('Nhập bộ đề CSES')}</summary>
    <form className="form-stack" onSubmit={importPackages}>
      <label>{isTddl?tr('Gói đề và test')+' '+folder:tr('Gói đề và test CSES')}<input type="file" accept=".gz,application/gzip" disabled={busy} multiple={multiple} required
        onChange={event=>{setFiles(Array.from(event.target.files));setNote('');setErrors([]);setProgress(null)}}/></label>
      <button className="button" type="submit" disabled={!files.length||busy}>{tr(busy?'Đang nhập…':'Nhập và công bố')}</button>
      {busy&&multiple&&progress&&<small>{progress.file}</small>}
      {!!progress?.total&&<progress aria-label={tr('Tiến độ nhập bài')} value={progress.done} max={progress.total}/>}
      <Alert>{note}</Alert>
      {errors.map((error,index)=><Alert key={index}>{error}</Alert>)}
    </form>
  </details>
}
