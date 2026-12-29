import {cities,refresh} from './rain.mjs'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
const file='data.json'
const data=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{}
for(const city of Object.keys(cities)){
  try {
    data[city]=await refresh(city,data[city])
    writeFileSync(file,JSON.stringify(data,null,0).replaceAll('},"','},\n"')+'\n')
    console.log(city,data[city].rain.length)
  } catch(e) {console.error(city,e);process.exitCode=1}
  await new Promise(resolve=>setTimeout(resolve,4000))
}
