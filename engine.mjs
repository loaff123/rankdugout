// A table counts wins. A series stores [first index, second index, games left].
function need(ok,msg){if(!ok)throw Error(msg)}
function fields(v,names){
  need(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k)),
    'Expected / 需要字段 '+names.join(', '))
}
function int(v,a,b,name){
  need(Number.isSafeInteger(v)&&v>=a&&v<=b,name+' ∈ ['+a+', '+b+']')
}
export function validate(spec){
  fields(spec,['teams','games','target','places','ties'])
  const {teams,games,target,places,ties}=spec
  need(Array.isArray(teams)&&teams.length>=2&&teams.length<=16,'2–16 teams / 球队')
  const n=teams.length
  int(target,0,n-1,'Team index / 队伍编号')
  int(places,1,n,'Places / 名额')
  need(ties==='favor'||ties==='against','Tie rule / 同分规则')
  const names=new Set(),left=[]
  for(const v of teams){
    fields(v,['name','wins','other'])
    need(typeof v.name==='string'&&/^[A-Za-z][A-Za-z0-9 -]{0,27}$/.test(v.name)&&!v.name.endsWith(' ')&&!v.name.includes('  ')&&
      !names.has(v.name.toLowerCase()),'Use distinct names of 1–28 ASCII letters, digits, hyphens and single spaces. Start with a letter. / 队名须唯一，以英文字母开头，限 1–28 个英文字母、数字、短横线和单个空格')
    names.add(v.name.toLowerCase())
    int(v.wins,0,10063,'Wins / 胜场')
    int(v.other,0,64,'Outside games / 对外比赛')
    left.push(v.other)
  }
  need(Array.isArray(games)&&games.length<=n*(n-1)/2,'Invalid fixtures / 赛程无效')
  let prev=-1
  for(const g of games){
    need(Array.isArray(g)&&g.length===3,'Expected [i,j,count] / 赛程须为三元组')
    const [a,b,c]=g
    int(a,0,n-2,'Team A / 甲队')
    int(b,a+1,n-1,'Team B / 乙队')
    int(c,1,64,'Series / 交手场次')
    need(a*n+b>prev,'Order unique series by index / 赛程须排序且不重复')
    prev=a*n+b
    left[a]+=c;left[b]+=c
  }
  need(Math.max(...left)<=64,'At most 64 remaining per team / 每队剩余比赛上限 64')
  need(teams.every((v,i)=>v.wins+left[i]<=10063),'At most 10063 possible wins / 最大可能胜场为 10063')
  return left
}
const index=bit=>31-Math.clz32(bit)
function members(mask,ids){
  return ids.filter((_,i)=>mask&(1<<i))
}
// Each rival subset yields two scalar thresholds on target wins. Enforce all
// subgroups by propagating maxima (safe) and minima (ahead) on the subset lattice.
function limits(spec,left){
  const {teams,games,target:t,ties}=spec
  const ids=teams.map((_,i)=>i).filter(i=>i!==t)
  const head=teams.map(()=>teams.map(()=>0))
  for(const [i,j,c] of games)head[i][j]=head[j][i]=c
  const size=1<<ids.length
  const array=()=>new Int32Array(size)
  const count=array(),inside=array(),vs=array(),safe=array(),ahead=array(),low=array(),high=array()
  const R=left[t]
  high[0]=R
  const safeLimit=teams.map(v=>teams[t].wins-v.wins-Number(ties==='against'))
  const lossLimit=teams.map((v,i)=>v.wins+left[i]-teams[t].wins-Number(ties==='favor'))
  const first=ids.map(()=>null),last=ids.map(()=>null)
  for(let m=1;m<size;m++){
    const bit=m&-m,rest=m^bit,i=ids[index(bit)],k=count[m]=count[rest]+1
    vs[m]=vs[rest]+head[i][t]
    inside[m]=inside[rest]
    for(let a=rest;a;a&=a-1)inside[m]+=head[i][ids[index(a&-a)]]
    safe[m]=safe[rest]+safeLimit[i]
    ahead[m]=ahead[rest]+lossLimit[i]
    const a=inside[m]-safe[m],b=ahead[m]-inside[m]
    let lo=Math.max(Math.ceil(a/k),Math.ceil((a+vs[m])/(k+1)))
    let hi=Math.min(Math.floor(b/k),Math.floor((b+R-vs[m])/(k+1)))
    for(let s=m;s;s&=s-1){
      const sub=m^(s&-s)
      lo=Math.max(lo,low[sub]);hi=Math.min(hi,high[sub])
    }
    low[m]=lo;high[m]=hi
    if(first[k-1]===null||lo<low[first[k-1]])first[k-1]=m
    if(last[k-1]===null||hi>high[last[k-1]])last[k-1]=m
  }
  return {ids,first,last,inside,vs,safe,ahead,low,high,count,safeLimit,lossLimit}
}
export function analyse(spec){
  const left=validate(spec)
  spec=structuredClone(spec)
  const L=limits(spec,left)
  const {teams,target:t,places}=spec,R=left[t],n=teams.length
  const rows=Array.from({length:R+1},(_,wins)=>{
    const best=n-L.first.filter(m=>L.low[m]<=wins).length
    const worst=1+L.last.filter(m=>L.high[m]>=wins).length
    const naiveBest=1+L.ids.filter((_,i)=>L.low[1<<i]>wins).length
    const naiveWorst=1+L.ids.filter((_,i)=>L.high[1<<i]>=wins).length
    return {wins,best,worst,naiveBest,naiveWorst}
  })
  const possible=rows.find(r=>r.best<=places)?.wins??null
  const guaranteed=rows.find(r=>r.worst<=places)?.wins??null
  function endpoint(wins,isBest){
    const rank=rows[wins][isBest?'best':'worst']
    const k=isBest?n-rank:rank-1
    const mask=k?(isBest?L.first:L.last)[k-1]:0
    const chosen=members(mask,L.ids)
    const cap=isBest?wins:R-wins
    const caps=left.map((max,i)=>i===t?cap:!chosen.includes(i)?max:
      isBest?L.safeLimit[i]+wins:L.lossLimit[i]-wins)
    const witness=assign(spec,caps,isBest,cap)
    const blocks=[]
    // Only inclusion-minimal obstructions up to the first impossible size.
    const invalid=m=>isBest?L.low[m]>wins:L.high[m]<wins
    if(k<n-1)for(let m=1;m<L.count.length;m++){
      if(L.count[m]>k+1||!invalid(m))continue
      let minimal=true
      for(let a=m;a;a&=a-1)if(invalid(m^(a&-a))){minimal=false;break}
      if(minimal){
        const forced=L.inside[m]+Math.max(0,L.vs[m]-cap)
        const capacity=isBest?L.safe[m]+wins*L.count[m]:L.ahead[m]-wins*L.count[m]
        need(forced>capacity,'Unexpected bound')
        blocks.push({teams:members(m,L.ids),forced,capacity})
      }
    }
    const score=teams[t].wins+wins
    const actual=1+L.ids.filter(i=>spec.ties==='favor'?witness.final[i]>score:witness.final[i]>=score).length
    need(actual===rank&&witness.final[t]===score,'Inconsistent witness')
    return {rank,...witness,blocks}
  }
  function audit(wins){
    int(wins,0,R,'Additional wins / 新增胜场')
    return {spec:structuredClone(spec),rows:structuredClone(rows),possible,guaranteed,wins,best:endpoint(wins,true),worst:endpoint(wins,false)}
  }
  return {rows:structuredClone(rows),possible,guaranteed,left:left.slice(),audit}
}
// Integral augmenting paths allocate each internal result (a win for best,
// a loss for worst) to one endpoint. Outside games can avoid that result.
function assign(spec,caps,isBest,cap){
  const {teams,games,target:t}=spec,n=teams.length,source=n+games.length,sink=source+1
  const graph=Array.from({length:sink+1},()=>[])
  function edge(a,b,c){
    const f={to:b,left:c},r={to:a,left:0}
    f.rev=r;r.rev=f
    graph[a].push(f);graph[b].push(r)
    return f
  }
  const starts=[],arcs=[]
  games.forEach(([a,b,c],j)=>{
    starts.push(edge(source,n+j,c))
    arcs.push(edge(n+j,a,c))
    edge(n+j,b,c)
  })
  caps.forEach((c,i)=>edge(i,sink,c))
  for(;;){
    const seen=Array(sink+1).fill(null),q=[source]
    for(let i=0;i<q.length&&!seen[sink];i++){
      for(const e of graph[q[i]])if(e.left>0&&e.to!==source&&!seen[e.to]){
        seen[e.to]=e;q.push(e.to)
      }
    }
    if(!seen[sink])break
    let delta=Infinity
    for(let i=sink;i!==source;i=seen[i].rev.to)delta=Math.min(delta,seen[i].left)
    for(let i=sink;i!==source;i=seen[i].rev.to){
      const e=seen[i];e.left-=delta;e.rev.left+=delta
    }
  }
  need(starts.every(e=>e.left===0),'Infeasible witness')
  let missing=cap
  const result=arcs.map((f,j)=>{
    const [a,b,c]=games[j],x=f.rev.left
    missing-=a===t?x:b===t?c-x:0
    return x
  })
  // Changing another outcome to the target only frees rival capacity.
  for(let j=0;missing&&j<games.length;j++){
    const [a,b,c]=games[j]
    const delta=Math.min(missing,a===t?c-result[j]:b===t?result[j]:0)
    result[j]+=a===t?delta:-delta
    missing-=delta
  }
  need(missing>=0&&missing<=teams[t].other,'Target capacity')
  const series=result.map((x,j)=>isBest?x:games[j][2]-x)
  const other=teams.map((v,i)=>{const x=i===t?missing:0;return isBest?x:v.other-x})
  const final=teams.map((v,i)=>v.wins+other[i])
  games.forEach(([a,b,c],j)=>{final[a]+=series[j];final[b]+=c-series[j]})
  return {series,other,final}
}

// Connect endpoint completions one unit at a time. Target games must change
// in opposite pairs to hold its score fixed. Every move changes rank by <= 1.
export function reach({spec,best,worst}){
  const {games,target:t,teams}=spec
  const series=best.series.slice(),other=best.other.slice(),final=best.final.slice()
  const path=[]
  function record(){
    const rank=1+final.filter((v,i)=>i!==t&&(v>final[t]||v===final[t]&&spec.ties==='against')).length
    if(rank===best.rank+path.length)path.push({rank,series:series.slice(),other:other.slice(),final:final.slice()})
  }
  record()
  const add=[],subtract=[]
  function adjust(array,j,value,a,b){
    const delta=Math.sign(value-array[j])
    if(!delta)return
    const step=()=>{
      array[j]+=delta
      final[a]+=delta
      if(b!==null)final[b]-=delta
    }
    for(let i=Math.abs(value-array[j]);i;i--){
      if(a===t||b===t)((a===t?delta:-delta)>0?add:subtract).push(step)
      else{step();record()}
    }
  }
  games.forEach(([a,b],j)=>adjust(series,j,worst.series[j],a,b))
  teams.forEach((_,i)=>adjust(other,i,worst.other[i],i,null))
  need(add.length===subtract.length,'Unbalanced target')
  add.forEach((f,i)=>{f();subtract[i]();record()})
  need(path.length===worst.rank-best.rank+1,'Missing rank')
  if(path.length>1){
    const {rank,series,other,final}=worst
    path[path.length-1]={rank,series,other,final}
  }
  return path
}
