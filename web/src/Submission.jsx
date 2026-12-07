import {useLanguage} from './language'
import React, {useEffect, useId, useMemo, useRef, useState} from 'react'
import Prism from 'prismjs'
import 'prismjs/components/prism-c'
import 'prismjs/components/prism-cpp'
import 'prismjs/components/prism-python'
import markdownIt from 'markdown-it'
import katex from 'katex'
import DOMPurify from 'dompurify'
import 'katex/dist/katex.min.css'
import {db,value,rows,rpc,useLoad,dateText,langs,go,profilePath,resubmitPath,withSubmissionMaxPoints} from './api'
import {Alert,Empty,Gate,Icon,Link,MemberName,PageTitle,Rating,Verdict} from './ui'
import {canonicalProblemSlug,csesGroup,meetInMiddleFolder,meetInMiddleSlugs,meetInMiddleTitle,nctExams,nctProblemFolder,problemSlugAliases,tddlProblemFolder} from './problemMetadata'
import ProblemWorkspace from './ProblemWorkspace'
import {ProblemStatus} from './ProblemStatus'
import {accountRequest} from './Account'
import {captchaProtection,SignupCaptcha,signupSiteKey} from './SignupCaptcha'
import {ContentMotion} from './ContentMotion'
import {formatSubmissionPoints} from './submissionPoints'

const renderMath=(source,displayMode)=>katex.renderToString(source,{displayMode,throwOnError:false,trust:false,maxExpand:200,maxSize:12})
const md=markdownIt({html:false,linkify:false})
const statementSanitizer={
  USE_PROFILES:{html:true,mathMl:true,svg:true},
  FORBID_TAGS:['style','form','input','textarea','select','option','iframe','object','embed','foreignObject','base'],
  ALLOW_DATA_ATTR:false,
}
md.inline.ruler.after('escape','dollar_math',(state,silent)=>{
  const match=/^(\$\$|\$)([^\n]+?)\1(?!\$)/.exec(state.src.slice(state.pos))
  if(!match)return false
  if(!silent){const token=state.push('dollar_math','',0);token.content=match[2];token.meta=match[1].length===2}
  state.pos+=match[0].length
  return true
})
md.renderer.rules.dollar_math=(tokens,index)=>renderMath(tokens[index].content,tokens[index].meta)
md.core.ruler.push('sample_blocks',state=>{
  let sampleLevel=0
  for(let i=0;i<state.tokens.length;i++){
    const token=state.tokens[i]
    if(token.type==='heading_open'){
      const level=Number(token.tag.slice(1))
      if(/^(ví dụ|examples?)$/iu.test(state.tokens[i+1]?.content.trim()))sampleLevel=level
      else if(level<=sampleLevel)sampleLevel=0
    }
    if(sampleLevel&&(token.type==='fence'||token.type==='code_block'))token.meta={copySample:true}
  }
})
for(const type of ['fence','code_block']){
  const render=md.renderer.rules[type]
  md.renderer.rules[type]=(tokens,index,options,env,self)=>{
    const block=render(tokens,index,options,env,self)
    if(!tokens[index].meta?.copySample)return block
    const label=md.utils.escapeHtml(env.copyLabel)
    return `<div class="sample-copy-box">${block}<button type="button" class="textlink sample-copy">${label}</button></div>`
  }
}
function Text({text}){
  const {tr}=useLanguage()
  const html=DOMPurify.sanitize(md.render(String(text||''),{copyLabel:tr('Sao chép')}),statementSanitizer)
  return <div className="statement" onClick={event=>{
    const button=event.target.closest('button.sample-copy')
    const sample=button?.parentElement.querySelector('code')
    if(sample)copy(sample.textContent,button,tr)
  }} dangerouslySetInnerHTML={{__html:html}}/>
}

const CPP_TEMPLATE='#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    return 0;\n}\n'
const PY_TEMPLATE='import sys\n\ndef main():\n    pass\n\nif __name__ == "__main__":\n    main()\n'
const ASKTREE_TEMPLATE='#include "asktreelib.h"\n\nvoid SOLVE(int N) {\n    \n}\n'

async function copy(text,el,tr){
  try {await navigator.clipboard.writeText(text);el.textContent=tr("Đã chép");setTimeout(()=>{el.textContent=tr("Sao chép")},1200)}
  catch {el.textContent=tr("Hãy chọn và chép tay")}
}
function SubmissionSource({code,language}){
  const {tr}=useLanguage()
  const [copyStatus,setCopyStatus]=useState('')
  const grammar=language==='py3'?'python':language?.startsWith('cpp')?'cpp':null
  // Prism escapes source text as it generates token markup.
  const highlighted=useMemo(()=>grammar?Prism.highlight(code,Prism.languages[grammar],grammar):null,[code,grammar])

  async function copySource(){
    try {
      await navigator.clipboard.writeText(code)
      setCopyStatus('Đã chép')
    } catch {
      setCopyStatus('Hãy chọn và chép tay')
    }
  }

  return <div className="submission-source">
    <div className="submission-source-bar">
      <span>{langs[language]||tr('Mã nguồn')}</span>
      <div className="inline">
        <span role="status">{tr(copyStatus)}</span>
        <button className="button secondary" type="button" onClick={copySource}>{tr('Sao chép')}</button>
      </div>
    </div>
    <pre className="source" tabIndex={0} aria-label={tr('Mã nguồn')}>{highlighted===null
      ?<code>{code}</code>
      :<code className={'language-'+grammar} dangerouslySetInnerHTML={{__html:highlighted}}/>}</pre>
  </div>
}
function ProblemTags({tags}){
  const {tr}=useLanguage()
  const [visible,setVisible]=useState(false)
  if(!tags?.length)return null
  return <>
    <button type="button" className="button secondary" aria-expanded={visible} onClick={()=>setVisible(value=>!value)}>
      {visible?tr('Ẩn chủ đề'):tr('Hiện chủ đề')}
    </button>
    {visible&&<div className="tags problem-tags">{tags.map(tag=><Link key={tag} className="badge subtle" to={'problems?topic='+encodeURIComponent(tag)}>{tag}</Link>)}</div>}
  </>
}

export function Detail({problem,contest,session,profile,health,stats,fromFolder,readingOnly=false}){
 const {tr,language}=useLanguage()
  const [showSubmissions,setShowSubmissions]=useState(false)
  const submissionsId=useId()

  if(!problem)return <><PageTitle title={tr("Đề bài")}/><Empty>{tr("Không tìm thấy bài hoặc bài chưa mở.")}</Empty></>
  const category=csesGroup(problem)
  const folder=tddlProblemFolder(problem.slug)
  const csesLink=category&&problem.cses_id?'https://cses.fi/problemset/task/'+problem.cses_id:null
  const author=problem.author||(csesLink?'CSES':null)
  const authorLink=author==='thai9cdb1'?'https://codeforces.com/profile/thai9cdb1':csesLink
  const backToMeetInMiddle=meetInMiddleSlugs.includes(problem.slug)&&(fromFolder===meetInMiddleFolder||!category)
  const backToNct=nctProblemFolder(problem.slug)
  const backList=backToNct?'problems?folder='+backToNct:backToMeetInMiddle?'problems?folder='+meetInMiddleFolder:
    category?'problems?folder=cses&group='+category:folder?'problems?folder='+folder:'problems'
  const backName=contest?tr('Về kỳ thi'):backToNct?nctExams[backToNct].title:backToMeetInMiddle?meetInMiddleTitle:
    category?tr('Thư mục CSES'):folder||tr('Kho bài tập')
  const back=contest?'contests/'+contest:backList+(backList.includes('?')?'&':'?')+'returnTo='+encodeURIComponent(canonicalProblemSlug(problem.slug))
  const title=<>{problem.title}<ProblemStatus slug={problem.slug} stats={stats}/></>
  return <ProblemWorkspace key={JSON.stringify([problem.slug,contest])} title={title} subtitle={canonicalProblemSlug(problem.slug)}
    action={<button type="button" className="button secondary problem-submissions-toggle" aria-expanded={showSubmissions}
      aria-controls={submissionsId} onClick={()=>setShowSubmissions(value=>!value)}><Icon name="list" size={18}/>{tr('Bài nộp')}</button>}
    back={<Link to={back} className="textlink" onClick={event=>{
      if(contest||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
      event.preventDefault()
      go(back)
    }}>‹ {backName}</Link>}>
    <div className={showSubmissions?'problem-submissions-layout':undefined}>
      <aside id={submissionsId} className="problem-submissions" hidden={!showSubmissions} aria-label={tr('Bài nộp')}>
        {showSubmissions&&<Submissions key={JSON.stringify([problem.slug,session?.user.id])} session={session}
          profile={profile} problemSlug={problem.slug}/>}
      </aside>
      <div className="problem-statement-content">
        {readingOnly&&<Alert>{tr('Bài này đang chờ nhập bộ test hoặc kiểu chấm phù hợp để mở nộp bài.')}</Alert>}
        <div className="detail-grid"><section className="panel facts">
          <h2>{tr("Thông tin bài")}</h2>
          <dl>
            <div><dt>Rating</dt><dd><Rating value={problem.rating}/></dd></div>
            <div><dt>{tr("Thời gian")}</dt><dd>{(problem.time_ms/1000).toLocaleString(language==='en'?'en-US':'vi-VN')}{tr(" giây")}</dd></div>
            <div><dt>{tr("Bộ nhớ")}</dt><dd>{problem.memory_mb} MiB</dd></div>
            <div><dt>{tr("Điểm")}</dt><dd>{problem.points||100}</dd></div>
            <div><dt>{tr('Người đăng')}</dt><dd className="attribution"><Link className="textlink" to={profilePath({username:'Mambo367'})}>Mambo367</Link></dd></div>
            {author&&<div><dt>{tr('Tác giả')}</dt><dd className="attribution">
              {authorLink?<a className="textlink" href={authorLink} target="_blank" rel="noreferrer">{author}</a>:author}
            </dd></div>}
          </dl>
          {category&&problem.cses_id&&<p className="cses-credit"><small>{tr('Bản dịch tiếng Việt lấy từ bộ sưu tập của')} <a className="textlink" href="https://github.com/ntanthedev/CSES-Problems-set/tree/dbc77ad8d2f7438379c46975f9ecc9dcb069c251" target="_blank" rel="noreferrer">ntanthedev</a>. {tr('MamboOJ định dạng lại nội dung đề.')} <Link className="textlink" to="credits">{tr('Ghi công và nguồn')}</Link></small></p>}
          <ProblemTags key={problem.slug} tags={problem.tags}/>
        </section><article className="panel article">
          <Text text={problem.statement}/>
          {[[problem.input_format,tr("Dữ liệu vào")],[problem.output_format,tr("Dữ liệu ra")],[problem.constraints,tr("Ràng buộc")]].map(([body,title])=>body&&<section key={title}><h2>{title}</h2><Text text={body}/></section>)}
          {problem.samples?.length>0&&<section><h2>{tr("Ví dụ")}</h2>{problem.samples.map((sample,i)=><div className="sample" key={i}>{[['Input',sample.input],['Output',sample.output]].map(([label,content])=><div className="sample-box" key={label}><div><strong>{label}</strong></div><div className="sample-copy-box"><pre>{content}</pre><button className="textlink sample-copy" type="button" onClick={e=>copy(content,e.currentTarget,tr)}>{tr("Sao chép")}</button></div></div>)}</div>)}</section>}
        </article></div>
        {!readingOnly&&<SubmitForm key={JSON.stringify([problem.slug,contest,session?.user.id])} embedded
          problem={problem} contest={contest} session={session} profile={profile} health={health}/>}
      </div>
    </div>
  </ProblemWorkspace>
}
function CodeEditor({language,code,change}){
 const {tr}=useLanguage()

  const pre=useRef(null)
  const grammar=language==='py3'?'python':'cpp'
  const highlight=Prism.highlight(code,Prism.languages[grammar],grammar)+'\n'
  return <div className="editor"><pre ref={pre} aria-hidden="true"><code dangerouslySetInnerHTML={{__html:highlight}}/></pre>
  <textarea aria-label={tr("Mã nguồn")} maxLength={65536} spellCheck={false} autoCapitalize="off" autoComplete="off" value={code} onChange={e=>change(e.target.value)}
    onScroll={e=>{pre.current.scrollTop=e.currentTarget.scrollTop;pre.current.scrollLeft=e.currentTarget.scrollLeft}}
    onKeyDown={e=>{
      if(e.key!=='Tab'||e.shiftKey||e.ctrlKey||e.altKey)return
      e.preventDefault()
      const field=e.currentTarget,pos=field.selectionStart
      change(code.slice(0,pos)+'    '+code.slice(field.selectionEnd))
      requestAnimationFrame(()=>field.setSelectionRange(pos+4,pos+4))
    }}/></div>
}
export function Submit({from,problem,contest,session,profile,health}){
  const {tr}=useLanguage()
  const query=useLoad(async()=>{
    if(!from||!profile?.enabled||!session?.user.id)return null
    const row=await value(rows('submissions','slug,contest_id,language').eq('id',from).eq('user_id',session.user.id).maybeSingle())
    if(!row||row.slug!==problem.slug||row.contest_id!==(contest||null))throw new Error('Bài nộp không khả dụng.')
    const data=await rpc('source',{p_id:from})
    if(typeof data?.source!=='string')throw new Error('Bài nộp không khả dụng.')
    return {language:row.language,source:data.source}
  },[from,problem.slug,contest,session?.user.id,profile?.enabled])
  if(from&&!profile?.enabled)return <><PageTitle title={tr('Nộp lại')}/><Gate session={session} profile={profile}/></>
  if(from&&!query.data)return <>
    <Link to={'submissions/'+encodeURIComponent(from)} className="textlink">‹ {tr('Chi tiết bài nộp')}</Link>
    <PageTitle title={tr('Nộp lại')}/>
    {query.error?<Alert>{tr(query.error)}</Alert>:<Empty>{tr('Đang tải…')}</Empty>}
  </>
  return <SubmitForm problem={problem} contest={contest} session={session} profile={profile} health={health} from={from} draft={query.data}/>
}

function SubmitForm({problem,contest,session,profile,health,from,draft,embedded=false}){
 const {tr}=useLanguage()

  const asktree=problem.slug==='TDDL26_DONG_D9ASKTREEZ'
  const [language,setLanguage]=useState(draft?.language||'cpp17'),[code,setCode]=useState(draft?.source??(asktree?ASKTREE_TEMPLATE:CPP_TEMPLATE)),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const request=useRef(null);const inFlight=useRef(false)
  const [captcha,setCaptcha]=useState(''),[captchaAttempt,setCaptchaAttempt]=useState(0)
  const [guard,setGuard]=useState(null),[clock,setClock]=useState(Date.now())
  useEffect(()=>{
    let live=true,busy=false
    async function load(){
      if(busy)return
      busy=true
      try{const data=await rpc('submit_status');if(live){setGuard(data);setClock(Date.now())}}catch{}
      finally{busy=false}
    }
    load()
    const poll=setInterval(()=>{if(!document.hidden)load()},10000)
    return ()=>{live=false;clearInterval(poll)}
  },[])
  const nextAllowed=guard?.next_allowed_at?Date.parse(guard.next_allowed_at):0
  const waitSeconds=Math.max(0,Math.ceil((nextAllowed-clock)/1000))
  const waitText=seconds=>seconds>=60?`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`:`${seconds}s`
  const canSubmit=Boolean(db&&profile?.enabled&&problem&&(!asktree||language!=='py3')&&(language!=='cpp23'||health?.languages?.cpp23)&&(!captchaProtection||captcha)&&waitSeconds===0)
  const waiting=waitSeconds>0
  useEffect(()=>{
    if(!waiting)return
    const tick=setInterval(()=>{if(!document.hidden)setClock(Date.now())},1000)
    return ()=>clearInterval(tick)
  },[waiting])
  function updateLanguage(next){
    if(!draft&&(code===CPP_TEMPLATE||code===PY_TEMPLATE))setCode(next==='py3'?PY_TEMPLATE:CPP_TEMPLATE)
    setLanguage(next)
  }
  async function submit(e){
    e.preventDefault()
    if(!canSubmit||inFlight.current)return
    if(!code.trim()||new TextEncoder().encode(code).length>65536){setError(tr("Nhập mã nguồn có dung lượng tối đa 64 KiB."));return}
    const fields={p_slug:problem.slug,p_language:language,p_source:code,p_contest:contest||null}
    const signature=JSON.stringify(fields)
    if(request.current?.signature!==signature)request.current={signature,id:crypto.randomUUID()}
    inFlight.current=true;setBusy(true);setError('')
    try{
      const args={...fields,p_request:request.current.id}
      let id
      if(captchaProtection){
        const result=await accountRequest({action:'submit',captcha,...args})
        if(result?.submitError)throw new Error(result.submitError)
        if(!result?.id)throw new Error('Dịch vụ tài khoản chưa phản hồi. Hãy thử lại sau.')
        id=result.id
      }else{
        const result=await rpc('submit',args)
        if(result?.error)throw new Error(result.error)
        if(!result?.id)throw new Error('Không nhận được mã bài nộp. Hãy thử lại sau.')
        id=result.id
      }
      go('submissions/'+id)
      request.current=null
    }catch(e){
      setError(tr(e.message))
      try{setGuard(await rpc('submit_status'));setClock(Date.now())}catch{}
    }
    finally{
      if(captchaProtection){setCaptcha('');setCaptchaAttempt(value=>value+1)}
      inFlight.current=false;setBusy(false)
    }
  }
  const detail='problems/'+problem.slug+(contest?'?contest='+encodeURIComponent(contest):'')
  return <>{!embedded&&<><Link to={from?'submissions/'+encodeURIComponent(from):detail} className="textlink">‹ {tr(from?'Chi tiết bài nộp':'Đề bài')}</Link>
    <PageTitle title={tr(from?'Nộp lại':'Nộp bài')} subtitle={problem.slug+' · '+problem.title}/></>}
    <form className="panel submit-panel" onSubmit={submit}>
      {embedded&&<h2>{tr('Nộp bài')}</h2>}
      <div className="form-row">
        <label>{tr("Ngôn ngữ")}<select value={language} onChange={e=>updateLanguage(e.target.value)}>{Object.entries(langs).filter(([key])=>!asktree||key!=='py3').map(([k,v])=><option key={k} value={k} disabled={k==='cpp23'&&!health?.languages?.cpp23}>{v}{k==='cpp23'&&!health?.languages?.cpp23?tr(" · Chưa hỗ trợ"):''}</option>)}</select></label>
      </div>
      <div className="code-label"><Icon name="code" size={18}/>{tr(" Mã nguồn")}</div>
      <CodeEditor code={code} change={setCode} language={language}/>
      {captchaProtection&&profile?.enabled&&!signupSiteKey&&<Alert>{tr('CAPTCHA chưa được cấu hình.')}</Alert>}
      {waitSeconds>0&&<Alert>{tr('Vui lòng chờ {seconds} trước khi nộp bài tiếp theo.').replace('{seconds}',waitText(waitSeconds))}</Alert>}
      <Alert>{error}</Alert>
      <div className="form-actions">
        {db&&!health?.online&&<span>{tr("Bài nộp sẽ chờ trong hàng đợi khi worker ngoại tuyến.")}</span>}
        <div className="submit-controls">
          {captchaProtection&&profile?.enabled&&signupSiteKey&&<div className="submit-captcha">
            <SignupCaptcha onToken={setCaptcha} attempt={captchaAttempt} action="submit"/>
          </div>}
          <button type="submit" className="button" disabled={!canSubmit||busy}><Icon name="send" size={18}/>{tr(busy?'Đang gửi':from?'Nộp lại':'Gửi bài')}</button>
        </div>
      </div>
    </form>
    {db?<Gate session={session} profile={profile}/>:<Alert>{tr("Website chưa kết nối Supabase. Bạn vẫn có thể đọc đề và viết mã trong trình soạn thảo.")}</Alert>}
  </>
}

const explanations={Pending:'Bài đã được lưu và đang chờ worker.',Running:'Worker đang xử lý bài nộp.',AC:'Lời giải đạt toàn bộ nhóm test.',WA:'Kết quả khác đáp án.',TLE:'Vượt giới hạn thời gian.',MLE:'Vượt giới hạn bộ nhớ.',RE:'Chương trình gặp lỗi khi chạy.',CE:'Biên dịch không thành công.',OLE:'Vượt giới hạn dung lượng đầu ra.',JE:'Worker gặp lỗi trong quá trình chấm.'}
const usage=(v,unit)=>v!=null?v+' '+unit:'—'
function ResultsToggle({collapsed,onToggle,controls,label}){
  return <button type="button" className="icon-btn results-toggle" aria-expanded={!collapsed} aria-controls={controls}
    aria-label={label} title={label} onClick={onToggle}><Icon name={collapsed?'plus':'minus'} size={16}/></button>
}
function TestcaseProgress({progress,finished,collapsed,onToggle,bodyId}){
 const {tr}=useLanguage()

  if(!progress?.total)return null
  const byNumber=new Map(progress.cases.map(test=>[test.test_no,test]))
  return <section id="submission-testcases" tabIndex={-1} className="submission-jump-target">
    <h2>{tr("Toàn bộ testcase")}</h2>
    <p>{progress.cases.length}/{progress.total}{tr(" đã chạy")}</p>
    <progress aria-label={tr("Tiến độ chấm testcase")} max={progress.total} value={progress.cases.length}/>
    <div className="scroll"><table>
      <thead><tr><th>Test</th><th>{tr("Nhóm")}</th><th>{tr("Kết quả")}</th><th>{tr("Thời gian")}</th><th><span className="results-heading">{tr("Bộ nhớ")}<ResultsToggle collapsed={collapsed} onToggle={onToggle} controls={bodyId} label={tr(collapsed?'Mở rộng testcase':'Thu gọn testcase')}/></span></th></tr></thead>
      <tbody id={bodyId} hidden={collapsed}>{Array.from({length:progress.total},(_,i)=>{
        const number=i+1,test=byNumber.get(number)
        return <tr key={number} id={'submission-testcase-'+number} tabIndex={-1} className="submission-jump-target"><td>{number}</td><td>{test?.group_no??'—'}</td>
          <td>{test?<Verdict row={{...test,state:'Finished'}}/>:finished?tr("Chưa chạy"):tr("Đang chờ")}</td>
          <td>{usage(test?.time_ms,'ms')}</td><td>{test?usage(test.memory_kb,'KiB'):'—'}</td></tr>
      })}</tbody>
    </table></div>
  </section>
}
function Submitter({row}){
  const member=row.submitter
  if(!member)return '—'
  return <>
    <Link className="problem-link" to={profilePath({username:member.username,id:row.user_id})}><MemberName member={member}/></Link>
    {member.username&&member.username!==member.handle&&<small>@{member.username}</small>}
  </>
}

export function Submissions({session,profile,id,problems,problemSlug}){
 const {tr,language}=useLanguage()

  const [groupsCollapsed,setGroupsCollapsed]=useState(false),[testsCollapsed,setTestsCollapsed]=useState(false)
  const groupsBodyId=useId(),testsBodyId=useId()
  useEffect(()=>{setGroupsCollapsed(false);setTestsCollapsed(false)},[id])
  const compact=Boolean(problemSlug)
  const userId=session?.user.id
  const isAdmin=Boolean(profile?.is_admin)
  const listLimit=100
  const [all,setAll]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[showSource,setShowSource]=useState(false),[source,setSource]=useState(null)
  const query=useLoad(async()=>{
    if(!userId||!profile?.enabled)return {all,entries:[]}
    async function read(allMembers){
      function submissions(extra){
        const fields=id?'*':'id,slug,user_id,contest_id,language,state,verdict,time_ms,score,created_at'
        const join=allMembers?'!inner':''
        const query=rows('submissions',fields+',submitter:mambo_profiles'+join+'(handle,username,is_admin'+extra+')')
        if(id)return query.eq('id',id).limit(1)
        if(problemSlug)query.in('slug',problemSlugAliases(problemSlug))
        const list=query.order('created_at',{ascending:false}).limit(listLimit)
        return allMembers?list.eq('submitter.is_admin',false):list.eq('user_id',userId)
      }
      let result=await submissions(',banner_rank,rating')
      if(result.error?.code==='42703')result=await submissions(',banner_rank')
      return value(result.error?.code==='42703'?submissions(''):result)
    }
    if(compact&&all&&isAdmin){
      // Keep admin submissions private to their submitter, including in the problem history.
      const [members,own]=await Promise.all([read(true),read(false)])
      const distinct=new Map([...members,...own].map(row=>[row.id,row]))
      const entries=[...distinct.values()].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)).slice(0,listLimit)
      return {all,entries:await withSubmissionMaxPoints(entries)}
    }
    const entries=await read(all&&!id)
    const visible=id?entries.filter(row=>!row.submitter?.is_admin||row.user_id===userId):entries
    return {all,entries:await withSubmissionMaxPoints(visible)}
  },[userId,profile?.enabled,id,all,problemSlug,isAdmin],id?1800:6000)
  if(!userId||!profile?.enabled)return <>{!compact&&<PageTitle title={tr("Bài nộp")}/>}<Gate session={session} profile={profile}/></>
  const entries=query.data?.all===all?query.data.entries:null
  const loading=query.loading||(!entries&&!query.error)
  const row=entries?.[0]
  const numberFormat=new Intl.NumberFormat(language)
  function titleFor(slug){return problems.find(p=>p.slug===slug)?.title||slug}
  async function action(fn){
    if(busy)return
    setError('');setBusy(true)
    try {await fn()}catch(e){setError(e.message)}finally{setBusy(false)}
  }
  const groups=row?.groups??[]
  const progress=row?.test_progress
  function jumpTo(id){
    if(id.startsWith('submission-group-'))setGroupsCollapsed(false)
    else setTestsCollapsed(false)
    requestAnimationFrame(()=>{
      const target=document.getElementById(id)
      target?.focus({preventScroll:true})
      target?.scrollIntoView({block:'start'})
    })
  }
  if(id) return <><Link to="submissions" className="textlink">{tr("‹ Lịch sử bài nộp")}</Link><PageTitle title={row?<Link className="submission-title-link" to={'problems/'+row.slug+(row.contest_id?'?contest='+encodeURIComponent(row.contest_id):'')}>{titleFor(row.slug)}</Link>:tr("Chi tiết bài nộp")} subtitle={id}/>
    <Alert>{query.error||error}</Alert>
    {!row?<Empty>{query.loading?tr("Đang tải…"):tr("Bài nộp không khả dụng.")}</Empty>:<section className="panel article">
      <div className="inline"><Verdict row={row}/><span>{tr(explanations[row.verdict||row.state])}</span></div>
      <div className="inline submission-actions">
        {(profile.is_admin||row.user_id===session.user.id)&&<button className="button secondary" disabled={busy} onClick={()=>action(async()=>{if(!showSource)setSource(await rpc('source',{p_id:id}));setShowSource(!showSource)})}>{showSource?tr("Ẩn mã nguồn"):tr("Xem mã nguồn")}</button>}
        {row.user_id===session.user.id&&row.state==='Finished'&&<Link className="button secondary" to={resubmitPath(row)}>{tr('Nộp lại')}</Link>}
      </div>
      {(groups.length>0||progress?.total>0)&&<nav className="inline submission-actions" aria-label={tr("Đi tới kết quả chấm")}>
        {groups.map(group=>{
          const first=progress?.cases?.filter(test=>Number(test.group_no)===Number(group.group))
            .reduce((min,test)=>Math.min(min,test.test_no),Infinity)
          const target=Number.isFinite(first)?'submission-testcase-'+first:'submission-group-'+group.group
          return <button key={group.group} type="button" className="button secondary" onClick={()=>jumpTo(target)}>Subtask {group.group}</button>
        })}
        {progress?.total>0&&<button type="button" className="button secondary" onClick={()=>jumpTo('submission-testcases')}>{tr("Toàn bộ testcase")}</button>}
      </nav>}
      {showSource&&source&&<>
        {typeof source.source==='string'&&<SubmissionSource code={source.source} language={row.language}/>}
        {source.diagnostic&&<pre className="source diagnostic">{source.diagnostic}</pre>}
      </>}
      <dl className="submission-facts">
        <dt>{tr("Người nộp")}</dt><dd><Submitter row={row}/></dd>
        <dt>{tr("Ngôn ngữ")}</dt><dd>{langs[row.language]}</dd>
        <dt>{tr("Trình biên dịch")}</dt><dd>{row.compiler||'—'}</dd>
        <dt>{tr("Thời gian chạy")}</dt><dd>{usage(row.time_ms,'ms')}</dd>
        <dt>{tr("Bộ nhớ đỉnh")}</dt><dd>{row.memory_kb==null?'—':(row.memory_kb/1024).toFixed(1)+' MiB'}</dd>
        <dt>{tr("Điểm")}</dt><dd>{formatSubmissionPoints(row.score,row.maxPoints,numberFormat)}</dd>
        <dt>{tr("Thời điểm nộp")}</dt><dd>{dateText(row.created_at,language)}</dd>
      </dl>
      {groups.length>0&&<div className="scroll"><table><thead><tr><th>{tr("Nhóm test")}</th><th>{tr("Đạt")}</th><th>{tr("Kết quả")}</th><th><span className="results-heading">{tr("Điểm")}<ResultsToggle collapsed={groupsCollapsed} onToggle={()=>setGroupsCollapsed(value=>!value)} controls={groupsBodyId} label={tr(groupsCollapsed?'Mở rộng nhóm test':'Thu gọn nhóm test')}/></span></th></tr></thead><tbody id={groupsBodyId} hidden={groupsCollapsed}>{groups.map(g=><tr key={g.group} id={'submission-group-'+g.group} tabIndex={-1} className="submission-jump-target">
        <td>{g.group}</td><td>{g.passed}/{g.total}</td><td>{g.verdict}</td>
        <td>{formatSubmissionPoints(g.score,row.maxPoints,numberFormat)}</td>
      </tr>)}</tbody></table></div>}
      <TestcaseProgress progress={row.test_progress} finished={row.state==='Finished'} collapsed={testsCollapsed} onToggle={()=>setTestsCollapsed(value=>!value)} bodyId={testsBodyId}/>
    </section>}
  </>
  return <>{!compact&&<PageTitle title={tr("Bài nộp")}/>}
    <Alert>{query.error}</Alert><section className="panel">
    <div className="tabs"><button type="button" aria-pressed={!all} className={!all?'active':''} onClick={()=>setAll(false)}>{tr(compact?"Bài nộp của tôi":"Của tôi")}</button><button type="button" aria-pressed={all} className={all?'active':''} onClick={()=>setAll(true)}>{tr(compact?"Tất cả bài nộp":"Tất cả")}</button></div>
    <ContentMotion revision={all} ready={Boolean(entries)} className="tab-content">
    <div className="scroll"><table>
      <thead><tr><th scope="col">{tr("Mã bài nộp")}</th>{!compact&&<th>{tr("Bài tập")}</th>}<th>{tr("Người nộp")}</th>{!compact&&<th>{tr("Ngôn ngữ")}</th>}<th>{tr("Kết quả")}</th>{!compact&&<th>{tr("Thời gian")}</th>}<th>{tr("Điểm")}</th>{!compact&&<th>{tr("Đã nộp")}</th>}</tr></thead>
      <tbody>{entries?.map(s=><tr key={s.id}>
        <td><Link className="textlink mono" to={'submissions/'+s.id} title={s.id}>{s.id.slice(0,8)}</Link></td>
        {!compact&&<td><Link className="problem-link" to={'problems/'+s.slug+(s.contest_id?'?contest='+encodeURIComponent(s.contest_id):'')}>{titleFor(s.slug)}</Link></td>}
        <td><Submitter row={s}/></td>{!compact&&<td>{langs[s.language]}</td>}<td><Verdict row={s}/></td>{!compact&&<td>{usage(s.time_ms,'ms')}</td>}
        <td>{formatSubmissionPoints(s.score,s.maxPoints,numberFormat)}</td>{!compact&&<td>{dateText(s.created_at,language)}</td>}
      </tr>)}</tbody>
    </table></div>
    {!entries?.length&&<Empty>{loading?tr("Đang tải…"):tr("Chưa có bài nộp nào.")}</Empty>}
    </ContentMotion>
    </section></>
}
