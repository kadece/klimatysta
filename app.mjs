import {cities,refresh,summary,date,today} from './rain.mjs'
const $ = id=>document.getElementById(id)
const months='Styczeń Luty Marzec Kwiecień Maj Czerwiec Lipiec Sierpień Wrzesień Październik Listopad Grudzień'.split(' ')
const short=i=>months[i].slice(0,3)
const names=Object.keys(cities).sort((a,b)=>a.localeCompare(b,'pl'))
const fmt=n=>n.toLocaleString('pl',{minimumFractionDigits:1,maximumFractionDigits:1})
const signed=n=>n===0?'0':(n>0?'+':'−')+(Math.abs(n)<.05?'<0,1':fmt(Math.abs(n)))
const day=i=>date(i).slice(5).split('-').reverse().join('.')
const citySelect=$('city'), period=$('period')
const q=new URLSearchParams(location.search)
for(const name of names) citySelect.add(new Option(name,name))
citySelect.value=names.includes(q.get('miasto'))?q.get('miasto'):'Warszawa'
period.add(new Option('Od stycznia',-1))
months.forEach((name,i)=>period.add(new Option(name,i)))
let selected=Number(q.get('miesiac'))-1
if(!Number.isInteger(selected)||selected<0||selected>11)selected=-1
let current,seq=0
const embedded = {}
const cache = fetch('https://raw.githubusercontent.com/kadece/klimatysta/main/data.json',
  {signal:AbortSignal.timeout(7000)}).then(r=>r.json()).catch(()=>location.protocol==="file:"?embedded:fetch("./data.json").then(r=>r.json()).catch(()=>embedded))
async function load(){
  const id=++seq,city=citySelect.value
  $('report').hidden=true
  period.disabled=true
  $('status').textContent='Pobieram dane dla miasta '+city+'…'
  let data=(await cache)[city] || embedded[city]
  try{
    const local=JSON.parse(localStorage.getItem('era5:'+city))
    if(local && (!data || local.checked>data.checked))data=local
  }catch{}
  if(id!==seq)return
  $('status').textContent=''
  if(!data || (data.checked<today() && data.rain.length<365)){
    $('status').textContent='Aktualizuję dane z Open-Meteo…'
    try{
      data=await refresh(city,data)
      try{localStorage.setItem('era5:'+city,JSON.stringify(data))}catch{}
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
function show(m){
  selected=m
  period.value=m
  if(location.protocol.startsWith('http')){
    const url=new URL(location.href)
    url.search=new URLSearchParams({miasto:citySelect.value,miesiac:m+1})
    history.replaceState(null,'',url)
  }
  const s=summary(current,m),dry=s.diff<0
  $('place').textContent=citySelect.value+' · '+(m<0?'2026':months[m]+' 2026')
  $('range').textContent=day(s.start)+' – '+day(s.start+s.n-1)+'.2026'+(s.n<s.length?' • część okresu':'')
  $('card').classList.toggle('dry',dry)
  $('sun').style.display=dry?'':'none'
  $('cloud').style.display=dry?'none':''
  $('delta').textContent=s.percent===null?signed(s.diff)+' mm':signed(s.percent)+'%'
  $('result').textContent=dry?'Bardziej sucho niż zwykle':s.diff?'Wilgotniej niż zwykle':'Dokładnie w normie'
  $('amount').textContent=s.diff?(Math.abs(s.diff)<.05?'Poniżej 0,1':fmt(Math.abs(s.diff)))+' mm '+(dry?'poniżej':'powyżej')+' normy':'Opady równe średniej'
  $('observed').textContent='Opady '+fmt(s.actual)+' mm'
  $('baseline').textContent='Norma '+fmt(s.normal)+' mm'
  $('stamp').textContent='Dane do '+day(current.rain.length-1)+'.2026 włącznie · ERA5 · aktualizacja codzienna z ok. 5-dniowym opóźnieniem'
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
citySelect.onchange=load
period.onchange=()=>show(+period.value)
window.onresize=()=>{if(!$('report').hidden)plot(summary(current,selected))}
setInterval(()=>{if(current && current.checked<today() && current.rain.length<365 && !period.disabled)load()},3600000)
load()
