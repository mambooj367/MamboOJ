import React,{useEffect,useRef,useState} from 'react'
import {db,dateText,go,href,langs,profilePath,profileDisplayInfo,rows,rpc,useLoad,value,withSubmissionMaxPoints} from './api'
import {useLanguage} from './language'
import {Alert,Empty,Gate,Icon,Link,MemberName,MemberRating,PageTitle,Rating,Section,Verdict} from './ui'
import {validRating} from './problemMetadata'
import {RatingHistory} from './RatingHistory'
import {canPreviewRating,ratingDemoDays,ratingDemoHistory} from './ratingDemo'
import {ContentMotion} from './ContentMotion'
import {formatSubmissionPoints} from './submissionPoints'
import './profile.css'

const DAY=86400000
const PAGE_SIZE=25
const tabs=[['overview','Giới thiệu'],['problems','Bài tập'],['submissions','Bài nộp']]
const avatarTypes=['image/png','image/jpeg','image/webp','image/gif']
const profileStates={solved:'Đã giải',attempted:'Đã thử',new:'Chưa làm'}

async function profileData(name,isOwn,viewer){
  const lookup=await db.rpc('mambo_profile_by_name',{p_name:name}).maybeSingle()
  if(lookup.error?.code==='PGRST202'){
    const legacyId=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(name)
    const member=isOwn?viewer:legacyId?await value(rows('profiles').eq('id',name).maybeSingle()):null
    if(!member)return null
    const stats=await rpc('stats',{p_user:member.id})
    const verdicts=stats?.verdicts||{}
    return {member,verdicts,activity:{
      problems:Object.fromEntries((stats?.solved||[]).map(slug=>[slug,{solved:true,bestScore:100}])),
      total:Object.values(verdicts).reduce((sum,count)=>sum+count,0),
    }}
  }
  const member=await value(lookup)
  if(!member)return null
  const [avatar,activity,profiles]=await Promise.all([
    rpc('profile_avatar',{p_user:member.id}),rpc('profile_activity',{p_user:member.id}),profileDisplayInfo([member.id]),
  ])
  return {member:{...member,banner_rank:profiles.get(member.id)?.banner_rank,rating:profiles.get(member.id)?.rating??0},avatar,activity,verdicts:activity.verdicts}
}

function Avatar({image,name}){
  const [failed,setFailed]=useState(false)
  return <div className="profile-avatar" aria-hidden="true">
    {image&&!failed?<img src={image} alt="" onError={()=>setFailed(true)}/>:<span>{Array.from(name||'?').slice(0,2).join('').toUpperCase()}</span>}
  </div>
}

const calendarDay=(time=Date.now())=>new Date(time+7*3600000).toISOString().slice(0,10)
const vietnamMidnight=day=>new Date(day+'T00:00:00+07:00')

async function activityCounts(userId,start,end,columns,keyFor){
  const counts={}
  const pageSize=500
  for(let offset=0;;offset+=pageSize){
    const submissions=await value(rows('submissions',columns).eq('user_id',userId)
      .gte('created_at',start.toISOString()).lt('created_at',end.toISOString())
      .order('id').range(offset,offset+pageSize-1))
    for(const row of submissions){
      const result=keyFor(row)
      counts[result]=(counts[result]||0)+1
    }
    if(submissions.length<pageSize)return counts
  }
}

function dayVerdicts(userId,day){
  const start=vietnamMidnight(day)
  return activityCounts(userId,start,new Date(+start+DAY),'state,verdict',row=>row.verdict||row.state)
}

function VerdictCounts({counts}){
  return Object.entries(counts).filter(([,count])=>count>0).map(([result,count])=>
    <span className="badge subtle" key={result}>{result} · {count}</span>)
}

function SelectedDay({day,date,userId,count,demo}){
  const {tr}=useLanguage()
  const query=useLoad(()=>demo?null:dayVerdicts(userId,day),[userId,day,demo])
  const wrong=Math.floor(count/3)
  return <div className="profile-day-results" aria-live="polite">
    <span>{date}</span>
    {demo?<VerdictCounts counts={{AC:count-wrong,WA:wrong}}/>
      :query.error?<span>{query.error}</span>
      :query.loading?<span>{tr('Đang tải…')}</span>
      :<VerdictCounts counts={query.data||{}}/>}
  </div>
}

function ActivityCalendar({userId,createdAt,demo}){
  const {tr}=useLanguage()
  const [today,setToday]=useState(()=>calendarDay())
  const [chosenYear,setChosenYear]=useState(null)
  useEffect(()=>{
    const update=()=>setToday(calendarDay())
    const timer=setInterval(update,30000)
    window.addEventListener('focus',update)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',update)}
  },[])
  const currentYear=Number(today.slice(0,4))
  const createdTime=Date.parse(createdAt)
  const firstYear=Number.isFinite(createdTime)?Math.min(currentYear,Number(calendarDay(createdTime).slice(0,4))):currentYear
  const year=chosenYear??currentYear
  return <section className="panel">
    <div className="panel-title profile-calendar-heading">
      <h2>{tr('Hoạt động nộp bài')}</h2>
      <label>{tr('Năm')} <select value={year} onChange={event=>{
        const next=Number(event.target.value)
        setChosenYear(next===currentYear?null:next)
      }}>
        {Array.from({length:currentYear-firstYear+1},(_,index)=>currentYear-index).map(option=><option key={option}>{option}</option>)}
      </select></label>
    </div>
    <CalendarYear key={year} year={year} today={today} userId={userId} demo={demo}/>
  </section>
}

function CalendarYear({year,today,userId,demo}){
  const {tr,language}=useLanguage()
  const [selected,setSelected]=useState(null)
  const locale=language==='en'?'en-US':'vi-VN'
  const start=Date.UTC(year,0,1),end=Date.UTC(year+1,0,1)
  const first=start-((new Date(start).getUTCDay()+6)%7)*DAY
  const weeks=Math.ceil((end-first)/(7*DAY))
  const query=useLoad(()=>demo?null:activityCounts(userId,vietnamMidnight(year+'-01-01'),vietnamMidnight((year+1)+'-01-01'),
    'created_at',row=>calendarDay(Date.parse(row.created_at))),[userId,year,demo])
  const days=demo?ratingDemoDays(today):query.data||{}
  const dateLabel=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'UTC'})
  const monthLabel=new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'})
  const weekdayLabels=language==='vi'?['T2','T3','T4','T5','T6','T7','CN']:['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
  const total=Object.entries(days).reduce((sum,[day,count])=>day.startsWith(year+'-')?sum+count:sum,0)
  const describe=(date,count)=>dateLabel.format(date)+' · '+count+' '+tr('lượt nộp')
  return <div className="profile-activity">
      <Alert>{query.error}</Alert>
      <div className="profile-calendar-scroll">
        <div className="profile-calendar" style={{'--calendar-weeks':weeks}}>
          <div className="profile-months">{Array.from({length:12},(_,i)=>{
            const date=new Date(Date.UTC(year,i,1))
            const label=language==='vi'?'T'+(date.getUTCMonth()+1):monthLabel.format(date)
            return <span key={i} style={{gridColumn:2+Math.floor((+date-first)/(7*DAY))}}>{label}</span>
          })}</div>
          <div className="profile-days">
            {weekdayLabels.map(label=><span key={label} className="profile-weekday" aria-hidden="true">{label}</span>)}
            {Array.from({length:weeks*7},(_,i)=>{
              const date=new Date(first+i*DAY)
              const day=date.toISOString().slice(0,10)
              if(+date<start||+date>=end)return <span key={day} aria-hidden="true"/>
              const count=days[day]||0
              const level=count>=10?4:count>=5?3:count>=2?2:count
              return count?<button key={day} type="button" data-level={level} aria-label={describe(date,count)} title={describe(date,count)} aria-pressed={selected===day} onClick={()=>setSelected(current=>current===day?null:day)}/>
                :<span key={day} data-level="0" className={day>today?'future':undefined}/>
            })}
          </div>
        </div>
      </div>
      <div className="profile-activity-foot">
        {selected&&days[selected]?<SelectedDay key={selected} day={selected} date={dateLabel.format(new Date(selected+'T00:00:00Z'))}
          userId={userId} count={days[selected]} demo={demo}/>:<span aria-live="polite">{!demo&&query.loading?tr('Đang tải…'):!query.error&&`${total} ${tr('lượt nộp trong năm')}`}</span>}
        <div className="profile-legend" aria-hidden="true">{tr('Ít')}{[0,1,2,3,4].map(level=><span data-level={level} key={level}/>)}{tr('Nhiều')}</div>
      </div>
    </div>
}

function ProfileProblems({problems,activity}){
  const {tr}=useLanguage()
  const [filter,setFilter]=useState('all')
  const bySlug=new Map(problems.map(problem=>[problem.slug,problem]))
  for(const slug of Object.keys(activity.problems)){
    if(!bySlug.has(slug))bySlug.set(slug,{slug,title:slug})
  }
  const entries=[...bySlug.values()].map(problem=>{
    const attempt=activity.problems[problem.slug]
    return {problem,attempt,state:attempt?.solved?'solved':attempt?'attempted':'new'}
  }).filter(entry=>filter==='all'||entry.state===filter)
  return <Section title={tr('Trạng thái làm bài')}>
    <div className="profile-toolbar"><select aria-label={tr('Trạng thái')} value={filter} onChange={e=>setFilter(e.target.value)}>
      <option value="all">{tr('Mọi trạng thái')}</option>
      {Object.entries(profileStates).map(([key,label])=><option value={key} key={key}>{tr(label)}</option>)}
    </select></div>
    {!entries.length?<Empty>{tr('Không tìm thấy bài phù hợp.')}</Empty>:<div className="scroll"><table>
      <thead><tr><th>{tr('Mã bài')}</th><th>{tr('Bài tập')}</th><th>{tr('Trạng thái')}</th><th>{tr('Điểm cao nhất')}</th></tr></thead>
      <tbody>{entries.map(({problem,attempt,state})=><tr key={problem.slug}>
        <td className="mono">{problem.slug}</td><td><Link className="problem-link" to={'problems/'+problem.slug}>{problem.title}</Link>{validRating(problem.rating)&&<small><Rating value={problem.rating}/></small>}</td>
        <td><span className={'badge '+(state==='solved'?'easy':state==='attempted'?'medium':'subtle')}>{tr(profileStates[state])}</span></td>
        <td>{attempt?.bestScore==null?'—':attempt.bestScore+'%'}</td>
      </tr>)}</tbody>
    </table></div>}
  </Section>
}

function ProfileSubmissions({member,problems}){
  const {tr,language}=useLanguage()
  const [page,setPage]=useState(0)
  const start=page*PAGE_SIZE
  const query=useLoad(async()=>{
    const entries=await value(rows('submissions','id,slug,language,state,verdict,time_ms,memory_kb,score,created_at')
      .eq('user_id',member.id).order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,start+PAGE_SIZE))
    return withSubmissionMaxPoints(entries)
  },[member.id,page],6000)
  const numberFormat=new Intl.NumberFormat(language)
  const titles=new Map(problems.map(problem=>[problem.slug,problem.title]))
  const items=query.data?.slice(0,PAGE_SIZE)||[]
  return <Section title={tr('Lịch sử bài nộp')}>
    <Alert>{query.error}</Alert>
    {items.length?<div className="scroll"><table>
      <thead><tr><th>{tr('Bài tập')}</th><th>{tr('Kết quả')}</th><th>{tr('Ngôn ngữ')}</th><th>{tr('Thời gian chạy')}</th><th>{tr('Bộ nhớ')}</th><th>{tr('Điểm')}</th><th>{tr('Đã nộp')}</th></tr></thead>
      <tbody>{items.map(row=><tr key={row.id}>
        <td><Link className="problem-link" to={'problems/'+row.slug}>{titles.get(row.slug)||row.slug}</Link><small>{row.slug}</small></td>
        <td><Link to={'submissions/'+row.id}><Verdict row={row}/></Link></td>
        <td>{langs[row.language]||row.language}</td><td>{row.time_ms==null?'—':row.time_ms+' ms'}</td>
        <td>{row.memory_kb==null?'—':(row.memory_kb/1024).toFixed(1)+' MiB'}</td>
        <td>{formatSubmissionPoints(row.score,row.maxPoints,numberFormat)}</td>
        <td>{dateText(row.created_at,language)}</td>
      </tr>)}</tbody>
    </table></div>:<Empty>{tr(query.loading?'Đang tải…':'Chưa có bài nộp.')}</Empty>}
    {(page>0||query.data?.length>PAGE_SIZE)&&<div className="inline profile-toolbar">
      <button type="button" className="button secondary" disabled={page===0||query.loading} onClick={()=>setPage(i=>i-1)}>{tr('Trang trước')}</button>
      <span>{tr('Trang')} {page+1}</span>
      <button type="button" className="button secondary" disabled={!(query.data?.length>PAGE_SIZE)||query.loading} onClick={()=>setPage(i=>i+1)}>{tr('Trang sau')}</button>
    </div>}
  </Section>
}

async function prepareAvatar(file){
  if(file.type==='image/gif'){
    if(file.size>2*1024*1024)throw new Error('Ảnh GIF tối đa 2 MiB.')
    return new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(new Error('Không đọc được ảnh đại diện.'))
      reader.readAsDataURL(file)
    })
  }
  if(!avatarTypes.includes(file.type)||file.size>5*1024*1024)throw new Error('Chọn ảnh PNG, JPEG hoặc WebP tối đa 5 MiB.')
  const bitmap=await createImageBitmap(file).catch(()=>{throw new Error('Không đọc được ảnh đại diện.')})
  try{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=160
    const context=canvas.getContext('2d')
    const side=Math.min(bitmap.width,bitmap.height)
    context.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,160,160)
    const image=canvas.toDataURL('image/webp',0.82)
    if(image.length>65560)throw new Error('Ảnh đại diện quá lớn sau khi thu nhỏ.')
    return image
  }finally{bitmap.close()}
}

function ProfileSettings({member,avatar,afterSave}){
  const {tr}=useLanguage()
  const [image,setImage]=useState(undefined)
  const [loading,setLoading]=useState(false)
  const [saving,setSaving]=useState(false)
  const [notice,setNotice]=useState('')
  const fileInput=useRef(null)
  const preview=image===undefined?avatar:image

  async function readFile(event){
    const file=event.target.files[0]
    if(!file)return
    setNotice('')
    setLoading(true)
    try{setImage(await prepareAvatar(file))}
    catch(error){setNotice(error.message);if(fileInput.current)fileInput.current.value=''}
    finally{setLoading(false)}
  }

  async function save(event){
    event.preventDefault()
    if(loading||saving)return
    const handle=String(new FormData(event.currentTarget).get('handle')).trim()
    setSaving(true)
    setNotice('')
    try{
      if(member.username)await rpc('update_profile',{p_handle:handle,p_avatar_changed:image!==undefined,p_image:image??null})
      else await rpc('rename',{p_handle:handle})
      setImage(undefined)
      if(fileInput.current)fileInput.current.value=''
      afterSave()
    }catch(error){setNotice(error.message)}
    finally{setSaving(false)}
  }

  return <Section title={tr('Chỉnh sửa hồ sơ')}>
    <form className="form-stack padded" onSubmit={save}>
      {member.username&&<>
        <Avatar key={preview||'fallback'} image={preview} name={member.handle}/>
        <label>{tr('Ảnh đại diện')}<input ref={fileInput} type="file" accept={avatarTypes.join(',')} disabled={loading||saving} onChange={readFile}/><small>{tr('PNG, JPEG hoặc WebP tối đa 5 MiB. GIF tối đa 2 MiB và 512 × 512 px.')}</small></label>
        {preview&&<button type="button" className="textlink" disabled={loading||saving} onClick={()=>{setImage(null);if(fileInput.current)fileInput.current.value=''}}>{tr('Xóa ảnh đại diện')}</button>}
      </>}
      <label>{tr('Tên hiển thị')}<input name="handle" defaultValue={member.handle} maxLength={60} required/></label>
      <Alert>{tr(notice)}</Alert>
      <div><button className="button" disabled={saving||loading}>{tr(saving?'Đang lưu…':'Lưu hồ sơ')}</button></div>
    </form>
  </Section>
}

export function Profile({identifier,params,session,profile,problems,refresh}){
  const {tr,language}=useLanguage()
  const [notice,setNotice]=useState('')
  const userId=session?.user.id
  const name=identifier||profile?.username||userId
  const selfRequest=!identifier||identifier===userId
  const query=useLoad(()=>profile?.enabled&&name?profileData(name,selfRequest,profile):null,[name,profile?.enabled,userId])
  const {member,avatar,activity,verdicts}=query.data||{}
  const own=member?.id===userId
  const visibleTabs=member?.is_admin&&!own?tabs.filter(([id])=>id!=='submissions'):tabs
  const tabName=params.get('tab')
  const tab=visibleTabs.some(([id])=>id===tabName)||tabName==='edit'&&own?tabName:'overview'
  useEffect(()=>{
    if(!member?.username)return
    const suffix=params.toString()
    const route=profilePath(member)+(suffix?'?'+suffix:'')
    if(location.pathname+location.search+location.hash!==href(route))go(route,{replace:true})
  },[member?.username,params])

  if(!profile?.enabled)return <><PageTitle title={tr('Hồ sơ')}/><Gate session={session} profile={profile}/></>
  if(!member)return <><PageTitle title={tr('Hồ sơ')}/><Alert>{query.error}</Alert><Empty>{tr(query.loading?'Đang tải…':'Hồ sơ không khả dụng.')}</Empty></>

  const base=profilePath(member)
  const canDemo=own&&canPreviewRating(profile)
  const demo=canDemo&&tab==='overview'&&params.get('demo')==='1'
  const displayMember=demo?{...member,rating:ratingDemoHistory.at(-1).rating_after}:member
  const links=own?[...visibleTabs,['edit','Chỉnh sửa hồ sơ']]:visibleTabs
  const solved=Object.values(activity.problems).filter(problem=>problem.solved).length
  const cards=demo?[['check',18,'Bài đã giải'],['cup',1820,'Tổng điểm'],['code',51,'Lượt nộp'],['flag',23,'Bài đã thử']]:[
    ['check',solved,'Bài đã giải'],
    ['cup',activity.points,'Tổng điểm'],
    ['code',activity.total,'Lượt nộp'],
    ['flag',Object.keys(activity.problems).length,'Bài đã thử'],
  ]
  const number=new Intl.NumberFormat(language==='en'?'en-US':'vi-VN',{maximumFractionDigits:2})
  return <div className="member-profile">
    <header className="panel profile-header">
      <Avatar key={avatar||'fallback'} image={avatar} name={member.handle}/>
      <div className="profile-identity"><h1><MemberName member={displayMember}/></h1>{member.username&&<p>@{member.username}</p>}
        <small>{tr('Tham gia')} {dateText(member.created_at,language)}</small>
        <div className="profile-rating"><small>Rating</small> <MemberRating value={displayMember.rating}/></div>
      </div>
      {member.is_admin&&<span className="badge subtle">{tr('Quản trị viên')}</span>}
    </header>
    <nav className="panel tabs profile-tabs" aria-label={tr('Điều hướng hồ sơ')}>
      {links.map(([id,label])=><Link key={id} className={tab===id?'active':undefined} aria-current={tab===id?'page':undefined}
        to={base+(id==='overview'?'':'?tab='+id)}>{tr(label)}</Link>)}
    </nav>
    <Alert>{query.error||tr(notice)}</Alert>
    <ContentMotion revision={demo?'rating-demo':tab} className="profile-tab-content">
    {tab==='overview'&&<>
      {canDemo&&<div className="inline">
        <Link className="button secondary" to={base+(demo?'':'?demo=1')}>{tr(demo?'Về dữ liệu thật':'Thử dữ liệu rating')}</Link>
        {demo&&<span className="badge medium">{tr('Dữ liệu thử')}</span>}
      </div>}
      <div className="profile-stat-grid">{cards.filter(([,count])=>count!=null).map(([icon,count,label])=><div className="stat" key={label}>
        <span className="square violet"><Icon name={icon}/></span><div><strong>{number.format(count)}</strong><small>{tr(label)}</small></div>
      </div>)}</div>
      <RatingHistory key={'rating:'+member.id+':'+demo} userId={member.id} currentRating={displayMember.rating} demoHistory={demo?ratingDemoHistory:null}/>
      {activity.today?<ActivityCalendar key={'activity:'+member.id+':'+demo} userId={member.id} demo={demo} createdAt={member.created_at}/>
        :<Section title={tr('Hoạt động nộp bài')}>
          <div className="profile-activity"><div className="profile-day-results"><VerdictCounts counts={verdicts||{}}/></div></div>
        </Section>}
    </>}
    {tab==='problems'&&<ProfileProblems key={member.id} problems={problems} activity={activity}/>}
    {tab==='submissions'&&<ProfileSubmissions key={member.id} member={member} problems={problems}/>}
    {tab==='edit'&&own&&<ProfileSettings key={member.id} member={member} avatar={avatar} afterSave={()=>{setNotice('Đã cập nhật hồ sơ.');query.refresh();refresh()}}/>}
    </ContentMotion>
  </div>
}
