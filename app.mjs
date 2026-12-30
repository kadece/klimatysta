import {recordsFor,renderRecords,temperatureDays} from './records.mjs?v=2'
import {renderReport} from './reports.mjs?v=3'
import {scaleFor,spread,level} from './scale.mjs'
import {snowCell} from './snow-cells.mjs'
import {cell} from './cells.mjs'
import {series,years,ranking,compare} from './years.mjs?v=6'
import {summary,metrics,climateSeries} from './stat.mjs'
import {date,today} from './rain.mjs'
import {towns,provinces} from './towns.mjs'
import {shapes} from './shapes.mjs'
import {cityReader} from './grid-data.mjs'
import {powiats} from './powiats.mjs'
import {powiatShapes} from './powiat-shapes.mjs'
const $ = id=>document.getElementById(id)
const months='Styczeń Luty Marzec Kwiecień Maj Czerwiec Lipiec Sierpień Wrzesień Październik Listopad Grudzień'.split(' ')
const short=i=>months[i].slice(0,3)
const names=Object.keys(towns).sort((a,b)=>a.localeCompare(b,'pl'))
const fmt=n=>n.toLocaleString('pl',{minimumFractionDigits:1,maximumFractionDigits:1})
const signed=n=>n===0?'0':(n>0?'+':'−')+(Math.abs(n)<.05?'<0,1':fmt(Math.abs(n)))
const day=i=>date(i).slice(5).split('-').reverse().join('.')
const citySelect=$('city'), period=$('period'), matches=$('matches')
const q=new URLSearchParams(location.search)
const view=q.get('parametr')
const isTrend=view==='trend',overview=isTrend||view==='summary'
const metric=Object.hasOwn(metrics,q.get('parametr'))?q.get('parametr'):'rain'
const [title,u,,,minTitle,maxTitle,chartTitle]=metrics[metric]
const isRain=metric==='rain',temp=metric==='temp',mean=temp||metric==='wind'
const snow=metric==='snow',source=snow?'ERA5-Land':'ERA5'
let mapLevel=snow&&q.get('mapa')!=='woj'?'powiaty':'woj'
const {names:grades,colors}=scaleFor(metric)
function grade(data,s,m,set=records){
  return level(s.diff,spread(set,data,s,m))
}
function tint(button,index){
  button.style.setProperty('--tone',colors[index]??'#cbd6df')
  if(index!=null)button.title+=' · '+grades[index]
}
function bands(active){
  const short=temp?grades:['Dużo mniej','Mniej','Wokół normy','Więcej','Dużo więcej']
  return grades.map((name,i)=>'<span '+(active===i?'aria-current="true" ':'')+'title="'+name+'"><i style="background:'+colors[i]+'"></i>'+(active===undefined?name:short[i])+'</span>').join('')
}
const change=s=>s.percent==null?signed(s.diff)+' '+u:signed(s.percent)+'%'
document.body.dataset.metric=metric
document.title='Klimatysta · '+title+' w Polsce'
$('title').textContent=title
$('chartTitle').textContent=chartTitle
$('chart').setAttribute('aria-label',chartTitle+' ('+u+')')
$('minTitle').textContent=minTitle+' miesiące'
$('maxTitle').textContent=maxTitle+' miesiące'
$('barNote').textContent='Wartości w '+u+' · kreska oznacza normę · * niepełny miesiąc'
$('mapTitle').textContent=title+' w województwach'
$('mapInfo').hidden=!isRain
$('measure').textContent='Wynik ('+u+')'
$('ref').textContent='Norma ('+u+')'
$('mode').options[1].textContent=title+' ('+u+')'
$('mode').options[2].textContent='Różnica ('+u+')'
if(temp||snow){
  $('mode').value='diff'
  $('mode').options[0].disabled=true
  $('mode').options[0].hidden=true
}
const mapLevelSel=$('maplevel')
if(snow){
  mapLevelSel.hidden=false
  mapLevelSel.value=mapLevel
  mapLevelSel.onchange=()=>{mapLevel=mapLevelSel.value;renderComparison();drawMap()}
}
const tabs=Object.entries({...metrics,summary:["Podsumowanie"],trend:["Trend"]}).map(([key,[name]])=>{
  const a=document.createElement('a')
  a.textContent=name
  a.dataset.key=key
  if(key===(overview?view:metric))a.setAttribute('aria-current','page')
  return a
})
$('metrics').replaceChildren(...tabs)
function tabURLs(){
  for(const a of tabs){
    const url=new URL(location.href)
    url.searchParams.set('parametr',a.dataset.key)
    if(a.dataset.key!=='snow')url.searchParams.delete('mapa')
    if(url.searchParams.get('miasto')?.startsWith('pow. ')&&!['snow','summary','trend'].includes(a.dataset.key)){
      const parent=powiats.find(p=>p[1]===url.searchParams.get('miasto'))
      if(parent)url.searchParams.set('miasto','woj. '+parent[2])
    }
    a.href=url
  }
}
tabURLs()

const olsztyn='Olsztyn (warmińsko-mazurskie)'
const regions=provinces.map(n=>'woj. '+n)
const powiatIndex=new Map(powiats.map((p,i)=>[p[1],i]))
const regionOf=n=>towns[n]?provinces[towns[n][2]]:powiatIndex.has(n)?'powiat · '+powiats[powiatIndex.get(n)][2]:'średnia obszarowa'
const MLEN=[31,28,31,30,31,30,31,31,30,31,30,31]
const MSTART=[0];for(let i=0;i<11;i++)MSTART.push(MSTART[i]+MLEN[i])
const options=[...regions,...names,...(snow||overview?powiats.map(p=>p[1]):[])]
const initial=q.get('miasto')==='Olsztyn'?olsztyn:q.get('miasto')
let locationName=options.includes(initial)?initial:'Warszawa'
citySelect.value=locationName
const clean=s=>s.toLowerCase().replaceAll('ł','l').normalize('NFD').replace(/\p{M}/gu,'').trim()
function choose(name,scroll=false){
  locationName=name
  citySelect.value=name
  matches.hidden=true
  citySelect.blur()
  load()
  if(scroll)document.querySelector('.intro').scrollIntoView({block:'start'})
}
function suggest(value){
  const needle=clean(value)
  const filtered=needle?options.filter(n=>clean(n.replace(/^woj\. /,'')).startsWith(needle)||clean(n).startsWith(needle)):['Warszawa','Kraków','Wrocław','Gdańsk',...regions,...names.filter(n=>!['Warszawa','Kraków','Wrocław','Gdańsk'].includes(n))]
  if(needle)filtered.sort((a,b)=>Number(clean(b)===needle)-Number(clean(a)===needle))
  matches.replaceChildren(...filtered.map(n=>{
    const button=document.createElement('button')
    button.textContent=n
    const hint=document.createElement('small')
    hint.textContent=towns[n]?provinces[towns[n][2]]:powiatIndex.has(n)?'Powiat · '+powiats[powiatIndex.get(n)][2]:'Średnia wojewódzka'
    button.append(hint)
    button.onmousedown=e=>e.preventDefault()
    button.onclick=()=>choose(n)
    return button
  }))
  if(!filtered.length)matches.textContent='Brak wyników'
  matches.hidden=false
  matches.scrollTop=0
}
citySelect.onfocus=()=>{citySelect.select();suggest('')}
citySelect.oninput=()=>suggest(citySelect.value)
function closeSearch(){
  matches.hidden=true
  citySelect.value=locationName
}
document.querySelector('.search').onfocusout=e=>{
  if(!e.currentTarget.contains(e.relatedTarget))closeSearch()
}
document.querySelector('.search').onkeydown=e=>{
  if(e.key==='Escape'){citySelect.focus();closeSearch()}
  if(e.key==='Enter'&&e.target===citySelect&&!matches.hidden)matches.firstElementChild?.click()
  if(['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault()
    if(matches.hidden)suggest('')
    if(e.target===citySelect)matches.firstElementChild?.focus()
    else if(e.key==='ArrowDown')e.target.nextElementSibling?.focus()
    else (e.target.previousElementSibling||citySelect).focus()
  }
}
period.add(new Option('Od stycznia',-1))
months.forEach((name,i)=>period.add(new Option(name,i)))
let selected=Number(q.get('miesiac'))-1
if(!Number.isInteger(selected)||selected<0||selected>11)selected=-1
period.value=selected
let current,seq=0,regionalData={}
const embeddedGrid = {}
const embeddedRegions = {}
async function readFile(file,fallback){
  const urls=['https://raw.githubusercontent.com/kadece/klimatysta/main/'+file,'./'+file]
  if(file==='regions.json'||file.startsWith('archive/')||(file.startsWith('climate/')&&!file.endsWith('/now.json')&&!file.endsWith('/powiat-map.json')))urls.reverse()
  for(const url of urls){
    if(url.startsWith('.')&&location.protocol==='file:')continue
    try{
      const response=await fetch(url,{signal:AbortSignal.timeout(6000)})
      if(response.ok)return await response.json()
    }catch{}
  }
  return fallback
}
let readCity=cityReader(readFile,embeddedGrid)
async function loadRegions(){
  const data=await readFile('regions.json',embeddedRegions)
  if(!provinces.every(n=>data[n]?.rain?.length&&data[n]?.norm?.length===365)){
    $('mapdate').textContent='Nie udało się pobrać danych regionalnych.'
    $('retryMap').hidden=false
    return
  }
  $('retryMap').hidden=true
  regionalData=data
  for(const n of provinces)regionalData[n].regional=true
  if(!overview)drawMap()
}
const yearField=$('year')
for(const y of years){
  yearField.add(new Option(y,y))
}
let year=years.includes(+q.get('rok'))?+q.get('rok'):2026
yearField.value=year
let records={},mapToken=0,available=[]
const archives=new Map()
async function archive(key){
  if(!archives.has(key))archives.set(key,readFile('archive/'+key+'.json',null))
  const result=await archives.get(key)
  if(!result)archives.delete(key)
  return result
}
function selectYear(y,m=selected,scroll=false){
  const next=records[y]
  if(!next)return
  year=y
  yearField.value=y
  current=next
  months.forEach((_,i)=>period.options[i+1].disabled=!summary(current,i))
  show(summary(current,m)?m:-1)
  if(scroll)document.querySelector('.intro').scrollIntoView()
}
yearField.onchange=()=>selectYear(+yearField.value)
const other=$('other')
for(const y of years)other.add(new Option(y,y))
if(years.includes(+q.get('porownaj')))other.value=q.get('porownaj')
other.onchange=renderComparison

function renderComparison(){
  if(+other.value===year||yearField.disabled)other.value=''
  for(const opt of other.options){const y=+opt.value;opt.disabled=y===year||(y!==0&&!available.includes(y))}
  other.disabled=yearField.disabled
  const panel=$('versus')
  panel.hidden=!other.value
  panel.replaceChildren()
  $('compareScope').textContent=locationName+' · '+(selected<0?'Od stycznia':months[selected])+' '+year
  if(location.protocol.startsWith('http')){
    const url=new URL(location.href)
    url.search=new URLSearchParams({miasto:locationName,miesiac:selected+1,rok:year,parametr:metric})
    if(other.value)url.searchParams.set('porownaj',other.value)
    if(snow)url.searchParams.set('mapa',mapLevel)
    history.replaceState(null,'',url)
    tabURLs()
  }
  if(!other.value)return
  const pair=compare(records,year,+other.value,selected)
  if(!pair){panel.textContent='Brak wspólnych danych.';return}
  const {left:a,right:b,delta}=pair
  const floor=Math.min(0,a.actual,b.actual)
  const peak=Math.max(0,a.actual,b.actual)-floor||1
  $('compareScope').textContent=locationName+' · '+day(a.start)+' – '+day(a.start+a.n-1)+' w obu latach'+(a.gaps?' · pominięte dni: '+a.gaps:'')
  for(const [y,s] of [[year,a],[+other.value,b]]){
    const row=document.createElement('div')
    row.className='pairRow'
    row.innerHTML='<b>'+y+'</b><span style="--zero:'+-floor/peak*100+'%"><i style="'+barStyle(s.actual,floor,peak,true)+'"></i></span><strong>'+fmt(s.actual)+' '+u+'</strong>'
    panel.append(row)
  }
  const note=document.createElement('p')
  note.textContent='Różnica względem '+other.value+' r. wynosi '+signed(delta)+' '+u+(!temp&&!snow&&b.actual?' ('+signed(100*delta/b.actual)+'%)':'')
  panel.append(note)
}

function barStyle(value,floor,span,horizontal=false){
  const offset=(Math.min(0,value)-floor)/span*100
  const length=Math.abs(value)/span*100
  return (horizontal?'left':'bottom')+':'+offset+'%;'+(horizontal?'width':'height')+':'+length+'%'
}

function historyPanel(m){
  $('historyTitle').textContent=(m<0?(mean?'Średnie roczne':'Sumy roczne'):months[m])+' · '+locationName+' · '+Math.min(...available)+'–2026'
  const bars=Object.entries(records).map(([y,d])=>[+y,summary(d,m)]).filter(([,s])=>s)
  const floor=Math.min(0,...bars.map(([,s])=>s.actual))
  const max=Math.max(0,...bars.map(([,s])=>s.actual))-floor||1
  $('historyNote').textContent='Kliknij słupek, aby wybrać rok. Paski ukośne oznaczają niepełny okres.'
  $('trend').replaceChildren(...bars.map(([y,s])=>{
    const b=document.createElement('button')
    b.className=(s.diff<0?'low ':'')+(s.gaps||s.n<s.length?'part':'')
    b.setAttribute('aria-pressed',y===year)
    b.title=y+' · '+fmt(s.actual)+' '+u+' · '+change(s)+(s.n<s.length?' · do '+day(s.start+s.n-1):'')+(s.gaps?' · pominięte dni: '+s.gaps:'')
    tint(b,grade(records[y],s,m))
    b.setAttribute('aria-label',b.title)
    b.innerHTML='<b class="column" style="--zero:'+-floor/max*100+'%"><i style="'+barStyle(s.actual,floor,max)+'"></i></b><span>'+y+'</span>'
    b.onfocus=b.onmouseenter=()=>$('hint').textContent=b.title
    if(y===year)$('hint').textContent=b.title
    b.onclick=()=>selectYear(y,m,true)
    return b
  }))
  const scores=ranking(records,m)
  if(snow&&m<0){
    $('minTitle').textContent='Najmniej dni z pokrywą zimą'
    $('maxTitle').textContent='Najwięcej dni z pokrywą zimą'
    for(let i=scores.length-1;i>=0;i--)if(![11,0,1].includes(scores[i].month))scores.splice(i,1)
  }else if(snow){
    $('minTitle').textContent='Najmniej dni z pokrywą'
    $('maxTitle').textContent='Najwięcej dni z pokrywą'
  }
  for(const id of ['dryest','wettest']){
    if(snow&&scores[0]?.amount===scores.at(-1)?.amount){$(id).textContent='Taki sam wynik we wszystkich pełnych okresach.';continue}
    if(id==='wettest')scores.reverse()
    $(id).replaceChildren(...scores.slice(0,5).map(({year:y,month,amount},i)=>{
      const b=document.createElement('button')
      b.innerHTML='<span>'+(i+1)+'. '+months[month]+' '+y+'</span><b>'+fmt(amount)+' '+u+'</b>'
      b.onclick=()=>selectYear(y,month,true)
      return b
    }))
  }
}

const climateCache=new Map()
async function climate(key,kind=metric){
  const cacheKey=kind+key
  if(!climateCache.has(cacheKey)){
    const request=Promise.all([archiveClimate('now',kind),archiveClimate(key,kind)]).then(([latest,past])=>climateSeries(kind,latest?.[key],past))
    climateCache.set(cacheKey,request)
  }
  const result=await climateCache.get(cacheKey)
  if(!result)climateCache.delete(cacheKey)
  return result
}
async function archiveClimate(key,kind=metric){
  const path='climate/'+kind+'/'+key+'.json'
  if(!archives.has(path))archives.set(path,readFile(path,null))
  const result=await archives.get(path)
  if(!result)archives.delete(path)
  return result
}

let regionPromise=isRain&&!overview?loadRegions():null
async function load(){
  const id=++seq
  if(overview)return loadOverview(id)
  const idx=regions.indexOf(locationName)
  const pidx=snow?powiatIndex.get(locationName):undefined
  $('report').hidden=true
  period.disabled=yearField.disabled=true
  $('status').textContent='Pobieram dane · '+locationName+'…'
  let data,values,climateData
  if(!isRain){
    climateData=await climate(idx>=0?'p'+idx:pidx!=null?powiats[pidx][0]:snow?snowCell(locationName):cell(locationName).join('_'))
    data=climateData?.[2026]
    values=climateData
  }else if(idx>=0){
    await regionPromise
    data=regionalData[provinces[idx]]
    values=await archive('province-'+idx)
  }else{
    const [lat,lon]=cell(locationName)
    const [latest,saved]=await Promise.all([readCity(locationName),archive(lat)])
    data=latest
    values=saved?.[lon]
  }
  if(id!==seq)return
  $('status').textContent=''
  if(!data){
    $('status').textContent='Nie udało się pobrać danych. '
    const retry=document.createElement('button')
    retry.textContent='Spróbuj ponownie'
    retry.onclick=()=>{
      if(isRain&&idx>=0)regionPromise=loadRegions()
      load()
    }
    $('status').append(retry)
    return
  }
  records=climateData||series(data,values)
  available=Object.keys(records).map(Number)
  for(const sel of [yearField,other])for(const opt of sel.options){const y=+opt.value;if(y)opt.disabled=!available.includes(y)}
  if(!records[year])year=available.reduce((a,b)=>Math.abs(b-year)<Math.abs(a-year)?b:a)
  if(+other.value&&!records[+other.value])other.value=''
  if(!values){
    $('status').textContent='Nie udało się pobrać archiwum. Dostępny jest tylko rok 2026. '
    const retry=document.createElement('button')
    retry.textContent='Spróbuj ponownie'
    retry.onclick=load
    $('status').append(retry)
  }
  period.disabled=false
  yearField.disabled=!values
  $('report').hidden=false
  selectYear(values?year:2026)

}
function yearsText(data,s){
  if(!data.years)return ''
  const counts=data.years.slice(s.start,s.start+s.n)
  const min=Math.min(...counts),max=Math.max(...counts)
  return ' · norma dobowa z '+min+(min===max?'':'–'+max)+' lat'
}
let recordRequest=0
async function showRecords(m){
  const panel=$('tempRecords'),request=++recordRequest
  const idx=regions.indexOf(locationName)
  const key=idx>=0?'p'+idx:cell(locationName).join('_')
  panel.hidden=false
  panel.classList.remove('winner')
  panel.textContent='Pobieram rekordy temperatury…'
  try{
    const [past,now]=await Promise.all([archiveClimate('records/'+key),archiveClimate('records/now')])
    if(request!==recordRequest)return
    const report=recordsFor(records,past,{days:now.days,row:now.data[key]},year,m)
    renderRecords(panel,report,locationName,year,months[m])
  }catch{
    if(request!==recordRequest)return
    for(const k of [key,'now'])archives.delete('climate/temp/records/'+k+'.json')
    panel.textContent='Nie udało się wczytać rekordów. '
    const retry=document.createElement('button')
    retry.textContent='Spróbuj ponownie'
    retry.onclick=()=>showRecords(selected)
    panel.append(retry)
  }
}
function show(m){
  $('headline').textContent=$('monthly').textContent=year
  period.options[0].textContent=year===2026?'Od stycznia':'Cały rok'
  selected=m
  period.value=m
  renderComparison()
  const s=summary(current,m),dry=s.diff<0
  $('place').textContent=locationName+' · '+(m<0?year:months[m]+' '+year)
  $('range').textContent=day(s.start)+' – '+day(s.start+s.n-1)+'.'+year+(s.gaps?' · pominięte dni: '+s.gaps:'')+(s.n<s.length?' • część okresu':'')
  $('card').classList.toggle('dry',dry)
  $('sun').style.display=dry?'':'none'
  $('cloud').style.display=dry?'none':''
  $('delta').textContent=change(s)
  const index=grade(current,s,m)
  $('card').classList.toggle('neutral',index===2||index==null)
  $('result').textContent=grades[index]??'Brak danych do oceny'
  $('gauge').hidden=index==null
  $('gauge').innerHTML=bands(index)
  $('gauge').setAttribute('role','img')
  $('gauge').setAttribute('aria-label','Stopień '+(index+1)+' z 5. '+grades[index])

  $('amount').textContent=temp?'Średnia '+fmt(s.actual)+' °C · norma '+fmt(s.normal)+' °C':s.diff?(Math.abs(s.diff)<.05?'Poniżej 0,1':fmt(Math.abs(s.diff)))+' '+u+' '+(dry?'poniżej':'powyżej')+' normy':'Wynik równy średniej'
  if(snow){
    $('amount').textContent='Pokrywa ≥ 1 cm o 7:00 · '+fmt(s.actual)+' dni · norma '+fmt(s.normal)+' dni'

  }
  $('observed').textContent=year+' · '+fmt(s.actual)+' '+u
  $('baseline').textContent='Norma '+fmt(s.normal)+' '+u
  $('stamp').textContent='Dane do '+day(current.rain.length-1)+'.'+year+' włącznie · '+(current.regional?'NOAA CPC · średnia obszarowa'+yearsText(current,s):source+' · '+regionOf(locationName)+(metric==='sun'?' · szacunek godzin ze słońcem':'')+(year===2026?' · ok. 5 dni opóźnienia':''))
  const all=months.map((_,i)=>summary(current,i))
  const extent=all.flatMap(a=>a?[a.actual,a.normal]:[])
  const floor=Math.min(0,...extent),max=Math.max(0,...extent)-floor||1
  $('months').replaceChildren(...all.map((a,i)=>{
    const b=document.createElement('button')
    b.disabled=!a
    b.setAttribute('aria-pressed',i===m)
    b.title=months[i]+(a?' · '+fmt(a.actual)+' '+u+' / norma '+fmt(a.normal)+' '+u+(a.n<a.length?' (do '+day(a.start+a.n-1)+')':''):' · brak danych')
    if(a)tint(b,grade(current,a,i))
    b.setAttribute('aria-label',b.title)
    b.innerHTML=short(i)+(a&&(a.n<a.length||a.gaps)?'*':'')+'<span class="bar" style="--zero:'+-floor/max*100+'%">'+(a?
      '<i class="'+(a.diff<0?'low':'')+'" style="'+barStyle(a.actual,floor,max)+'"></i><em style="bottom:'+(a.normal-floor)/max*100+'%"></em>':'')+'</span><small>'+(a?fmt(a.actual):'—')+'</small>'
    b.onclick=()=>{show(i);$('months').children[i].focus({preventScroll:true})}
    return b
  }))
  if(temp)showRecords(m)
  historyPanel(m)
  plot(s)
  drawMap()
}
function plot(s){
  const svg=$('chart'),w=svg.clientWidth-60
  const floor=Math.min(0,Math.floor(Math.min(...s.curve.flat())))
  const peak=Math.max(1,Math.max(...s.curve.flat(),0)-floor)
  const unit=Math.pow(10,Math.floor(Math.log10(peak/4)))
  const top=Math.ceil(peak/(4*unit))*unit*4
  const x=i=>48+w*i/s.n,y=v=>174-156*(v-floor)/top
  let html='<defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#168dea" stop-opacity=".24"/><stop offset="1" stop-color="#168dea" stop-opacity=".02"/></linearGradient></defs>'
  const label=(x,y,t,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="11" fill="#52697b">'+t+'</text>'
  for(let i=0;i<=4;i++){
    const v=floor+i*top/4
    html+=label(39,y(v)+4,Number(v.toFixed(2)).toLocaleString('pl'),'end')+'<path d="M48 '+y(v)+'h'+w+'" stroke="#dce6ee"/>'
  }
  if(floor<0)html+='<path d="M48 '+y(0)+'h'+w+'" stroke="#52697b" stroke-dasharray="3 3"/>'
  const count=Math.min(s.n,Math.max(2,Math.floor(w/64)))
  for(let i=0;i<count;i++){
    const j=Math.round(1+i*(s.n-1)/(count-1))
    html+=label(x(j),197,day(s.start+j-1),i===count-1?'end':'middle')
  }
  const path=k=>'M'+s.curve.map((pair,i)=>x(i)+','+y(pair[k])).join(' L')
  html+='<path d="'+path(0)+' V'+y(0)+' H48Z" fill="url(#fade)"/><path d="'+path(1)+'" stroke="#71859a" stroke-dasharray="5 5" stroke-width="2" fill="none"/><path d="'+path(0)+'" stroke="#097bd5" stroke-width="3" stroke-linejoin="round" fill="none"/><circle cx="'+x(s.n)+'" cy="'+y(s.actual)+'" r="4" fill="#097bd5"/>'
  svg.innerHTML=html
}
function emptyMap(message,retry=false){
  $('mapdate').textContent=message
  $('retryMap').hidden=!retry
  $('map').innerHTML=shapes.map(([, ,path])=>'<path d="'+path+'" fill="#dbe5ed"/>').join('')
  $('rows').replaceChildren()
  $('scale').replaceChildren()
}

async function powiatTable(){
  const path='climate/snow/powiat-map.json'
  if(!archives.has(path))archives.set(path,readFile(path,null))
  const result=await archives.get(path)
  if(!result)archives.delete(path)
  return result
}
async function drawPowiatMap(token){
  $('mapTitle').textContent=title+' w powiatach'
  $('maptop').textContent='Powiat'
  $('map').setAttribute('aria-label','Mapa powiatów')
  $('retryMap').hidden=true
  $('mapdate').textContent='Pobieram mapę…'
  $('map').innerHTML=powiatShapes.map(([, ,path])=>'<path d="'+path+'" fill="#dbe5ed"/>').join('')
  $('rows').replaceChildren()
  $('scale').replaceChildren()
  const tab=await powiatTable()
  if(token!==mapToken)return
  if(!tab?.data){
    $('mapdate').textContent='Brak danych mapy powiatowej. Odśwież stronę, aby spróbować ponownie.'
    $('retryMap').hidden=false
    return
  }
  const p=selected<0?0:selected+1
  const start=selected<0?0:MSTART[selected],length=selected<0?365:MLEN[selected]
  const mode=$('mode').value
  const rows=powiats.map(([terc,label,woj],i)=>{
    const d=tab.data[terc]
    if(!d)return null
    if(year===2026){
      const result=d.current[p]
      return result&&{i,label,woj,start,length,...result}
    }
    const yi=year-tab.start
    if(yi<0||yi>=tab.years)return null
    const actual=d.a[yi][p]/100,normal=d.n[p]
    const diff=Math.round((actual-normal)*1e8)/1e8
    return {i,label,woj,actual,normal,diff,sd:d.s[p],n:length,start,length}
  })
  if(rows.some(r=>!r)){
    $('mapdate').textContent=year<tab.start?'Pokrywa śnieżna dla powiatów jest dostępna od '+tab.start+' r. Wybierz późniejszy rok, żeby zobaczyć mapę.':'Brak danych za ten okres'
    $('map').replaceChildren()
    $('rows').replaceChildren()
    $('scale').replaceChildren()
    return
  }
  const s=rows[0]
  $('mapdate').textContent=day(s.start)+' – '+day(s.start+s.n-1)+'.'+year+(s.n<s.length?' · niepełny okres':'')+' · '+source+' · średnia ważona powierzchnią'
  const vals=rows.map(r=>mode==='actual'?r.actual:r.diff)
  const low=Math.min(...vals),high=Math.max(...vals)
  const total=mode==='actual'
  const levels=rows.map(r=>level(r.diff,r.sd))
  $('scale').classList.toggle('bands',!total)
  $('scale').innerHTML=total?fmt(low)+' '+u+' <i style="background:linear-gradient(90deg,#ebf6ff,#07578e)"></i>'+fmt(high)+' '+u:bands()
  if(!total&&levels.includes(null))$('mapdate').textContent+=' · biały obszar oznacza brak oceny'
  const active=powiatIndex.get(locationName)??-1
  const order=rows.map((_,i)=>i).sort((a,b)=>vals[b]-vals[a])
  $('map').innerHTML=order.slice().sort((a,b)=>(a===active)-(b===active)).map(i=>{
    const r=rows[i],v=vals[i],[x,y,path]=powiatShapes[i]
    const t=(v-low)/(high-low||1)
    const rgb=[235,246,255].map((c,k)=>Math.round(c+([7,87,142][k]-c)*t))
    const fill=total?'rgb('+rgb+')':colors[levels[i]]??'#fff'
    const tip=r.label+' ('+r.woj+') · '+fmt(r.actual)+' '+u+' · norma '+fmt(r.normal)+' '+u+' · '+signed(r.diff)+' '+u+' · '+(grades[levels[i]]??'Brak oceny')
    return '<g role="button" aria-label="'+tip+'" aria-pressed="'+(i===active)+'" tabindex="0" data-i="'+i+'"><title>'+tip+'</title><path d="'+path+'" fill="'+fill+'"/></g>'
  }).join('')
  const filter=$('countyFilter')
  filter.hidden=$('pager').hidden=false
  const query=()=>clean(filter.value)
  if(active>=0&&!clean(rows[active].label+' '+rows[active].woj).includes(query()))filter.value=''
  const filtered=()=>order.filter(i=>clean(rows[i].label+' '+rows[i].woj).includes(query()))
  const size=10
  let page=Math.max(0,Math.floor(filtered().indexOf(active)/size))
  function showPage(){
    const items=filtered(),offset=page*size
    $('prevPage').disabled=page===0
    $('nextPage').disabled=offset+size>=items.length
    $('pageInfo').textContent=items.length?(offset+1)+'–'+Math.min(offset+size,items.length)+' z '+items.length:'Brak wyników'
    $('rows').innerHTML=items.slice(offset,offset+size).map(i=>{
    const r=rows[i]
    return '<tr class="'+(i===active?'active':'')+'"><td><button data-i="'+i+'">'+r.label+'</button></td><td>'+fmt(r.actual)+'</td><td>'+fmt(r.normal)+'</td><td title="'+(grades[levels[i]]??'Brak oceny')+'" style="border-right:5px solid '+(colors[levels[i]]??'transparent')+'">'+signed(r.diff)+' '+u+'</td></tr>'
  }).join('')
    for(const button of $('rows').querySelectorAll('button'))button.onclick=()=>choose(powiats[button.dataset.i][1],true)
  }
  filter.oninput=()=>{page=0;showPage()}
  $('prevPage').onclick=()=>{page--;showPage()}
  $('nextPage').onclick=()=>{page++;showPage()}
  showPage()
  for(const el of $('map').querySelectorAll('[data-i]')){
    el.onclick=()=>choose(powiats[el.dataset.i][1],true)
    if(el.tagName==='g')el.onkeydown=e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();el.onclick()}
    }
  }
}

async function drawMap(){
  const token=++mapToken
  $('countyFilter').hidden=$('pager').hidden=true
  $('firstMapYear').hidden=true
  if(snow&&mapLevel==='powiaty')return drawPowiatMap(token)
  $('mapTitle').textContent=title+' w województwach'
  $('maptop').textContent='Województwo'
  $('map').setAttribute('aria-label','Mapa województw')
  if(isRain&&year<1979){
    emptyMap('Mapa opadów jest dostępna od 1979 r. Dane miejskie sięgają 1941 r.')
    $('firstMapYear').hidden=false
    return
  }
  if(isRain&&!regionalData[provinces[0]])return
  $('retryMap').hidden=true
  const sets=provinces.map(name=>isRain?{2026:regionalData[name]}:null)
  if(isRain&&year===2026)renderMap(sets,true)
  else emptyMap('Pobieram mapę…')
  await Promise.all(provinces.map(async(name,i)=>{
    try{
      if(!isRain)sets[i]=await climate('p'+i)
      else{
        const data=await archive('province-'+i)
        if(!Array.isArray(data)||data.length!==47)throw Error('Niepełne archiwum')
        sets[i]=series(regionalData[name],data)
      }
    }catch{
      if(isRain)archives.delete('province-'+i)
    }
  }))
  if(token===mapToken)renderMap(sets,false)
}

function renderMap(sets,pending){
  const focus=$('atlas').contains(document.activeElement)?document.activeElement:null
  const rows=sets.map(set=>set?.[year])
  const values=rows.map(d=>d&&summary(d,selected))
  const s=values.find(Boolean),mode=$('mode').value
  if(!s){
    emptyMap('Brak danych regionalnych za ten okres.',!pending)
    return
  }
  $('mapdate').textContent=day(s.start)+' – '+day(s.start+s.n-1)+'.'+year+(s.gaps?' · pominięte dni: '+s.gaps:'')+' · '+(isRain?'NOAA CPC':source)+' · średnia ważona powierzchnią'
  const vals=values.map(v=>v?.[mode])
  const valid=vals.filter(Number.isFinite)
  const low=Math.min(...valid),high=Math.max(...valid)
  const total=mode==='actual'
  const levels=values.map((v,i)=>v?grade(rows[i],v,selected,sets[i]):null)
  $('scale').classList.toggle('bands',!total)
  $('scale').innerHTML=total?fmt(low)+' '+u+' <i style="background:linear-gradient(90deg,#ebf6ff,#07578e)"></i>'+fmt(high)+' '+u:bands()
  if(pending&&!total)$('mapdate').textContent+=' · wczytuję skalę kolorów…'
  if(!pending){
    if(!total&&levels.includes(null))$('mapdate').textContent+=' · biały obszar oznacza brak oceny'
    $('retryMap').hidden=sets.every(set=>set?.[year]&&set?.[1991])
  }
  const active=towns[locationName]?.[2]??regions.indexOf(locationName)
  const order=values.map((_,i)=>i).sort((a,b)=>(vals[b]??-Infinity)-(vals[a]??-Infinity))
  $('map').innerHTML=order.slice().sort((a,b)=>(a===active)-(b===active)).map(i=>{
    const v=vals[i], [x,y,path]=shapes[i]
    if(!values[i])return '<g aria-label="'+provinces[i]+' · brak danych"><path d="'+path+'" fill="#fff"/><text x="'+x+'" y="'+y+'">—</text></g>'
    const t=(v-low)/(high-low||1)
    const rgb=[235,246,255].map((c,k)=>Math.round(c+([7,87,142][k]-c)*t))
    const fill=total?'rgb('+rgb+')':colors[levels[i]]??'#fff'
    const dark=total?t>.66:levels[i]===0||levels[i]===4
    const label=(total?'':v>0?'+':'')+(mean||snow?fmt(v):Math.round(v))+(mode==='percent'?'%':'')
    const title=provinces[i]+' · '+fmt(values[i].actual)+' '+u+' · '+change(values[i])+' · '+(grades[levels[i]]??'Brak oceny')
    return '<g role="button" aria-label="'+title+'" aria-pressed="'+(i===active)+'" tabindex="0" data-i="'+i+'"><title>'+title+'</title><path d="'+path+'" fill="'+fill+'"/><text style="font-size:'+(label.length>5?13:16)+'px" x="'+x+'" y="'+(y+6)+'" fill="'+(dark?'white':'#102e43')+'">'+label+'</text></g>'
  }).join('')
  $('rows').innerHTML=order.map(i=>{
    const a=values[i]
    if(!a)return '<tr><td>'+provinces[i]+'</td><td colspan="3">Brak danych</td></tr>'
    return '<tr class="'+(i===active?'active':'')+'"><td><button data-i="'+i+'">'+provinces[i]+'</button></td><td>'+fmt(a.actual)+'</td><td>'+fmt(a.normal)+'</td><td title="'+(grades[levels[i]]??'Brak oceny')+'" style="border-right:5px solid '+(colors[levels[i]]??'transparent')+'">'+change(a)+'</td></tr>'
  }).join('')
  for(const el of $('atlas').querySelectorAll('[data-i]')){
    el.onclick=()=>choose(regions[el.dataset.i],true)
    if(el.tagName==='g')el.onkeydown=e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();el.onclick()}
    }
  }
  if(focus?.dataset.i)$('atlas').querySelector(focus.localName+'[data-i="'+focus.dataset.i+'"]')?.focus({preventScroll:true})
}
$('firstMapYear').onclick=()=>selectYear(1979)
$('retryMap').onclick=()=>{
  if(isRain&&!regionalData[provinces[0]])regionPromise=loadRegions()
  else drawMap()
}
$('mode').onchange=drawMap
period.onchange=()=>show(+period.value)
window.onresize=()=>{if(!$('report').hidden)plot(summary(current,selected))}
let start=years.includes(+q.get('od'))&&+q.get('od')<2026?+q.get('od'):2024
if(overview){
  const name=isTrend?'Trend':'Podsumowanie'
  document.title='Klimatysta · '+name
  document.body.classList.add('overviewPage')
  $('atlas').hidden=$('jump').hidden=true
  document.querySelector('.intro h1').textContent=name
  document.querySelector('.intro p').textContent=isTrend?'Jak zmieniała się pogoda w wybranych latach do 2026 roku?':'Jak wypadł wybrany rok na tle normy wieloletniej z lat 1991–2020?'
  document.querySelector('.search label').firstChild.textContent='Miasto, województwo lub powiat'
  period.parentElement.hidden=!isTrend
  if(isTrend){
    period.parentElement.firstChild.textContent='Zakres'
    period.replaceChildren(...[3,5,10,20,30].map(n=>new Option('Ostatnie '+n+(n===3?' lata':' lat'),2027-n)),new Option('Własny','custom'))
    period.value=[...period.options].some(o=>+o.value===start)?String(start):'custom'
    yearField.parentElement.firstChild.textContent='Od roku'
    yearField.options[0].disabled=true
    yearField.value=start
    period.onchange=()=>{
      if(period.value==='custom'){yearField.focus();return}
      start=+period.value
      yearField.value=start
      load()
    }
  }
  yearField.onchange=()=>{
    if(isTrend){start=+yearField.value;period.value='custom'}
    else year=+yearField.value
    load()
  }
}
async function reportData(kind,place){
  const idx=regions.indexOf(place),pi=powiatIndex.get(place)
  if(kind!=='rain'){
    const key=idx>=0?'p'+idx:pi!=null?powiats[pi][0]:kind==='snow'?snowCell(place):cell(place).join('_')
    return climate(key,kind)
  }
  if(idx>=0){
    if(!regionPromise)regionPromise=loadRegions()
    const [,archiveData]=await Promise.all([regionPromise,archive('province-'+idx)])
    const currentData=regionalData[provinces[idx]]
    if(!currentData)regionPromise=null
    return currentData&&archiveData?series(currentData,archiveData):null
  }
  const [lat,lon]=cell(place)
  const [latest,past]=await Promise.all([readCity(place),archive(lat)])
  return latest&&past?.[lon]?series(latest,past[lon]):null
}
async function loadOverview(id){
  const place=locationName,county=powiatIndex.has(place)
  const first=county?1950:1941
  for(const opt of yearField.options)opt.disabled=+opt.value<first||isTrend&&+opt.value===2026
  if(isTrend&&start<first)start=first
  if(!isTrend&&year<first)year=first
  yearField.value=isTrend?start:year
  const url=new URL(location.href)
  url.search=new URLSearchParams({parametr:view,miasto:place,rok:year})
  if(isTrend)url.searchParams.set('od',start)
  history.replaceState(null,'',url)
  tabURLs()
  $('overview').hidden=true
  $('status').textContent='Pobieram dane · '+place+'…'
  const keys=county?['snow']:Object.keys(metrics)
  if(isTrend&&!county)keys.push('counts')
  const sets={}
  await Promise.all(keys.map(async k=>{
    if(k==='counts'){
      const idx=regions.indexOf(place)
      const key=idx>=0?'p'+idx:cell(place).join('_')
      const paths=['records/'+key,'records/now']
      try{
        const [past,now]=await Promise.all(paths.map(p=>archiveClimate(p,'temp')))
        sets.counts=temperatureDays(past,{days:now.days,row:now.data[key]})
      }catch{
        for(const p of paths)archives.delete('climate/temp/'+p+'.json')
      }
      return
    }
    try{sets[k]=await reportData(k,place)}catch{sets[k]=null}
  }))
  if(id!==seq)return
  $('status').textContent=''
  renderReport({place,year,start,isTrend,sets,county,retry:load})
}
let checkedDay=today()
setInterval(()=>{
  if(checkedDay!==today()){
    checkedDay=today()
    readCity=cityReader(readFile,embeddedGrid)
    climateCache.clear()
    archives.clear()
    regionPromise=isRain&&!overview?loadRegions():null
    load()
  }
},3600000)
load()
