// Thresholds shared by the badge and the chart (VNOI rank bands).
export const ratingBands=[
  [0,'newbie','Newbie'],[1200,'pupil','Pupil'],[1400,'specialist','Specialist'],
  [1600,'expert','Expert'],[1900,'candidate','Candidate Master'],[2200,'master','Master'],
  [2300,'master','International Master'],[2400,'grandmaster','Grandmaster'],
  [2600,'grandmaster','International Grandmaster'],[2900,'grandmaster','Legendary Grandmaster'],
]

export function ratingAppearance(value){
  if(!value)return {color:'unrated',progress:0,title:'Unrated'}
  const index=ratingBands.findLastIndex(([minimum])=>value>=minimum)
  const [minimum,color,title]=ratingBands[index]
  const next=ratingBands[index+1]?.[0]
  return {color,title,progress:next?(value-minimum)/(next-minimum):1}
}
