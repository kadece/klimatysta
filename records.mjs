import {summary} from './stat.mjs'

const pad=n=>String(n).padStart(2,'0')
const decimal=n=>n.toLocaleString('pl',{minimumFractionDigits:1,maximumFractionDigits:1})
const temperature=n=>decimal(n/10)+' °C'
const fields=[
  ['Najwyższa temperatura',0,1],
  ['Najniższa temperatura',2,-1],
  ['Najcieplejsza noc',4,1],
  ['Dni upalne',6,1,'maks. ≥ 30°C'],
  ['Dni mroźne',7,1,'maks. < 0°C'],
  ['Dni bardzo mroźne',8,1,'maks. ≤ −10°C'],
  ['Najwyższa średnia',9,1],
  ['Najniższa średnia',9,-1]
]

// Columns 0–11 are calendar months. 12–19 cover Dec 1–23 through Dec 1–30.
function periodValues(row,m,decDays){
  const months=m<0?Array.from({length:12},(_,i)=>i):[m]
  const result=[],dates={}
  for(const month of months){
    const index=month===11&&decDays<31?12+decDays-23:month
    const a=row[index]
    if(a?.length!==9||!a.every(Number.isFinite))throw Error('Niepełny okres')
    for(const i of [0,2,4]){
      if(result[i]==null||(i===2?a[i]<result[i]:a[i]>result[i])){
        result[i]=a[i]
        dates[i]=pad(a[i+1])+'.'+pad(month+1)
      }
    }
    for(const i of [6,7,8])result[i]=(result[i]??0)+a[i]
  }
  return {result,dates}
}

export function recordsFor(records,past,latest,year,m){
  const days=records[2026].rain.length
  if(past?.length!==85||latest.days!==days||days<357||days>365)throw Error('Aktualizacja danych')
  const partial=days<365&&(m===11||m===-1)
  const cut=partial&&year===2026
  const last=partial&&!cut?2025:2026
  const rows=[]
  for(let y=1941;y<=last;y++){
    const data=records[y]
    const {result,dates}=periodValues(y===2026?latest.row:past[y-1941],m,cut&&y!==2026?days-334:31)
    const s=summary(cut?{...data,rain:data.rain.slice(0,days)}:data,m)
    result[9]=Math.round(s.actual*10)
    rows.push({y,result,dates})
  }
  const chosen=rows.find(r=>r.y===year)
  const warmer=rows.filter(r=>r.result[9]>chosen.result[9]).length
  const tied=rows.filter(r=>r.result[9]===chosen.result[9]).length
  const stats=[]
  for(const [label,i,sign,threshold] of fields){
    const best=Math.max(...rows.map(r=>sign*r.result[i]))*sign
    if(threshold&&best===0)continue
    const winners=rows.filter(r=>r.result[i]===best)
    const hit=chosen.result[i]===best&&winners.length<rows.length
    const value=r=>threshold?String(r.result[i]):temperature(r.result[i])
    const stamp=r=>(r.dates[i]?r.dates[i]+'.':'')+r.y
    stats.push({label,threshold,selected:value(chosen),day:chosen.dates[i],
      best:value(winners[0]),dates:winners.map(stamp),hit,tie:hit&&winners.length>1})
  }
  return {stats,warmer,tied,last,cut,days}
}

function historic(dates){
  if(dates.length<=2)return dates.join(', ')
  return '<details><summary>'+dates[0]+' i '+(dates.length-1)+' więcej</summary>'+dates.slice(1).join(', ')+'</details>'
}

export function renderRecords(panel,report,place,year,month){
  const {stats,warmer,tied,last,cut,days}=report
  const range=cut?(month?'1–'+(days-334)+' grudnia':'1 stycznia – '+(days-334)+' grudnia'):month||'Cały rok'
  const wins=stats.filter(r=>r.hit&&!r.tie)
  panel.classList.toggle('winner',wins.length>0)
  panel.innerHTML='<div class="row"><h2></h2><span class="rankYears">ERA5 · 1941–'+last+'</span></div>'+
    '<p class="rankLine">'+(wins.length?'🏆 ':'')+(warmer+1)+'. miejsce na '+(last-1940)+' pod względem średniej temperatury'+(tied>1?' (ex aequo)':'')+'</p>'+
    '<p>Porównywany okres w każdym roku · '+range+(cut?' · wynik wstępny':'')+'</p>'+
    '<table><thead><tr><th>Wskaźnik</th><th>'+year+'</th><th>Rekord w archiwum</th></tr></thead><tbody>'+
    stats.map(r=>'<tr'+(r.hit?' class="recordHit"':'')+'><th scope="row">'+r.label+(r.threshold?'<small>'+r.threshold+'</small>':'')+'</th><td>'+r.selected+(r.day?'<small>'+r.day+'</small>':'')+(r.hit?'<small>'+(r.tie?'Wyrównany rekord':'🏆 Rekord')+'</small>':'')+'</td><td>'+r.best+'<small>'+historic(r.dates)+'</small></td></tr>').join('')+
    '</tbody></table><p>Rekordy modelowe ERA5 z danych godzinowych. Najcieplejsza noc to najwyższe minimum od 21:00 do 6:00 (UTC+1, bez 6:00). Data wskazuje poranek. Przy remisie w jednym roku podajemy pierwszą datę. Temperatury porównujemy z dokładnością do 0,1°C.</p>'
  panel.querySelector('h2').textContent='Rekordy temperatury · '+place+' · '+(month?month+' ':'')+year
}

export function temperatureDays(past,latest){
  const n=latest.days
  if(past?.length!==85||!Number.isInteger(n)||n<357||n>365)throw Error('Niepełne dane')
  const rows=past.map(row=>periodValues(row,-1,n-334).result)
  rows.push(periodValues(latest.row,-1,31).result)
  return {hot:rows.map(r=>r[6]),frost:rows.map(r=>r[7]),n}
}
