import test from 'node:test'
import assert from 'node:assert/strict'
import {series,ranking,compare} from './years.mjs'
const current={norm:Array(365).fill(300),rain:Array(357).fill(2)}
const archive=Array.from({length:35},(_,i)=>Array(365).fill(i+10))
test('porównanie grudnia i roku do wspólnego dnia',()=>{
  const data=series(current,archive)
  assert.equal(compare(data,2026,1991,11).delta,23)
  assert.equal(compare(data,1991,2026,-1).delta,-357)
  assert.equal(compare(data,1992,1991,0).left.actual,34.1)
  assert.equal(ranking(data,-1).length,431)
  assert.equal(ranking(data,11).length,35)
  assert.equal(ranking(data,0)[0].year,1991)
})
test('brakujące dni w regionie wyłączają miesiąc z rankingu',()=>{
  const data=series({...current,regional:true},archive)
  data[1991].rain[0]=null
  const p=compare(data,1991,1992,0)
  assert.equal(p.delta,-30)
  assert.equal(p.left.normal,30)
  assert.equal(p.left.gaps,1)
  assert.equal(ranking(data,0).length,35)
})
test('dłuższe archiwum wyznacza pierwszy rok z długości pliku',()=>{
  const long=Array.from({length:85},(_,i)=>Array(365).fill(i+10))
  const data=series(current,long)
  assert.equal(Object.keys(data).length,86)
  assert.ok(data[1941]&&data[2025]&&data[2026])
  assert.equal(data[1941].rain[0],1)
  assert.equal(compare(data,2026,1941,-1).delta,357)
})
test('archiwum ma komplet miast i regionów oraz odtwarza normy',async()=>{
  const {readFileSync}=await import('node:fs')
  const {provinces}=await import('./towns.mjs')
  const json=path=>JSON.parse(readFileSync(path,'utf8'))
  let count=0
  for(let i=197;i<=219;i++){
    const row=json('grid/'+i+'.json'),history=json('archive/'+i+'.json')
    for(const [x,latest] of Object.entries(row)){
      const records=series(latest,history[x])
      const first=2025-history[x].length+1
      assert.equal(Object.keys(records).length,history[x].length+1)
      assert.ok(history[x].every(d=>d.every(n=>Number.isFinite(n)&&n>=0)))
      latest.norm.forEach((v,j)=>assert.equal(history[x].slice(1991-first,2021-first).reduce((a,r)=>a+r[j],0),v))
      count++
    }
  }
  assert.equal(count,560)
  const regions=json('regions.json')
  provinces.forEach((name,i)=>{
    const history=json('archive/province-'+i+'.json')
    const records=series({...regions[name],regional:true},history)
    assert.equal(Object.keys(records).length,history.length+1)
    assert.ok(history.every(row=>row.some(n=>n>0)))
  })
})
