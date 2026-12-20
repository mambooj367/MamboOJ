// Verify the packaged native screenshots and keep the original public image URLs working.
// Decode in isolation. The production app requires an online visitor challenge.
import assert from 'node:assert/strict'
import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const {chromium}=await import(process.env.MAMBO_PLAYWRIGHT_MODULE?pathToFileURL(process.env.MAMBO_PLAYWRIGHT_MODULE).href:'playwright-core')
const output=resolve(process.argv[2]||'dist/utilities-previews')
const assets=await readdir('dist/assets')
const bundle=assets.find(file=>file.startsWith('OnlyNhoDownload-')&&file.endsWith('.js'))
assert.ok(bundle,'Missing OnlyNho download page')
const pageSource=await readFile(resolve('dist/assets',bundle),'utf8')
const browser=await chromium.launch({executablePath:process.env.MAMBO_CHROME||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']})
try{
  const page=await browser.newPage()
  await mkdir(output,{recursive:true})
  for(const name of ['workspace','whiteboard','graph','math']){
    const file=assets.find(file=>file.startsWith(name+'-')&&file.endsWith('.png')&&pageSource.includes(file))
    assert.ok(file,'Missing OnlyNho screenshot: '+name)
    const bytes=await readFile(resolve('dist/assets',file))
    assert.ok(bytes.equals(await readFile('web/src/onlynho/'+name+'.png')),name+' differs from the original capture')
    const size=await page.evaluate(async data=>{
      const image=new Image()
      image.src='data:image/png;base64,'+data
      await image.decode()
      return [image.naturalWidth,image.naturalHeight]
    },bytes.toString('base64'))
    assert.deepEqual(size,[1440,900],name)
    await writeFile(resolve(output,name+'.png'),bytes)
  }
  console.log('Verified all four OnlyNho screenshots.')
}finally{
  await browser.close()
}
