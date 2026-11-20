import React,{useEffect,useId,useRef,useState} from 'react'
import {dateText,go,rows,useLoad,value} from './api'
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

const plot={left:60,right:846,top:14,bottom:237,width:880,height:272}
const fullRange={start:0,end:1}
const plotWidth=plot.right-plot.left
const chartBands=ratingBands.filter(([,color],index)=>color!==ratingBands[index-1]?.[1])

function boundedRange(start,span){
  if(span>=1-1e-9)return fullRange
  const left=Math.max(0,Math.min(start,1-span))
  return {start:left,end:left+span}
}

function zoomRange(range,anchor,factor,minZoom){
  const currentSpan=range.end-range.start
  const span=Math.min(1,Math.max(minZoom,currentSpan*factor))
  return boundedRange(range.start+(currentSpan-span)*anchor,span)
}

function pointerPosition(event){
  const rect=event.currentTarget.getBoundingClientRect()
  return {
    x:(event.clientX-rect.left)*plot.width/rect.width,
    y:(event.clientY-rect.top)*plot.height/rect.height,
  }
}

function ratingScale(values){
  const [low,high]=values.reduce(([min,max],value)=>[Math.min(min,value),Math.max(max,value)],[Infinity,-Infinity])
  const step=Math.max(50,Math.ceil((high-low)/250)*50)
  const min=Math.max(0,Math.floor((low-step*.15)/step)*step)
  const max=Math.max(min+2*step,Math.ceil((high+step*.15)/step)*step)
  return {min,max,step}
}

export function RatingHistory({userId,currentRating=0,demoHistory=null}){
  const {tr,language}=useLanguage()
  const clipId=useId()
  const query=useLoad(()=>demoHistory||loadHistory(userId),[userId,demoHistory])
  const chart=useRef(null)
  const pointerAnchor=useRef(null)
  const [selected,setSelected]=useState(null)
  const [inspected,setInspected]=useState(null)
  const [range,setRange]=useState(fullRange)
  const [drag,setDrag]=useState(null)
  const history=demoHistory||query.data||[]
  const title=tr('Lịch sử rating')

  const first=history[0],last=history.at(-1)
  const startTime=first?Date.parse(first.recorded_at):0
  const timeSpan=last?Date.parse(last.recorded_at)-startTime:0
  const timeline=history.map((entry,index)=>({
    entry,
    time:timeSpan?(Date.parse(entry.recorded_at)-startTime)/timeSpan:history.length>1?index/(history.length-1):.5,
  }))
  const visible=timeline.filter(point=>point.time>=range.start&&point.time<=range.end)
  const displayed=visible.find(({entry})=>entry.contest_id===selected)||visible.at(-1)
  const zoomSpan=range.end-range.start
  const minZoom=Math.min(.125,1/Math.max(1,history.length-1))
  const canZoom=history.length>1
  const zoomed=zoomSpan<1
  const scaleValues=visible.length&&zoomed?visible.map(({entry})=>entry.rating_after)
    :[first?.rating_before??currentRating,...history.map(entry=>entry.rating_after)]
  const {min,max,step}=ratingScale(scaleValues)
  const x=time=>plot.left+plotWidth*(time-range.start)/zoomSpan
  const y=rating=>plot.bottom-(plot.bottom-plot.top)*(rating-min)/(max-min)
  const yTicks=Array.from({length:(max-min)/step+1},(_,index)=>min+index*step)
  const dateAxis=new Intl.DateTimeFormat(language,timeSpan*zoomSpan<86400000
    ?{hour:'2-digit',minute:'2-digit'}:{day:'numeric',month:'short',year:'2-digit'})
  const xTicks=timeSpan?Array.from({length:5},(_,index)=>range.start+zoomSpan*index/4):history.length?[.5]:[]

  useEffect(()=>{
    if(!canZoom)return
    const svg=chart.current
    function wheel(event){
      if(event.ctrlKey||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY))return
      const {x:position,y:height}=pointerPosition(event)
      if(position<plot.left||position>plot.right||height<plot.top||height>plot.bottom)return
      event.preventDefault()
      const anchor=(position-plot.left)/plotWidth
      const unit=event.deltaMode===1?16:event.deltaMode===2?plot.height:1
      const factor=Math.exp(Math.max(-1,Math.min(1,event.deltaY*unit*.0025)))
      setInspected(null)
      setRange(current=>zoomRange(current,anchor,factor,minZoom))
    }
    function keydown(event){
      if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey)return
      if(event.target instanceof Element&&event.target.closest('input,textarea,select,[contenteditable]'))return
      const plus=['+','='].includes(event.key)||event.code==='NumpadAdd'
      const minus=['-','−'].includes(event.key)||event.code==='NumpadSubtract'
      if((!plus&&!minus)||(pointerAnchor.current===null&&!svg.contains(document.activeElement)))return
      event.preventDefault()
      setInspected(null)
      setRange(current=>zoomRange(current,pointerAnchor.current??.5,minus?2:.5,minZoom))
    }
    svg.addEventListener('wheel',wheel,{passive:false})
    window.addEventListener('keydown',keydown)
    return ()=>{
      svg.removeEventListener('wheel',wheel)
      window.removeEventListener('keydown',keydown)
    }
  },[canZoom,minZoom])

  function pointerTime(position){
    return range.start+zoomSpan*Math.max(0,Math.min(1,(position-plot.left)/plotWidth))
  }

  function beginDrag(event){
    if(!canZoom||event.pointerType==='touch'||event.button!==0||event.target.closest('.rating-point'))return
    const {x:position,y:height}=pointerPosition(event)
    if(position<plot.left||position>plot.right||height<plot.top||height>plot.bottom)return
    event.currentTarget.setPointerCapture(event.pointerId)
    const time=pointerTime(position)
    setInspected(null)
    setDrag({pointerId:event.pointerId,start:time,end:time})
  }

  function moveDrag(event){
    const {x:position}=pointerPosition(event)
    if(event.pointerType!=='touch')pointerAnchor.current=Math.max(0,Math.min(1,(position-plot.left)/plotWidth))
    if(drag?.pointerId===event.pointerId)setDrag({...drag,end:pointerTime(position)})
  }

  function endDrag(event){
    if(drag?.pointerId!==event.pointerId)return
    const end=pointerTime(pointerPosition(event).x)
    const span=Math.abs(end-drag.start)
    if(span/zoomSpan*plotWidth>=10){
      const chosenSpan=Math.max(minZoom,span)
      setRange(boundedRange((end+drag.start-chosenSpan)/2,chosenSpan))
    }
    setDrag(null)
  }

  const detail=displayed?.entry
  const contestPath=entry=>'contests/'+entry.contest_id+'?member='+encodeURIComponent(userId)
  const rank=detail?ratingAppearance(detail.rating_after):null
  const delta=detail?detail.rating_after-detail.rating_before:0
  const change=delta>0?'+'+delta:String(delta)
  const hasTooltip=inspected&&detail?.contest_id===inspected
  const tooltipX=hasTooltip?Math.min(plot.right-188,Math.max(plot.left,x(displayed.time)+12)):0
  const tooltipY=hasTooltip?Math.max(plot.top,Math.min(plot.bottom-49,y(detail.rating_after)-52)):0

  return <Section title={title}>
    <div className="rating-chart-body">
      <Alert>{query.error}</Alert>
      <div className="rating-chart-controls" role="group" aria-label={tr('Thu phóng biểu đồ')}>
        {canZoom&&<small>{tr('Lăn chuột hoặc dùng phím + và − để thu phóng.')}</small>}
        <button type="button" className="textlink" onClick={()=>{setRange(fullRange);setInspected(null)}} disabled={!zoomed}>{tr('Về toàn bộ lịch sử')}</button>
      </div>
      <div className="scroll rating-chart-scroll">
        <svg ref={chart} className="rating-chart" viewBox={`0 0 ${plot.width} ${plot.height}`} role="group" aria-label={title}
          tabIndex={canZoom?0:undefined} onPointerEnter={moveDrag} onPointerLeave={()=>{pointerAnchor.current=null}}
          onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={()=>setDrag(null)}>
          <defs><clipPath id={clipId}><rect x={plot.left} y={plot.top} width={plotWidth} height={plot.bottom-plot.top}/></clipPath></defs>
          {chartBands.map(([start,color],index)=>{
            const bottom=Math.max(start,min)
            const top=Math.min(chartBands[index+1]?.[0]??max,max)
            return top>bottom&&<rect key={start} className={'rating-band rating-'+color}
              x={plot.left} y={y(top)} width={plotWidth} height={y(bottom)-y(top)}/>
          })}
          {yTicks.map(tick=><g key={tick}>
            <line className="rating-grid-line" x1={plot.left} x2={plot.right} y1={y(tick)} y2={y(tick)}/>
            <text textAnchor="end" x={plot.left-10} y={y(tick)+4}>{tick}</text>
          </g>)}
          {xTicks.map((time,index)=><g key={time}>
            <line className="rating-grid-line" x1={x(time)} x2={x(time)} y1={plot.top} y2={plot.bottom}/>
            <text textAnchor={xTicks.length===1?'middle':index===0?'start':index===xTicks.length-1?'end':'middle'}
              x={x(time)} y={plot.bottom+21}>{dateAxis.format(startTime+timeSpan*time)}</text>
          </g>)}
          {timeline.length>1&&<polyline clipPath={`url(#${clipId})`} className="rating-line"
            points={timeline.map(({entry,time})=>x(time)+','+y(entry.rating_after)).join(' ')}/>}
          {!history.length&&<line className="rating-line rating-baseline"
            x1={plot.left} x2={plot.right} y1={y(currentRating)} y2={y(currentRating)}/>}
          {visible.map(({entry,time})=>{
            const select=()=>{setSelected(entry.contest_id);setInspected(entry.contest_id)}
            return <g key={entry.contest_id} tabIndex={0} role="button" aria-pressed={entry===detail}
              className="rating-point"
              aria-label={(entry.contest?.title||tr('Kỳ thi'))+' · '+tr('Hạng')+' #'+entry.place+' · '+entry.rating_after+' · '+dateText(entry.recorded_at,language)}
              onPointerEnter={select} onPointerLeave={()=>setInspected(null)}
              onDoubleClick={()=>go(contestPath(entry))}
              onFocus={select} onBlur={()=>setInspected(null)} onClick={select} onKeyDown={event=>{
                if(event.key==='Enter'||event.key===' '){event.preventDefault();select()}
              }}>
              <circle className="rating-point-target" cx={x(time)} cy={y(entry.rating_after)} r={12}/>
              <circle className="rating-point-dot" cx={x(time)} cy={y(entry.rating_after)} r={entry===detail?6:4}/>
            </g>
          })}
          {drag&&<rect className="rating-selection" x={Math.min(x(drag.start),x(drag.end))} y={plot.top}
            width={Math.abs(x(drag.start)-x(drag.end))} height={plot.bottom-plot.top}/>}
          {hasTooltip&&<g className="rating-tooltip" transform={`translate(${tooltipX} ${tooltipY})`} aria-hidden="true">
            <rect width={188} height={46} rx={7}/>
            <text x={10} y={17}>{detail.rating_after} ({change}) · {tr('Hạng')} #{detail.place}</text>
            <text className={'rating-rank-title rating-'+rank.color} x={10} y={35}>{rank.title}</text>
          </g>}
        </svg>
      </div>
      {detail?<div className="rating-chart-detail" aria-live="polite">
        <Link to={contestPath(detail)} className="problem-link">{detail.contest?.title||tr('Kỳ thi')}</Link>
        <small>{dateText(detail.recorded_at,language)}</small>
        <Link to={'standings/'+detail.contest_id+'?member='+encodeURIComponent(userId)} className="textlink">{tr('Hạng')} #{detail.place}</Link>
        <MemberRating value={detail.rating_after}/>
        <span className={'badge '+(delta>0?'easy':delta<0?'hard':'subtle')}>{change}</span>
        <small className={'rating-'+rank.color}>{rank.title}</small>
      </div>:<Empty>{tr(query.loading?'Đang tải…':history.length?'Không có điểm rating trong khoảng này.':'Chưa có lịch sử rating.')}</Empty>}
    </div>
  </Section>
}
