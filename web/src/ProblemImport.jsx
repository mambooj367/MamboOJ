import React,{useState} from 'react'
import {db,loadProblemTags,rows,value} from './api'
import {useLanguage} from './language'
import {Alert} from './ui'
import {readGzipJson} from './readGzipJson'
import {canonicalProblemSlug,dtqgContestTitle,dtqgFolder,dtqgSlugs,dtqgTitle,increasingTriplesSlug,meetInMiddleFolder,meetInMiddleSlugs,meetInMiddleTitle,nctExams,nctFolder,problemSlugAliases,problemSourceLink,tddlDongFolder,tddlFolder,tddlFolders,tddlNDungFolder,tddlProblemFolder,tddlThuanFolder} from './problemMetadata'

const mib=1024*1024

const packageLimits={
  [meetInMiddleFolder]:{format:'mambo-mitm-1',maxProblems:meetInMiddleSlugs.length,maxGroups:8},
  [tddlFolder]:{format:'mambo-tddl26-1',maxProblems:26,maxGroups:4},
  [tddlDongFolder]:{format:'mambo-tddl26-dong-1',maxProblems:29,maxGroups:50},
  [tddlThuanFolder]:{format:'mambo-tddl26-thuan-1',maxProblems:18,maxGroups:6},
  [tddlNDungFolder]:{format:'mambo-tddl26-ndung-1',maxProblems:15,maxGroups:7},
  [dtqgFolder]:{format:'mambo-dtqg-2627-1',maxProblems:8,maxGroups:50},
}

export async function readPackage(file,folder){
  const nctExam=folder&&Object.hasOwn(nctExams,folder)?nctExams[folder]:null
  const {format,maxProblems=nctExam?.slugs.length,maxGroups}=nctExam??packageLimits[folder]
  if(file.size>24*mib)throw new Error('Gói đề và test vượt quá 24 MiB.')
  const bundle=await readGzipJson(file,64*mib,
    'Nội dung giải nén vượt quá 64 MiB.')
  const invalid=new Error('Gói đề và test không hợp lệ.')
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
    }else if(folder===dtqgFolder){
      if(!dtqgSlugs.includes(info.slug)||typeof published!=='boolean'||!validGroups(weights,cases,maxGroups)||
        cases.some(c=>Object.hasOwn(c,'input_encoding')&&c.input_encoding!=='gzip-base64'))throw invalid
    }else{
      if(tddlProblemFolder(info.slug)!==folder||(folder===tddlFolder&&info.author!=='thai9cdb1')||cases.length!==50||
        typeof published!=='boolean'||!validTddlGroups(weights,cases,maxGroups))throw invalid
    }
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

export function TddlImport({reload,folder=tddlFolder}){return <ProblemImport reload={reload} folder={folder}/>}
export function MeetInMiddleImport({reload}){return <ProblemImport reload={reload} folder={meetInMiddleFolder}/>}
export function NctImport({reload,folder=nctFolder}){return <ProblemImport reload={reload} folder={folder}/>}
export function DtqgImport({reload}){return <ProblemImport reload={reload} folder={dtqgFolder}/>}

function ProblemImport({reload,folder}){
  const {tr}=useLanguage()
  const isMeetInMiddle=folder===meetInMiddleFolder
  const isDtqg=folder===dtqgFolder
  const nctExam=folder&&Object.hasOwn(nctExams,folder)?nctExams[folder]:null
  const folderTitle=isDtqg?dtqgTitle:nctExam?.title??(isMeetInMiddle?meetInMiddleTitle:folder)
  const multiple=(tddlFolders.includes(folder)&&folder!==tddlFolder)||isDtqg
  const [files,setFiles]=useState([]),[busy,setBusy]=useState(false),[progress,setProgress]=useState(null),[note,setNote]=useState('')

  const [errors,setErrors]=useState([])

  async function importPackages(event){
    event.preventDefault()
    if(!files.length||busy)return
    setBusy(true)
    setProgress(null)
    setNote('')
    setErrors([])
    let added=0,updated=0,skipped=0,synced=false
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
            const stored=await value(rows('problems',columns).in('slug',slugs))
            const tags=isMeetInMiddle?await loadProblemTags(stored.map(row=>row.slug),{forEdit:true}):null
            for(const row of stored){
              const problem=tags?{...row,info:{...row.info,tags:tags.get(row.slug)??[]}}:row
              existing.set(canonicalProblemSlug(row.slug),problem)
            }
          }
          setProgress({file:file.name,done:0,total:problems.length})
          for(const [index,{info,cases,weights,published}] of problems.entries()){
            slug=canonicalProblemSlug(info.slug)
            try{
              const prior=existing.get(slug)
              if(imported.has(slug)||prior&&(!(isMeetInMiddle||isDtqg)||prior.archived))skipped++
              else if(nctExam){
                const response=await db.rpc(nctExam.rpc,{
                  p_info:info,p_tests:cases,p_weights:weights,p_publish:published,
                })
                if(response.error?.code==='PGRST202')throw new Error(`Cần chạy migration ${String(nctExam.migration).padStart(3,'0')} trong Supabase để nhập gói NCT.`)
                if(await value(response))added++
                else skipped++
                imported.add(slug)
              }else{
                let lastError
                for(let attempt=0;attempt<3;attempt++){
                  try{
                    await value(db.rpc('mambo_save_rated_problem',{
                      p_info:importedProblemInfo(info,prior,slug),p_tests:cases,p_weights:weights,p_publish:prior?.published??published,
                    }))
                    lastError=null
                    break
                  }catch(error){
                    lastError=error
                    const transient=/failed to fetch|network|timeout|timed out|abort|502|503|504|57014/i.test(error?.message||'')
                    if(attempt===2||!transient)break
                    await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)))
                  }
                }
                if(lastError)throw lastError
                imported.add(slug)
                if(prior)updated++
                else added++
              }
            }catch(error){
              errors.push([file.name,slug,tr(error.message)].filter(Boolean).join(' · '))
            }
            setProgress({file:file.name,done:index+1,total:problems.length})
          }
        }catch(error){
          errors.push([file.name,slug,tr(error.message)].filter(Boolean).join(' · '))
        }
      }
      let coverage=''
      if(isDtqg){
        const stored=await value(rows('problems','slug,archived').in('slug',dtqgSlugs))
        const missing=dtqgSlugs.filter(slug=>!stored.some(row=>row.slug===slug&&!row.archived))
        coverage=` · ĐTQG ${dtqgSlugs.length-missing.length}/${dtqgSlugs.length}`
        if(!missing.length){
          const {error}=await db.rpc('mambo_sync_dtqg_contest',{p_start:null,p_end:null,p_mode:null})
          if(!error)synced=true
          else if(error.code==='PGRST202')errors.push(tr('Cần chạy migration 047 trong Supabase để tạo kỳ thi Đề Chọn ĐTQG 26 - 27 (Phần I).'))
          else errors.push(tr(error.message))
        }
      }
      setNote(`${tr('Đã nhập')} ${added}${isMeetInMiddle||isDtqg?' · '+tr('Đã cập nhật test')+' '+updated:''} · ${tr('Đã có')} ${skipped}${coverage}${synced?' · '+tr('Đã đồng bộ kỳ thi ĐTQG.')+' ('+dtqgContestTitle+')':''}`)
    }finally{
      setErrors(errors)
      if(added||updated)reload()
      setBusy(false)
    }
  }

  return <details className="problem-translation">
    <summary>{tr('Nhập bộ đề')+' '+folderTitle}</summary>
    <form className="form-stack" onSubmit={importPackages}>
      <label>{tr('Gói đề và test')+' '+folderTitle}<input type="file" accept=".gz,application/gzip" disabled={busy} multiple={multiple} required
        onChange={event=>{setFiles(Array.from(event.target.files));setNote('');setErrors([]);setProgress(null)}}/></label>
      {isMeetInMiddle&&<small>{tr('Cập nhật Judge Worker để hỗ trợ các bài có nhiều đáp án trước khi nhập gói.')}</small>}
      {nctExam&&<small>{tr('Cần Judge Worker hỗ trợ dữ liệu test nén. Trạng thái công bố lấy từ gói đã chọn.')}</small>}
      {isDtqg&&<small>{tr('Cần Judge Worker hỗ trợ dữ liệu test nén và checker cho bài 01F, 03F. Có thể chọn nhiều gói đề cùng lúc. Khi đủ 95 bài, hệ thống tự đồng bộ kỳ thi Đề Chọn ĐTQG 26 - 27 (Phần I).')}</small>}
      <button className="button" type="submit" disabled={!files.length||busy}>{tr(busy?'Đang nhập…':isMeetInMiddle?'Nhập và cập nhật test':nctExam?'Nhập bộ đề':'Nhập và công bố')}</button>
      {busy&&multiple&&progress&&<small>{progress.file}</small>}
      {!!progress?.total&&<progress aria-label={tr('Tiến độ nhập bài')} value={progress.done} max={progress.total}/>}
      <Alert>{note}</Alert>
      {errors.map((error,index)=><Alert key={index}>{error}</Alert>)}
    </form>
  </details>
}
