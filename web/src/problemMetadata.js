import categories from './cses.json'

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

export function tddlProblemFolder(slug){
  if(/^TDDL26_NDUNG_[A-O]$/.test(slug))return tddlNDungFolder
  if(/^TDDL26_THUAN_[A-Z0-9]+$/.test(slug))return tddlThuanFolder
  if(/^TDDL26_DONG_[A-Z0-9]+$/.test(slug))return tddlDongFolder
  if(/^TDDL26_[A-Z0-9]+$/.test(slug))return tddlFolder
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
