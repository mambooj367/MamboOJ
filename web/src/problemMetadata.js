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
  'MITM_DTTUI1','MITM_PLAYLIST','MITM_DGOLD','MITM_LQDDIV','MITM_MBIPALIN',
  'MITM_CF888E','MITM_CF1006F','MITM_CF995E','MITM_ARC135F',increasingTriplesSlug,
]
export const examFolder='de-thi'
export const schoolTeamFolder='chon-doi-tuyen-cap-truong'
export const dtqgFolder='dtqg-2627-phan-1'
export const dtqgTitle='Đề chọn ĐTQG 2026-2027 (Phần 1)'
export const dtqgContestTitle='Đề Chọn ĐTQG 26 - 27 (Phần I)'
const dtqgCodes=[
  '01A', '01B', '01C', '01D', '01E', '01F', '02A', '02B', '02C', '02D', '02E', '02F', '03A', '03B',
  '03C', '03D', '03E', '03F', '04A', '04B', '04C', '04D', '04E', '04F', '05A', '05B', '05C', '06A',
  '06B', '06C', '06D', '06E', '06F', '07A', '07B', '07C', '08A', '08B', '08C', '08D', '08E', '08F',
  '09A', '09B', '09C', '09D', '09E', '09F', '10A', '10B', '10C', '10D', '10E', '10F', '10G', '10H',
  '11A', '11B', '11C', '11D', '11E', '11F', '12A', '12B', '12C', '12D', '12E', '12F', '13A', '13B',
  '13C', '13D', '13E', '13F', '14A', '14B', '14C', '15A', '15B', '15C', '15D', '15E', '15F', '16A',
  '16B', '16C', '16D', '16E', '16F', '17A', '17B', '17C', '17D', '17E', '17F',
]
export const dtqgSlugs=dtqgCodes.map(code=>'DTQG2627_'+code)
export const isDtqgProblem=slug=>/^DTQG2627_/i.test(slug??'')
export const dtqgProblemFolder=slug=>dtqgSlugs.includes(slug)?dtqgFolder:null
export const nctFolder='nct-2627-lan-i'
export const nctTitle='NCT - 2627 - Lần I'
export const nctSlugs=['NCT2627I_BTSTR','NCT2627I_VANCHUYEN','NCT2627I_MATRAN','NCT2627I_TPTMDT']
export const nctSecondFolder='nct-2627-lan-ii'
export const nctExams={
  [nctFolder]:{title:nctTitle,slugs:nctSlugs,format:'mambo-nct-2627-i-1',maxGroups:5,rpc:'mambo_import_nct_problem',migration:29},
  [nctSecondFolder]:{title:'NCT - 2627 - Lần II',slugs:['NCT2627II_DIENMT','NCT2627II_DENLONG','NCT2627II_THONGTIN','NCT2627II_BANGSO'],
    format:'mambo-nct-2627-ii-1',maxGroups:4,rpc:'mambo_import_nct_ii_problem',migration:40},
}
export const examFolders=[examFolder,schoolTeamFolder,dtqgFolder,...Object.keys(nctExams)]
export const isNctProblem=slug=>/^NCT2627II?_/i.test(slug??'')
export const nctProblemFolder=slug=>Object.entries(nctExams).find(([,exam])=>exam.slugs.includes(slug))?.[0]

const sourceLabels=new Map([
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
