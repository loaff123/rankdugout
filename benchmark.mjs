import {analyse,reach} from './engine.mjs'
import {examples} from './examples.mjs'
import assert from 'node:assert/strict'
const seed=934672
let state=seed
const draw=n=>(state=(Math.imul(state,1664525)+1013904223)>>>0,Math.floor(n*state/4294967296))
function generate(i,stress){
  const n=stress?16:4+draw(9)
  const teams=Array.from({length:n},(_,k)=>({name:'Side '+k,wins:stress&&i<2?40:30+draw(stress?28:14),other:0}))
  const games=[],left=teams.map(()=>0)
  for(let a=0;a<n;a++)for(let b=a+1;b<n;b++){
    const g=stress?(i<2?4:draw(5)):draw(i%2?4:2)
    if(g){games.push([a,b,g]);left[a]+=g;left[b]+=g}
  }
  teams.forEach((v,k)=>v.other=stress?64-left[k]:i%3===0?draw(6):0)
  return {teams,games,target:draw(n),places:1+draw(n-1),ties:i%2?'against':'favor'}
}
const stress=process.argv[2]==='--stress'
const cases=Array.from({length:stress?6:180},(_,i)=>generate(i,stress))
if(!stress)cases.unshift(...Object.values(examples))
assert.equal(new Set(cases.map(v=>JSON.stringify(v))).size,cases.length)
const totals={cases:cases.length,rows:0,bestTighter:0,worstTighter:0,bothEqual:0,falseHope:0,missedClinch:0}
const records=cases.map((spec,i)=>{
  const start=performance.now(),model=analyse(spec)
  const {rows}=model
  const wins=stress?[14,49,20,29,36,45][i]:rows.length-1
  const audit=model.audit(wins),witness=reach(audit)
  const ms=+(performance.now()-start).toFixed(3),peakKiB=process.resourceUsage().maxRSS
  for(const r of rows){
    assert(r.naiveBest<=r.best&&r.best<=r.worst&&r.worst<=r.naiveWorst)
    const prev=rows[r.wins-1]
    if(prev)assert(r.best<=prev.best&&r.worst<=prev.worst)
    totals.rows++
    totals.bestTighter+=+(r.naiveBest<r.best)
    totals.worstTighter+=+(r.naiveWorst>r.worst)
    totals.bothEqual+=+(r.naiveBest===r.best&&r.naiveWorst===r.worst)
    totals.falseHope+=+(r.naiveBest<=spec.places&&r.best>spec.places)
    totals.missedClinch+=+(r.naiveWorst>spec.places&&r.worst<=spec.places)
  }
  const {best,worst}=audit
  if(stress){
    console.error({ms,peakKiB,blocks:[best.blocks.length,worst.blocks.length]})
    assert(ms<5000&&peakKiB<327680)
  }
  return {spec,rows:rows.map(r=>[r.best,r.worst,r.naiveBest,r.naiveWorst]),
    ...(stress?{ms,peakKiB,wins,blocks:[best.blocks.length,worst.blocks.length],schedules:witness.length}:{})}
})
console.log(JSON.stringify({seed,totals,records}))
