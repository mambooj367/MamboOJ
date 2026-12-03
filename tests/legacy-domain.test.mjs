import {test} from 'node:test'
import assert from 'node:assert/strict'
import worker from '../web/public/_worker.js'

test('all old domain routes show a no-cache notice without loading application assets',async()=>{
  const env={ASSETS:{fetch(){throw Error('Old domain must not load the application')}}}
  for(const path of ['/','/profile/Mambo367','/utilities/privacy','/assets/app.js']){
    const response=await worker.fetch(new Request('https://mambooj.pages.dev'+path),env)
    assert.equal(response.status,200)
    const body=await response.text()
    assert.ok(body.includes('href="https://mambooj.io.vn"'))
    assert.ok(body.includes('tạm ngừng hoạt động'))
    assert.ok(!body.includes('<script'))
    assert.equal(response.headers.get('Cache-Control'),'no-store')
  }
  const head=await worker.fetch(new Request('https://mambooj.pages.dev/',{method:'HEAD'}),env)
  assert.equal(await head.text(),'')
})
test('official domain and previews pass through unchanged, including signed updates',async()=>{
  for(const host of ['mambooj.io.vn','123abc.mambooj.pages.dev']){
    for(const path of ['/','/utilities/privacy','/updates/latest.json','/downloads/MamboOJ-Utilities-win-x64.exe']){
      const request=new Request('https://'+host+path)
      const expected=new Response('unchanged')
      const response=await worker.fetch(request,{ASSETS:{fetch(actual){assert.equal(actual,request);return expected}}})
      assert.equal(response,expected)
    }
  }
})
