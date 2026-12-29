import {summary} from './stat.mjs'
export const years=Array.from({length:36},(_,i)=>2026-i)

export function series(latest,archive){
  const result={2026:latest}
  if(!archive)return result
  if(archive.length!==35)throw Error('Niepełne archiwum')
  archive.forEach((values,i)=>{
    if(values.length!==365)throw Error('Niepełny rok')
    const rain=values.map(v=>v==null?null:latest.regional?v:v/10)
    result[1991+i]={...latest,rain}
  })
  return result
}

// Compare exactly the shared dates. Feb 29 is included with Feb 28.
export function compare(records,first,second,m){
  const a=records[first],b=records[second]
  if(!a||!b)return null
  const length=Math.min(a.rain.length,b.rain.length)
  const common=data=>summary({...data,rain:data.rain.slice(0,length).map((v,i)=>
    a.rain[i]==null||b.rain[i]==null?null:v)},m)
  const left=common(a),right=common(b)
  if(!left||!right)return null
  return {left,right,delta:left.actual-right.actual}
}

export function ranking(records,m){
  const scores=[]
  for(const [year,data] of Object.entries(records)){
    for(let i=0;i<12;i++){
      if(m>=0&&m!==i)continue
      const value=summary(data,i)
      if(value&&value.n===value.length&&!value.gaps)
        scores.push({year:+year,month:i,amount:value.actual})
    }
  }
  return scores.sort((a,b)=>a.amount-b.amount)
}
