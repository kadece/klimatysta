export const cities = {
  Warszawa:[52.23,21.01], Białystok:[53.13,23.16], Bydgoszcz:[53.12,18],
  Gdańsk:[54.35,18.65], 'Gorzów Wielkopolski':[52.73,15.24],
  Katowice:[50.26,19.02], Kielce:[50.87,20.63], Kraków:[50.06,19.94],
  Lublin:[51.25,22.57], Łódź:[51.76,19.46], Łomża:[53.1826,22.0589], Olsztyn:[53.78,20.48],
  Opole:[50.67,17.92], Poznań:[52.41,16.93], Rzeszów:[50.04,22],
  Szczecin:[53.43,14.55], Toruń:[53.01,18.61], Wrocław:[51.11,17.04],
  'Zielona Góra':[51.94,15.51]
}
export const today = () => new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Warsaw'})
export const days = m => new Date(Date.UTC(2026,m+1,0)).getUTCDate()
export const date = i => new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10)
export async function archive(city,start_date,end_date) {
  const [latitude,longitude] = cities[city]
  const params = new URLSearchParams({latitude,longitude,start_date,end_date,
    daily:'precipitation_sum',models:'era5',timezone:'Europe/Warsaw'})
  const res = await fetch('https://archive-api.open-meteo.com/v1/archive?'+params,
    {signal:AbortSignal.timeout(45000)})
  if(!res.ok) throw Error(city+' HTTP '+res.status)
  const {daily:{time,precipitation_sum:rain}} = await res.json()
  if(time[0]!==start_date || time.at(-1)!==end_date || time.length!==rain.length ||
     time.length!==1+(Date.parse(end_date)-Date.parse(start_date))/86400000)
    throw Error('Niepełny zakres')
  return rain
}
const valid = n => Number.isFinite(n) && n>=0
// Integer tenths of a millimetre, summed across 30 years.
export function normals(rain) {
  const norm = Array(365).fill(0)
  let i=0
  for(let y=1991;y<=2020;y++){
    let j=0
    for(let m=0;m<12;m++){
      for(let d=0;d<new Date(Date.UTC(y,m+1,0)).getUTCDate();d++){
        if(!valid(rain[i])) throw Error('Brak danych historycznych')
        if(m===1 && d===28) j--
        norm[j++] += Math.round(10*rain[i++])
      }
    }
  }
  return norm
}
export async function refresh(city,old={}) {
  const norm = old.norm ?? normals(await archive(city,'1991-01-01','2020-12-31'))
  const end = date(Math.min(364,(Date.parse(today())-Date.parse(date(0)))/86400000-1))
  const rain = await archive(city,date(0),end)
  while(rain.length && rain.at(-1)===null) rain.pop()
  if(!rain.length || !rain.every(valid) || rain.length<(old.rain?.length??0))
    throw Error('Niepełne dane za 2026')
  return {norm,rain,checked:today()}
}
export function summary({rain,norm,regional},m){
  const start = m<0 ? 0 : (Date.UTC(2026,m,1)-Date.UTC(2026,0,1))/86400000
  const length = m<0 ? 365 : days(m)
  const n = Math.min(length,rain.length-start)
  if(n<=0) return null
  let sum=0,base=0,gaps=0
  const curve=[[0,0]]
  for(let i=start;i<start+n;i++){
    if(rain[i]==null){gaps++;curve.push([sum/10,base/300]);continue}
    sum+=regional ? rain[i]*10 : Math.round(rain[i]*10)
    base+=norm[i]
    curve.push([sum/10,base/300])
  }
  return {n,length,start,gaps,curve,actual:sum/10,normal:base/300,
    diff:(sum*30-base)/300,percent:base ? 100*(sum*30-base)/base : null}
}
