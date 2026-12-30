import {summary} from './stat.mjs'
// Pełny zakres selektora lat (2026–1941). Dostępność konkretnego roku zależy
// od danych: archiwum ERA5 zaczyna się w 1941, ERA5-Land (śnieg) w 1950,
// a wojewódzkie NOAA CPC w 1979 — niedostępne lata są wyłączane w app.mjs.
export const years=Array.from({length:86},(_,i)=>2026-i)

export function series(latest,archive){
  const result={2026:latest}
  if(!archive)return result
  // Archiwum zawsze kończy się na 2025 — pierwszy rok wynika z długości pliku.
  const first=2025-archive.length+1
  archive.forEach((values,i)=>{
    if(values.length!==365)throw Error('Niepełny rok')
    const rain=values.map(v=>v==null?null:latest.regional?v:v/10)
    result[first+i]={...latest,rain}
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
