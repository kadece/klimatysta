import test from 'node:test'
import assert from 'node:assert/strict'
import {normals,summary,refresh} from './rain.mjs'
const history=Array(10958).fill(1)
const norm=normals(history)
const data={rain:Array(365).fill(1.5),norm}
test('pełne miesiące, w tym 8 dodatkowych dni w lutym',()=>{
  assert.equal(summary(data,0).percent,50)
  assert.equal(summary(data,1).normal,28+8/30)
  assert.equal(summary(data,2).normal,31)
  assert.equal(summary(data,11).start,334)
  assert.equal(summary(data,-1).normal,365+8/30)
})
test('część miesiąca, brak danych oraz zerowa norma',()=>{
  const partial={rain:Array(35).fill(0),norm}
  assert.equal(summary(partial,1).normal,4)
  assert.equal(summary(partial,1).percent,-100)
  assert.equal(summary(partial,2),null)
  assert.equal(summary({...data,norm:Array(365).fill(0)},1).percent,null)
  assert.throws(()=>normals([null,...history]))
})
test('niepełna doba na końcu i luka wewnątrz serii',async t=>{
  const values=Array(12).fill(2)
  t.mock.method(globalThis,'fetch',async url=>{
    const params=new URL(url).searchParams
    const n=(Date.parse(params.get('end_date'))-Date.parse(params.get('start_date')))/86400000+1
    const time=Array.from({length:n},(_,i)=>new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10))
    return {ok:true,json:async()=>({daily:{time,precipitation_sum:values.concat(Array(n-values.length).fill(null))}})}
  })
  assert.equal((await refresh('Warszawa',{norm})).rain.length,12)
  values[5]=null
  await assert.rejects(refresh('Warszawa',{norm}))
})
test('ważone opady bez dziennego zaokrąglania',()=>{
  const result=summary({rain:Array(31).fill(.04),norm:Array(365).fill(24),regional:true},0)
  assert.ok(Math.abs(result.actual-1.24)<1e-8)
  assert.ok(Math.abs(result.percent+50)<1e-8)
})
test('katalog oraz granice w kolejności TERC',async()=>{
  const {towns,provinces}=await import('./towns.mjs')
  const {shapes}=await import('./shapes.mjs')
  const {readFileSync}=await import('node:fs')
  assert.deepEqual(Object.keys(JSON.parse(readFileSync('borders.json'))),provinces)
  assert.equal(shapes.length,16)
  assert.equal(Object.keys(towns).length,1026)
  for(const [lat,lon,index] of Object.values(towns))assert.ok(lat>=49 && lat<55 && lon>14 && lon<24.2 && provinces[index])
})
