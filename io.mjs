import {analyse,reach,validate} from './engine.mjs'
export const maxBytes=16384
export function parse(text){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>maxBytes)throw Error('16 KiB file limit / 文件最大 16 KiB')
  let value
  try{value=JSON.parse(text)}catch{throw Error('Invalid JSON / JSON 无效')}
  const sets=[]
  for(const m of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}]|-?[0-9][.0-9Ee+-]*/g)){
    const s=m[0]
    if(s==='{')sets.push(new Set())
    else if(s==='}')sets.pop()
    else if(s[0]!=='"'){
      if(/[.eE]/.test(s))throw Error('Use integer literals / 请用整数')
    }else if(/^\s*:/.test(text.slice(m.index+s.length))){
      const key=JSON.parse(s)
      if(sets.at(-1).has(key))throw Error('Duplicate key / 字段重复')
      sets.at(-1).add(key)
    }
  }
  validate(value)
  return canonical(value)
}
export function canonical({teams,games,target,places,ties}){
  return {teams:teams.map(({name,wins,other})=>({name,wins,other})),games,target,places,ties}
}
const json=v=>JSON.stringify(v,null,2)+'\n'
export function outputs(r){
  const spec=canonical(r.spec)
  const {teams,games}=spec
  const standings=['additional_wins,final_wins,best,worst,independent_best,independent_worst']
  for(const v of r.rows)standings.push([v.wins,v.wins+teams[spec.target].wins,v.best,v.worst,v.naiveBest,v.naiveWorst].join(','))
  const outcomes=['target_rank,team_a,team_b,wins_a,wins_b']
  const paths=reach(r)
  for(const p of paths){
    games.forEach(([a,b,g],i)=>outcomes.push([p.rank,teams[a].name,teams[b].name,p.series[i],g-p.series[i]].join(',')))
    teams.forEach(({name,other},i)=>{
      if(other)outcomes.push([p.rank,name,'(outside)',p.other[i],other-p.other[i]].join(','))
    })
  }
  return {'league.json':json(spec),'audit.json':json({...r,spec}),'bounds.csv':standings.join('\n')+'\n',
    'results.csv':outcomes.join('\n')+'\n','paths.json':json(paths)}
}
export function simulate(spec,a,b,winner){
  validate(spec)
  const n=spec.teams.length
  if(!Number.isInteger(a)||a<0||a>=n||!(winner===a||winner===b))throw Error('Invalid result / 赛果无效')
  const v=structuredClone(spec)
  if(b===null){
    if(!v.teams[a].other)throw Error('No outside game / 已无对外比赛')
    v.teams[a].other--
  }else{
    const j=v.games.findIndex(([i,k])=>a===i&&b===k)
    if(j<0)throw Error('No remaining series / 无剩余比赛')
    if(!--v.games[j][2])v.games.splice(j,1)
  }
  if(winner!==null)v.teams[winner].wins++
  validate(v)
  return v
}
export function solve(spec,wins){
  const model=analyse(spec)
  return model.audit(wins??model.left[spec.target])
}
