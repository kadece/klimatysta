import {cell} from './cells.mjs'

export function cityReader(readFile, embeddedGrid={}){
  const files=new Map()
  return async name=>{
    const [y,x]=cell(name)
    if(!files.has(y)) files.set(y,readFile('grid/'+y+'.json',embeddedGrid[y]))
    const row=await files.get(y)
    if(!row?.[x]){
      files.delete(y)
      return embeddedGrid[y]?.[x]
    }
    const saved=embeddedGrid[y]?.[x]
    return saved?.rain.length>row[x].rain.length?saved:row[x]
  }
}
