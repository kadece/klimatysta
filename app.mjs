import {cell} from './cells.mjs'
import {series,years,ranking,compare} from './years.mjs'
import {summary,date,today} from './rain.mjs'
import {towns,provinces} from './towns.mjs'
import {shapes} from './shapes.mjs'
import {cityReader} from './grid-data.mjs'
const $ = id=>document.getElementById(id)
const months='Styczeń Luty Marzec Kwiecień Maj Czerwiec Lipiec Sierpień Wrzesień Październik Listopad Grudzień'.split(' ')
const short=i=>months[i].slice(0,3)
const names=Object.keys(towns).sort((a,b)=>a.localeCompare(b,'pl'))
const fmt=n=>n.toLocaleString('pl',{minimumFractionDigits:1,maximumFractionDigits:1})
const signed=n=>n===0?'0':(n>0?'+':'−')+(Math.abs(n)<.05?'<0,1':fmt(Math.abs(n)))
const day=i=>date(i).slice(5).split('-').reverse().join('.')
const citySelect=$('city'), period=$('period'), matches=$('matches')
const q=new URLSearchParams(location.search)
const olsztyn='Olsztyn (warmińsko-mazurskie)'
const regions=provinces.map(n=>'woj. '+n)
const options=[...regions,...names]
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
    hint.textContent=towns[n]?provinces[towns[n][2]]:'Średnia wojewódzka'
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
  if(file.startsWith('archive/'))urls.reverse()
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
    $('mapdate').textContent='Brak danych regionalnych. Odśwież stronę, aby spróbować ponownie.'
    return
  }
  regionalData=data
  for(const n of provinces)regionalData[n].regional=true
  drawMap()
}
const yearField=$('year')
for(const y of years){
  yearField.add(new Option(y,y))
}
let year=years.includes(+q.get('rok'))?+q.get('rok'):2026
yearField.value=year
let records={},mapToken=0
const archives=new Map()
async function archive(key){
  if(!archives.has(key))archives.set(key,readFile('archive/'+key+'.json',null))
  const result=await archives.get(key)
  if(!result)archives.delete(key)
  return result
}
function selectYear(y,m=selected,scroll=false){
  year=y
  yearField.value=y
  current=records[y]
  if(!current){load();return}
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
  for(const opt of other.options)opt.disabled=+opt.value===year
  other.disabled=yearField.disabled
  const panel=$('versus')
  panel.hidden=!other.value
  panel.replaceChildren()
  $('compareScope').textContent=locationName+' · '+(selected<0?'Od stycznia':months[selected])+' '+year
  if(location.protocol.startsWith('http')){
    const url=new URL(location.href)
    url.search=new URLSearchParams({miasto:locationName,miesiac:selected+1,rok:year})
    if(other.value)url.searchParams.set('porownaj',other.value)
    history.replaceState(null,'',url)
  }
  if(!other.value)return
  const pair=compare(records,year,+other.value,selected)
  if(!pair){panel.textContent='Brak wspólnych danych.';return}
  const {left:a,right:b,delta}=pair
  const peak=Math.max(a.actual,b.actual,.01)
  $('compareScope').textContent=locationName+' · '+day(a.start)+' – '+day(a.start+a.n-1)+' w obu latach'+(a.gaps?' · pominięte dni: '+a.gaps:'')
  for(const [y,s] of [[year,a],[+other.value,b]]){
    const row=document.createElement('div')
    row.className='pairRow'
    row.innerHTML='<b>'+y+'</b><span><i style="width:'+100*s.actual/peak+'%"></i></span><strong>'+fmt(s.actual)+' mm</strong>'
    panel.append(row)
  }
  const note=document.createElement('p')
  note.textContent=Math.abs(delta)<.00001?'W obu latach spadło tyle samo opadów.':
    'W '+year+' r. spadło o '+(Math.abs(delta)<.05?'mniej niż 0,1':fmt(Math.abs(delta)))+' mm'+(b.actual?' ('+fmt(Math.abs(100*delta/b.actual))+'%)':'')+(delta>0?' więcej':' mniej')+' niż w '+other.value+' r.'
  panel.append(note)
}

function historyPanel(m){
  $('historyTitle').textContent=(m<0?'Sumy roczne':months[m])+' · '+locationName+' · 1991–2026'
  const bars=Object.entries(records).map(([y,d])=>[+y,summary(d,m)]).filter(([,s])=>s)
  const max=Math.max(1,...bars.map(([,s])=>s.actual))
  $('historyNote').textContent='Kliknij słupek, aby wybrać rok. Paski ukośne oznaczają niepełny okres.'
  $('trend').replaceChildren(...bars.map(([y,s])=>{
    const b=document.createElement('button')
    b.className=(s.diff<0?'low ':'')+(s.gaps||s.n<s.length?'part':'')
    b.setAttribute('aria-pressed',y===year)
    b.title=y+' · '+fmt(s.actual)+' mm · '+signed(s.percent)+'%'+(s.n<s.length?' · do '+day(s.start+s.n-1):'')+(s.gaps?' · pominięte dni: '+s.gaps:'')
    b.setAttribute('aria-label',b.title)
    b.innerHTML='<i style="height:'+s.actual/max*72+'%"></i><span>'+y+'</span>'
    b.onfocus=b.onmouseenter=()=>$('hint').textContent=b.title
    if(y===year)$('hint').textContent=b.title
    b.onclick=()=>selectYear(y,m,true)
    return b
  }))
  const scores=ranking(records,m)
  for(const id of ['dryest','wettest']){
    if(id==='wettest')scores.reverse()
    $(id).replaceChildren(...scores.slice(0,5).map(({year:y,month,amount},i)=>{
      const b=document.createElement('button')
      b.innerHTML='<span>'+(i+1)+'. '+months[month]+' '+y+'</span><b>'+fmt(amount)+' mm</b>'
      b.onclick=()=>selectYear(y,month,true)
      return b
    }))
  }
}

let regionPromise=loadRegions()
async function load(){
  const id=++seq
  const idx=regions.indexOf(locationName)
  $('report').hidden=true
  period.disabled=yearField.disabled=true
  $('status').textContent='Pobieram dane · '+locationName+'…'
  let data
  if(idx>=0){
    await regionPromise
    data=regionalData[provinces[idx]]
  }else{
    data=await readCity(locationName)
  }
  if(id!==seq)return
  const [lat,lon]=idx<0?cell(locationName):[]
  const saved=await archive(idx<0?lat:'province-'+idx)
  if(id!==seq)return
  const values=idx<0?saved?.[lon]:saved
  $('status').textContent=''
  if(!data){
    $('status').textContent='Nie udało się pobrać danych. '
    const retry=document.createElement('button')
    retry.textContent='Spróbuj ponownie'
    retry.onclick=()=>{
      if(idx>=0)regionPromise=loadRegions()
      load()
    }
    $('status').append(retry)
    return
  }
  records=series(data,values)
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
  $('delta').textContent=s.percent===null?signed(s.diff)+' mm':signed(s.percent)+'%'
  $('result').textContent=dry?'Bardziej sucho niż zwykle':s.diff?'Wilgotniej niż zwykle':'Dokładnie w normie'
  $('amount').textContent=s.diff?(Math.abs(s.diff)<.05?'Poniżej 0,1':fmt(Math.abs(s.diff)))+' mm '+(dry?'poniżej':'powyżej')+' normy':'Opady równe średniej'
  $('observed').textContent='Opady '+fmt(s.actual)+' mm'
  $('baseline').textContent='Norma '+fmt(s.normal)+' mm'
  $('stamp').textContent='Dane do '+day(current.rain.length-1)+'.'+year+' włącznie · '+(current.regional?'NOAA CPC · średnia obszarowa'+yearsText(current,s):'ERA5 · '+provinces[towns[locationName][2]]+(year===2026?' · ok. 5 dni opóźnienia':''))
  const all=months.map((_,i)=>summary(current,i))
  const max=Math.max(1,...all.flatMap(a=>a?[a.actual,a.normal]:[]))
  $('months').replaceChildren(...all.map((a,i)=>{
    const b=document.createElement('button')
    b.disabled=!a
    b.setAttribute('aria-pressed',i===m)
    b.title=months[i]+(a?' · '+fmt(a.actual)+' mm / norma '+fmt(a.normal)+' mm'+(a.n<a.length?' (do '+day(a.start+a.n-1)+')':''):' · brak danych')
    b.setAttribute('aria-label',b.title)
    b.innerHTML=short(i)+(a&&(a.n<a.length||a.gaps)?'*':'')+'<span class="bar">'+(a?
      '<i class="'+(a.diff<0?'low':'')+'" style="height:'+a.actual/max*100+'%"></i><em style="bottom:'+a.normal/max*100+'%"></em>':'')+'</span><small>'+(a?fmt(a.actual):'—')+'</small>'
    b.onclick=()=>{show(i);$('months').children[i].focus({preventScroll:true})}
    return b
  }))
  historyPanel(m)
  plot(s)
  drawMap()
}
function plot(s){
  const svg=$('chart'),w=svg.clientWidth-60
  const peak=Math.max(1,s.actual,s.normal)
  const unit=Math.pow(10,Math.floor(Math.log10(peak/4)))
  const top=Math.ceil(peak/(4*unit))*unit*4
  const x=i=>48+w*i/s.n,y=v=>174-156*v/top
  let html='<defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#168dea" stop-opacity=".24"/><stop offset="1" stop-color="#168dea" stop-opacity=".02"/></linearGradient></defs>'
  const label=(x,y,t,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="11" fill="#52697b">'+t+'</text>'
  for(let i=0;i<=4;i++){
    const v=i*top/4
    html+=label(39,y(v)+4,Number(v.toFixed(2)).toLocaleString('pl'),'end')+'<path d="M48 '+y(v)+'h'+w+'" stroke="#dce6ee"/>'
  }
  const count=Math.min(s.n,Math.max(2,Math.floor(w/64)))
  for(let i=0;i<count;i++){
    const j=Math.round(1+i*(s.n-1)/(count-1))
    html+=label(x(j),197,day(s.start+j-1),i===count-1?'end':'middle')
  }
  const path=k=>'M'+s.curve.map((pair,i)=>x(i)+','+y(pair[k])).join(' L')
  html+='<path d="'+path(0)+' V174 H48Z" fill="url(#fade)"/><path d="'+path(1)+'" stroke="#71859a" stroke-dasharray="5 5" stroke-width="2" fill="none"/><path d="'+path(0)+'" stroke="#097bd5" stroke-width="3" stroke-linejoin="round" fill="none"/><circle cx="'+x(s.n)+'" cy="'+y(s.actual)+'" r="4" fill="#097bd5"/>'
  svg.innerHTML=html
}
async function drawMap(){
  if(!regionalData[provinces[0]])return
  const token=++mapToken
  let rows=provinces.map(n=>regionalData[n])
  if(year!==2026){
    $('mapdate').textContent='Pobieram mapę dla roku '+year+'…'
    const history=await Promise.all(provinces.map((_,i)=>archive('province-'+i)))
    if(token!==mapToken)return
    rows=rows.map((d,i)=>history[i]?{...d,rain:history[i][year-1991]}:null)
  }
  const values=rows.map(d=>d&&summary(d,selected))
  if(values.some(v=>!v)){
    $('mapdate').textContent='Brak danych za ten okres'
    for(const id of ['map','rows','scale'])$(id).replaceChildren()
    return
  }
  const s=values[0],mode=$('mode').value
  $('mapdate').textContent=day(s.start)+' – '+day(s.start+s.n-1)+'.'+year+(s.gaps?' · pominięte dni: '+s.gaps:'')+' · NOAA CPC · średnia ważona powierzchnią'
  const vals=values.map(v=>v[mode])
  const low=Math.min(...vals),high=Math.max(...vals),limit=Math.max(.1,Math.abs(low),Math.abs(high))
  const total=mode==='actual'
  $('scale').innerHTML=total?fmt(low)+' mm <i style="background:linear-gradient(90deg,#ebf6ff,#07578e)"></i>'+fmt(high)+' mm':'Poniżej normy <i></i> Powyżej normy'
  const active=towns[locationName]?.[2]??regions.indexOf(locationName)
  const order=values.map((_,i)=>i).sort((a,b)=>vals[b]-vals[a])
  $('map').innerHTML=order.slice().sort((a,b)=>(a===active)-(b===active)).map(i=>{
    const v=vals[i], [x,y,path]=shapes[i]
    const t=total?(v-low)/(high-low||1):Math.min(1,Math.abs(v)/(mode==='percent'?40:limit))
    const rgb=(total?[235,246,255]:[246,246,234]).map((c,k)=>Math.round(c+( (total||v>=0?[7,87,142]:[172,75,13])[k]-c)*t))
    const label=(total?'':v>0?'+':'')+Math.round(v)+(mode==='percent'?'%':'')
    const title=provinces[i]+' · '+fmt(values[i].actual)+' mm · '+signed(values[i].percent)+'%'
    return '<g role="button" aria-label="'+title+'" aria-pressed="'+(i===active)+'" tabindex="0" data-i="'+i+'"><title>'+title+'</title><path d="'+path+'" fill="rgb('+rgb+')"/><text style="font-size:'+(label.length>5?13:16)+'px" x="'+x+'" y="'+(y+6)+'" fill="'+(t>.66?'white':'#102e43')+'">'+label+'</text></g>'
  }).join('')
  $('rows').innerHTML=order.map(i=>{
    const a=values[i]
    return '<tr class="'+(i===active?'active':'')+'"><td><button data-i="'+i+'">'+provinces[i]+'</button></td><td>'+fmt(a.actual)+'</td><td>'+fmt(a.normal)+'</td><td style="color:'+(a.diff<0?'#944306':'#0865a5')+'">'+signed(a.percent)+'%</td></tr>'
  }).join('')
  for(const el of $('atlas').querySelectorAll('[data-i]')){
    el.onclick=()=>choose(regions[el.dataset.i],true)
    if(el.tagName==='g')el.onkeydown=e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();el.onclick()}
    }
  }
}
$('mode').onchange=drawMap
period.onchange=()=>show(+period.value)
window.onresize=()=>{if(!$('report').hidden)plot(summary(current,selected))}
let checkedDay=today()
setInterval(()=>{
  if(checkedDay!==today()){
    checkedDay=today()
    readCity=cityReader(readFile,embeddedGrid)
    regionPromise=loadRegions()
    load()
  }
},3600000)
load()
