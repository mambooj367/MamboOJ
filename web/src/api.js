import {createClient} from '@supabase/supabase-js'
import {useEffect, useState} from 'react'

const url = import.meta.env.VITE_SUPABASE_URL || ''
const publicKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
export function validConfig(origin,key) {
  try {
    const u=new URL(origin)
    return u.protocol==='https:' && !u.username && !u.password && u.pathname==='/' && !u.search && !u.hash && /^sb_publishable_[A-Za-z0-9_-]+$/.test(key)
  } catch { return false }
}
export const db=validConfig(url,publicKey)? createClient(url,publicKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null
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
export function useLoad(fn,deps,interval=0) {
  const [state,setState]=useState({data:null,loading:true,error:''})
  const [revision,reload]=useState(0)
  useEffect(()=>{
    let live=true,busy=false
    setState({data:null,loading:true,error:''})
    const run=async()=>{
      if(busy) return
      busy=true
      try {const data=await fn();if(live) setState({data,loading:false,error:''})}
      catch(e){if(live)setState(s=>({...s,loading:false,error:e.message||'Không thể kết nối'}))}
      finally{busy=false}
    }
    run()
    const timer=interval && setInterval(()=>{if(!document.hidden)run()},interval)
    return ()=>{live=false;if(timer)clearInterval(timer)}
  },[...deps,revision])
  return {...state,refresh:()=>reload(i=>i+1)}
}
export const langs={cpp11:'GNU C++11',cpp14:'GNU C++14',cpp17:'GNU C++17',cpp20:'GNU C++20',cpp23:'GNU C++23',py3:'Python 3'}
export const dateText=(s,language='vi')=>s?new Date(s).toLocaleString(language==='en'?'en-US':'vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}):'—'
export const href=(p='')=>'#/'+p
export const go=p=>{window.location.hash='/'+p}
export function readRoute(){
  const [path,query='']=window.location.hash.replace(/^#\/?/,'').split('?')
  return {parts:path.split('/').filter(Boolean).map(s=>{try{return decodeURIComponent(s)}catch{return s}}),params:new URLSearchParams(query)}
}
