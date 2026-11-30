import {createClient} from '@supabase/supabase-js'
import {useCallback, useEffect, useState} from 'react'

const url = import.meta.env.VITE_SUPABASE_URL || ''
const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || ''

// Native Auth links redirect with credentials in the fragment. Keep them out of
// the regular app session, including when another account is already signed in.
function readAuthEmailReturn(){
  const current=new URL(window.location.href)
  const purpose=current.searchParams.get('mambo_auth')
  if(current.pathname!=='/auth/callback'||!['signup','recovery','username'].includes(purpose))return null
  const params=new URLSearchParams(current.hash.slice(1))
  const type=params.get('type')
  const validType=purpose==='signup'?type==='signup'||type==='email':type===(purpose==='username'?'magiclink':'recovery')
  const accessToken=validType?params.get('access_token'):null
  const refreshToken=validType?params.get('refresh_token'):null
  history.replaceState(null,'','/auth/callback')
  return {purpose,accessToken,refreshToken}
}

export const authEmailReturn=readAuthEmailReturn()

export function validConfig(origin,key) {
  try {
    const u=new URL(origin)
    return u.protocol==='https:' && !u.username && !u.password && u.pathname==='/' && !u.search && !u.hash && /^sb_publishable_[A-Za-z0-9_-]+$/.test(key)
  } catch { return false }
}
export const db=validConfig(url,publicKey)? createClient(url,publicKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null
export async function value(query) {
  const {data,error}=await query
  if(error) throw new Error(error.message)
  return data
}
export function rpc(name,args={}) {
  if(!db) throw new Error('Chưa kết nối Supabase.')
  return value(db.rpc('mambo_'+name,args))
}
export function rows(table,columns='*') { return db.from('mambo_'+table).select(columns) }

export async function withSubmissionMaxPoints(submissions){
  const slugs=[...new Set(submissions.filter(row=>row.score!=null).map(row=>row.slug))]
  if(!slugs.length)return submissions
  const {data,error}=await rows('problems','slug,max_points:info->points').in('slug',slugs)
  if(error)return submissions
  // A retained submission may be visible even when the problem is private or archived.
  const maxima=new Map(data.map(problem=>[problem.slug,problem.max_points??100]))
  return submissions.map(row=>({...row,maxPoints:maxima.get(row.slug)}))
}

export async function profileDisplayInfo(ids){
  const unique=[...new Set(ids)]
  const batches=[]
  for(let start=0;start<unique.length;start+=100){
    batches.push(unique.slice(start,start+100))
  }
  const profiles=await Promise.all(batches.map(async batch=>{
    const select=columns=>rows('profiles',columns).in('id',batch)
    let result=await select('id,banner_rank,is_admin,rating')
    if(result.error?.code==='42703')result=await select('id,banner_rank,is_admin')
    return value(result.error?.code==='42703'?select('id,is_admin'):result)
  }))
  return new Map(profiles.flat().map(row=>[row.id,row]))
}
export function useLoad(fn,deps,interval=0,{keepData=false}={}) {
  const [state,setState]=useState({data:null,loading:true,error:''})
  const [revision,reload]=useState(0)
  useEffect(()=>{
    let live=true,busy=false
    if(!keepData)setState({data:null,loading:true,error:''})
    const run=async()=>{
      if(busy) return
      busy=true
      if(keepData)setState(s=>({...s,loading:true,error:''}))
      try {const data=await fn();if(live) setState({data,loading:false,error:''})}
      catch(e){if(live)setState(s=>({...s,loading:false,error:e.message||'Không thể kết nối'}))}
      finally{busy=false}
    }
    run()
    const timer=interval && setInterval(()=>{if(!document.hidden)run()},interval)
    return ()=>{live=false;if(timer)clearInterval(timer)}
  },[...deps,revision])
  const refresh=useCallback(()=>reload(i=>i+1),[])
  return {...state,refresh}
}
export const langs={cpp11:'GNU C++11',cpp14:'GNU C++14',cpp17:'GNU C++17',cpp20:'GNU C++20',cpp23:'GNU C++23',py3:'Python 3'}
export function resubmitPath(row){
  const params=new URLSearchParams({from:row.id})
  if(row.contest_id)params.set('contest',row.contest_id)
  return 'submit/'+row.slug+'?'+params
}
export const dateText=(s,language='vi')=>s?new Date(s).toLocaleString(language==='en'?'en-US':'vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}):'—'
export function profilePath(profile){
  const name=profile?.username||profile?.id
  return name?'profile/'+encodeURIComponent(name):'profile'
}

export const href=(path='')=>/^profile(?:[/?]|$)/.test(path)?'/'+path:'/#/'+path

export function go(path,{replace=false}={}){
  const target=href(path)
  if(target===location.pathname+location.search+location.hash)return
  if(replace)history.replaceState(null,'',target)
  else history.pushState(null,'',target)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function readRoute(){
  const {pathname,search,hash}=window.location
  const route=hash?hash.replace(/^#\/?/,''):/^\/profile(?:\/|$)/.test(pathname)?pathname.slice(1)+search:''
  const [path,query='']=route.split('?')
  return {parts:path.split('/').filter(Boolean).map(s=>{try{return decodeURIComponent(s)}catch{return s}}),params:new URLSearchParams(query)}
}
