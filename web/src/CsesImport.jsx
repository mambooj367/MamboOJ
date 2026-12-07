import React,{useState} from 'react'
import {db,rows,value} from './api'
import {useLanguage} from './language'
import {Alert} from './ui'
import {readGzipJson} from './readGzipJson'
import {canonicalProblemSlug,increasingTriplesSlug,meetInMiddleFolder,meetInMiddleSlugs,meetInMiddleTitle,nctExams,nctFolder,problemSlugAliases,problemSourceLink,tddlDongFolder,tddlFolder,tddlFolders,tddlNDungFolder,tddlProblemFolder,tddlThuanFolder} from './problemMetadata'

const mib=1024*1024

const packageLimits={
  [meetInMiddleFolder]:{format:'mambo-mitm-1',maxProblems:meetInMiddleSlugs.length,maxGroups:8},
  [tddlFolder]:{format:'mambo-tddl26-1',maxProblems:26,maxGroups:4},
  [tddlDongFolder]:{format:'mambo-tddl26-dong-1',maxProblems:29,maxGroups:50},
  [tddlThuanFolder]:{format:'mambo-tddl26-thuan-1',maxProblems:18,maxGroups:6},
  [tddlNDungFolder]:{format:'mambo-tddl26-ndung-1',maxProblems:15,maxGroups:7},
}
const csesLimits={format:'mambo-cses-1',maxProblems:400}

export async function readPackage(file,folder){
  const nctExam=folder&&Object.hasOwn(nctExams,folder)?nctExams[folder]:null
  const {format,maxProblems=nctExam?.slugs.length,maxGroups}=nctExam??(folder?packageLimits[folder]:csesLimits)
  if(file.size>(folder?24:8)*mib)throw new Error(folder?'Gói đề và test vượt quá 24 MiB.':'Gói CSES vượt quá 8 MiB.')
  const bundle=await readGzipJson(file,(folder?64:32)*mib,
    folder?'Nội dung giải nén vượt quá 64 MiB.':'Nội dung giải nén vượt quá 32 MiB.')
  const invalid=new Error(folder?'Gói đề và test không hợp lệ.':'Gói CSES không hợp lệ.')
  if(bundle?.format!==format||!Array.isArray(bundle.problems)||!bundle.problems.length||bundle.problems.length>maxProblems){
    throw invalid
  }
  const slugs=new Set()
  for(const item of bundle.problems){
    const {info,cases,weights,published}=item||{}
    if(!info||slugs.has(info.slug)||!Array.isArray(cases)||!cases.length||cases.length>64)throw invalid
    if(folder===meetInMiddleFolder){
      if(!meetInMiddleSlugs.includes(info.slug)||!problemSourceLink(info.source)||
        typeof published!=='boolean'||!validGroups(weights,cases,maxGroups))throw invalid
    }else if(nctExam){
      if(!nctExam.slugs.includes(info.slug)||typeof published!=='boolean'||!validGroups(weights,cases,maxGroups)||
        cases.some(c=>Object.hasOwn(c,'input_encoding')&&c.input_encoding!=='gzip-base64'))throw invalid
    }else if(folder){
      if(tddlProblemFolder(info.slug)!==folder||(folder===tddlFolder&&info.author!=='thai9cdb1')||cases.length!==50||
        typeof published!=='boolean'||!validTddlGroups(weights,cases,maxGroups))throw invalid
    }else if(!/^[1-9][0-9]{0,6}$/.test(info.cses_id)||info.slug!=='CSES'+info.cses_id)throw invalid
    slugs.add(info.slug)
  }
  return bundle.problems
}

function validGroups(weights,cases,maxGroups){
  if(!weights||typeof weights!=='object'||Array.isArray(weights))return false
  const groups=Object.entries(weights)
  if(!groups.length||groups.length>maxGroups||groups.some(([id,weight],i)=>id!==String(i+1)||!Number.isInteger(weight)||weight<1)||
    groups.reduce((sum,[,weight])=>sum+weight,0)!==100)return false
  return cases.every(c=>c&&typeof c.input==='string'&&typeof c.expected==='string'&&Object.hasOwn(weights,c.group_no))&&
    groups.every(([id])=>cases.some(c=>String(c.group_no)===id))
}

function validTddlGroups(weights,cases,maxGroups){
  if(!validGroups(weights,cases,maxGroups))return false
  const groups=Object.entries(weights)
  let remaining=50
  return groups.every(([id,weight],i)=>{
    const count=i===groups.length-1?remaining:Math.ceil(weight/2)
    remaining-=count
    return count>0&&cases.filter(c=>String(c.group_no)===id).length===count
  })
}

function importedProblemInfo(info,prior,slug){
  if(!prior)return {...info,slug}
  const current={...info,...prior.info,slug,source:info.source}
  if(slug===increasingTriplesSlug){
    // The bundled statement describes the limits and scoring of this test revision.
    current.statement=info.statement
    current.constraints=info.constraints
    if(info.en){
      const {statement,constraints}=info.en
      current.en={...info.en,...current.en,statement,constraints}
    }
  }
  return current
}

export function CsesImport({reload}){return <ProblemImport reload={reload}/>}
export function TddlImport({reload,folder=tddlFolder}){return <ProblemImport reload={reload} folder={folder}/>}
export function MeetInMiddleImport({reload}){return <ProblemImport reload={reload} folder={meetInMiddleFolder}/>}
export function NctImport({reload,folder=nctFolder}){return <ProblemImport reload={reload} folder={folder}/>}

function ProblemImport({reload,folder}){
  const {tr}=useLanguage()
  const isMeetInMiddle=folder===meetInMiddleFolder
  const nctExam=folder&&Object.hasOwn(nctExams,folder)?nctExams[folder]:null
  const folderTitle=nctExam?.title??(isMeetInMiddle?meetInMiddleTitle:folder)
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
    let added=0,updated=0,skipped=0
    const errors=[]
    const imported=new Set()
    try{
      for(const file of files){
        let slug=''
        setProgress({file:file.name,done:0,total:0})
        try{
          const problems=await readPackage(file,folder)
          const existing=new Map()
          if(folder&&!nctExam){
            const slugs=problems.flatMap(({info})=>problemSlugAliases(info.slug))
            const columns=isMeetInMiddle?'slug,info,published,archived':'slug'
            for(const row of await value(rows('problems',columns).in('slug',slugs)))existing.set(canonicalProblemSlug(row.slug),row)
          }
          setProgress({file:file.name,done:0,total:problems.length})
          for(const [index,{info,cases,weights,published}] of problems.entries()){
            slug=canonicalProblemSlug(info.slug)
            const prior=existing.get(slug)
            if(imported.has(slug)||prior&&(!isMeetInMiddle||prior.archived))skipped++
            else if(nctExam){
              const response=await db.rpc(nctExam.rpc,{
                p_info:info,p_tests:cases,p_weights:weights,p_publish:published,
              })
              if(response.error?.code==='PGRST202')throw new Error(`Cần chạy migration ${String(nctExam.migration).padStart(3,'0')} trong Supabase để nhập gói NCT.`)
              if(await value(response))added++
              else skipped++
              imported.add(slug)
            }else if(folder){
              await value(db.rpc('mambo_save_rated_problem',{
                p_info:importedProblemInfo(info,prior,slug),p_tests:cases,p_weights:weights,p_publish:prior?.published??published,
              }))
              imported.add(slug)
              if(prior)updated++
              else added++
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
      setNote(`${tr('Đã nhập')} ${added}${isMeetInMiddle?' · '+tr('Đã cập nhật test')+' '+updated:''} · ${tr('Đã có')} ${skipped}`)
    }finally{
      setErrors(errors)
      if(added||updated)reload()
      setBusy(false)
    }
  }

  return <details className="problem-translation">
    <summary>{folder?tr('Nhập bộ đề')+' '+folderTitle:tr('Nhập bộ đề CSES')}</summary>
    <form className="form-stack" onSubmit={importPackages}>
      <label>{folder?tr('Gói đề và test')+' '+folderTitle:tr('Gói đề và test CSES')}<input type="file" accept=".gz,application/gzip" disabled={busy} multiple={multiple} required
        onChange={event=>{setFiles(Array.from(event.target.files));setNote('');setErrors([]);setProgress(null)}}/></label>
      {isMeetInMiddle&&<small>{tr('Cập nhật Judge Worker để hỗ trợ các bài có nhiều đáp án trước khi nhập gói.')}</small>}
      {nctExam&&<small>{tr('Cần Judge Worker hỗ trợ dữ liệu test nén. Trạng thái công bố lấy từ gói đã chọn.')}</small>}
      <button className="button" type="submit" disabled={!files.length||busy}>{tr(busy?'Đang nhập…':isMeetInMiddle?'Nhập và cập nhật test':nctExam?'Nhập bộ đề':'Nhập và công bố')}</button>
      {busy&&multiple&&progress&&<small>{progress.file}</small>}
      {!!progress?.total&&<progress aria-label={tr('Tiến độ nhập bài')} value={progress.done} max={progress.total}/>}
      <Alert>{note}</Alert>
      {errors.map((error,index)=><Alert key={index}>{error}</Alert>)}
    </form>
  </details>
}
