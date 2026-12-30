import {summary as precipitation,days} from './rain.mjs'

export const metrics={
  rain:['Opady','mm','Bardziej sucho','Wilgotniej','Najsuchsze','Najbardziej deszczowe','Suma opadów narastająco'],
  sun:['Usłonecznienie','h','Mniej słońca','Więcej słońca','Najmniej słoneczne','Najbardziej słoneczne','Godziny słońca narastająco'],
  wind:['Wiatr','km/h','Mniej wietrznie','Bardziej wietrznie','Najmniej wietrzne','Najbardziej wietrzne','Średnia prędkość wiatru od początku okresu'],
  temp:['Temperatura','°C','Chłodniej','Cieplej','Najchłodniejsze','Najcieplejsze','Średnia temperatura od początku okresu'],
  snow:['Pokrywa śnieżna','dni','Mniej dni z pokrywą śnieżną','Więcej dni z pokrywą śnieżną','Najkrócej zaśnieżone','Najdłużej zaśnieżone','Dni z pokrywą śnieżną narastająco'],
}
export function climateSeries(metric,now,archive){
  if(!now||!archive||!archive.length)return null
  // Archiwum zawsze kończy się na 2025 — pierwszy rok wynika z długości pliku
  // (1941 dla ERA5, 1950 dla ERA5-Land). Odniesienie to zawsze lata 1991–2020.
  const first=2025-archive.length+1
  const records={},baseline=new Map()
  for(const [i,values] of [...archive,now].entries()){
    if(!Array.isArray(values)||!values.length||(i<archive.length&&values.length!==365)||!values.every(Number.isFinite))return null
    const year=i<archive.length?first+i:2026
    records[year]={metric,year,rain:values.map(x=>x/100),baseline}
  }
  const reference=Object.values(records).filter(r=>r.year>=1991&&r.year<=2020)
  if(reference.length!==30)return null
  for(const data of Object.values(records))data.reference=reference
  return records
}

const cumulative=metric=>metric==='sun'||metric==='snow'
function running(data,start,n){
  let sum=0,count=0
  const values=[0]
  for(let i=start;i<start+n;i++){
    const weight=!cumulative(data.metric)&&data.year%4===0&&i===58?2:1
    sum+=data.rain[i]*weight
    count+=weight
    values.push(cumulative(data.metric)?sum:sum/count)
  }
  return values
}

export function summary(data,m){
  if(!data.metric)return precipitation(data,m)
  const start=m<0?0:(Date.UTC(2026,m,1)-Date.UTC(2026,0,1))/86400000
  const length=m<0?365:days(m)
  const n=Math.min(length,data.rain.length-start)
  if(n<=0)return null
  const key=start+'-'+n
  if(!data.baseline.has(key)){
    const ref=Array(n+1).fill(0)
    for(const year of data.reference)running(year,start,n).forEach((v,i)=>ref[i]+=v/30)
    data.baseline.set(key,ref)
  }
  const base=data.baseline.get(key)
  const values=running(data,start,n)
  const actual=values[n],normal=base[n],diff=Math.round((actual-normal)*1e8)/1e8
  const curve=values.map((v,i)=>[v,base[i]])
  if(!cumulative(data.metric))curve[0]=curve[1]
  return {start,n,length,curve,actual,normal,diff,gaps:0,percent:data.metric==='temp'||data.metric==='snow'||!normal?null:100*diff/normal}
}
