import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {towns} from './towns.mjs'
import {cells,cell} from './cells.mjs'
import {cityReader} from './grid-data.mjs'
import {summary} from './rain.mjs'

test('każde miasto ma dane z pełnej siatki ERA5',async()=>{
  let requests=0
  const get=cityReader(path=>{
    requests++
    return JSON.parse(readFileSync(path))
  })
  const results=new Set(),lengths=new Set()
  for(const name of Object.keys(towns)){
    const row=await get(name)
    assert.ok(row,name)
    assert.equal(row.norm.length,365)
    assert.ok(row.rain.length>=357 && row.rain.length<=365)
    assert.ok(row.norm.concat(row.rain).every(x=>Number.isFinite(x)&&x>=0))
    lengths.add(row.rain.length)
    results.add(row)
    for(let m=-1;m<12;m++){
      const s=summary(row,m)
      assert.ok(s.normal>0 && Number.isFinite(s.percent),name)
    }
  }
  assert.equal(lengths.size,1)
  assert.equal(results.size,cells().length)
  assert.equal(requests,new Set(Object.values(towns).map(t=>Math.round(t[0]*4))).size)
  assert.notDeepEqual(cell('Olsztyn (warmińsko-mazurskie)'),cell('Olsztyn (śląskie)'))
  console.log(Object.keys(towns).length,'miast,',results.size,'punktów,',requests,'plików')
})
