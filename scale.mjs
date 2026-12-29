import {summary} from './stat.mjs'

const labels={
  rain:['Dużo bardziej sucho','Bardziej sucho','Wilgotniej','Dużo wilgotniej'],
  temp:['Dużo chłodniej','Chłodniej','Cieplej','Dużo cieplej'],
  wind:['Dużo mniej wietrznie','Mniej wietrznie','Bardziej wietrznie','Dużo bardziej wietrznie'],
  sun:['Dużo mniej słońca','Mniej słońca','Więcej słońca','Dużo więcej słońca'],
  snow:['Dużo mniej dni z pokrywą','Mniej dni z pokrywą','Więcej dni z pokrywą','Dużo więcej dni z pokrywą']
}
export function scaleFor(metric){
  const [a,b,c,d]=labels[metric]
  const colors=['#a3470c','#f5b667','#cbd6df','#78bdeb','#07578e']
  if(metric==='temp'||metric==='sun')colors.reverse()
  return {names:[a,b,'Wokół normy',c,d],colors}
}

export function level(diff,sd){
  if(sd==null)return null
  const distance=Math.abs(diff)
  if(distance<=sd*.5+1e-8)return 2
  return 2+Math.sign(diff)*(distance>=sd*1.5-1e-8?2:1)
}

// Cache the spread only for identical windows, including the same omitted days.
const spreads=new WeakMap()
export function spread(records,data,s,m){
  if(!records?.[1991]||!s||s.gaps===s.n)return null
  if(!spreads.has(records))spreads.set(records,new Map())
  const cache=spreads.get(records)
  const end=s.start+s.n
  const key=s.start+'-'+end+(s.gaps?'-'+data.rain.slice(s.start,end).map(v=>v==null?1:0).join(''):'')
  if(cache.has(key))return cache.get(key)
  const totals=[]
  for(let y=1991;y<=2020;y++){
    const ref=records[y]
    if(!ref)return null
    if(ref.regional){
      let sum=0
      for(let i=s.start;i<end;i++){
        if(data.rain[i]!=null)sum+=ref.rain[i]??ref.norm[i]/300
      }
      totals.push(sum)
    }else{
      const window=end===365?ref:{...ref,rain:ref.rain.slice(0,end)}
      totals.push(summary(window,m).actual)
    }
  }
  const avg=totals.reduce((a,b)=>a+b,0)/totals.length
  const sd=Math.sqrt(totals.reduce((a,b)=>a+(b-avg)**2,0)/totals.length)
  cache.set(key,sd)
  return sd
}
