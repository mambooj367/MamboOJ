import React, {useRef, useState} from 'react'
import Prism from 'prismjs'
import 'prismjs/components/prism-c'
import 'prismjs/components/prism-cpp'
import 'prismjs/components/prism-python'
import markdownIt from 'markdown-it'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import {db,value,rows,rpc,useLoad,dateText,langs,go} from './api'
import {Alert,Empty,Gate,Icon,Level,Link,PageTitle,Verdict} from './ui'

const renderMath=(source,displayMode)=>katex.renderToString(source,{displayMode,throwOnError:false,trust:false,maxExpand:200,maxSize:12})
const md=markdownIt({html:false,linkify:false})
md.inline.ruler.after('escape','dollar_math',(state,silent)=>{
  const match=/^(\$\$|\$)([^\n]+?)\1(?!\$)/.exec(state.src.slice(state.pos))
  if(!match)return false
  if(!silent){const token=state.push('dollar_math','',0);token.content=match[2];token.meta=match[1].length===2}
  state.pos+=match[0].length
  return true
})
md.renderer.rules.dollar_math=(tokens,index)=>renderMath(tokens[index].content,tokens[index].meta)
function Text({text}){return <div className="statement" dangerouslySetInnerHTML={{__html:md.render(String(text||''))}}/>}

const CPP_TEMPLATE='#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    return 0;\n}\n'
const PY_TEMPLATE='import sys\n\ndef main():\n    pass\n\nif __name__ == "__main__":\n    main()\n'

async function copy(text,event){
  const el=event.currentTarget
  try {await navigator.clipboard.writeText(text);el.textContent='Đã chép';setTimeout(()=>{el.textContent='Sao chép'},1200)}
  catch {el.textContent='Hãy chọn và chép tay'}
}
export function Detail({problem,contest}){
  if(!problem)return <><PageTitle title="Đề bài"/><Empty>Không tìm thấy bài hoặc bài chưa mở.</Empty></>
  const to='submit/'+problem.slug+(contest?'?contest='+encodeURIComponent(contest):'')
  return <><Link to={contest?'contests/'+contest:'problems'} className="textlink">‹ {contest?'Về kỳ thi':'Kho bài tập'}</Link>
    <PageTitle title={problem.title} subtitle={problem.slug} action={<Link to={to} className="button"><Icon name="send" size={17}/> Nộp bài</Link>}/>
    <div className="detail-grid"><article className="panel article">
      <Text text={problem.statement}/>
      {[[problem.input_format,'Dữ liệu vào'],[problem.output_format,'Dữ liệu ra'],[problem.constraints,'Ràng buộc']].map(([body,title])=>body&&<section key={title}><h2>{title}</h2><Text text={body}/></section>)}
      {problem.samples?.length>0&&<section><h2>Ví dụ</h2>{problem.samples.map((sample,i)=><div className="sample" key={i}>{[['Input',sample.input],['Output',sample.output]].map(([label,content])=><div className="sample-box" key={label}><div><strong>{label}</strong><button className="textlink" type="button" onClick={e=>copy(content,e)}>Sao chép</button></div><pre>{content}</pre></div>)}</div>)}</section>}
      {!contest&&problem.editorial&&<details className="editorial"><summary>Gợi ý lời giải</summary><Text text={problem.editorial}/>{problem.complexity&&<code>{problem.complexity}</code>}</details>}
    </article><aside className="panel facts"><h2>Thông tin bài</h2><dl><dt>Độ khó</dt><dd><Level value={problem.difficulty}/></dd><dt>Thời gian</dt><dd>{(problem.time_ms/1000).toLocaleString('vi-VN')} giây</dd><dt>Bộ nhớ</dt><dd>{problem.memory_mb} MiB</dd><dt>Điểm</dt><dd>{problem.points||100}</dd></dl><div className="tags">{(problem.tags||[]).map(t=><Link key={t} className="badge subtle" to={'problems?topic='+encodeURIComponent(t)}>{t}</Link>)}</div></aside></div>
  </>
}
function CodeEditor({language,code,change}){
  const pre=useRef(null)
  const grammar=language==='py3'?'python':'cpp'
  const highlight=Prism.highlight(code,Prism.languages[grammar],grammar)+'\n'
  return <div className="editor"><pre ref={pre} aria-hidden="true"><code dangerouslySetInnerHTML={{__html:highlight}}/></pre>
  <textarea aria-label="Mã nguồn" maxLength={65536} spellCheck={false} autoCapitalize="off" autoComplete="off" value={code} onChange={e=>change(e.target.value)}
    onScroll={e=>{pre.current.scrollTop=e.currentTarget.scrollTop;pre.current.scrollLeft=e.currentTarget.scrollLeft}}
    onKeyDown={e=>{
      if(e.key!=='Tab'||e.shiftKey||e.ctrlKey||e.altKey)return
      e.preventDefault()
      const field=e.currentTarget,pos=field.selectionStart
      change(code.slice(0,pos)+'    '+code.slice(field.selectionEnd))
      requestAnimationFrame(()=>field.setSelectionRange(pos+4,pos+4))
    }}/></div>
}
export function Submit({problem,problems,contest,session,profile,health}){
  const [language,setLanguage]=useState('cpp17'),[code,setCode]=useState(CPP_TEMPLATE),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const request=useRef(null);const inFlight=useRef(false)
  const current=problem||(!contest?problems[0]:null)
  const canSubmit=Boolean(db&&profile?.enabled&&current)
  const options=contest?(current?[current]:[]):problems
  function updateLanguage(next){
    if(code===CPP_TEMPLATE||code===PY_TEMPLATE)setCode(next==='py3'?PY_TEMPLATE:CPP_TEMPLATE)
    setLanguage(next)
  }
  async function submit(e){
    e.preventDefault()
    if(!canSubmit||inFlight.current)return
    if(!code.trim()||new TextEncoder().encode(code).length>65536){setError('Nhập mã nguồn có dung lượng tối đa 64 KiB.');return}
    const fields={p_slug:current.slug,p_language:language,p_source:code,p_contest:contest||null}
    const signature=JSON.stringify(fields)
    if(request.current?.signature!==signature)request.current={signature,id:crypto.randomUUID()}
    inFlight.current=true;setBusy(true);setError('')
    try{
      const id=await rpc('submit',{...fields,p_request:request.current.id})
      go('submissions/'+id)
      request.current=null
    }catch(e){setError(e.message)}
    finally{inFlight.current=false;setBusy(false)}
  }
  return <><PageTitle title="Nộp bài" subtitle={current?.title}/>
    <form className="panel submit-panel" onSubmit={submit}>
      <div className="form-row">
        <label>Bài tập<select value={current?.slug||''} onChange={e=>go('submit/'+e.target.value)}>{!options.length&&<option value="">Chọn một bài đang mở</option>}{options.map(p=><option value={p.slug} key={p.slug}>{p.slug} · {p.title}</option>)}</select></label>
        <label>Ngôn ngữ<select value={language} onChange={e=>updateLanguage(e.target.value)}>{Object.entries(langs).map(([k,v])=><option key={k} value={k} disabled={k==='cpp23'&&!health?.languages?.cpp23}>{v}{k==='cpp23'&&!health?.languages?.cpp23?' · Chưa hỗ trợ':''}</option>)}</select></label>
      </div>
      <div className="code-label"><Icon name="code" size={18}/> Mã nguồn</div>
      <CodeEditor code={code} change={setCode} language={language}/>
      <Alert>{error}</Alert>
      <div className="form-actions"><span>{db&&!health?.online?'Bài nộp sẽ chờ trong hàng đợi khi worker ngoại tuyến.':''}</span><button className="button" disabled={!canSubmit||busy}><Icon name="send" size={18}/>{busy?'Đang gửi':'Gửi bài'}</button></div>
    </form>
    {db?<Gate session={session} profile={profile}/>:<Alert>Website chưa kết nối Supabase. Bạn vẫn có thể đọc đề và viết mã trong trình soạn thảo.</Alert>}
  </>
}

const explanations={Pending:'Bài đã được lưu và đang chờ worker.',Running:'Worker đang xử lý bài nộp.',AC:'Lời giải đạt toàn bộ nhóm test.',WA:'Kết quả khác đáp án.',TLE:'Vượt giới hạn thời gian.',MLE:'Vượt giới hạn bộ nhớ.',RE:'Chương trình gặp lỗi khi chạy.',CE:'Biên dịch không thành công.',OLE:'Vượt giới hạn dung lượng đầu ra.',JE:'Worker gặp lỗi trong quá trình chấm.'}
const usage=(v,unit)=>v!=null?v+' '+unit:'—'
function TestcaseProgress({progress,finished}){
  if(!progress?.total)return null
  const byNumber=new Map(progress.cases.map(test=>[test.test_no,test]))
  return <section>
    <h2>Testcase</h2>
    <p>{progress.cases.length}/{progress.total} đã chạy</p>
    <progress aria-label="Tiến độ chấm testcase" max={progress.total} value={progress.cases.length}/>
    <div className="scroll"><table>
      <thead><tr><th>Test</th><th>Nhóm</th><th>Kết quả</th><th>Thời gian</th><th>Bộ nhớ</th></tr></thead>
      <tbody>{Array.from({length:progress.total},(_,i)=>{
        const number=i+1,test=byNumber.get(number)
        return <tr key={number}><td>{number}</td><td>{test?.group_no??'—'}</td>
          <td>{test?<Verdict row={{...test,state:'Finished'}}/>:finished?'Chưa chạy':'Đang chờ'}</td>
          <td>{usage(test?.time_ms,'ms')}</td><td>{test?usage(test.memory_kb,'KiB'):'—'}</td></tr>
      })}</tbody>
    </table></div>
  </section>
}
export function Submissions({session,profile,id,problems}){
  const [all,setAll]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[showSource,setShowSource]=useState(false),[source,setSource]=useState(null)
  const query=useLoad(async()=>{
    if(!profile?.enabled)return []
    if(id){const row=await value(rows('submissions').eq('id',id).maybeSingle());return row?[row]:[]}
    const list=rows('submissions','id,slug,user_id,language,state,verdict,time_ms,score,created_at').order('created_at',{ascending:false}).limit(100)
    return value(all?list:list.eq('user_id',session.user.id))
  },[session?.user.id,profile?.enabled,id,all],id?1800:6000)
  if(!profile?.enabled)return <><PageTitle title="Bài nộp"/><Gate session={session} profile={profile}/></>
  const row=query.data?.[0]
  function titleFor(slug){return problems.find(p=>p.slug===slug)?.title||slug}
  async function action(fn){
    if(busy)return
    setError('');setBusy(true)
    try {await fn()}catch(e){setError(e.message)}finally{setBusy(false)}
  }
  if(id) return <><Link to="submissions" className="textlink">‹ Lịch sử bài nộp</Link><PageTitle title={row?titleFor(row.slug):'Chi tiết bài nộp'} subtitle={id}/>
    <Alert>{query.error||error}</Alert>
    {!row?<Empty>{query.loading?'Đang tải…':'Bài nộp không khả dụng.'}</Empty>:<section className="panel article">
      <div className="inline"><Verdict row={row}/><span>{explanations[row.verdict||row.state]}</span></div>
      <dl className="submission-facts"><dt>Ngôn ngữ</dt><dd>{langs[row.language]}</dd><dt>Trình biên dịch</dt><dd>{row.compiler||'—'}</dd><dt>Thời gian chạy</dt><dd>{usage(row.time_ms,'ms')}</dd><dt>Bộ nhớ đỉnh</dt><dd>{row.memory_kb==null?'—':(row.memory_kb/1024).toFixed(1)+' MiB'}</dd><dt>Điểm</dt><dd>{row.score??'—'}</dd><dt>Thời điểm nộp</dt><dd>{dateText(row.created_at)}</dd></dl>
      {!!row.groups?.length&&<div className="scroll"><table><thead><tr><th>Nhóm test</th><th>Đạt</th><th>Kết quả</th><th>Điểm</th></tr></thead><tbody>{row.groups.map(g=><tr key={g.group}><td>{g.group}</td><td>{g.passed}/{g.total}</td><td>{g.verdict}</td><td>{g.score}</td></tr>)}</tbody></table></div>}
      <TestcaseProgress progress={row.test_progress} finished={row.state==='Finished'}/>
      <div className="inline">
        {(profile.is_admin||row.user_id===session.user.id)&&<button className="button secondary" disabled={busy} onClick={()=>action(async()=>{if(!showSource)setSource(await rpc('source',{p_id:id}));setShowSource(!showSource)})}>{showSource?'Ẩn mã nguồn':'Xem mã nguồn'}</button>}
        {profile.is_admin&&row.state==='Finished'&&<button className="button secondary" disabled={busy} onClick={()=>action(async()=>{await rpc('rejudge',{p_id:id});setShowSource(false);query.refresh()})}>Chấm lại</button>}
      </div>
      {showSource&&source&&<><pre className="source">{source.source}</pre>{source.diagnostic&&<pre className="source diagnostic">{source.diagnostic}</pre>}</>}
    </section>}
  </>
  return <><PageTitle title="Bài nộp" action={<Link to="submit" className="button"><Icon name="send"/> Nộp bài</Link>}/>
    <Alert>{query.error}</Alert><section className="panel">
    <div className="tabs"><button className={!all?'active':''} onClick={()=>setAll(false)}>Của tôi</button><button className={all?'active':''} onClick={()=>setAll(true)}>Tất cả</button></div>
    <div className="scroll"><table><thead><tr><th>Bài tập</th><th>Ngôn ngữ</th><th>Kết quả</th><th>Thời gian</th><th>Điểm</th><th>Đã nộp</th></tr></thead><tbody>{(query.data||[]).map(s=><tr key={s.id}><td><Link className="problem-link" to={'submissions/'+s.id}>{titleFor(s.slug)}</Link><small className="mono">{s.id.slice(0,8)}</small></td><td>{langs[s.language]}</td><td><Verdict row={s}/></td><td>{usage(s.time_ms,'ms')}</td><td>{s.score??'—'}</td><td>{dateText(s.created_at)}</td></tr>)}</tbody></table></div>
    {!query.data?.length&&<Empty>{query.loading?'Đang tải…':'Chưa có bài nộp nào.'}</Empty>}
    </section></>
}
