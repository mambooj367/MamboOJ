export function formatSubmissionPoints(score,maxPoints,numberFormat){
  if(score==null)return '—'
  if(maxPoints==null)return numberFormat.format(score)+'%'
  return numberFormat.format(Number(score)*Number(maxPoints)/100)
}
