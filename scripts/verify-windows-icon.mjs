import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

// Read the actual PE resources, not a filename/string embedded elsewhere in the EXE.
export function verifyWindowsIcon(executable, icon=fileURLToPath(new URL('../desktop/resources/app.ico',import.meta.url))){
  const pe=readFileSync(executable),ico=readFileSync(icon)
  const header=pe.readUInt32LE(60)
  assert.equal(pe.readUInt32LE(header),0x4550,'Missing PE header')
  const optional=header+24
  assert.equal(pe.readUInt16LE(optional),0x20b,'Expected PE32+ x64 executable')
  const sections=optional+pe.readUInt16LE(header+20)
  function offset(rva){
    for(let index=0;index<pe.readUInt16LE(header+6);index++){
      const start=sections+40*index,base=pe.readUInt32LE(start+12)
      const size=Math.max(pe.readUInt32LE(start+8),pe.readUInt32LE(start+16))
      if(rva>=base&&rva<base+size)return pe.readUInt32LE(start+20)+rva-base
    }
    throw new Error('Resource RVA is outside PE sections')
  }
  const root=offset(pe.readUInt32LE(optional+112+2*8))
  function entries(relative){
    const directory=root+relative,result=[]
    const count=pe.readUInt16LE(directory+12)+pe.readUInt16LE(directory+14)
    for(let index=0;index<count;index++){
      const start=directory+16+index*8,id=pe.readUInt32LE(start),target=pe.readUInt32LE(start+4)
      result.push({id,target:target&0x7fffffff,directory:!!(target&0x80000000)})
    }
    return result
  }
  function resource(type,id){
    const typeEntry=entries(0).find(entry=>entry.id===type)
    assert.ok(typeEntry?.directory,`Missing resource type ${type}`)
    const item=entries(typeEntry.target).find(entry=>entry.id===id)
    assert.ok(item?.directory,`Missing resource ${type}/${id}`)
    const language=entries(item.target)[0]
    assert.ok(language&&!language.directory,'Missing resource data')
    const data=root+language.target,start=offset(pe.readUInt32LE(data)),size=pe.readUInt32LE(data+4)
    return pe.subarray(start,start+size)
  }
  const group=resource(14,1),count=ico.readUInt16LE(4),sizes=[]
  assert.equal(group.readUInt16LE(4),count,'Wrong number of embedded icon sizes')
  for(let index=0;index<count;index++){
    const input=6+16*index,entry=6+14*index
    assert.deepEqual(group.subarray(entry,entry+12),ico.subarray(input,input+12),'ICO directory differs')
    const start=ico.readUInt32LE(input+12),length=ico.readUInt32LE(input+8)
    assert.deepEqual(resource(3,group.readUInt16LE(entry+12)),ico.subarray(start,start+length),'Embedded icon pixels differ')
    sizes.push(ico[input]||256)
  }
  assert.deepEqual(sizes,[16,24,32,48,64,128,256])
  console.log('Verified EXE icon group 1 and all original frames: '+sizes.join(', '))
  return sizes
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)verifyWindowsIcon(process.argv[2])
