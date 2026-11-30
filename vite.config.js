import { existsSync, readFileSync, writeFileSync } from 'node:fs'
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

const maintenance = existsSync(new URL('./maintenance/index.html', import.meta.url))

export default defineConfig({ root: maintenance ? 'maintenance' : 'web', envDir: '..', plugins:maintenance ? [] : [siteSecurityHeaders()], build: { outDir: '../dist', emptyOutDir: true }, server: {host:'0.0.0.0'} })
