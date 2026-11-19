import React,{useState} from 'react'
import {rows,rpc,value,useLoad,dateText} from './api'
import {Alert,Empty,Gate,Link,PageTitle,Section,Verdict} from './ui'

const emptyProblem={slug:'',title:'',difficulty:'Dễ',tags:[],statement:'',input_format:'',output_format:'',constraints:'',samples:[],time_ms:2000,memory_mb:256,output_kb:1024,points:100,editorial:'',complexity:''}
function ProblemForm({item,save,cancel}){
 const [samples,setSamples]=useState(item?.info.samples?.length?item.info.samples:[{input:'',output:''}])
 const [file,setFile]=useState(null)
 const problem=item?.info||emptyProblem
 const fields=[['statement','Đề bài'],['input_format','Dữ liệu vào'],['output_format','Dữ liệu ra'],['constraints','Ràng buộc'],['editorial','Gợi ý lời giải']]
 async function submit(e){
   e.preventDefault()
   const form=new FormData(e.currentTarget)
   await save(async()=>{
    const info={...problem}
    for(const key of ['slug','title','difficulty','statement','input_format','output_format','constraints','editorial','complexity'])info[key]=String(form.get(key)).trim()
    for(const key of ['time_ms','memory_mb','output_kb','points'])info[key]=Number(form.get(key))
    info.tags=String(form.get('tags')).split(',').map(s=>s.trim()).filter(Boolean)
    info.samples=samples.filter(s=>s.input!==''||s.output!=='')
    if(!item&&!file)throw new Error('Chọn tệp JSON chứa test cho bài mới.')
    if(file?.size>2*1024*1024)throw new Error('Giới hạn tệp test 2 MiB.')
    const data=file?JSON.parse(await file.text()):null
    const tests=Array.isArray(data)?data:data?.cases||null
    if(file&&!Array.isArray(tests))throw new Error('Tệp test cần danh sách cases.')
    await rpc('save_problem',{p_info:info,p_tests:tests,p_weights:data?.weights||null,p_publish:form.has('published')})
    cancel()
   },'Đã lưu bài tập.')
 }
 return <form className="form-stack padded" onSubmit={submit}>
   <div className="form-row"><label>Mã bài<input name="slug" defaultValue={problem.slug} readOnly={!!item} pattern="[A-Za-z0-9_\-]+" maxLength={48} required/></label><label>Tên bài<input name="title" defaultValue={problem.title} maxLength={160} required/></label></div>
   <div className="form-row"><label>Độ khó<select name="difficulty" defaultValue={problem.difficulty}>{['Dễ','Trung bình','Khó'].map(v=><option key={v}>{v}</option>)}</select></label><label>Chủ đề, cách nhau bằng dấu phẩy<input name="tags" defaultValue={problem.tags.join(', ')}/></label></div>
   {fields.map(([k,v])=><label key={k}>{v}<textarea name={k} rows={k==='statement'?5:2} required={k==='statement'} defaultValue={problem[k]}/></label>)}
   <label>Độ phức tạp<input name="complexity" defaultValue={problem.complexity}/></label>
   <div className="form-row four">{[['time_ms','Thời gian (ms)',100,15000],['memory_mb','Bộ nhớ (MiB)',32,4096],['output_kb','Đầu ra (KiB)',16,8192],['points','Điểm',1,10000]].map(([k,v,min,max])=><label key={k}>{v}<input name={k} type="number" min={min} max={max} defaultValue={problem[k]||emptyProblem[k]} required/></label>)}</div>
   {samples.map((s,i)=><div className="form-row" key={i}>{[['input','Input'],['output','Output']].map(([k,label])=><label key={k}>Ví dụ {i+1} · {label}<textarea value={s[k]} rows={2} onChange={e=>setSamples(samples.map((p,n)=>n===i?{...p,[k]:e.target.value}:p))}/></label>)}</div>)}
   <button className="button secondary" type="button" onClick={()=>setSamples([...samples,{input:'',output:''}])}>Thêm ví dụ</button>
   <label>Tệp test riêng tư<input type="file" accept=".json,application/json" onChange={e=>setFile(e.target.files[0]||null)}/><small>Định dạng trong docs/DEPLOY.md. Khi sửa bài, để trống để dùng bộ test hiện có.</small></label>
   <label className="inline"><input type="checkbox" name="published" defaultChecked={item?.published??true}/> Công bố trong kho bài</label>
   <div className="inline"><button className="button">Lưu bài</button><button className="button secondary" type="button" onClick={cancel}>Đóng</button></div>
 </form>
}
const localTime=s=>{
 const d=new Date(s);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)
}
function ContestForm({item,problemList,lineup,save,cancel}){
 async function submit(e){
  e.preventDefault()
  const form=new FormData(e.currentTarget)
  await save(async()=>{
    const ids=String(form.get('slugs')).split(/[,\s]+/).filter(Boolean)
    await rpc('save_contest',{p_id:item?.id||null,p_title:form.get('title'),p_mode:form.get('mode'),p_start:new Date(form.get('start')).toISOString(),p_end:new Date(form.get('end')).toISOString(),p_slugs:ids})
    cancel()
  },'Đã lưu kỳ thi.')
 }
 return <form className="form-stack padded" onSubmit={submit}>
   <div className="form-row"><label>Tên kỳ thi<input name="title" required maxLength={120} defaultValue={item?.title}/></label><label>Thể thức<select name="mode" defaultValue={item?.mode||'ICPC'}><option>ICPC</option><option>IOI</option></select></label></div>
   <div className="form-row"><label>Bắt đầu<input name="start" type="datetime-local" required defaultValue={item&&localTime(item.starts_at)}/></label><label>Kết thúc<input name="end" type="datetime-local" required defaultValue={item&&localTime(item.ends_at)}/></label></div>
   <label>Mã bài theo thứ tự<textarea name="slugs" rows={2} required defaultValue={lineup?.map(p=>p.slug).join(', ')} placeholder="MBO001, MBO003"/><small>{problemList.filter(p=>!p.archived).map(p=>p.slug).join(' · ')}</small></label>
   <div className="inline"><button className="button">Lưu kỳ thi</button><button className="button secondary" type="button" onClick={cancel}>Đóng</button></div>
 </form>
}
export function Admin({profile,session,health,reloadCatalog}){
 const [tab,setTab]=useState('problems'),[edit,setEdit]=useState(null),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[archive,setArchive]=useState(null)
 const query=useLoad(async()=>{
  if(!profile?.is_admin||!profile.enabled)return []
  if(tab==='contests'){
   const [contests,problems,lineup]=await Promise.all([value(rows('contests').order('starts_at',{ascending:false})),value(rows('problems','slug,archived').order('slug')),value(rows('contest_problems').order('position'))])
   return {contests,problems,lineup}
  }
  return {items:await value(rows(tab).order(tab==='problems'?'slug':'created_at',{ascending:tab==='problems'}).limit(150))}
 },[profile?.enabled,profile?.is_admin,tab])
 if(!profile?.enabled||!profile?.is_admin)return <><PageTitle title="Quản trị"/>{profile?.enabled?<Alert>Trang này cần quyền quản trị viên.</Alert>:<Gate profile={profile} session={session}/>}</>
 const items=query.data?.items||[]
 function choose(t){setTab(t);setEdit(null);setArchive(null);setNote('')}
 async function save(fn,success){
  if(busy)return
  setBusy(true);setNote('')
  try {await fn();setNote(success);query.refresh();if(tab==='problems')reloadCatalog()}
  catch(e){setNote(e.message)}
  finally{setBusy(false)}
 }
 return <><PageTitle title="Quản trị"/>
 <div className="panel judge-box"><strong>Judge Worker</strong><span className={'badge '+(health?.online?'easy':'subtle')}>{health?.online?'Đang hoạt động':'Ngoại tuyến'}</span>{health?.seen_at&&<small>Tín hiệu gần nhất {dateText(health.seen_at)}</small>}</div>
 <div className="panel"><div className="tabs">{[['problems','Bài tập'],['contests','Kỳ thi'],['profiles','Thành viên'],['submissions','Bài nộp']].map(([k,t])=><button className={tab===k?'active':''} key={k} onClick={()=>choose(k)}>{t}</button>)}</div>
 <Alert>{note||query.error}</Alert>
 {busy&&<p className="empty">Đang lưu…</p>}
 {tab==='problems'&&<><div className="padded"><button className="button" disabled={busy} onClick={()=>setEdit({kind:'new'})}>Thêm bài</button></div>
 {edit&&<ProblemForm key={edit.item?.slug||'new'} item={edit.item} save={save} cancel={()=>setEdit(null)}/>}
 <div className="scroll"><table><thead><tr><th>Mã bài</th><th>Tên bài</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{items.map(p=><tr key={p.slug}><td className="mono">{p.slug}</td><td>{p.info.title}</td><td>{p.archived?'Đã lưu trữ':p.published?'Đã công bố':'Ẩn'}</td><td><div className="inline"><button disabled={busy} className="textlink" onClick={()=>setEdit({item:p})}>Sửa</button>{!p.archived&&(archive===p.slug?<><button disabled={busy} className="textlink" onClick={()=>save(async()=>{await rpc('archive',{p_slug:p.slug});setArchive(null)},'Đã lưu trữ bài.')}>Xác nhận lưu trữ</button><button className="textlink" onClick={()=>setArchive(null)}>Hủy</button></>:<button className="textlink" onClick={()=>setArchive(p.slug)}>Lưu trữ</button>)}</div></td></tr>)}</tbody></table></div></>}
 {tab==='contests'&&<><div className="padded"><button className="button" disabled={busy} onClick={()=>setEdit({kind:'new'})}>Thêm kỳ thi</button></div>
 {edit&&<ContestForm key={edit.item?.id||'new'} item={edit.item} problemList={query.data?.problems||[]} lineup={query.data?.lineup?.filter(p=>p.contest_id===edit.item?.id)} save={save} cancel={()=>setEdit(null)}/>}
 <div className="list">{query.data?.contests?.map(c=><div key={c.id}><Link to={'contests/'+c.id}>{c.title}</Link><small>{c.mode} · {dateText(c.starts_at)}</small>{Date.now()<Date.parse(c.starts_at)&&<button className="textlink" onClick={()=>setEdit({item:c})}>Sửa</button>}</div>)}</div>
 {!query.data?.contests?.length&&<Empty>{query.loading?'Đang tải…':'Chưa có kỳ thi.'}</Empty>}</>}
 {tab==='profiles'&&<div className="scroll"><table>
 <thead><tr><th>Thành viên</th><th>Quyền</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
 <tbody>{items.map(p=><tr key={p.id}>
  <td><Link to={'profile/'+p.id}>{p.handle}</Link></td>
  <td>{p.is_admin?'Quản trị viên':'Thành viên'}</td>
  <td>{p.enabled?'Đã duyệt':p.rejected?'Đã từ chối':'Chưa duyệt'}</td>
  <td>{!p.is_admin&&<div className="inline">
   <button disabled={busy} className="textlink" onClick={()=>save(()=>rpc('set_member',{p_id:p.id,p_enabled:!p.enabled}),'Đã đổi quyền truy cập.')}>{p.enabled?'Tạm khóa':'Duyệt'}</button>
   {!p.enabled&&!p.rejected&&<button disabled={busy} className="textlink danger" onClick={()=>save(()=>rpc('reject_member',{p_id:p.id}),'Đã từ chối yêu cầu tham gia.')}>Từ chối</button>}
  </div>}</td>
 </tr>)}</tbody></table></div>}
 {tab==='submissions'&&<><div className="scroll"><table><thead><tr><th>Mã bài</th><th>Kết quả</th><th>Đã nộp</th><th/></tr></thead><tbody>{items.map(s=><tr key={s.id}><td><Link to={'submissions/'+s.id}>{s.slug} · {s.id.slice(0,8)}</Link></td><td><Verdict row={s}/></td><td>{dateText(s.created_at)}</td><td>{s.state==='Finished'&&<button disabled={busy} className="textlink" onClick={()=>save(()=>rpc('rejudge',{p_id:s.id}),'Đã đưa bài vào hàng đợi.')}>Chấm lại</button>}</td></tr>)}</tbody></table></div>{!items.length&&<Empty>{query.loading?'Đang tải…':'Chưa có bài nộp.'}</Empty>}</>}
 </div></>
}
