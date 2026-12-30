import test from 'node:test'
import assert from 'node:assert/strict'
import {trend,annual} from './analysis.mjs'
import {climateSeries} from './stat.mjs'
test('regresja używa wszystkich lat i wspólnej części roku',()=>{
  const past=Array.from({length:35},()=>Array(365).fill(0))
  past[32][0]=100
  past[33][0]=500
  past[34][0]=200
  past[34][1]=10000
  const rows=climateSeries('temp',[400],past)
  const s=trend(rows,2023)
  assert.deepEqual(s.values,[1,5,2,4])
  assert.equal(s.slope,.6)
  assert.ok(Math.abs(s.delta-1.8)<1e-8)
  assert.equal(annual(rows,2026).actual,4)
  assert.equal(annual(rows,1990),null)
  assert.equal(trend(rows,1980),null)
})
test('brakujące dni opadowe są wyłączane ze wszystkich lat',()=>{
  const r=rain=>({rain,regional:true,norm:[300,300,300]})
  const data={2024:r([3,null,100]),2025:r([2,10,90]),2026:r([1,20])}
  const s=trend(data,2024)
  assert.equal(s.gaps,1)
  assert.equal(s.slope,-1)
  assert.deepEqual(s.values,[3,2,1])
})
