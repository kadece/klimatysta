import {towns} from './towns.mjs'
import {cities} from './rain.mjs'

export function cell(name){
  const [lat,lon]=cities[name==='Olsztyn (warmińsko-mazurskie)'?'Olsztyn':name]??towns[name]
  return [Math.round(lat*4),Math.round(lon*4)]
}

export function cells(){
  return [...new Set(Object.keys(towns).map(n=>cell(n).join('_')))].sort()
}
