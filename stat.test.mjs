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
test('archiwum od 1941: pierwszy rok z długości, odniesienie 1991–2020',()=>{
  const long=Array.from({length:85},()=>Array(365).fill(200))
  const data=climateSeries('temp',Array(357).fill(-400),long)
  assert.equal(Object.keys(data).length,86)
  assert.ok(data[1941]&&data[2025]&&data[2026])
  assert.equal(data[2026].reference.length,30)
  assert.equal(data[2026].reference[0].year,1991)
  assert.equal(data[2026].reference.at(-1).year,2020)
  assert.ok(Number.isFinite(summary(data[1941],-1).diff))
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
      const archive=read(key)
      const records=climateSeries(metric,now[key],archive)
      assert.equal(Object.keys(records).length,archive.length+1)
      const s=summary(records[2026],-1)
      assert.ok(Number.isFinite(s.diff))
    }
  }
})
test('pokrywa śnieżna w dniach, z 29 lutego i bez procentów',()=>{
  const data=climateSeries('snow',[100,0,100],Array.from({length:35},()=>Array(365).fill(0)))
  data[2000].rain[58]=2
  assert.equal(summary(data[2000],1).actual,2)
  assert.equal(summary(data[2026],0).diff,2)
  assert.equal(summary(data[2026],0).percent,null)
  assert.equal(summary(data[2026],0).n,3)
})
test('dane o pokrywie śnieżnej dla wszystkich miast, regionów i powiatów',async()=>{
  const {snowCells}=await import('./snow-cells.mjs')
  const {powiats}=await import('./powiats.mjs')
  const {readFileSync}=await import('node:fs')
  const read=k=>JSON.parse(readFileSync('climate/snow/'+k+'.json'))
  const now=read('now')
  const tercs=new Set(powiats.map(p=>p[0]))
  assert.equal(tercs.size,380)
  const keys=snowCells.concat(Array.from({length:16},(_,i)=>'p'+i),[...tercs])
  assert.equal(Object.keys(now).length,keys.length)
  for(const key of keys){
    assert.ok(now[key].length>=350)
    const series=climateSeries('snow',now[key],read(key))
    for(const d of Object.values(series)){
      assert.ok(d.rain.every((x,i)=>x>=0&&x<=(i===58&&d.year%4===0?2:1)&&(key.startsWith('p')||tercs.has(key)||Number.isInteger(x))))
    }
  }
})

test('mapa i karta każdego powiatu mają jednakowe statystyki dla tego samego okresu',async()=>{
  const {readFileSync}=await import('node:fs')
  const {powiats}=await import('./powiats.mjs')
  const {spread}=await import('./scale.mjs')
  const read=k=>JSON.parse(readFileSync('climate/snow/'+k+'.json'))
  const now=read('now'),tab=read('powiat-map')
  assert.equal(Object.keys(tab.data).length,380)
  for(const [id] of powiats){
    const records=climateSeries('snow',now[id],read(id))
    const row=tab.data[id]
    for(let m=-1;m<12;m++){
      const p=m+1
      const full=summary(records[1950],m)
      assert.equal(row.n[p],full.normal)
      assert.equal(row.s[p],spread(records,records[1950],full,m))
      assert.equal(row.a[0][p],Math.round(full.actual*100))
      const s=summary(records[2026],m)
      assert.deepEqual(row.current[p],s&&{n:s.n,actual:s.actual,normal:s.normal,diff:s.diff,sd:spread(records,records[2026],s,m)})
    }
  }
})
