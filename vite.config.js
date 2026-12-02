import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

function siteSecurityHeaders(){
  let headersFile, supabaseOrigin
  return {
    name:'mambo-security-headers',
    apply:'build',
    configResolved({root,build,env}){
      headersFile=resolve(root,build.outDir,'_headers')
      try{
        const url=new URL(env.VITE_SUPABASE_URL)
        if(url.protocol==='https:')supabaseOrigin=url.origin
      }catch{}
    },
    writeBundle(){
      if(!supabaseOrigin)return
      const headers=readFileSync(headersFile,'utf8')
      writeFileSync(headersFile,headers.replace('https://*.supabase.co',supabaseOrigin))
    },
  }
}

export default defineConfig({
  root:'web',envDir:'..',plugins:[siteSecurityHeaders()],
  build:{
    outDir:'../dist',emptyOutDir:true,
    rollupOptions:{input:{main:resolve('web/index.html'),utilitiesPrivacy:resolve('web/utilities/privacy.html')}},
  },
  server:{host:'0.0.0.0'},
})
