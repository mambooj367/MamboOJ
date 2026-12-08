import React,{useState} from 'react'
import {useLanguage} from './language'
import {canonicalProblemSlug,problemSlugAliases} from './problemMetadata'
import {Icon} from './ui'
import {ProblemTagBadges} from './ProblemTags'

const maxContestProblems=50
const fold=value=>value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replaceAll('đ','d')

export function ContestProblemPicker({problems,selected,onChange,disabled}){
  const {tr,language}=useLanguage()
  const [search,setSearch]=useState('')
  const [sort,setSort]=useState('code')
  const [selectedTags,setSelectedTags]=useState([])
  const bySlug=new Map(problems.map(problem=>[problem.slug,problem]))
  const selectedCodes=new Set(selected.map(canonicalProblemSlug))
  const queries=fold(search.trim()).split(/\s+/)
  const title=problem=>language==='en'&&problem?.english_title||problem?.title||''
  const available=new Map()
  for(const problem of problems){
    const code=canonicalProblemSlug(problem.slug)
    if(problem.archived||selectedCodes.has(code))continue
    if(!available.has(code)||problem.slug===code)available.set(code,problem)
  }
  const tags=[...new Set(problems.filter(problem=>!problem.archived).flatMap(problem=>problem.tags??[]))].sort((a,b)=>a.localeCompare(b,language))
  const matches=[...available.entries()].filter(([code,problem])=>{
    const searchable=fold([...problemSlugAliases(code),problem.title??'',problem.english_title??''].join(' '))
    return queries.every(term=>searchable.includes(term))&&selectedTags.every(tag=>problem.tags?.includes(tag))
  }).sort(([a,left],[b,right])=>{
    if(sort!=='code'){
      const missing=Number(!Number.isFinite(left.rating))-Number(!Number.isFinite(right.rating))
      if(missing)return missing
      if(Number.isFinite(left.rating)&&left.rating!==right.rating){
        return sort==='rating-asc'?left.rating-right.rating:right.rating-left.rating
      }
    }
    return a.localeCompare(b,language)
  })

  function move(index,offset){
    const next=[...selected]
    const target=index+offset
    next[index]=selected[target]
    next[target]=selected[index]
    onChange(next)
  }

  return <fieldset className="contest-problem-picker" disabled={disabled}>
    <legend>{tr('Chọn bài cho kỳ thi')}</legend>
    <div className="contest-picker-grid">
      <section className="contest-picker-panel">
        <label>{tr('Tìm theo tên hoặc mã bài')}
          <input type="search" value={search} onChange={event=>setSearch(event.target.value)}
            onKeyDown={event=>{if(event.key==='Enter')event.preventDefault()}}/>
        </label>
        <div className="contest-picker-filters">
          <label>{tr('Sắp xếp theo')}
            <select value={sort} onChange={event=>setSort(event.target.value)}>
              <option value="code">{tr('Mã bài')}</option>
              <option value="rating-asc">{tr('Rating tăng dần')}</option>
              <option value="rating-desc">{tr('Rating giảm dần')}</option>
            </select>
          </label>
          {tags.length>0&&<details className="contest-picker-tags">
            <summary>{tr('Lọc theo tag')}{selectedTags.length>0&&' ('+selectedTags.length+')'}</summary>
            <div className="contest-picker-tag-options">
              {tags.map(tag=><label key={tag} className="inline">
                <input type="checkbox" checked={selectedTags.includes(tag)}
                  onChange={event=>setSelectedTags(event.target.checked?[...selectedTags,tag]:selectedTags.filter(value=>value!==tag))}/>{tag}
              </label>)}
            </div>
            {selectedTags.length>0&&<button type="button" className="textlink" onClick={()=>setSelectedTags([])}>{tr('Bỏ lọc tag')}</button>}
          </details>}
        </div>
        {matches.length?<ul className="contest-picker-list">
          {matches.map(([code,problem])=><li key={code}>
            <span className="contest-picker-title">
              <strong>{title(problem)||code}</strong>
              <small className="mono">{code}{Number.isFinite(problem.rating)&&' · Rating '+problem.rating}</small>
              <ProblemTagBadges tags={problem.tags}/>
            </span>
            <button type="button" className="button secondary" disabled={selected.length>=maxContestProblems}
              aria-label={tr('Thêm bài')+' '+code} onClick={()=>onChange([...selected,problem.slug])}>
              <Icon name="plus" size={16}/>{tr('Thêm')}
            </button>
          </li>)}
        </ul>:<p className="empty">{tr('Không tìm thấy bài phù hợp.')}</p>}
      </section>
      <section className="contest-picker-panel">
        <header className="contest-picker-heading"><strong>{tr('Thứ tự đề thi')}</strong>
          <small aria-live="polite">{selected.length} / {maxContestProblems}</small>
        </header>
        {selected.length?<ol className="contest-picker-list">
          {selected.map((slug,index)=>{
            const code=canonicalProblemSlug(slug)
            const problem=bySlug.get(slug)
            return <li key={slug}>
              <span aria-hidden="true" className="contest-picker-position">{index+1}</span>
              <span className="contest-picker-title"><strong>{title(problem)||code}</strong>
                <small className="mono">{code}{problem?.archived?' · '+tr('Đã lưu trữ'):''}</small>
                <ProblemTagBadges tags={problem?.tags}/>
              </span>
              <div className="contest-picker-actions">
                <button type="button" className="button secondary" disabled={index===0}
                  title={tr('Đưa lên')} aria-label={tr('Đưa lên')+' '+code} onClick={()=>move(index,-1)}>
                  <span aria-hidden="true" className="contest-picker-up"><Icon name="arrow" size={16}/></span>
                </button>
                <button type="button" className="button secondary" disabled={index===selected.length-1}
                  title={tr('Đưa xuống')} aria-label={tr('Đưa xuống')+' '+code} onClick={()=>move(index,1)}>
                  <span aria-hidden="true" className="contest-picker-down"><Icon name="arrow" size={16}/></span>
                </button>
                <button type="button" className="button secondary" title={tr('Bỏ bài')}
                  aria-label={tr('Bỏ bài')+' '+code} onClick={()=>onChange(selected.filter(value=>value!==slug))}>
                  <Icon name="minus" size={16}/>
                </button>
              </div>
            </li>
          })}
        </ol>:<p className="empty">{tr('Chưa chọn bài nào.')}</p>}
      </section>
    </div>
  </fieldset>
}
