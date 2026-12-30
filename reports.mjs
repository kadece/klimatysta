import {annual,trend} from './analysis.mjs'
import {metrics} from './stat.mjs'
import {scaleFor} from './scale.mjs'
import {date} from './rain.mjs'

const $=id=>document.getElementById(id)
const labels={
  rain:['Suma opadów','Robi się bardziej sucho','Robi się bardziej mokro'],
  temp:['Średnia temperatura','Robi się chłodniej','Robi się cieplej'],
  sun:['Godziny słońca','Jest mniej słońca','Jest więcej słońca'],
  wind:['Średnia prędkość wiatru','Wiatr słabnie','Wiatr się nasila'],
  snow:['Dni z pokrywą ≥ 1 cm','Śnieg leży krócej','Śnieg leży dłużej']
}
const number=(v,d=1)=>v.toLocaleString('pl',{minimumFractionDigits:d,maximumFractionDigits:d})
const signed=(v,d=1)=>Math.abs(v)<1e-9?'0':(v>0?'+':'−')+(Math.abs(v)<.5*10**-d?'&lt;'+number(10**-d,d):number(Math.abs(v),d))
const period=s=>'01.01 – '+date(s.n-1).slice(5).split('-').reverse().join('.')+(s.gaps?' · pominięte dni '+s.gaps:'')
function chart(s,unit){
  const first=s.mean-s.delta/2,last=s.mean+s.delta/2
  const min=Math.min(...s.values,first,last),max=Math.max(...s.values,first,last)
  const x=i=>8+284*i/(s.values.length-1)
  const y=v=>max===min?42:74-64*(v-min)/(max-min)
  return '<div class="spark"><svg viewBox="0 0 300 86" role="img" aria-label="Wartości roczne i trend liniowy">'+
    '<path d="M8 74H292 M8 42H292 M8 10H292" stroke="#d7e4f0"/>'+
    '<polyline fill="none" stroke="#177ac3" stroke-width="2" points="'+s.values.map((v,i)=>x(i)+','+y(v)).join(' ')+'"/>'+
    s.values.map((v,i)=>'<circle cx="'+x(i)+'" cy="'+y(v)+'" r="'+(s.values.length>25?2:3.5)+'" fill="#177ac3"><title>'+(s.start+i)+' · '+number(v)+' '+unit+'</title></circle>').join('')+
    '<path d="M8 '+y(first)+' L292 '+y(last)+'" stroke="#b04609" stroke-width="2.5" stroke-dasharray="6 4"/></svg>'+
    '<div><span>'+s.start+' · '+number(s.values[0])+' '+unit+'</span><span>'+s.end+' · '+number(s.values.at(-1))+' '+unit+'</span></div></div>'
}
function result(k,s,isTrend,href){
  const unit=metrics[k][1],title=labels[k][0]
  const head='<div class="measure"><a href="'+href+'">'+title+' ↗</a><small>'+period(s)+(k==='sun'?' · szacunek':'')+'</small></div>'
  if(isTrend){
    const direction=Math.abs(s.slope)<1e-9?'Bez zmian w trendzie':labels[k][s.slope>0?2:1]
    return head+'<div class="reading"><strong>'+direction+'</strong><b>'+signed(s.slope,2)+' '+unit+' rocznie</b><small>Zmiana według trendu w całym okresie '+signed(s.delta,2)+' '+unit+'</small></div>'+chart(s,unit)
  }
  const {names,colors}=scaleFor(k)
  const pct=s.percent==null?'':' ('+signed(s.percent)+'%)'
  return head+'<div class="reading"><strong>'+names[s.grade]+'</strong><b>'+signed(s.diff)+' '+unit+pct+'</b><small>Wynik '+number(s.actual)+' '+unit+' · norma '+number(s.normal)+' '+unit+'</small></div>'+
    '<div class="miniScale" aria-hidden="true">'+colors.map((c,i)=>'<i style="background:'+c+'" class="'+(s.grade===i?'marked':'')+'"></i>').join('')+'</div>'
}

export function renderReport({place,year,start,isTrend,sets,county,retry}){
  const panel=$('overview')
  panel.replaceChildren()
  const top=document.createElement('header')
  const h=document.createElement('h2')
  h.textContent=place+' · '+(isTrend?start+'–2026':year)
  const p=document.createElement('p')
  p.textContent=isTrend?'Porównujemy ten sam zakres dni w każdym roku. Niebieska linia pokazuje wyniki, przerywana pokazuje trend.':'Porównanie z normą z lat 1991–2020 dla tych samych dni.'
  top.append(h,p)
  if(isTrend&&start>2017){
    const note=document.createElement('p')
    note.className='caution'
    note.textContent='Krótki okres. Jeden nietypowy rok może zmienić kierunek trendu. To opis wybranych lat, a nie prognoza.'
    top.append(note)
  }
  if(county){
    const note=document.createElement('p')
    note.textContent='Dla powiatów dostępna jest tylko pokrywa śnieżna. Wybierz miasto lub województwo, aby zobaczyć pięć parametrów.'
    top.append(note)
  }
  panel.append(top)
  let failed=false
  for(const k of Object.keys(labels)){
    if(county&&k!=='snow')continue
    const row=document.createElement('div')
    row.className='reportRow'
    row.dataset.key=k
    const records=sets[k]
    const first=records&&Math.min(...Object.keys(records).map(Number))
    const s=records&&(isTrend?trend(records,start):annual(records,year))
    if(s){
      const params=new URLSearchParams({parametr:k,miasto:place,rok:isTrend?2026:year})
      if(county)params.set('mapa','powiaty')
      row.innerHTML=result(k,s,isTrend,'?'+params.toString())
    }else{
      const noCoverage=records&&first>(isTrend?start:year)
      row.innerHTML='<strong>'+labels[k][0]+'</strong><p>'+(noCoverage?'Dane od '+first+' r.':records?'Brak wspólnych dni.':'Nie udało się pobrać danych.')+'</p>'
      if(!records)failed=true
    }
    panel.append(row)
  }
  if(failed){
    const button=document.createElement('button')
    button.textContent='Ponów pobieranie'
    button.onclick=retry
    panel.append(button)
  }
  const foot=document.createElement('p')
  foot.textContent=isTrend?'Zmiana roczna to nachylenie prostej dopasowanej metodą najmniejszych kwadratów. Zmiana w całym okresie to wynik roczny pomnożony przez liczbę lat między początkiem a końcem zakresu. Przy brakach pomijamy te same daty we wszystkich latach.':'Zakres dni przy każdym wyniku uwzględnia dostępność danych. Suma godzin słońca jest szacunkowa. Pokrywę śnieżną sprawdzamy o 7 rano.'
  panel.append(foot)
  panel.hidden=false
}
