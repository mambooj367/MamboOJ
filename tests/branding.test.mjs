import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {test} from 'node:test'

const read=path=>readFileSync(new URL('../'+path,import.meta.url))
function png(path,width,height=width){
  const bytes=read(path)
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a',path)
  assert.equal(bytes.readUInt32BE(16),width,path)
  assert.equal(bytes.readUInt32BE(20),height,path)
  assert.equal(bytes[25],6,'PNG must retain RGBA transparency: '+path)
}
test('supplied masters remain byte-identical and header copy retains the original image',()=>{
  for(const [name,hash] of [
    ['header','a882d51c185b4099510705b56602ef00fe343cdbefabea0e7de4d3da5d371f0b'],
    ['icon','c80df37af778c276a37175d301cc60f23a743280bc3c09cd96103d2ea9680309'],
  ])assert.equal(createHash('sha256').update(read('branding/masters/'+name+'.png')).digest('hex'),hash)
  assert.deepEqual(read('web/public/assets/mambooj-header.png'),read('branding/masters/header.png'))
})
test('website/Store assets have the requested dimensions and transparency',()=>{
  for(const [name,size] of [['favicon-16x16',16],['favicon-32x32',32],['apple-touch-icon',180],['icon-192',192],['icon-512',512]])png('web/public/'+name+'.png',size)
  for(const [name,width,height] of [['app-tile',300,300],['medium-logo',150,150],['small-logo',71,71],['box-art',1080,1080],['poster-art',720,1080]])png('branding/store-listing/'+name+'.png',width,height)
  for(const name of readdirSync(new URL('../desktop/msix/Assets/',import.meta.url))){
    if(!name.endsWith('.png'))continue
    const base=name.startsWith('Square44')?44:name.startsWith('Square150')?150:50
    const scale=name.match(/\.scale-(\d+)/),target=name.match(/\.targetsize-(\d+)/)
    png('desktop/msix/Assets/'+name,target?Number(target[1]):scale?Math.round(base*Number(scale[1])/100):base)
  }
})
test('ICO files include every requested independent PNG frame',()=>{
  for(const [path,sizes] of [['web/public/favicon.ico',[16,32,48]],['desktop/resources/app.ico',[16,24,32,48,64,128,256]]]){
    const ico=read(path)
    assert.equal(ico.readUInt16LE(2),1)
    assert.equal(ico.readUInt16LE(4),sizes.length)
    for(const [index,size] of sizes.entries()){
      const offset=6+16*index,start=ico.readUInt32LE(offset+12),length=ico.readUInt32LE(offset+8)
      assert.equal(ico[offset]||256,size)
      assert.equal(ico.readUInt16LE(offset+6),32)
      const frame=ico.subarray(start,start+length)
      assert.equal(frame.readUInt32BE(16),size)
      assert.equal(frame.readUInt32BE(20),size)
      if(size===16||size===32)assert.deepEqual(frame,read('web/public/favicon-'+size+'x'+size+'.png'))
    }
  }
})
test('both public HTML entries use versioned icons and the manifest exposes 192/512 icons',()=>{
  const {cacheVersion}=JSON.parse(read('branding/generated.json'))
  for(const name of ['web/index.html','web/utilities/privacy.html']){
    const html=read(name).toString()
    for(const asset of ['favicon.ico','favicon-16x16.png','favicon-32x32.png','apple-touch-icon.png','site.webmanifest'])assert.ok(html.includes('/'+asset+'?v='+cacheVersion),asset)
  }
  const manifest=JSON.parse(read('web/public/site.webmanifest'))
  assert.deepEqual(manifest.icons.map(icon=>icon.sizes),['192x192','512x512'])
  assert.ok(manifest.icons.every(icon=>icon.src.endsWith('?v='+cacheVersion)))
})
