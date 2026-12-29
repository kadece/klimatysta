import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'

function run(...args){
  execFileSync('python',['-u',...args],{stdio:'inherit'})
}
writeFileSync('points.json',execFileSync(process.execPath,['coordinates.mjs']))
run('prepare.py','2026','2026')
run('prepare.py','1990','2020')
run('aggregate.py')
execFileSync(process.execPath,['--test'],{stdio:'inherit'})
