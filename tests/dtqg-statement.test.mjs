import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import katex from 'katex'
import {formatDtqg} from '../web/src/dtqgStatement.js'
import {dtqgSlugs} from '../web/src/problemMetadata.js'

const light={
  slug:'DTQG2627_03A',
  statement:'Alice có một sân khấu đèn dạng lưới có kích thước M×N .',
  input_format:'Dòng đầu tiên chứa ba số nguyên M , N , Q (M×N<106, Q≤106) .',
  constraints:'Subtask Tỉ lệ điểm Ràng buộc 1 30% M=1 và N,Q≤100 2 40% M=1 3 30% Không có ràng buộc gì thêm',
  samples:[{input:'2 2 2\n1 1 2 2\n2 2 2 2\n',output:'3\n'}],
}

test('03A restores the strict inequality, subscores and punctuation without touching data',()=>{
  const data=structuredClone(light)
  const v=formatDtqg(data)
  assert.deepEqual(data,light)
  assert.match(v.input_format,/M \\times N < 10\^6/)
  assert.deepEqual(v.rows.map(r=>r.weight),['30','40','30'])
  assert.equal(v.rows[0].condition,'M = 1 và N, Q ≤ 100')
  assert.equal(v.rows[2].condition,'Không có ràng buộc gì thêm')
})

test('leave other problems, edited Markdown and unknown table layouts alone',()=>{
  for(const edits of [{slug:'OTHER_03A'},{slug:'DTQG2627_99A'},{statement:'$$x^2$$'},
    {constraints:'Subtask Tỉ lệ điểm Ràng buộc 1 10% a'},{constraints:'| Nhóm | Điểm |'}]){
    assert.equal(formatDtqg({...light,...edits}),null)
  }
})

test('reverse column order, powers, scoring, examples and original filenames',()=>{
  const v=formatDtqg({slug:'DTQG2627_01D',
    constraints:'Subtask Ràng buộc bổ sung % điểm 1 n,k≤15 10 2 Không giới hạn 90\n\nVí dụ 1 :\n\nLời giải.',
    statement:'Thời gian di chuyển. 1<hi<109',
  })
  assert.deepEqual(v.rows.map(r=>r.weight),['10','90'])
  assert.equal(v.statement,'Thời gian di chuyển. 1 ≤ $h_{i}$ ≤ $10^{9}$')
  assert.match(v.explanation,/Lời giải/)
  const s=formatDtqg({slug:'DTQG2627_11A',output_format:'Ghi ra tệp CPNT.OUT:\n\nHai số.\n\nTên tệp trong đề gốc: `CPNT.OUT`.',
    constraints:'Subtask Tỉ lệ điểm Ràng buộc 1 100% a\n\nVí dụ 1 :\n\nCách chấm:\n\n50% cho mỗi cột.'})
  assert.match(s.note,/CPNT.OUT/)
  assert.equal(s.output_format,'Hai số.')
  assert.equal(s.scoring,'50% cho mỗi cột.')
  assert.doesNotMatch(s.explanation,/50%/)
})

test('formula blocks, unicyclic graph input, adjacent swaps and single-group 15F',()=>{
  const v=formatDtqg({...light,slug:'DTQG2627_10E',statement:'al+al+1+…+arr−l+1=a1+a2+…+ann .'})
  assert.match(v.statement,/^\$\$\\frac.*\$\$$/)
  const out='Ghi ra tệp văn bản BAI3.OUT:\n\nMột số nguyên duy nhất.'
  const g=formatDtqg({...light,slug:'DTQG2627_09C',input_format:'Trong m dòng tiếp theo. '+out,output_format:out})
  assert.equal(g.input_format,'Trong n dòng tiếp theo.')
  assert.equal(g.output_format,'Một số nguyên duy nhất.')
  assert.match(formatDtqg({...light,slug:'DTQG2627_10B',statement:'chọn hai ký tự khác nhau trong xâu'}).statement,/kề nhau/)
  assert.deepEqual(formatDtqg({slug:'DTQG2627_15F',statement:'an toàn'}).rows,[])
})

test('boundary cases from the statements and their examples',()=>{
  const hill=formatDtqg({slug:'DTQG2627_01D',statement:'nằm giữa sao cho hk>hi .',
    constraints:'Subtask Ràng buộc bổ sung % điểm 1 Mỗi ngọn đồi có thể nhìn thấy 100 ngọn đồi khác 100'})
  assert.equal(hill.statement,'nằm giữa sao cho $h_{k}$ ≥ $h_{i}$.')
  assert.match(hill.rows[0].condition,/tối đa 100/)
  const zero=formatDtqg({...light,slug:'DTQG2627_01C',output_format:'Nếu thực hiện của q thao tác mà ai<bi thì in ra −1 .'})
  assert.match(zero.output_format,/ngay từ đầu thì in ra 0/)
  const board=formatDtqg({...light,slug:'DTQG2627_02B',constraints:light.constraints+' #'})
  assert.equal(board.rows.at(-1).condition,'Không có ràng buộc gì thêm')
})

const dir=process.env.DTQG_PACKS
test('all 95 private pack statements match the judge weights and parse in KaTeX',{skip:!dir},()=>{
  const slugs=[]
  for(let i=1;i<=17;i++){
    const file=join(dir==='git'?'db/imports':dir,'DTQG2627-Phan-1-'+String(i).padStart(2,'0')+'.json.gz')
    for(const {info,weights} of JSON.parse(gunzipSync(dir==='git'
      ?execFileSync('git',['show','origin/testsets/dtqg-2627-phan-1:'+file],{maxBuffer:128*1024*1024})
      :readFileSync(file))).problems){
      slugs.push(info.slug)
      const v=formatDtqg(info)
      assert.ok(v,info.slug)
      if(info.slug.endsWith('_15F'))assert.deepEqual(weights,{1:100})
      else assert.deepEqual(Object.fromEntries(v.rows.map(r=>[r.id,+r.weight])),weights,info.slug)
      for(const text of [v.statement,v.input_format,v.output_format,v.constraints,v.explanation,v.scoring??'',...v.rows.map(r=>r.condition)]){
        for(const [,delim,expr] of text.matchAll(/(\$\$|\$)([^\n]+?)\1(?!\$)/g)){
          katex.renderToString(expr,{throwOnError:true,displayMode:delim==='$$'})
        }
      }
    }
  }
  assert.deepEqual(slugs,dtqgSlugs)
})
