import {readFileSync,writeFileSync} from 'node:fs'
import {powiats} from './powiats.mjs'
import {climateSeries,summary} from './stat.mjs'
import {spread} from './scale.mjs'

const read=key=>JSON.parse(readFileSync('climate/snow/'+key+'.json'))
const now=read('now')
const table={start:1950,years:76,data:{}}
for(const [id] of powiats){
  const archive=read(id)
  const records=climateSeries('snow',now[id],archive)
  if(!records||archive.length!==table.years)throw Error('Niepełny szereg '+id)
  const a=archive.map(()=>[]),n=[],s=[],current=[]
  for(let m=-1;m<12;m++){
    const ref=summary(records[1991],m)
    // Keep historical totals in hundredths, with unrounded reference statistics.
    for(const [i,row] of archive.entries()){
      a[i].push(row.slice(ref.start,ref.start+ref.length).reduce((x,y)=>x+y,0))
    }
    n.push(ref.normal)
    s.push(spread(records,records[1991],ref,m))
    const result=summary(records[2026],m)
    current.push(result&&{
      n:result.n,actual:result.actual,normal:result.normal,diff:result.diff,
      sd:spread(records,records[2026],result,m)
    })
  }
  table.data[id]={a,n,s,current}
}
writeFileSync('climate/snow/powiat-map.json',JSON.stringify(table)+'\n')
