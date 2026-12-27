import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {analyse,reach,validate} from './engine.mjs'
import {parse,outputs,simulate,solve} from './io.mjs'
import {examples} from './examples.mjs'
const {east,cup,final,four}=examples
const pair={teams:[{name:'A',wins:9999,other:0},{name:'B',wins:9999,other:0}],games:[[0,1,64]],target:0,places:1,ties:'favor'}

test('offline examples and inline fixtures match',()=>{
  for(const [id,spec] of Object.entries(examples))
    assert.deepEqual(parse(readFileSync('examples/'+id+'.json','utf8')),spec)
})
test('the Detroit sweep still allows four finishes',()=>{
  const r=solve(east,27)
  assert.equal(r.possible,null)
  assert.deepEqual(r.best.blocks,[{teams:[0,1,2,3],forced:27,capacity:26}])
  assert.deepEqual(reach(r).map(p=>[p.rank,p.final[4]]),[[2,76],[3,76],[4,76],[5,76]])
  assert.equal(r.rows[26].naiveBest,1)
})
test('four teams, six unavoidable wins',()=>{
  const r=solve(four)
  assert.deepEqual(r.best.blocks,[{teams:[0,2],forced:6,capacity:5}])
  assert.equal(r.best.rank,2)
})
test('cutoff changes with ties',()=>{
  for(const [ties,w] of [['favor',22],['against',23]]){
    const a=analyse({...east,ties,places:2})
    assert.equal(a.possible,w)
    assert.equal(a.guaranteed,null)
  }
})
test('possible and guaranteed can be separated',()=>{
  const a=analyse(cup)
  assert.equal(a.possible,2)
  assert.equal(a.guaranteed,5)
  assert.equal(analyse({...cup,places:6}).guaranteed,0)
})
test('no games or tied finish',()=>{
  assert.equal(solve(final).worst.rank,2)
  assert.equal(solve({...final,ties:'favor'}).guaranteed,0)
  assert.throws(()=>solve(final,1))
})
test('input and computed results are isolated',()=>{
  const s=structuredClone(cup),m=analyse(s),expected=solve(cup,2)
  s.places=6
  s.games.length=0
  m.left.fill(0)
  m.rows[2].best=6
  const a=m.audit(2)
  assert.deepEqual(a,expected)
  a.spec.target=1
  a.rows[2].worst=1
  assert.deepEqual(m.audit(2),expected)
})
test('all remaining games can be decided at high scores',()=>{
  let s=pair
  for(let i=0;i<64;i++)s=simulate(s,0,1,0)
  assert.equal(s.teams[0].wins,10063)
  assert.deepEqual(s.games,[])
  assert.equal(solve(s).guaranteed,0)
  assert.throws(()=>simulate(s,0,1,1))
  assert.throws(()=>analyse({...s,games:[[0,1,1]]}))
})
test('invalid decisions do not mutate the league',()=>{
  const before=structuredClone(cup)
  for(const [i,j,k] of [[0,5,0],[0,1,2],[1,0,1],[2,null,null]])assert.throws(()=>simulate(cup,i,j,k))
  assert.deepEqual(cup,before)
})
for(const [name,s] of Object.entries(examples))if(s.games.length)
  test(name+' extrema equal union over either winner of each remaining matchup',()=>{
    for(const ties of ['favor','against']){
      const spec={...s,ties},m=analyse(spec)
      const pairs=spec.games.slice()
      spec.teams.forEach((v,i)=>{if(v.other)pairs.push([i,null])})
      for(const [i,j] of pairs){
        const branches=[i,j].map(u=>analyse(simulate(spec,i,j,u)).rows)
        for(const {wins,best,worst} of m.rows){
          const valid=branches.map((v,k)=>v[wins-Number([i,j][k]===spec.target)]).filter(Boolean)
          assert.equal(Math.min(...valid.map(v=>v.best)),best)
          assert.equal(Math.max(...valid.map(v=>v.worst)),worst)
        }
      }
    }
  })
test('head-to-head sweep and monotonicity',()=>{
  const m=analyse(pair)
  assert.equal(m.possible,32)
  assert.equal(m.guaranteed,32)
  for(const r of m.rows)assert.equal(r.best,r.worst)
  assert.equal(analyse({...pair,ties:'against'}).possible,33)
})
test('reject duplicate keys even in escaped form',()=>{
  for(const s of ['{"wins":0,"wins":1}','{"a":{"wins":0,"w\\u0069ns":1}}'])
    assert.throws(()=>parse(s),/Duplicate/)
})
test('reject rounded numbers and oversized jobs',()=>{
  for(const s of ['1.000000000000000001','1e0'])assert.throws(()=>parse('['+s+']'),/integer/)
  assert.throws(()=>parse(' '.repeat(16385)),/16 KiB/)
})
test('reject aliases, formula prefixes and visually ambiguous names',()=>{
  for(const name of ['east','West  End','A ','=1','+2','ABC,','é','A'.repeat(29)]){
    const s=structuredClone(final)
    s.teams[1].name=name
    assert.throws(()=>validate(s))
  }
})
test('reject invalid series, scores, rules and fields',()=>{
  for(const games of [[[1,0,1]],[[0,1,1],[0,1,1]],[[0,1,0]],[[0,2,1]],[[0,1,65]]])
    assert.throws(()=>validate({...pair,games}))
  for(const extra of [{target:true},{places:0},{ties:'both'},{win:1}])assert.throws(()=>validate({...pair,...extra}))
  for(const w of [1.5,-1,65,NaN,'2'])assert.throws(()=>solve(pair,w))
})
test('stable replay after export, including a zero game table',()=>{
  for(const spec of Object.values(examples)){
    const files=outputs(solve(spec))
    assert.deepEqual(outputs(solve(parse(files['league.json']))),files)
    assert.deepEqual(JSON.parse(files['paths.json']),reach(solve(spec)))
  }
})
