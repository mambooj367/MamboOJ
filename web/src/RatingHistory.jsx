import React,{useState} from 'react'
import {dateText,rows,useLoad,value} from './api'
import {useLanguage} from './language'
import {ratingAppearance,ratingBands} from './memberRating'
import {Alert,Empty,Link,MemberRating,Section} from './ui'

async function loadHistory(userId){
  const history=[]
  for(let offset=0;;offset+=250){
    const result=await rows('rating_history','contest_id,recorded_at,rating_before,rating_after,place,contest:mambo_contests(title)')
      .eq('user_id',userId).order('recorded_at').order('contest_id').range(offset,offset+249)
    if(['PGRST205','42P01'].includes(result.error?.code))return []
    const entries=await value(result)
    history.push(...entries)
    if(entries.length<250)return history
  }
}

const plot={left:60,right:846,top:14,bottom:237}

export function RatingHistory({userId}){
  const {tr,language}=useLanguage()
  const query=useLoad(()=>loadHistory(userId),[userId])
  const [selected,setSelected]=useState(null)
  const history=query.data||[]
  const title=tr('Lịch sử rating')
  if(!history.length)return <Section title={title}>
    <Alert>{query.error}</Alert>
    <Empty>{tr(query.loading?'Đang tải…':'Chưa có lịch sử rating.')}</Empty>
  </Section>

  const first=history[0],last=history.at(-1)
  const displayed=history.find(entry=>entry.contest_id===selected)||last
  const low=Math.min(first.rating_before,...history.map(entry=>entry.rating_after))
  const high=Math.max(...history.map(entry=>entry.rating_after))
  const step=Math.max(50,Math.ceil((high-low)/250)*50)
  const min=Math.max(0,Math.floor((low-step*.15)/step)*step)
  const max=Math.max(min+2*step,Math.ceil((high+step*.15)/step)*step)
  const firstTime=Date.parse(first.recorded_at),lastTime=Date.parse(last.recorded_at)
  const span=lastTime-firstTime
  const x=(timestamp,index)=>plot.left+(plot.right-plot.left)*(
    span>0?(Date.parse(timestamp)-firstTime)/span:history.length>1?index/(history.length-1):.5)
  const y=rating=>plot.bottom-(plot.bottom-plot.top)*(rating-min)/(max-min)
  const yTicks=Array.from({length:(max-min)/step+1},(_,index)=>min+index*step)
  const dates=new Intl.DateTimeFormat(language,span<86400000?{hour:'2-digit',minute:'2-digit'}:{day:'numeric',month:'short',year:'2-digit'})
  const xTicks=span===0?[firstTime]:Array.from({length:5},(_,index)=>firstTime+span*index/4)
  const lineColor=ratingAppearance(last.rating_after).color
  const points=history.map((entry,index)=>[x(entry.recorded_at,index),y(entry.rating_after)])

  return <Section title={title}>
    <div className="rating-chart-body">
      <div className="scroll rating-chart-scroll">
        <svg className="rating-chart" viewBox="0 0 880 272" role="group" aria-label={title}>
          {ratingBands.map(([start,color],index)=>{
            const bottom=Math.max(start,min)
            const top=Math.min(ratingBands[index+1]?.[0]??max,max)
            return top>bottom&&<rect key={start} className={'rating-band rating-'+color}
              x={plot.left} y={y(top)} width={plot.right-plot.left} height={y(bottom)-y(top)}/>
          })}
          {yTicks.map(tick=><g key={tick}>
            <line className="rating-grid-line" x1={plot.left} x2={plot.right} y1={y(tick)} y2={y(tick)}/>
            <text textAnchor="end" x={plot.left-10} y={y(tick)+4}>{tick}</text>
          </g>)}
          {xTicks.map((tick,index)=>{
            const labelX=x(new Date(tick).toISOString(),index)
            return <text key={tick} textAnchor={span&&index===0?'start':span&&index===xTicks.length-1?'end':'middle'} x={labelX} y={plot.bottom+21}>{dates.format(tick)}</text>
          })}
          {points.length>1&&<polyline className={'rating-line rating-'+lineColor} points={points.map(point=>point.join(',')).join(' ')}/>}
          {history.map((entry,index)=>{
            const [cx,cy]=points[index]
            const select=()=>setSelected(entry.contest_id)
            return <g key={entry.contest_id} tabIndex={0} role="button" aria-pressed={entry===displayed}
              className={'rating-point rating-'+ratingAppearance(entry.rating_after).color}
              aria-label={(entry.contest?.title||tr('Kỳ thi'))+' · '+entry.rating_after+' · '+dateText(entry.recorded_at,language)}
              onPointerEnter={select} onClick={select} onKeyDown={event=>{
                if(event.key==='Enter'||event.key===' '){event.preventDefault();select()}
              }}>
              <circle className="rating-point-target" cx={cx} cy={cy} r={12}/>
              <circle className="rating-point-dot" cx={cx} cy={cy} r={entry===displayed?6:4}/>
            </g>
          })}
        </svg>
      </div>
      <div className="rating-chart-detail" aria-live="polite">
        <Link to={'contests/'+displayed.contest_id} className="problem-link">{displayed.contest?.title||tr('Kỳ thi')}</Link>
        <small>{dateText(displayed.recorded_at,language)} · {tr('Hạng')} #{displayed.place}</small>
        <MemberRating value={displayed.rating_after}/>
        <span className="badge easy">+{displayed.rating_after-displayed.rating_before}</span>
      </div>
    </div>
  </Section>
}
