import {towns} from './towns.mjs'
import {cities} from './rain.mjs'

export function snowCell(name){
  const [lat,lon]=cities[name==='Olsztyn (warmińsko-mazurskie)'?'Olsztyn':name]??towns[name]
  return Math.round(lat*10)+'_'+Math.round(lon*10)
}
export const snowCells=[...new Set(Object.keys(towns).map(snowCell))].sort()
