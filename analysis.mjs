import {summary} from './stat.mjs'
import {spread,level} from './scale.mjs'

export function annual(records,y){
  const data=records[y]
  if(!data)return null
  const s=summary(data,-1)
  if(!s||s.gaps===s.n)return null
  return {...s,grade:level(s.diff,spread(records,data,s,-1))}
}

export function trend(records,start,end=2026){
  if(start>=end)return null
  const rows=Array.from({length:end-start+1},(_,i)=>records[start+i])
  if(rows.some(r=>!r))return null
  const n=Math.min(...rows.map(r=>r.rain.length))
  const valid=Array.from({length:n},(_,i)=>rows.every(r=>Number.isFinite(r.rain[i])))
  const gaps=valid.filter(v=>!v).length
  if(n===gaps)return null
  const values=rows.map(r=>summary({...r,rain:valid.map((ok,i)=>ok?r.rain[i]:null)},-1).actual)
  return linearTrend(values,start,n,gaps)
}

export function linearTrend(values,start,n,gaps=0){
  if(values.length<2||!values.every(Number.isFinite))return null
  const end=start+values.length-1
  const mean=values.reduce((a,b)=>a+b,0)/values.length
  const middle=(end-start)/2
  let xy=0,xx=0
  values.forEach((v,i)=>{xy+=(i-middle)*(v-mean);xx+=(i-middle)**2})
  const slope=xy/xx
  return {values,n,gaps,mean,slope,delta:slope*(end-start),start,end}
}
