import assert from 'node:assert/strict'
import {test} from 'node:test'
import {blankHistory,boardHistory,boardBounds,flipItems,encodeBoard,decodeBoard} from '../web/src/whiteboardModel.js'

const items=[
  {id:'a',kind:'text',x:10,y:20,width:30,height:40,text:'Hello',color:'#ffffff'},
  {id:'b',kind:'table',x:100,y:80,width:20,height:30,rows:2,columns:2,color:'#ffffff',lineWidth:2},
]
test('flip the entire selection around its shared center, preserving contents',()=>{
  const horizontal=flipItems(items,'horizontal')
  assert.deepEqual(boardBounds([horizontal[0]]),{x:90,y:20,width:30,height:40})
  assert.deepEqual(boardBounds([horizontal[1]]),{x:10,y:80,width:20,height:30})
  const vertical=flipItems(items,'vertical')
  assert.deepEqual(boardBounds([vertical[0]]),{x:10,y:70,width:30,height:40})
  assert.deepEqual(boardBounds([vertical[1]]),{x:100,y:20,width:20,height:30})
  assert.equal(horizontal[0].text,'Hello')
  assert.deepEqual(decodeBoard(encodeBoard(horizontal)),horizontal)
  assert.equal(items[0].transform,undefined)
})
test('repeated flips restore transformed and clipped objects; undo and redo are atomic',()=>{
  const source=[...items,{id:'ink',kind:'ink',width:3,color:'#ffffff',points:[[0,0],[20,20]],
    transform:[0,1,-1,0,25,30],clipLayers:[[[0,0,10,10]]]}]
  for(const axis of ['horizontal','vertical']){
    const flipped=flipItems(source,axis)
    const restored=flipItems(flipped,axis)
    for(let i=0;i<source.length;i++){
      assert.deepEqual(boardBounds([restored[i]]),boardBounds([source[i]]))
      assert.deepEqual(restored[i].transform,source[i].transform??[1,0,0,1,0,0])
    }
    let state=boardHistory(blankHistory,{type:'open',items:source})
    state=boardHistory(state,{type:'replace',items:new Map(flipped.map(item=>[item.id,[item]]))})
    state=boardHistory(state,{type:'undo'})
    assert.deepEqual(state.items,source)
    state=boardHistory(state,{type:'redo'})
    assert.deepEqual(state.items,flipped)
  }
  assert.deepEqual(flipItems([],'horizontal'),[])
})
