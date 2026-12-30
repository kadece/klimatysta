import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {climateSeries} from './stat.mjs'
import {recordsFor} from './records.mjs'
function fixture(){
  const row=()=>Array.from({length:20},()=>[200,1,-40,2,100,3,0,0,0])
  const past=Array.from({length:85},row)
  const latest={row:row(),days:358}
  const data=climateSeries('temp',Array(358).fill(100),past.map(()=>Array(365).fill(50)))
  return {data,past,latest}
}
test('rekordy za niepełny grudzień uwzględniają tylko te same dni',()=>{
  const {data,past,latest}=fixture()
  past[0][11][0]=400
  past[0][13][0]=230
  latest.row.length=13
  latest.row[11][0]=230
  const report=recordsFor(data,past,latest,2026,11)
  assert.equal(report.stats[0].dates.length,2)
  assert.ok(report.stats[0].tie)
  assert.equal(report.warmer,0)
  assert.equal(report.tied,1)
  const full=recordsFor(data,past,latest,1941,11)
  assert.equal(full.last,2025)
  assert.equal(full.stats[0].best,'40,0 °C')
  assert.ok(full.stats[0].hit&&!full.stats[0].tie)
  assert.equal(full.stats[0].dates[0],'01.12.1941')
})
test('rok obejmuje 29 lutego i sumuje dni mroźne',()=>{
  const {data,past,latest}=fixture()
  past[59][1]=[100,1,-300,29,60,1,0,15,3]
  past[59][0][7]=5
  const report=recordsFor(data,past,latest,2000,-1)
  assert.equal(report.stats[1].dates[0],'29.02.2000')
  assert.equal(report.stats.find(s=>s.label==='Dni mroźne').selected,'20')
  assert.ok(!report.stats.find(s=>s.label==='Dni upalne'))
})
test('zgodność archiwum rekordów dla wszystkich miast i regionów',()=>{
  const read=k=>JSON.parse(readFileSync('climate/temp/'+k+'.json'))
  const now=read('now'),latest=read('records/now')
  assert.equal(Object.keys(now).length,576)
  for(const key of Object.keys(now)){
    assert.equal(latest.days,now[key].length)
    const historical=read('records/'+key)
    assert.equal(historical.length,85)
    for(const [i,row] of [...historical,latest.data[key]].entries()){
      assert.equal(row.length,i===85?12+latest.days-357:20)
      for(const [m,a] of row.entries()){
        const length=m<12?new Date(Date.UTC(1941+i,m+1,0)).getUTCDate():m+11
        assert.equal(a.length,9)
        assert.ok(a.every(Number.isInteger)&&a[0]>=a[2])
        assert.ok([1,3,5].every(j=>a[j]>=1&&a[j]<=length))
        assert.ok(a[8]>=0&&a[8]<=a[7]&&a[6]>=0&&a[6]+a[7]<=length)
      }
    }
  }
})
