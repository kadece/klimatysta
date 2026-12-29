import test from 'node:test'
import assert from 'node:assert/strict'
import {summary,climateSeries} from './stat.mjs'
import {compare,ranking} from './years.mjs'
const past=Array.from({length:35},()=>Array(365).fill(200))
test('ujemna temperatura i porównanie bez procentów',()=>{
  const data=climateSeries('temp',Array(357).fill(-400),past)
  assert.equal(summary(data[2026],11).percent,null)
  assert.equal(compare(data,2026,2001,11).delta,-6)
  assert.equal(ranking(data,-1).length,431)
})
test('godziny sumujemy, wiatr uśredniamy',()=>{
  for(const metric of ['sun','wind']){
    const data=climateSeries(metric,Array(357).fill(300),past)
    assert.equal(summary(data[2026],11).actual,metric==='sun'?69:3)
    assert.equal(compare(data,2026,2001,11).delta,metric==='sun'?23:1)
  }
})
test('podwójna waga ostatniego dnia lutego w średniej roku przestępnego',()=>{
  const data=climateSeries('temp',[0],past)
  data[2000].rain[58]=31
  assert.equal(summary(data[2000],1).actual,4)
})
test('wszystkie parametry dla 560 punktów i 16 województw',async()=>{
  const {readFileSync}=await import('node:fs')
  const {cells}=await import('./cells.mjs')
  for(const metric of ['sun','temp','wind']){
    const read=key=>JSON.parse(readFileSync('climate/'+metric+'/'+key+'.json'))
    const now=read('now')
    const keys=cells().concat(Array.from({length:16},(_,i)=>'p'+i))
    assert.equal(Object.keys(now).length,keys.length)
    for(const key of keys){
      assert.ok(now[key].length>=357)
      const records=climateSeries(metric,now[key],read(key))
      assert.equal(Object.keys(records).length,36)
      const s=summary(records[2026],-1)
      assert.ok(Number.isFinite(s.diff))
    }
  }
})
