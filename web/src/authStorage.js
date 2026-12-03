const preferenceKey='mambo.auth.remember'
const tabModeKey='mambo.auth.mode'

// This adapter stores SDK session tokens only; passwords never enter storage.
export function createAuthStorage(local,tab){
  const keys=new Set(),memory=new Map()
  const read=(store,key)=>{try{return store.getItem(key)}catch{return null}}
  const remove=(store,key)=>{try{store.removeItem(key)}catch{}}
  let remember=read(tab,tabModeKey)!=='session'&&read(local,preferenceKey)!=='false'
  return {
    get remember(){return remember},
    setRemember(value){
      // Fail before accepting a login if the requested storage is unavailable.
      local.setItem(preferenceKey,String(value))
      tab.setItem(tabModeKey,value?'local':'session')
      for(const key of keys){remove(local,key);remove(tab,key);memory.delete(key)}
      remember=value
    },
    getItem(key){
      keys.add(key)
      return read(tab,key)??(remember?read(local,key):null)??memory.get(key)??null
    },
    setItem(key,value){
      keys.add(key)
      const target=remember?local:tab
      if(remember)remove(tab,key)
      try{target.setItem(key,value);memory.delete(key)}catch{memory.set(key,value)}
    },
    removeItem(key){
      keys.add(key)
      if(remember||read(local,key)===read(tab,key))remove(local,key)
      remove(tab,key);memory.delete(key)
    },
  }
}

export const authStorage=typeof window==='undefined'?null:createAuthStorage(window.localStorage,window.sessionStorage)
