import {useLanguage} from './language'
import React,{useState} from 'react'
import {db,rows,rpc,value,useLoad,dateText,profilePath,resubmitPath} from './api'
import {Alert,Empty,Gate,Link,MemberName,PageTitle,Section,Verdict} from './ui'
import {csesCategories,csesGroup,problemTextFields,tddlFolders,validRating} from './problemMetadata'
import {CsesImport,MeetInMiddleImport,NctImport,TddlImport} from './CsesImport'
import {ContentMotion} from './ContentMotion'
import {readGzipJson} from './readGzipJson'

const emptyProblem={slug:'',title:'',tags:[],statement:'',input_format:'',output_format:'',constraints:'',samples:[],time_ms:2000,memory_mb:256,output_kb:1024,points:100,editorial:'',complexity:'',source:'',author:''}
function ProblemForm({item,save,cancel}){
 const {tr,language}=useLanguage()

 const [samples,setSamples]=useState(item?.info.samples?.length?item.info.samples:[{input:'',output:''}])
 const [file,setFile]=useState(null)
 const problem=item?.info||emptyProblem
 const fields=[['statement',tr("Đề bài")],['input_format',tr("Dữ liệu vào")],['output_format',tr("Dữ liệu ra")],['constraints',tr("Ràng buộc")],['editorial',tr("Gợi ý lời giải")]]
 async function submit(e){
   e.preventDefault()
   const form=new FormData(e.currentTarget)
   await save(async()=>{
    const info={...problem}
    for(const key of ['slug',...problemTextFields,'editorial','complexity','source','author'])info[key]=String(form.get(key)).trim()
    for(const key of ['time_ms','memory_mb','output_kb','points'])info[key]=Number(form.get(key))
    info.tags=String(form.get('tags')).split(',').map(s=>s.trim()).filter(Boolean)
    info.samples=samples.filter(s=>s.input!==''||s.output!=='')
    const rating=String(form.get('rating')).trim()
    const csesId=String(form.get('cses_id')).trim()
    const csesCategory=String(form.get('cses_group'))
    const en=Object.fromEntries(problemTextFields.map(key=>[key,String(form.get('en_'+key)).trim()]).filter(([,text])=>text))
    if(rating&&!validRating(Number(rating)))throw new Error(tr('Rating phải từ 800 đến 3500 và là bội số của 100.'))
    if(csesId&&!csesGroup({cses_id:csesId,cses_group:csesCategory}))throw new Error(tr('Chọn nhóm CSES cho mã bài này.'))
    delete info.rating
    delete info.cses_id
    delete info.cses_group
    delete info.en
    if(rating)info.rating=Number(rating)
    if(csesId)info.cses_id=csesId
    if(csesCategory)info.cses_group=csesCategory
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
    if(response.error?.code==='PGRST202'){
      if(['rating','cses_id','cses_group','en'].some(key=>Object.hasOwn(info,key)||Object.hasOwn(problem,key)))throw new Error(tr('Cần chạy migration 019 trong Supabase để lưu rating, nhóm CSES và bản tiếng Anh.'))
      await rpc('save_problem',{...args,p_info:{difficulty:'Dễ',...info}})
    }else await value(response)
    cancel()
   },tr("Đã lưu bài tập."))
 }
 return <form className="form-stack padded" onSubmit={submit}>
   <div className="form-row"><label>{tr("Mã bài")}<input name="slug" defaultValue={problem.slug} readOnly={!!item} pattern="[A-Za-z0-9_\-]+" maxLength={48} required/></label><label>{tr("Tên bài")}<input name="title" defaultValue={problem.title} maxLength={160} required/></label></div>
   <div className="form-row">
     <label>Rating<input name="rating" type="number" min="800" max="3500" step="100" placeholder="800" defaultValue={problem.rating}/><small>{tr('Theo thang Codeforces, 800–3500, bước 100.')}</small></label>
     <label>{tr("Chủ đề, cách nhau bằng dấu phẩy")}<input name="tags" defaultValue={problem.tags.join(', ')}/></label>
   </div>
   <div className="form-row">
     <label>{tr('Nhóm CSES')}<select name="cses_group" defaultValue={problem.cses_group||''}>
       <option value="">{tr('Tự chọn theo mã CSES hoặc để trống')}</option>
       {csesCategories.map(group=><option key={group.id} value={group.id}>{group[language]}</option>)}
     </select></label>
     <label>{tr('Mã bài CSES')}<input name="cses_id" inputMode="numeric" pattern="[1-9][0-9]{0,6}" maxLength={7} placeholder="1068" defaultValue={problem.cses_id}/></label>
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
   <label>{tr("Độ phức tạp")}<input name="complexity" defaultValue={problem.complexity}/></label>
   <div className="form-row four">{[['time_ms',tr("Thời gian (ms)"),100,15000],['memory_mb',tr("Bộ nhớ (MiB)"),32,4096],['output_kb',tr("Đầu ra (KiB)"),16,8192],['points',tr("Điểm"),1,10000]].map(([k,v,min,max])=><label key={k}>{v}<input name={k} type="number" min={min} max={max} defaultValue={problem[k]||emptyProblem[k]} required/></label>)}</div>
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
function ContestForm({item,problemList,lineup,save,cancel}){
 const {tr}=useLanguage()

 async function submit(e){
  e.preventDefault()
  const form=new FormData(e.currentTarget)
  await save(async()=>{
    const ids=String(form.get('slugs')).split(/[,\s]+/).filter(Boolean)
    await rpc('save_contest',{p_id:item?.id||null,p_title:form.get('title'),p_mode:form.get('mode'),p_start:new Date(form.get('start')).toISOString(),p_end:new Date(form.get('end')).toISOString(),p_slugs:ids})
    cancel()
  },tr("Đã lưu kỳ thi."))
 }
 return <form className="form-stack padded" onSubmit={submit}>
   <div className="form-row"><label>{tr("Tên kỳ thi")}<input name="title" required maxLength={120} defaultValue={item?.title}/></label><label>{tr("Thể thức")}<select name="mode" defaultValue={item?.mode||'ICPC'}><option>ICPC</option><option>IOI</option></select></label></div>
   <div className="form-row"><label>{tr("Bắt đầu")}<input name="start" type="datetime-local" required defaultValue={item&&localTime(item.starts_at)}/></label><label>{tr("Kết thúc")}<input name="end" type="datetime-local" required defaultValue={item&&localTime(item.ends_at)}/></label></div>
   <label>{tr("Mã bài theo thứ tự")}<textarea name="slugs" rows={2} required defaultValue={lineup?.map(p=>p.slug).join(', ')} placeholder="MBO001, MBO003"/><small>{problemList.filter(p=>!p.archived).map(p=>p.slug).join(' · ')}</small></label>
   <div className="inline"><button className="button">{tr("Lưu kỳ thi")}</button><button className="button secondary" type="button" onClick={cancel}>{tr("Đóng")}</button></div>
 </form>
}
export function Admin({profile,session,health,reloadCatalog}){
 const {tr,language}=useLanguage()

 const [tab,setTab]=useState('problems'),[edit,setEdit]=useState(null),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[archive,setArchive]=useState(null)
 const query=useLoad(async()=>{
  if(!profile?.is_admin||!profile.enabled)return null
  if(tab==='contests'){
   const [contests,problems,lineup]=await Promise.all([value(rows('contests').order('starts_at',{ascending:false})),value(rows('problems','slug,archived').order('slug')),value(rows('contest_problems').order('position'))])
   return {tab,contests,problems,lineup}
  }
  if(tab==='profiles'){
   const [profiles,guards]=await Promise.all([
     value(rows('profiles').eq('is_admin',false).order('created_at',{ascending:false}).limit(150)),
     (async()=>{try{return await rpc('submission_guards')}catch{return []}})()
   ])
   return {tab,items:profiles,guards}
  }
  const query=tab==='submissions'?rows('submissions','*,submitter:mambo_profiles!inner(is_admin)').eq('submitter.is_admin',false):rows(tab)
  return {tab,items:await value(query.order(tab==='problems'?'slug':'created_at',{ascending:tab==='problems'}).limit(150))}
 },[profile?.enabled,profile?.is_admin,tab])
 if(!profile?.enabled||!profile?.is_admin)return <><PageTitle title={tr("Quản trị")}/>{profile?.enabled?<Alert>{tr("Trang này cần quyền quản trị viên.")}</Alert>:<Gate profile={profile} session={session}/>}</>
 const data=query.data?.tab===tab?query.data:null
 const items=data?.items||[]
 const guardByUser=new Map((data?.guards||[]).map(guard=>[guard.user_id,guard]))
 const loading=query.loading||(!data&&!query.error)
 function choose(t){setTab(t);setEdit(null);setArchive(null);setNote('')}
 async function save(fn,success){
  if(busy)return
  setBusy(true);setNote('')
  try {await fn();setNote(success);query.refresh();if(tab==='problems')reloadCatalog()}
  catch(e){setNote(tr(e.message))}
  finally{setBusy(false)}
 }
 function guardCell(member){
  const guard=guardByUser.get(member.id)
  const locked=guard?.locked_until&&Date.parse(guard.locked_until)>Date.now()
  if(locked)return <div className="inline"><span className="badge hard">{tr('Tạm khoá')}</span><button disabled={busy} className="textlink" onClick={()=>save(()=>rpc('unlock_submissions',{p_user:member.id}),tr('Đã mở khoá nộp bài.'))}>{tr('Mở khoá')}</button></div>
  if(guard?.blocked_count)return <small>{tr('Đã chặn {count} lần').replace('{count}',guard.blocked_count)}</small>
  return '—'
 }
 return <><PageTitle title={tr("Quản trị")}/>
 <div className="panel judge-box"><strong>Judge Worker</strong><span className={'badge '+(health?.online?'easy':'subtle')}>{health?.online?tr("Đang hoạt động"):tr("Ngoại tuyến")}</span>{health?.seen_at&&<small>{tr("Tín hiệu gần nhất ")}{dateText(health.seen_at,language)}</small>}</div>
 <div className="panel"><div className="tabs">{[['problems',tr("Bài tập")],['contests',tr("Kỳ thi")],['profiles',tr("Thành viên")],['submissions',tr("Bài nộp")]].map(([k,t])=><button type="button" aria-pressed={tab===k} className={tab===k?'active':''} key={k} onClick={()=>choose(k)}>{t}</button>)}</div>
 <ContentMotion revision={tab} ready={Boolean(data)} className="tab-content">
 <Alert>{note||query.error}</Alert>
 {busy&&<p className="empty">{tr("Đang lưu…")}</p>}
 {loading&&(tab==='problems'||tab==='profiles')&&<Empty>{tr('Đang tải…')}</Empty>}
 {tab==='problems'&&<><div className="padded form-stack"><button className="button" disabled={busy} onClick={()=>setEdit({kind:'new'})}>{tr("Thêm bài")}</button>
 <CsesImport reload={()=>{query.refresh();reloadCatalog()}}/>
 <MeetInMiddleImport reload={()=>{query.refresh();reloadCatalog()}}/>
 <NctImport reload={()=>{query.refresh();reloadCatalog()}}/>
 {tddlFolders.map(folder=><TddlImport key={folder} folder={folder} reload={()=>{query.refresh();reloadCatalog()}}/>)}</div>
 {edit&&<ProblemForm key={edit.item?.slug||'new'} item={edit.item} save={save} cancel={()=>setEdit(null)}/>}
 <div className="scroll"><table><thead><tr><th>{tr("Mã bài")}</th><th>{tr("Tên bài")}</th><th>{tr("Trạng thái")}</th><th>{tr("Thao tác")}</th></tr></thead><tbody>{items.map(p=><tr key={p.slug}><td className="mono">{p.slug}</td><td><Link className="problem-link" to={'problems/'+p.slug}>{p.info?.title||p.slug}</Link></td><td>{p.archived?tr("Đã lưu trữ"):p.published?tr("Đã công bố"):tr("Ẩn")}</td><td><div className="inline"><button disabled={busy} className="textlink" onClick={()=>setEdit({item:p})}>{tr("Sửa")}</button>{!p.archived&&(archive===p.slug?<><button disabled={busy} className="textlink" onClick={()=>save(async()=>{await rpc('archive',{p_slug:p.slug});setArchive(null)},tr("Đã lưu trữ bài."))}>{tr("Xác nhận lưu trữ")}</button><button className="textlink" onClick={()=>setArchive(null)}>{tr("Hủy")}</button></>:<button className="textlink" onClick={()=>setArchive(p.slug)}>{tr("Lưu trữ")}</button>)}</div></td></tr>)}</tbody></table></div></>}
 {tab==='contests'&&<><div className="padded"><button className="button" disabled={busy} onClick={()=>setEdit({kind:'new'})}>{tr("Thêm kỳ thi")}</button></div>
 {edit&&<ContestForm key={edit.item?.id||'new'} item={edit.item} problemList={data?.problems||[]} lineup={data?.lineup?.filter(p=>p.contest_id===edit.item?.id)} save={save} cancel={()=>setEdit(null)}/>}
 <div className="list">{data?.contests?.map(c=><div key={c.id}><Link to={'contests/'+c.id}>{c.title}</Link><small>{c.mode} · {dateText(c.starts_at,language)}</small>
 {c.rating_finalized_at?<small>{tr('Đã chốt rating')}</small>:Object.hasOwn(c,'rating_finalized_at')&&Date.now()>=Date.parse(c.ends_at)&&
   <button type="button" className="button secondary" disabled={busy} onClick={()=>{
     if(window.confirm(tr('Chốt rating một lần theo kết quả hiện tại?')))
       save(()=>rpc('finalize_contest_rating',{p_contest:c.id}),tr('Đã chốt rating'))
   }}>{tr('Chốt rating')}</button>}
 {Date.now()<Date.parse(c.starts_at)&&<button className="textlink" onClick={()=>setEdit({item:c})}>{tr("Sửa")}</button>}</div>)}</div>
 {!data?.contests?.length&&<Empty>{loading?tr("Đang tải…"):tr("Chưa có kỳ thi.")}</Empty>}</>}
 {tab==='profiles'&&<div className="scroll"><table>
 <thead><tr><th>{tr("Thành viên")}</th><th>{tr("Quyền")}</th><th>{tr("Rank banner")}</th><th>{tr("Trạng thái")}</th><th>{tr("Chống spam")}</th><th>{tr("Thao tác")}</th></tr></thead>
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
  <td>{guardCell(p)}</td>
  <td>{!p.is_admin&&<div className="inline">
   <button disabled={busy} className="textlink" onClick={()=>save(()=>rpc('set_member',{p_id:p.id,p_enabled:!p.enabled}),tr("Đã đổi quyền truy cập."))}>{p.enabled?tr("Tạm khóa"):tr("Duyệt")}</button>
   {!p.enabled&&!p.rejected&&<button disabled={busy} className="textlink danger" onClick={()=>save(()=>rpc('reject_member',{p_id:p.id}),tr("Đã từ chối yêu cầu tham gia."))}>{tr("Từ chối")}</button>}
  </div>}</td>
 </tr>)}</tbody></table></div>}
 {tab==='submissions'&&<><div className="scroll"><table><thead><tr><th>{tr("Mã bài")}</th><th>{tr("Kết quả")}</th><th>{tr("Đã nộp")}</th><th/></tr></thead><tbody>{items.map(s=><tr key={s.id}><td><Link to={'submissions/'+s.id}>{s.slug} · {s.id.slice(0,8)}</Link></td><td><Verdict row={s}/></td><td>{dateText(s.created_at,language)}</td><td>{s.user_id===session?.user.id&&s.state==='Finished'&&<Link className="textlink" to={resubmitPath(s)}>{tr('Nộp lại')}</Link>}</td></tr>)}</tbody></table></div>{!items.length&&<Empty>{loading?tr("Đang tải…"):tr("Chưa có bài nộp.")}</Empty>}</>}
 </ContentMotion></div></>
}
