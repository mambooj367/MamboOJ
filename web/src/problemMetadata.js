import categories from './cses.json'
import csesRatings from './csesRatings.json'

export const csesCategories=categories
const categoryByTask=new Map(categories.flatMap(group=>group.tasks.flatMap(([,,id])=>id?[[id,group.id]]:[])))
const categoryIds=new Set(categories.map(group=>group.id))

export const problemTextFields=['title','statement','input_format','output_format','constraints']
export const tddlFolder='TDDL26_Thai'
export const tddlDongFolder='TDDL26_Dong'
export const tddlThuanFolder='TDDL_Thuan'
export const tddlNDungFolder='TDDL_NDung'
export const tddlFolders=[tddlFolder,tddlDongFolder,tddlThuanFolder,tddlNDungFolder]
export const tddlRoot='TDDL26'
export const meetInMiddleFolder='meet-in-the-middle'
export const meetInMiddleTitle='Meet In The Middle'
export const increasingTriplesSlug='MITM_INCTRIPLE'
export const meetInMiddleSlugs=[
  'CSES1628','MITM_DTTUI1','CSES1642','MITM_PLAYLIST','MITM_DGOLD','MITM_LQDDIV','MITM_MBIPALIN',
  'MITM_CF888E','MITM_CF1006F','MITM_CF995E','MITM_ARC135F',increasingTriplesSlug,
]
export const examFolder='de-thi'
export const schoolTeamFolder='chon-doi-tuyen-cap-truong'
export const nctFolder='nct-2627-lan-i'
export const nctTitle='NCT - 2627 - Lần I'
export const nctSlugs=['NCT2627I_BTSTR','NCT2627I_VANCHUYEN','NCT2627I_MATRAN','NCT2627I_TPTMDT']
export const nctSecondFolder='nct-2627-lan-ii'
export const nctExams={
  [nctFolder]:{title:nctTitle,slugs:nctSlugs,format:'mambo-nct-2627-i-1',maxGroups:5,rpc:'mambo_import_nct_problem',migration:29},
  [nctSecondFolder]:{title:'NCT - 2627 - Lần II',slugs:['NCT2627II_DIENMT','NCT2627II_DENLONG','NCT2627II_THONGTIN','NCT2627II_BANGSO'],
    format:'mambo-nct-2627-ii-1',maxGroups:4,rpc:'mambo_import_nct_ii_problem',migration:40},
}
export const examFolders=[examFolder,schoolTeamFolder,...Object.keys(nctExams)]
export const isNctProblem=slug=>/^NCT2627II?_/i.test(slug??'')
export const nctProblemFolder=slug=>Object.entries(nctExams).find(([,exam])=>exam.slugs.includes(slug))?.[0]

const sourceLabels=new Map([
  ['cses.fi','CSES Problem Set'],
  ['oj.vnoi.info','VNOJ (VNOI)'],
  ['wiki.vnoi.info','VNOI Wiki'],
  ['open.kattis.com','Kattis'],
  ['codeforces.com','Codeforces'],
  ['atcoder.jp','AtCoder'],
])

export function problemSourceLink(source){
  if(!source)return null
  try{
    const url=new URL(source)
    if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return null
    return {href:url.href,label:sourceLabels.get(url.hostname)||url.hostname}
  }catch{return null}
}

const thaiProblemCode=/^(?:TDDL26|TDDL_THAI)_([A-Z0-9]+)$/
export const isTddlProblem=slug=>/^TDDL(?:26)?_/i.test(slug??'')

export function canonicalProblemSlug(slug){
  return typeof slug==='string'?slug.replace(thaiProblemCode,'TDDL_THAI_$1'):slug
}

export function problemSlugAliases(slug){
  const code=thaiProblemCode.exec(slug)?.[1]
  return code?['TDDL_THAI_'+code,'TDDL26_'+code]:[slug]
}

export function tddlProblemFolder(slug){
  if(/^TDDL26_NDUNG_[A-O]$/.test(slug))return tddlNDungFolder
  if(/^TDDL26_THUAN_[A-Z0-9]+$/.test(slug))return tddlThuanFolder
  if(/^TDDL26_DONG_[A-Z0-9]+$/.test(slug))return tddlDongFolder
  if(thaiProblemCode.test(slug))return tddlFolder
  return null
}

export function csesGroup(problem){
  if(categoryIds.has(problem.cses_group))return problem.cses_group
  return categoryByTask.get(problem.cses_id)
}

export function localizeProblem(problem,language){
  if(language!=='en'||!problem?.en)return problem
  const translated={...problem}
  for(const field of problemTextFields){
    if(problem.en[field])translated[field]=problem.en[field]
  }
  return translated
}

export function validRating(rating){
  return Number.isInteger(rating)&&rating>=800&&rating<=3500&&rating%100===0
}

export function csesProblemRating(id){
  return csesRatings[id]
}
