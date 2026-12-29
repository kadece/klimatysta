import {cities,refresh,today} from './rain.mjs'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
const file='data.json'
const data=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{}
const queue=Object.keys(cities).filter(city=>data[city]?.checked!==today())
async function worker(){
  while(queue.length){
    const city=queue.shift()
    for(let attempt=1;attempt<=4;attempt++){
      try {
        data[city]=await refresh(city,data[city])
        writeFileSync(file,JSON.stringify(data).replaceAll('},"','},\n"')+'\n')
        console.log(city,data[city].rain.length)
        break
      } catch(e) {
        console.error(city,attempt,e)
        if(attempt===4) process.exitCode=1
        else await wait(e.message.includes('429')?65000:attempt*2500)
      }
    }
    await wait(1800)
  }
}
await Promise.all([worker(),worker()])
