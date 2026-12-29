import {cities,refresh,summary,date,today} from './rain.mjs'
import {towns,provinces} from './towns.mjs'
import {shapes} from './shapes.mjs'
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
const original=name=>name===olsztyn?'Olsztyn':name
for(const name of names) cities[original(name)]??=towns[name]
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
const embedded = {}
const embeddedRegions = {}
async function readFile(file,fallback){
  for(const url of ['https://raw.githubusercontent.com/kadece/klimatysta/main/'+file,'./'+file]){
    if(url.startsWith('.')&&location.protocol==='file:')continue
    try{
      const response=await fetch(url,{signal:AbortSignal.timeout(6000)})
      if(response.ok)return await response.json()
    }catch{}
  }
  return fallback
}
const cache=readFile('data.json',embedded)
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
let regionPromise=loadRegions()
async function load(){
  const id=++seq,city=original(locationName)
  const idx=regions.indexOf(locationName)
  $('report').hidden=true
  period.disabled=true
  $('status').textContent='Pobieram dane · '+locationName+'…'
  let data
  if(idx>=0){
    await regionPromise
    data=regionalData[provinces[idx]]
  }else{
    data=(await cache)[city] || embedded[city]
    try{
      const local=JSON.parse(localStorage.getItem('era5:'+city))
      if(local && (!data || local.checked>data.checked))data=local
    }catch{}
  }
  if(id!==seq)return
  $('status').textContent=''
  if(!data || (idx<0 && data.checked<today() && data.rain.length<365)){
    $('status').textContent='Aktualizuję dane…'
    try{
      if(idx>=0){
        regionPromise=loadRegions()
        await regionPromise
        data=regionalData[provinces[idx]]
        if(!data)throw Error()
      }else{
        data=await refresh(city,data)
        try{localStorage.setItem('era5:'+city,JSON.stringify(data))}catch{}
      }
      if(id!==seq)return
      $('status').textContent=''
    }catch{
      if(id!==seq)return
      $('status').textContent=data?'Aktualizacja niedostępna. Pokazuję ostatnie zapisane dane.':'Nie udało się pobrać danych. '
      const retry=document.createElement('button')
      retry.textContent='Spróbuj ponownie'
      retry.onclick=load
      $('status').append(retry)
      if(!data)return
    }
  }
  current=data
  period.disabled=false
  months.forEach((_,i)=>period.options[i+1].disabled=!summary(data,i))
  $('report').hidden=false
  show(summary(data,selected)?selected:-1)
}
function yearsText(data,s){
  if(!data.years)return ''
  const counts=data.years.slice(s.start,s.start+s.n)
  const min=Math.min(...counts),max=Math.max(...counts)
  return ' · norma dobowa z '+min+(min===max?'':'–'+max)+' lat'
}
function show(m){
  selected=m
  period.value=m
  if(location.protocol.startsWith('http')){
    const url=new URL(location.href)
    url.search=new URLSearchParams({miasto:locationName,miesiac:m+1})
    history.replaceState(null,'',url)
  }
  const s=summary(current,m),dry=s.diff<0
  $('place').textContent=locationName+' · '+(m<0?'2026':months[m]+' 2026')
  $('range').textContent=day(s.start)+' – '+day(s.start+s.n-1)+'.2026'+(s.n<s.length?' • część okresu':'')
  $('card').classList.toggle('dry',dry)
  $('sun').style.display=dry?'':'none'
  $('cloud').style.display=dry?'none':''
  $('delta').textContent=s.percent===null?signed(s.diff)+' mm':signed(s.percent)+'%'
  $('result').textContent=dry?'Bardziej sucho niż zwykle':s.diff?'Wilgotniej niż zwykle':'Dokładnie w normie'
  $('amount').textContent=s.diff?(Math.abs(s.diff)<.05?'Poniżej 0,1':fmt(Math.abs(s.diff)))+' mm '+(dry?'poniżej':'powyżej')+' normy':'Opady równe średniej'
  $('observed').textContent='Opady '+fmt(s.actual)+' mm'
  $('baseline').textContent='Norma '+fmt(s.normal)+' mm'
  $('stamp').textContent='Dane do '+day(current.rain.length-1)+'.2026 włącznie · '+(current.regional?'NOAA CPC · średnia obszarowa'+yearsText(current,s):'ERA5 · '+provinces[towns[locationName][2]]+' · ok. 5 dni opóźnienia')
  const all=months.map((_,i)=>summary(current,i))
  const max=Math.max(1,...all.flatMap(a=>a?[a.actual,a.normal]:[]))
  $('months').replaceChildren(...all.map((a,i)=>{
    const b=document.createElement('button')
    b.disabled=!a
    b.setAttribute('aria-pressed',i===m)
    b.title=months[i]+(a?' · '+fmt(a.actual)+' mm / norma '+fmt(a.normal)+' mm'+(a.n<a.length?' (do '+day(a.start+a.n-1)+')':''):' · brak danych')
    b.setAttribute('aria-label',b.title)
    b.innerHTML=short(i)+(a&&a.n<a.length?'*':'')+'<span class="bar">'+(a?
      '<i class="'+(a.diff<0?'low':'')+'" style="height:'+a.actual/max*100+'%"></i><em style="bottom:'+a.normal/max*100+'%"></em>':'')+'</span><small>'+(a?fmt(a.actual):'—')+'</small>'
    b.onclick=()=>{show(i);$('months').children[i].focus({preventScroll:true})}
    return b
  }))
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
function drawMap(){
  if(!regionalData[provinces[0]])return
  const values=provinces.map(n=>summary(regionalData[n],selected))
  if(values.some(v=>!v)){
    $('mapdate').textContent='Brak danych za ten okres'
    for(const id of ['map','rows','scale'])$(id).replaceChildren()
    return
  }
  const s=values[0],mode=$('mode').value
  $('mapdate').textContent=day(s.start)+' – '+day(s.start+s.n-1)+'.2026 · NOAA CPC · średnia ważona powierzchnią'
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
    regionPromise=loadRegions()
    load()
  }
},3600000)
load()
