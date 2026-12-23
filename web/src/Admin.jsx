import {ProblemRejudge} from './ProblemRejudge'
import {useLanguage} from './language'
import React,{useState} from 'react'
import {db,loadProblemTags,rows,rpc,value,useLoad,dateText,profilePath,resubmitPath} from './api'
import {Alert,Empty,Gate,Link,MemberName,PageTitle,Section,Verdict} from './ui'
import {dtqgContestTitle,isDtqgProblem,nctExams,nctProblemFolder,nctSecondFolder,problemTextFields,tddlFolders,validRating} from './problemMetadata'
import {DtqgImport,MeetInMiddleImport,NctImport,TddlImport} from './ProblemImport'
import {ContentMotion} from './ContentMotion'
import {readGzipJson} from './readGzipJson'
import {ContestProblemPicker} from './ContestProblemPicker'

const emptyProblem={slug:'',title:'',tags:[],statement:'',input_format:'',output_format:'',constraints:'',samples:[],time_ms:2000,memory_mb:256,output_kb:1024,editorial:'',complexity:'',source:'',author:''}
function ProblemForm({item,save,cancel}){
 const {tr,language}=useLanguage()

 const [samples,setSamples]=useState(item?.info.samples?.length?item.info.samples:[{input:'',output:''}])
 const [file,setFile]=useState(null)
 const problem=item?.info||emptyProblem
 const hasExamPoints=nctProblemFolder(problem.slug)===nctSecondFolder||isDtqgProblem(problem.slug)
 const fields=[['statement',tr("Đề bài")],['input_format',tr("Dữ liệu vào")],['output_format',tr("Dữ liệu ra")],['constraints',tr("Ràng buộc")],['editorial',tr("Gợi ý lời giải")]]
 async function submit(e){
   e.preventDefault()
   const form=new FormData(e.currentTarget)
   await save(async()=>{
    const info={...problem}
    for(const key of ['slug',...problemTextFields,'editorial','complexity','source','author'])info[key]=String(form.get(key)).trim()
    for(const key of ['time_ms','memory_mb','output_kb'])info[key]=Number(form.get(key))
    info.tags=[...new Set(String(form.get('tags')).split(',').map(s=>s.trim()).filter(Boolean))]
    info.samples=samples.filter(s=>s.input!==''||s.output!=='')
    const rating=Number(form.get('rating'))
    const en=Object.fromEntries(problemTextFields.map(key=>[key,String(form.get('en_'+key)).trim()]).filter(([,text])=>text))
    if(!hasExamPoints&&!validRating(rating))throw new Error(tr('Rating phải từ 800 đến 3500 và là bội số của 100.'))
    if(!hasExamPoints){
      info.rating=rating
      info.points=rating
    }
    delete info.en
    if(Object.keys(en).length)info.en=en
    if(!item&&!file)throw new Error(tr("Chọn tệp JSON chứa test cho bài mới."))
    const testLimit=2*1024*1024
    const limitMessage=tr("Giới hạn tệp test 2 MiB.")
    if(file?.size>testLimit)throw new Error(limitMessage)
    let data=null
    if(file){
      data=/\.gz$/i.test(file.name)?await readGzipJson(file,testLimit,limitMessage):JSON.parse(await file.text())
    }
    const tests=Array.isArray(data)?data:data?.cases||null
    if(file&&!Array.isArray(tests))throw new Error(tr("Tệp test cần danh sách cases."))
    const args={p_info:info,p_tests:tests,p_weights:data?.weights||null,p_publish:form.has('published')}
    const response=await db.rpc('mambo_save_rated_problem',args)
    if(response.error?.code==='PGRST202')throw new Error(tr('Cần chạy migration 019 trong Supabase để lưu rating và bản tiếng Anh.'))
    await value(response)
    cancel()
   },tr("Đã lưu bài tập."))
 }
 return <form className="form-stack padded" onSubmit={submit}>
   <div className="form-row"><label>{tr("Mã bài")}<input name="slug" defaultValue={problem.slug} readOnly={!!item} pattern="[A-Za-z0-9_\-]+" maxLength={48} required/></label><label>{tr("Tên bài")}<input name="title" defaultValue={problem.title} maxLength={160} required/></label></div>
   <div className="form-row">
     {hasExamPoints?<label>{tr('Điểm theo đề')}<input readOnly value={problem.points}/></label>:
       <label>Rating<input name="rating" type="number" min="800" max="3500" step="100" defaultValue={problem.rating} required/><small>{tr('Theo thang Codeforces, 800–3500, bước 100.')} {tr('Điểm tối đa bằng rating.')}</small></label>}
     <label>{tr("Chủ đề, cách nhau bằng dấu phẩy")}<input name="tags" defaultValue={problem.tags.join(', ')}/></label>
   </div>
   <div className="form-row">
     <label>{tr('Nguồn')}<input name="source" maxLength={300} defaultValue={problem.source||''}/></label>
     <label>{tr('Tác giả')}<input name="author" maxLength={300} defaultValue={problem.author||''}/></label>
   </div>
   {fields.map(([k,v])=><label key={k}>{v}<textarea name={k} rows={k==='statement'?5:2} required={k==='statement'} defaultValue={problem[k]}/></label>)}
   <details className="problem-translation" open={problem.en?true:undefined}>
     <summary>{tr('Bản tiếng Anh')}</summary>
     <div className="form-stack">
       <label>{tr('Tên bài')}<input name="en_title" maxLength={160} defaultValue={problem.en?.title}/></label>
       {fields.filter(([key])=>problemTextFields.includes(key)).map(([key,label])=><label key={key}>{label}<textarea name={'en_'+key} rows={key==='statement'?5:2} defaultValue={problem.en?.[key]}/></label>)}
     </div>
   </details>
   <div className="form-row four">
     <label>{tr("Độ phức tạp")}<input name="complexity" defaultValue={problem.complexity}/></label>
     {[['time_ms',tr("Thời gian (ms)"),100,15000],['memory_mb',tr("Bộ nhớ (MiB)"),32,4096],['output_kb',tr("Đầu ra (KiB)"),16,8192]].map(([k,v,min,max])=><label key={k}>{v}<input name={k} type="number" min={min} max={max} defaultValue={problem[k]||emptyProblem[k]} required/></label>)}
   </div>
   {samples.map((s,i)=><div className="form-row" key={i}>{[['input','Input'],['output','Output']].map(([k,label])=><label key={k}>{tr("Ví dụ ")}{i+1} · {label}<textarea value={s[k]} rows={2} onChange={e=>setSamples(samples.map((p,n)=>n===i?{...p,[k]:e.target.value}:p))}/></label>)}</div>)}
   <button className="button secondary" type="button" onClick={()=>setSamples([...samples,{input:'',output:''}])}>{tr("Thêm ví dụ")}</button>
   <label>{tr("Tệp test riêng tư")}<input type="file" accept=".json,.gz,application/json,application/gzip" onChange={e=>setFile(e.target.files[0]||null)}/><small>{tr("Chọn .json hoặc .json.gz. Khi sửa bài, để trống để dùng bộ test hiện có.")}</small></label>
   <label className="inline"><input type="checkbox" name="published" defaultChecked={item?.published??true}/>{tr(" Công bố trong kho bài")}</label>
   <div className="inline"><button className="button">{tr("Lưu bài")}</button><button className="button secondary" type="button" onClick={cancel}>{tr("Đóng")}</button></div>
 </form>
}
const localTime=s=>{
 const d=new Date(s);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)
}
async function contestProblemOptions(){
  const options=[]
  const size=250
  for(let offset=0;;offset+=size){
    const page=await value(rows('problems','slug,archived,title:info->>title,english_title:info->en->>title,rating:info->rating')
      .order('slug').range(offset,offset+size-1))
    options.push(...page)
    if(page.length<size)break
  }
  const tags=await loadProblemTags(options.filter(problem=>!problem.archived).map(problem=>problem.slug),{forEdit:true})
  return options.map(problem=>({...problem,tags:tags?.get(problem.slug)??[]}))
}

function ContestForm({item,problemList,lineup,save,cancel,busy}){
 const {tr}=useLanguage()
 const [selected,setSelected]=useState(()=>lineup?.map(problem=>problem.slug)??[])
 const archived=new Set(problemList.filter(problem=>problem.archived).map(problem=>problem.slug))

 async function submit(e){
  e.preventDefault()
  if(!selected.length||selected.some(slug=>archived.has(slug)))return
  const form=new FormData(e.currentTarget)
  await save(async()=>{
    await rpc('save_contest',{p_id:item?.id||null,p_title:form.get('title'),p_mode:form.get('mode'),p_start:new Date(form.get('start')).toISOString(),p_end:new Date(form.get('end')).toISOString(),p_slugs:selected})
    cancel()
  },tr("Đã lưu kỳ thi."))
 }
 return <form className="form-stack padded" onSubmit={submit}>
   <div className="form-row"><label>{tr("Tên kỳ thi")}<input name="title" required maxLength={120} defaultValue={item?.title}/></label><label>{tr("Thể thức")}<select name="mode" defaultValue={item?.mode||'ICPC'}><option>ICPC</option><option>IOI</option></select></label></div>
   <div className="form-row"><label>{tr("Bắt đầu")}<input name="start" type="datetime-local" required defaultValue={item&&localTime(item.starts_at)}/></label><label>{tr("Kết thúc")}<input name="end" type="datetime-local" required defaultValue={item&&localTime(item.ends_at)}/></label></div>
   <ContestProblemPicker problems={problemList} selected={selected} onChange={setSelected} disabled={busy}/>
   <div className="inline"><button className="button" disabled={busy||!selected.length||selected.some(slug=>archived.has(slug))}>{tr("Lưu kỳ thi")}</button><button className="button secondary" type="button" disabled={busy} onClick={cancel}>{tr("Đóng")}</button></div>
 </form>
}
export function Admin({profile,session,health,reloadCatalog}){
 const {tr,language}=useLanguage()

 const [tab,setTab]=useState('problems'),[edit,setEdit]=useState(null),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[archive,setArchive]=useState(null)
 const query=useLoad(async()=>{
  if(!profile?.is_admin||!profile.enabled)return null
  if(tab==='contests'){
   const [contests,problems,lineup]=await Promise.all([value(rows('contests').order('starts_at',{ascending:false})),contestProblemOptions(),value(rows('contest_problems').order('position'))])
   return {tab,contests,problems,lineup}
  }
  if(tab==='profiles'){
   const profiles=await value(rows('profiles').eq('is_admin',false).order('created_at',{ascending:false}).limit(150))
   return {tab,items:profiles}
  }
  const query=tab==='submissions'?rows('submissions','*,submitter:mambo_profiles!inner(is_admin)').eq('submitter.is_admin',false):rows(tab)
  const items=await value(query.order(tab==='problems'?'slug':'created_at',{ascending:tab==='problems'}).limit(150))
  if(tab!=='problems')return {tab,items}
  const tags=await loadProblemTags(items.map(problem=>problem.slug),{forEdit:true})
  return {tab,items:tags?items.map(problem=>({...problem,info:{...problem.info,tags:tags.get(problem.slug)??[]}})):items}
 },[profile?.enabled,profile?.is_admin,tab])
 if(!profile?.enabled||!profile?.is_admin)return <><PageTitle title={tr("Quản trị")}/>{profile?.enabled?<Alert>{tr("Trang này cần quyền quản trị viên.")}</Alert>:<Gate profile={profile} session={session}/>}</>
 const data=query.data?.tab===tab?query.data:null
 const items=data?.items||[]
 const loading=query.loading||(!data&&!query.error)
 function choose(t){setTab(t);setEdit(null);setArchive(null);setNote('')}
 async function save(fn,success){
  if(busy)return
  setBusy(true);setNote('')
  try {await fn();setNote(success);query.refresh();if(tab==='problems')reloadCatalog()}
  catch(e){setNote(tr(e.message))}
  finally{setBusy(false)}
 }
 return <><PageTitle title={tr("Quản trị")}/>
 <div className="panel judge-box"><strong>Judge Worker</strong><span className={'badge '+(health?.online?'easy':'subtle')}>{health?.online?tr("Đang hoạt động"):tr("Ngoại tuyến")}</span>{health?.seen_at&&<small>{tr("Tín hiệu gần nhất ")}{dateText(health.seen_at,language)}</small>}</div>
 <div className="panel"><div className="tabs">{[['problems',tr("Bài tập")],['contests',tr("Kỳ thi")],['profiles',tr("Thành viên")],['submissions',tr("Bài nộp")]].map(([k,t])=><button type="button" aria-pressed={tab===k} className={tab===k?'active':''} key={k} onClick={()=>choose(k)}>{t}</button>)}</div>
 <ContentMotion revision={tab} ready={Boolean(data)} className="tab-content">
 <Alert>{note||query.error}</Alert>
 {busy&&<p className="empty">{tr("Đang lưu…")}</p>}
 {loading&&(tab==='problems'||tab==='profiles')&&<Empty>{tr('Đang tải…')}</Empty>}
 {tab==='problems'&&<><div className="padded form-stack"><button className="button" disabled={busy} onClick={()=>setEdit({kind:'new'})}>{tr("Thêm bài")}</button>
 <MeetInMiddleImport reload={()=>{query.refresh();reloadCatalog()}}/>
 {Object.keys(nctExams).map(folder=><NctImport key={folder} folder={folder} reload={()=>{query.refresh();reloadCatalog()}}/>)}
 <DtqgImport reload={()=>{query.refresh();reloadCatalog()}}/>
 {tddlFolders.map(folder=><TddlImport key={folder} folder={folder} reload={()=>{query.refresh();reloadCatalog()}}/>)}</div>
 {edit&&<ProblemForm key={edit.item?.slug||'new'} item={edit.item} save={save} cancel={()=>setEdit(null)}/>}
 <div className="scroll"><table><thead><tr><th>{tr("Mã bài")}</th><th>{tr("Tên bài")}</th><th>{tr("Trạng thái")}</th><th>{tr("Thao tác")}</th></tr></thead><tbody>{items.map(p=><tr key={p.slug}><td className="mono">{p.slug}</td><td><Link className="problem-link" to={'problems/'+p.slug}>{p.info?.title||p.slug}</Link></td><td>{p.archived?tr("Đã lưu trữ"):p.published?tr("Đã công bố"):tr("Ẩn")}</td><td><div className="inline"><button disabled={busy} className="textlink" onClick={()=>setEdit({item:p})}>{tr("Sửa")}</button><ProblemRejudge slug={p.slug} disabled={busy}/>{!p.archived&&(archive===p.slug?<><button disabled={busy} className="textlink" onClick={()=>save(async()=>{await rpc('archive',{p_slug:p.slug});setArchive(null)},tr("Đã lưu trữ bài."))}>{tr("Xác nhận lưu trữ")}</button><button className="textlink" onClick={()=>setArchive(null)}>{tr("Hủy")}</button></>:<button className="textlink" onClick={()=>setArchive(p.slug)}>{tr("Lưu trữ")}</button>)}</div></td></tr>)}</tbody></table></div></>}
 {tab==='contests'&&<><div className="padded inline"><button className="button" disabled={busy||!data} onClick={()=>setEdit({kind:'new'})}>{tr("Thêm kỳ thi")}</button>
 <button type="button" className="button secondary" title={dtqgContestTitle} disabled={busy||!data} onClick={()=>save(async()=>{
   const {data:result,error}=await db.rpc('mambo_sync_dtqg_contest',{p_start:null,p_end:null,p_mode:null})
   if(error?.code==='PGRST202')throw new Error('Cần chạy migration 047 trong Supabase để tạo kỳ thi tổng hợp ĐTQG.')
   if(error)throw new Error(error.message)
   if(!result)throw new Error('Không thể đồng bộ kỳ thi ĐTQG.')
 },tr('Đã đồng bộ kỳ thi ĐTQG.'))}>{tr('Đồng bộ kỳ thi ĐTQG')}</button></div>
 {edit&&data&&<ContestForm key={edit.item?.id||'new'} item={edit.item} problemList={data.problems} lineup={data.lineup.filter(p=>p.contest_id===edit.item?.id)} save={save} cancel={()=>setEdit(null)} busy={busy}/>}
 <div className="list">{data?.contests?.map(c=><div key={c.id}><Link to={'contests/'+c.id}>{c.title}</Link><small>{c.mode} · {dateText(c.starts_at,language)}</small>
 {c.rating_finalized_at?<small>{tr('Đã chốt rating')}</small>:Object.hasOwn(c,'rating_finalized_at')&&Date.now()>=Date.parse(c.ends_at)&&
   <button type="button" className="button secondary" disabled={busy} onClick={()=>{
     if(window.confirm(tr('Chốt rating một lần theo kết quả hiện tại?')))
       save(()=>rpc('finalize_contest_rating',{p_contest:c.id}),tr('Đã chốt rating'))
   }}>{tr('Chốt rating')}</button>}
 {Date.now()<Date.parse(c.starts_at)&&<button className="textlink" onClick={()=>setEdit({item:c})}>{tr("Sửa")}</button>}</div>)}</div>
 {!data?.contests?.length&&<Empty>{loading?tr("Đang tải…"):tr("Chưa có kỳ thi.")}</Empty>}</>}
 {tab==='profiles'&&<div className="scroll"><table>
 <thead><tr><th>{tr("Thành viên")}</th><th>{tr("Quyền")}</th><th>{tr("Rank banner")}</th><th>{tr("Trạng thái")}</th><th>{tr("Thao tác")}</th></tr></thead>
 <tbody>{items.map(p=><tr key={p.id}>
  <td><Link to={profilePath(p)}><MemberName member={p}/></Link></td>
  <td>{p.is_admin?tr("Quản trị viên"):tr("Thành viên")}</td>
  <td>{Object.hasOwn(p,'banner_rank')&&<select className="banner-rank-select" aria-label={tr('Rank banner')+' · '+p.handle}
    value={p.banner_rank||''} disabled={busy}
    onChange={event=>{const rank=event.target.value||null;save(()=>rpc('set_banner_rank',{p_id:p.id,p_rank:rank}),tr('Đã cập nhật rank banner.'))}}>
    <option value="">{tr('Không có rank')}</option>
    {(p.is_admin||p.banner_rank==='admin')&&<option value="admin">Admin</option>}
    <option value="tester">Tester</option>
    <option value="orz">Orz</option>
  </select>}</td>
  <td>{p.enabled?tr("Đã duyệt"):p.rejected?tr("Đã từ chối"):tr("Chưa duyệt")}</td>
  <td>{!p.is_admin&&<div className="inline">
   <button disabled={busy} className="textlink" onClick={()=>save(()=>rpc('set_member',{p_id:p.id,p_enabled:!p.enabled}),tr("Đã đổi quyền truy cập."))}>{p.enabled?tr("Tạm khóa"):tr("Duyệt")}</button>
   {!p.enabled&&!p.rejected&&<button disabled={busy} className="textlink danger" onClick={()=>save(()=>rpc('reject_member',{p_id:p.id}),tr("Đã từ chối yêu cầu tham gia."))}>{tr("Từ chối")}</button>}
  </div>}</td>
 </tr>)}</tbody></table></div>}
 {tab==='submissions'&&<><div className="scroll"><table><thead><tr><th>{tr("Mã bài")}</th><th>{tr("Kết quả")}</th><th>{tr("Đã nộp")}</th><th/></tr></thead><tbody>{items.map(s=><tr key={s.id}><td><Link to={'submissions/'+s.id}>{s.slug} · {s.id.slice(0,8)}</Link></td><td><Verdict row={s}/></td><td>{dateText(s.created_at,language)}</td><td>{s.user_id===session?.user.id&&s.state==='Finished'&&<Link className="textlink" to={resubmitPath(s)}>{tr('Nộp lại')}</Link>}</td></tr>)}</tbody></table></div>{!items.length&&<Empty>{loading?tr("Đang tải…"):tr("Chưa có bài nộp.")}</Empty>}</>}
 </ContentMotion></div></>
}
