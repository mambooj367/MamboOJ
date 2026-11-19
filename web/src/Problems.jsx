import React,{useState} from 'react'
import {href} from './api'
import {Icon,Link,Empty,Section,PageTitle,Level} from './ui'
export function ProblemRows({items,solved=[]}){return <div className="scroll"><table><thead><tr><th>Mã bài</th><th>Bài tập</th><th>Độ khó</th><th className="align-r">Điểm</th></tr></thead><tbody>{items.map(p=><tr key={p.slug}><td className="mono id">{p.slug}</td><td><Link className="problem-link" to={'problems/'+p.slug}>{p.title} {solved.includes(p.slug)&&<span className="passed" aria-label="Đã giải">✓</span>}</Link><small>{p.tags.join(' · ')}</small></td><td><Level value={p.difficulty}/></td><td className="mono align-r">{p.points||100}</td></tr>)}</tbody></table>{!items.length&&<Empty>Không tìm thấy bài phù hợp.</Empty>}</div>}
export function Problemset({problems,stats,params}){
 const [q,setQ]=useState(''),[level,setLevel]=useState(''),[tag,setTag]=useState(params.get('topic')||''),[status,setStatus]=useState('')
 const solved=stats?.solved||[]
 const topics=[...new Set(problems.flatMap(p=>p.tags))].sort((a,b)=>a.localeCompare(b,'vi'))
 const fold=s=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[đĐ]/g,'d').toLowerCase()
 const items=problems.filter(p=>(!q||fold([p.slug,p.title,...p.tags].join(' ')).includes(fold(q)))&&(!level||level===p.difficulty)&&(!tag||p.tags.includes(tag))&&(!status||(status==='ac')===solved.includes(p.slug)))
 return <><PageTitle title="Kho bài tập" subtitle={problems.length+' bài tập · '+topics.length+' chủ đề'}/><div className="panel"><div className="filters"><label className="search"><Icon name="search"/><input aria-label="Tìm bài" placeholder="Tìm theo tên hoặc mã bài" value={q} onChange={e=>setQ(e.target.value)}/></label><select aria-label="Độ khó" value={level} onChange={e=>setLevel(e.target.value)}><option value="">Mọi độ khó</option>{['Dễ','Trung bình','Khó'].map(x=><option key={x}>{x}</option>)}</select><select aria-label="Chủ đề" value={tag} onChange={e=>setTag(e.target.value)}><option value="">Mọi chủ đề</option>{topics.map(t=><option key={t}>{t}</option>)}</select><select aria-label="Trạng thái" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Mọi trạng thái</option><option value="ac">Đã giải</option><option value="other">Chưa giải</option></select></div><ProblemRows items={items} solved={solved}/></div></>
}
export function Home({problems,stats,health}){
 const counts={};problems.forEach(p=>p.tags.forEach(t=>counts[t]=(counts[t]||0)+1))
 const topics=Object.entries(counts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'vi'))
 const solved=stats?.solved||[]
 return <>
 <div className="hero">
   <Link className="button hero-button" to="problems"><Icon name="code" size={17}/> Vào kho bài</Link>
   <div className="hero-stickers" aria-hidden="true">
     {['pose', 'meme', 'chibi'].map(sticker => (
       <div className={`hero-sticker hero-sticker--${sticker}`} key={sticker}>
         <img src={`/assets/stickers/${sticker}.png`} alt=""/>
       </div>
     ))}
   </div>
 </div>
 <div className="stat-grid">{[[problems.length,'Bài tập','book','violet'],[topics.length,'Chủ đề','layers','aqua'],[stats?solved.length:'—','Bài đã giải','flag','gold']].map(([v,t,icon,c])=><div className="stat" key={t}><span className={'square '+c}><Icon name={icon}/></span><div><strong>{v}</strong><small>{t}</small></div></div>)}</div>
 <div className="split"><Section title="Bài tập luyện" link="Xem tất cả" to="problems"><ProblemRows items={problems.slice(0,6)} solved={solved}/></Section><div className="right-panels"><Section title="Theo chủ đề"><div className="topics">{topics.slice(0,5).map(([t,n])=><a key={t} href={href('problems?topic='+encodeURIComponent(t))}><span>{t}</span><span className="count">{n}</span></a>)}</div></Section><div className="panel judge-box"><span className="square aqua"><Icon name="pulse"/></span><div><h3>Judge Worker</h3><small>{health?.online?'Đang hoạt động':health?'Đang ngoại tuyến':'Chưa có tín hiệu'}</small></div></div></div></div></>
}
