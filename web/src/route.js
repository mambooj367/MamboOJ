export const href=(path='')=>/^profile(?:[/?]|$)/.test(path)?'/'+path:'/#/'+path

export function go(path,{replace=false}={}){
  const target=href(path)
  if(target===location.pathname+location.search+location.hash)return
  if(replace)history.replaceState(null,'',target)
  else history.pushState(null,'',target)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function readRoute(){
  const {pathname,search,hash}=window.location
  const route=hash?hash.replace(/^#\/?/,''):/^\/profile(?:\/|$)/.test(pathname)?pathname.slice(1)+search:''
  const [path,query='']=route.split('?')
  return {parts:path.split('/').filter(Boolean).map(s=>{try{return decodeURIComponent(s)}catch{return s}}),params:new URLSearchParams(query)}
}
