import React,{useEffect,useId,useMemo,useRef,useState} from 'react'
import {dateText,go,rows,useLoad,value} from './api'
import {useLanguage} from './language'
import {ratingAppearance,ratingBands} from './memberRating'
import {Alert,Link,MemberRating,Section} from './ui'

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
const fullView={horizontal:fullRange,vertical:fullRange}
const minZoomSpan=1/16
const minRatingSpan=40
const emptyHistory=[]
const plotWidth=plot.right-plot.left
const plotHeight=plot.bottom-plot.top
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

function traceIntersects(view,timeline){
  const {horizontal,vertical}=view
  return timeline.some(({time,rating},index)=>{
    if(time>=horizontal.start&&time<=horizontal.end&&rating>=vertical.start&&rating<=vertical.end)return true
    const next=timeline[index+1]
    if(!next||time>horizontal.end||next.time<horizontal.start)return false
    const span=next.time-time
    const startRating=span?rating+(next.rating-rating)*((Math.max(time,horizontal.start)-time)/span):rating
    const endRating=span?rating+(next.rating-rating)*((Math.min(next.time,horizontal.end)-time)/span):next.rating
    return Math.max(startRating,endRating)>=vertical.start&&Math.min(startRating,endRating)<=vertical.end
  })
}

function anchoredZoom(view,anchor,factor,timeline,minTimeZoom,minRatingZoom){
  const zoom=scale=>({
    horizontal:zoomRange(view.horizontal,anchor.horizontal,scale,minTimeZoom),
    vertical:zoomRange(view.vertical,anchor.vertical,scale,minRatingZoom),
  })
  const target=zoom(factor)
  if(factor>=1||traceIntersects(target,timeline))return target
  if(!traceIntersects(view,timeline))return view
  // When zooming away from the trace, stop at the strongest zoom that still intersects it.
  let low=factor,high=1,best=view
  for(let attempt=0;attempt<10;attempt++){
    const scale=(low+high)/2
    const candidate=zoom(scale)
    if(traceIntersects(candidate,timeline)){high=scale;best=candidate}
    else low=scale
  }
  return best
}

function pointerPosition(event){
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(event.currentTarget.getScreenCTM().inverse())
  return {horizontal:(point.x-plot.left)/plotWidth,vertical:(point.y-plot.top)/plotHeight}
}

const inside=position=>position>=0&&position<=1
const clamp=position=>Math.max(0,Math.min(1,position))

function selectionAxis(range,start,end,minZoom){
  const currentSpan=range.end-range.start
  const span=Math.max(Math.abs(end-start),minZoom/currentSpan)
  return boundedRange((start+end-span)/2,span)
}

function selectedRegion(start,end,view,minTimeZoom,minRatingZoom){
  if(Math.hypot((start.horizontal-end.horizontal)*plotWidth,(start.vertical-end.vertical)*plotHeight)<10)return null
  return {
    horizontal:selectionAxis(view.horizontal,start.horizontal,end.horizontal,minTimeZoom),
    vertical:selectionAxis(view.vertical,start.vertical,end.vertical,minRatingZoom),
  }
}

function zoomToRegion(range,selection){
  const span=range.end-range.start
  return boundedRange(range.start+span*selection.start,span*(selection.end-selection.start))
}

function ratingScale(history){
  const values=history.map(entry=>entry.rating_after)
  const high=Math.max(0,...values)
  if(!values.length)return {min:0,max:3000,step:600}
  const low=Math.min(...values)
  const padding=Math.max(50,(high-low)*.1)
  const step=Math.max(50,Math.ceil((high-low+padding*2)/250)*50)
  const min=Math.max(0,Math.floor((low-padding)/step)*step)
  const max=Math.ceil((high+padding)/step)*step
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
  const [view,setView]=useState(fullView)
  const {horizontal,vertical}=view
  const [drag,setDrag]=useState(null)
  const history=demoHistory||query.data||emptyHistory
  const title=tr('Lịch sử rating')

  const first=history[0],last=history.at(-1)
  const startTime=first?Date.parse(first.recorded_at):0
  const timeSpan=last?Date.parse(last.recorded_at)-startTime:0
  const fullScale=useMemo(()=>ratingScale(history),[history])
  const fullRatingSpan=fullScale.max-fullScale.min
  const verticalFraction=rating=>(fullScale.max-rating)/fullRatingSpan
  const timeline=useMemo(()=>history.map((entry,index)=>({
    entry,
    time:timeSpan?(Date.parse(entry.recorded_at)-startTime)/timeSpan:history.length>1?index/(history.length-1):.5,
    rating:(fullScale.max-entry.rating_after)/fullRatingSpan,
  })),[history,startTime,timeSpan,fullScale.max,fullRatingSpan])
  const visible=timeline.filter(({time,rating})=>time>=horizontal.start&&time<=horizontal.end&&rating>=vertical.start&&rating<=vertical.end)
  const displayed=visible.find(({entry})=>entry.contest_id===selected)||visible.at(-1)
  const zoomSpan=horizontal.end-horizontal.start
  const verticalSpan=vertical.end-vertical.start
  const minTimeZoom=history.length>1?minZoomSpan:1
  const minRatingZoom=Math.max(minZoomSpan,minRatingSpan/fullRatingSpan)
  const zoomed=zoomSpan<1||verticalSpan<1
  const min=fullScale.max-vertical.end*fullRatingSpan
  const max=fullScale.max-vertical.start*fullRatingSpan
  const step=Math.max(1,Math.round(fullScale.step*verticalSpan))
  const firstTick=Math.ceil(min/step)*step
  const x=time=>plot.left+plotWidth*(time-horizontal.start)/zoomSpan
  const y=rating=>plot.top+plotHeight*(verticalFraction(rating)-vertical.start)/verticalSpan
  const gridTicks=Array.from({length:Math.floor((max-firstTick)/step)+1},(_,index)=>firstTick+index*step)
  const yTicks=verticalSpan===1?[min,...gridTicks.filter(tick=>tick-min>=step/2&&max-tick>=step/2),max]:gridTicks
  const dateAxis=new Intl.DateTimeFormat(language,timeSpan*zoomSpan<86400000
    ?{hour:'2-digit',minute:'2-digit'}:{day:'numeric',month:'short',year:'2-digit'})
  const xTicks=timeSpan?Array.from({length:5},(_,index)=>horizontal.start+zoomSpan*index/4):history.length?[.5]:[]

  useEffect(()=>{
    const svg=chart.current
    if(!timeline.length)return
    function zoom(anchor,factor){
      setInspected(null)
      setView(current=>anchoredZoom(current,anchor,factor,timeline,minTimeZoom,minRatingZoom))
    }
    function wheel(event){
      if(event.ctrlKey||event.metaKey||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY))return
      event.preventDefault()
      if(event.buttons)return
      const anchor=pointerPosition(event)
      const unit=event.deltaMode===1?16:event.deltaMode===2?plot.height:1
      const factor=Math.exp(Math.max(-.22,Math.min(.22,event.deltaY*unit*.0015)))
      zoom({horizontal:clamp(anchor.horizontal),vertical:clamp(anchor.vertical)},factor)
    }
    function keydown(event){
      if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey)return
      if(event.target instanceof Element&&event.target.closest('input,textarea,select,[contenteditable]'))return
      const plus=['+','='].includes(event.key)||event.code==='NumpadAdd'
      const minus=['-','−'].includes(event.key)||event.code==='NumpadSubtract'
      if((!plus&&!minus)||(pointerAnchor.current===null&&!svg.contains(document.activeElement)))return
      event.preventDefault()
      zoom(pointerAnchor.current??{horizontal:.5,vertical:.5},minus?1.25:.8)
    }
    svg.addEventListener('wheel',wheel,{passive:false})
    window.addEventListener('keydown',keydown)
    return ()=>{
      svg.removeEventListener('wheel',wheel)
      window.removeEventListener('keydown',keydown)
    }
  },[timeline,minTimeZoom,minRatingZoom])

  function beginDrag(event){
    if(!timeline.length||event.pointerType==='touch'||event.button!==0||event.target.closest('.rating-point'))return
    const start=pointerPosition(event)
    if(!inside(start.horizontal)||!inside(start.vertical))return
    event.preventDefault()
    event.currentTarget.focus({preventScroll:true})
    event.currentTarget.setPointerCapture(event.pointerId)
    setInspected(null)
    setDrag({pointerId:event.pointerId,start,end:start})
  }

  function moveDrag(event){
    const position=pointerPosition(event)
    const end={horizontal:clamp(position.horizontal),vertical:clamp(position.vertical)}
    if(event.pointerType!=='touch')pointerAnchor.current=inside(position.horizontal)&&inside(position.vertical)?position:null
    if(drag?.pointerId===event.pointerId)setDrag({...drag,end})
  }

  function endDrag(event){
    if(drag?.pointerId!==event.pointerId)return
    const point=pointerPosition(event)
    const end={horizontal:clamp(point.horizontal),vertical:clamp(point.vertical)}
    setView(current=>{
      const region=selectedRegion(drag.start,end,current,minTimeZoom,minRatingZoom)
      if(!region)return current
      return {horizontal:zoomToRegion(current.horizontal,region.horizontal),vertical:zoomToRegion(current.vertical,region.vertical)}
    })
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
  const selection=drag?selectedRegion(drag.start,drag.end,view,minTimeZoom,minRatingZoom):null

  return <Section title={title}>
    <div className="rating-chart-body">
      <Alert>{query.error}</Alert>
      {timeline.length>0&&<div className="rating-chart-controls" role="group" aria-label={tr('Thu phóng biểu đồ')}>
        <small>{tr('Lăn chuột hoặc dùng phím + và − để thu phóng.')}</small>
        <button type="button" className="textlink" onClick={()=>{setView(fullView);setInspected(null)}} disabled={!zoomed}>{tr('Về toàn bộ lịch sử')}</button>
      </div>}
      <div className="scroll rating-chart-scroll">
        <svg ref={chart} className="rating-chart" viewBox={`0 0 ${plot.width} ${plot.height}`} role="group" aria-label={title}
          tabIndex={0} onPointerEnter={moveDrag} onPointerLeave={()=>{pointerAnchor.current=null}}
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
          {!history.length&&currentRating>=min&&currentRating<=max&&<line clipPath={`url(#${clipId})`} className="rating-line rating-baseline"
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
          {selection&&<rect className="rating-selection"
            x={plot.left+plotWidth*selection.horizontal.start} y={plot.top+plotHeight*selection.vertical.start}
            width={plotWidth*(selection.horizontal.end-selection.horizontal.start)}
            height={plotHeight*(selection.vertical.end-selection.vertical.start)}/>}
          {hasTooltip&&<g className="rating-tooltip" transform={`translate(${tooltipX} ${tooltipY})`} aria-hidden="true">
            <rect width={188} height={46} rx={7}/>
            <text x={10} y={17}>{detail.rating_after} ({change}) · {tr('Hạng')} #{detail.place}</text>
            <text className={'rating-rank-title rating-'+rank.color} x={10} y={35}>{rank.title}</text>
          </g>}
        </svg>
      </div>
      {(detail||query.loading||history.length>0)&&<div className="rating-chart-footer" aria-live="polite">
        {detail?<div className="rating-chart-detail">
          <Link to={contestPath(detail)} className="problem-link">{detail.contest?.title||tr('Kỳ thi')}</Link>
          <small>{dateText(detail.recorded_at,language)}</small>
          <Link to={'standings/'+detail.contest_id+'?member='+encodeURIComponent(userId)} className="textlink">{tr('Hạng')} #{detail.place}</Link>
          <MemberRating value={detail.rating_after}/>
          <span className={'badge '+(delta>0?'easy':delta<0?'hard':'subtle')}>{change}</span>
          <small className={'rating-'+rank.color}>{rank.title}</small>
        </div>:<p className="rating-chart-status">{tr(query.loading?'Đang tải…':'Không có điểm rating trong khoảng này.')}</p>}
      </div>}
    </div>
  </Section>
}
