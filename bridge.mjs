import {readFileSync} from 'node:fs'
import {analyse,reach} from './engine.mjs'
const cases=JSON.parse(readFileSync(0,'utf8'))
console.log(JSON.stringify(cases.map(({spec,wins})=>{
  const r=analyse(spec).audit(wins)
  return {...r,paths:reach(r)}
})))
