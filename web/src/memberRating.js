// Thresholds shared by the badge and the chart (VNOI rank bands).
export const ratingBands=[
  [0,'newbie'],[1200,'pupil'],[1400,'specialist'],[1600,'expert'],[1900,'candidate'],
  [2200,'master'],[2300,'master'],[2400,'grandmaster'],[2600,'grandmaster'],[2900,'grandmaster'],
]

export function ratingAppearance(value){
  if(!value)return {color:'unrated',progress:0}
  const index=ratingBands.findLastIndex(([minimum])=>value>=minimum)
  const [minimum,color]=ratingBands[index]
  const next=ratingBands[index+1]?.[0]
  return {color,progress:next?(value-minimum)/(next-minimum):1}
}
