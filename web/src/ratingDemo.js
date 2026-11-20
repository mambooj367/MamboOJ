// Local fixtures for the administrator's rating preview.
export const ratingDemoHistory=[
  [300,'2026-07-04',23],
  [1450,'2026-08-08',14],
  [1930,'2026-09-05',9],
  [2900,'2026-10-03',1],
  [2580,'2026-11-07',4],
].map(([rating,date,place],index)=>({
  contest_id:'rating-demo-'+(index+1),
  recorded_at:date+'T13:00:00Z',
  rating_before:[300,300,1450,1930,2900][index],
  rating_after:rating,
  place,
  contest:{title:'MamboOJ Demo #'+(index+1)},
}))

export function canPreviewRating(profile){
  return profile?.enabled&&profile.is_admin&&profile.username?.toLowerCase()==='mambo367'
}

export function ratingDemoContest(id,profile){
  if(!canPreviewRating(profile))return null
  const event=ratingDemoHistory.find(entry=>entry.contest_id===id)
  if(!event)return null
  return {
    contest:{
      title:event.contest.title,
      mode:'ICPC',
      starts_at:new Date(Date.parse(event.recorded_at)-7200000).toISOString(),
      ends_at:event.recorded_at,
    },
    entries:[{
      user_id:profile.id,handle:profile.handle,username:profile.username,banner_rank:profile.banner_rank,
      place:event.place,solved:event.place===1?5:3,points:event.place===1?5:3,penalty:event.place*12,
      rating:event.rating_after,
    }],
    demo:true,
  }
}

export function ratingDemoDays(today){
  const start=Date.parse(today+'T00:00:00Z')
  return Object.fromEntries([0,1,3,6,7,10,12,13,17,18,21,26,28,35,41,49,54,63].map((offset,index)=>[
    new Date(start-offset*86400000).toISOString().slice(0,10),[1,3,2,5,4][index%5],
  ]))
}
