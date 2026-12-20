// Verify the native captures on the built page and keep existing public image URLs working.
import assert from 'node:assert/strict'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {preview} from 'vite'

const {chromium}=await import(process.env.MAMBO_PLAYWRIGHT_MODULE?pathToFileURL(process.env.MAMBO_PLAYWRIGHT_MODULE).href:'playwright-core')
const output=resolve(process.argv[2]||'dist/utilities-previews')
const server=await preview({preview:{host:'127.0.0.1'}})
const origin='http://127.0.0.1:'+server.httpServer.address().port
let browser
try{
  browser=await chromium.launch({executablePath:process.env.MAMBO_CHROME||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']})
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
  await page.goto(origin+'/#/tools')
  const images=page.locator('.onlynho-preview img')
  await images.first().waitFor()
  const names=['workspace','whiteboard','graph','math']
  assert.equal(await images.count(),names.length)
  await mkdir(output,{recursive:true})
  for(const name of names){
    const img=page.locator('.onlynho-preview img[src*="/'+name+'-"]')
    await img.scrollIntoViewIfNeeded()
    const src=await img.evaluate(async el=>{
      await el.decode()
      return el.src
    })
    const url=new URL(src)
    assert.equal(url.origin,origin)
    const bytes=await readFile(resolve('dist','.'+url.pathname))
    assert.ok(bytes.equals(await readFile('web/src/onlynho/'+name+'.png')),name+' differs from the original capture')
    await writeFile(resolve(output,name+'.png'),bytes)
  }
  console.log('Verified all four OnlyNho screenshots.')
}finally{
  await browser?.close()
  server.httpServer.close()
}
