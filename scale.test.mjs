import test from 'node:test'
import assert from 'node:assert/strict'
import {level,spread,scaleFor} from './scale.mjs'
import {climateSeries,summary} from './stat.mjs'

test('pięć stopni i obie granice',()=>{
  assert.deepEqual([-3,-2,-1,0,1,2,3].map(d=>level(d,2)),[0,1,2,2,2,3,4])
  assert.deepEqual([-1,0,1].map(d=>level(d,0)),[0,2,4])
  assert.equal(level(2,null),null)
  for(const key of ['rain','wind','temp','sun','snow']){
    const {colors,names}=scaleFor(key)
    assert.equal(new Set(colors).size,5)
    assert.equal(names[2],'Wokół normy')
  }
})
test('ten sam zakres dni, tylko lata 1991–2020',()=>{
  const past=Array.from({length:35},(_,i)=>[i>=30?10000:i%2*200,...Array(364).fill(i*100)])
  const data=climateSeries('sun',[100],past)
  const s=summary(data[2026],0)
  assert.equal(spread(data,data[2026],s,0),1)
  assert.equal(level(s.diff,1),2)
  assert.ok(spread(data,data[2010],summary(data[2010],0),0)>1)
})
test('braki regionalne są pomijane w tych samych dniach',()=>{
  const records=Object.fromEntries(Array.from({length:30},(_,i)=>[1991+i,{regional:true,rain:[i,i%2*2]}]))
  assert.equal(spread(records,{rain:[null,1]},{start:0,n:2,gaps:1},0),1)
  assert.equal(spread({}, {},{start:0,n:2,gaps:0},0),null)
})
