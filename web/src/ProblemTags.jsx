import React,{useState} from 'react'
import {useLanguage} from './language'
import {Link} from './ui'

export function ProblemTagBadges({tags,links=false}){
  if(!tags?.length)return null
  return <span className="tags problem-tag-badges">{tags.map(tag=>links?
    <Link key={tag} className="badge subtle" to={'problems?topic='+encodeURIComponent(tag)}>{tag}</Link>:
    <span key={tag} className="badge subtle">{tag}</span>)}</span>
}

export function ProblemTags({tags}){
  const {tr}=useLanguage()
  const [visible,setVisible]=useState(false)
  if(!tags?.length)return null
  return <>
    <button type="button" className="button secondary" aria-expanded={visible} onClick={()=>setVisible(value=>!value)}>
      {visible?tr('Ẩn chủ đề'):tr('Hiện chủ đề')}
    </button>
    {visible&&<div className="problem-tags"><ProblemTagBadges tags={tags} links/></div>}
  </>
}
