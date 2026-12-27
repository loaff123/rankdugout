import {analyse,reach} from './engine.mjs'
import {examples} from './examples.mjs'
import {parse,maxBytes,outputs,simulate} from './io.mjs'
const $=id=>document.getElementById(id)
const put=(id,v)=>$(id).textContent=v
const node=(tag,text='',cls='')=>{
  const v=document.createElement(tag)
  v.textContent=text;v.className=cls;return v
}
const words=Array.from(document.querySelectorAll('[data-zh]'),x=>[x,x.textContent])
let zh=false,source='east',saved=examples.east,spec,model,current,w,rank,side='best',block=0
let history=[],fixtures=[],schedules=[],ticket=0
const t=(en,cn)=>zh?cn:en
const team=i=>i===null?t('(outside)','（外部）'):spec.teams[i].name
const label=r=>zh?'第 '+r+' 名':'#'+r
const range=(a,b)=>a===b?label(a):zh?'第 '+a+'–'+b+' 名':'#'+a+'–'+b
function presets(){
  const titles=zh?['1996 美联东区','四队算例','六队杯赛','赛季结束']:['1996 AL East','Four-team example','Six-team cup','Season complete']
  $('preset').replaceChildren(...Object.keys(examples).map((k,i)=>new Option(titles[i],k)))
  if(source==='file')$('preset').add(new Option(t('Custom league','自定义联赛'),'file'))
  $('preset').value=source
}
function load(s,wins){
  const next=analyse(s)
  ticket++;spec=s;model=next
  const R=model.left[spec.target]
  w=Math.min(wins??R,R)
  $('notice').hidden=true
  $('analysis').hidden=false
  side='best';rank=undefined
  render()
}
function start(s,key){
  saved=s;source=key;history=[]
  presets();load(s,key==='cup'?2:undefined)
}
function render(){
  const {teams,target,places,ties}=spec
  $('team').replaceChildren(...teams.map((v,i)=>new Option(v.name,i)))
  $('places').replaceChildren(...teams.map((_,i)=>new Option(t('Top ','前 ')+(i+1)+t('',' 名'),i+1)))
  $('team').value=target;$('places').value=places;$('ties').value=ties
  const notes={
    east:t('AL East · 30 August 1996. Published standings and remaining fixtures. The cutoff and tie policy are hypothetical.',
      '美联东区 · 1996 年 8 月 30 日。排名和余下赛程来自公开资料。名额和同分规则为假设。'),
    four:t('Published four-team example · Philadelphia can match Atlanta’s current wins. Can both Atlanta and New York stay below the limit?',
      '公开四队算例 · 费城能追平亚特兰大的当前胜场，但亚特兰大和纽约能否同时不超出上限？'),
    cup:t('Illustrative six-team cup · each side has five games left. Try the same record with both tie rules.',
      '模拟六队杯赛 · 每队还剩五场。试试两种同分规则。'),
    final:t('Illustrative final table · no remaining games. Swap the tie policy to test the cutoff.',
      '模拟最终排名 · 赛季已结束。试试切换同分规则。'),
    file:t('Custom input · verify that every remaining game appears exactly once.','自定义输入 · 请核实每场剩余比赛只计一次。')
  }
  put('context',history.length?t('What-if scenario · games decided here: ','模拟情景 · 已设定的赛果数 ')+history.length:notes[source])
  const R=model.left[target]
  $('wins').max=R;$('wins').disabled=R===0
  put('club',team(target))
  const title=x=>x===null?t('Never','无解'):x===0?t('Already','已达到'):'+'+x
  put('possible',title(model.possible));put('guaranteed',title(model.guaranteed))
  chart();select(w,rank)
  const i=Number($('game').value)
  fixtures=spec.games.map(g=>g.slice())
  teams.forEach((v,j)=>{if(v.other)fixtures.push([j,null,v.other])})
  $('game').replaceChildren(...fixtures.map(([a,b,n],k)=>new Option(team(a)+' / '+team(b)+' ('+n+')',k)))
  if(fixtures.length)$('game').value=Math.min(i,fixtures.length-1)
  $('decide').hidden=!fixtures.length
  $('undo').disabled=!history.length
  put('simulation',!fixtures.length?t('No games remain.','已无剩余比赛。'):t('Assign a win and recalculate. The slider counts wins still needed from the remaining games.','设定一场胜负后重新计算。滑块只统计余下比赛的新增胜场。'))
  buttons()
}
function chart(){
  const grid=$('grid'),n=spec.teams.length
  const axis=node('div','','axis')
  for(let i=1;i<=n;i++)axis.append(node('span','#'+i))
  axis.append(node('small','+W'))
  grid.replaceChildren(axis)
  for(const {wins:x,best,worst,naiveBest,naiveWorst} of model.rows){
    const btn=node('button','','column')
    btn.setAttribute('aria-label','+'+x+t(' wins, ranks ',' 胜，名次 ')+range(best,worst))
    for(let i=1;i<=n;i++){
      const dot=node('span','',i>=best&&i<=worst?'yes':i>=naiveBest&&i<=naiveWorst?'miss':'no')
      if(i===spec.places&&i<n)dot.classList.add('cut')
      btn.append(dot)
    }
    const show=x===0||x===model.rows.length-1||x%5===0
    btn.append(node('small',show?x:''))
    btn.onclick=()=>select(x)
    btn.onkeydown=e=>{
      const v={ArrowLeft:x-1,ArrowRight:x+1,Home:0,End:model.rows.length-1}[e.key]
      if(v===undefined)return
      e.preventDefault()
      if(model.rows[v]){select(v);grid.children[v+1].focus({preventScroll:true})}
    }
    grid.append(btn)
  }
}
function select(x,preferred){
  w=x;block=0
  current=model.audit(w);schedules=reach(current)
  const {best,worst}=current.rows[w],{target,places}=spec
  $('wins').value=w
  put('winvalue',w+' / '+model.left[target])
  put('score',range(best,worst))
  $('score').classList.toggle('long',best!==worst&&worst>=10)
  const total=spec.teams[target].wins+w
  put('record',spec.teams[target].wins+' + '+w+' = '+total+t(' final wins',' 胜'))
  put('verdict',places===1?
    (best>1?t('Cannot finish first','无缘第一'):worst===1?t('First place secured','锁定第一'):t('Can finish first','有机会排第一')):
    best>places?t('Out of the top ','无法进入前 ')+places+t('',' 名'):
    worst<=places?t('Top '+places+' secured','确保前 '+places+' 名'):t('Top '+places+' possible','有机会进入前 '+places+' 名'))
  const grid=$('grid'),buttons=grid.querySelectorAll('button')
  buttons.forEach((b,j)=>{b.setAttribute('aria-pressed',j===x);b.tabIndex=j===x?0:-1})
  const item=buttons[x],box=$('gridbox')
  if(item.offsetLeft<box.scrollLeft+35||item.offsetLeft+item.offsetWidth>box.scrollLeft+box.clientWidth)
    box.scrollLeft=item.offsetLeft-box.clientWidth/2
  explain()
  const ranks=$('ranks')
  ranks.replaceChildren(...schedules.map(p=>{
    const b=node('button',label(p.rank))
    b.onclick=()=>standings(p.rank)
    return b
  }))
  standings(preferred>=best&&preferred<=worst?preferred:current[side].rank)
  put('command','python checker.py league.json audit.json '+w)
}
function explain(){
  const a=side==='best',v=current[side],{teams,target:tgt,ties}=spec
  for(const id of ['best','worst'])$(id).setAttribute('aria-pressed',id===side)
  const b=v.blocks[block]
  $('browse').hidden=!b;$('math').hidden=!b
  const exp=$('explanation')
  if(!b){
    exp.textContent=a?t('First place is reachable. See the results below.','可以排在第一名，具体赛果见下方。'):
      t('Last place is reachable. See the results below.','可能排在最后一名，具体赛果见下方。')
    return
  }
  const list=b.teams.map(team).join(zh?'、':', ')
  const unit=a?t('wins','胜场'):t('losses','负场')
  const text=a?t('To finish higher, more rivals would have to stay behind.','要排得更高，就要让更多对手排在本队之后。'):
    t('To finish lower, more rivals would have to get ahead.','要排得更低，就要让更多对手排在本队之前。')
  const need=a?teams.length-v.rank+1:v.rank
  const threshold=teams[tgt].wins+w+Number(ties==='favor')
  const lead=a?t('To stay behind, each must finish on at most ','每队最终至多 ')+(threshold-1)+t(' wins.',' 胜才能排在本队之后。'):
    t('To get ahead, each must reach ','每队至少 ')+threshold+t(' wins.',' 胜才能排在本队之前。')
  const detail=b.capacity<0?t('At least one team already fails this condition.','至少一队已经无法满足这个条件。'):
    t('Together they must take at least '+b.forced+' more '+unit+', but can absorb only '+b.capacity+'.',
    '这些队合计至少还要承担 '+b.forced+' 个'+unit+'，允许的总数却只有 '+b.capacity+'。')
  exp.replaceChildren(node('b',list),node('span',lead+' '+detail))
  put('group',(block+1)+' / '+v.blocks.length)
  $('back').disabled=block===0;$('forward').disabled=block+1===v.blocks.length
  put('coverage',t('Every group of '+need+' rivals contains a blocked subset.','任取 '+need+' 个对手，都包含一个不满足条件的子集。'))
  let own=0,internal=0
  for(const [i,j,g] of spec.games){
    if(b.teams.includes(i)&&b.teams.includes(j))internal+=g
    if(i===tgt&&b.teams.includes(j)||j===tgt&&b.teams.includes(i))own+=g
  }
  const cap=a?w:model.left[tgt]-w
  const terms=b.teams.map(i=>team(i)+' ('+(a?threshold-1-teams[i].wins:teams[i].wins+model.left[i]-threshold)+')').join(' + ')
  $('steps').replaceChildren(node('p',text+' '+t('Each internal game assigns one win and one loss.','每场内部比赛都产生一胜一负。')),
    node('p',t('Forced '+unit,'必需'+unit)+' = '+internal+' + max(0, '+own+' − '+cap+') = '+b.forced),
    node('p',t('Group limit','合计上限')+' = '+terms+' = '+b.capacity),
    node('p',t('The second term counts meetings with the selected team beyond its own '+unit+'. The proof file lists all blocking subsets used here.',
      '第二项计算与本队交手时，超过本队指定'+unit+'的部分。证明文件列出用到的全部子集。')))
}
function standings(r){
  rank=r
  const path=schedules.find(x=>x.rank===rank)
  const {teams,target,ties}=spec
  Array.from($('ranks').children,(b,i)=>b.setAttribute('aria-pressed',schedules[i].rank===rank))
  const order=teams.map((_,i)=>i).sort((a,b)=>path.final[b]-path.final[a]||
    (Number(b===target)-Number(a===target))*(ties==='favor'?1:-1)||a-b)
  function row(values,hi=false){
    const tr=node('tr','',hi?'focus':'')
    for(const v of values)tr.append(node('td',v))
    return tr
  }
  $('scores').replaceChildren(...order.map(i=>row([team(i),teams[i].wins,model.left[i],path.final[i]-teams[i].wins,path.final[i]],i===target)))
  const games=spec.games.map(([a,b,c],j)=>row([team(a),path.series[j],c-path.series[j],team(b)],a===target||b===target))
  teams.forEach(({other},i)=>{if(other)games.push(row([team(i),path.other[i],other-path.other[i],team(null)],i===target))})
  $('results').replaceChildren(...games)
  $('results').closest('table').hidden=!games.length
}
function buttons(){
  if(!fixtures.length)return
  const [a,b]=fixtures[Number($('game').value)]
  put('aWins',team(a)+t(' wins',' 胜'))
  put('bWins',b===null?team(a)+t(' loses',' 负'):team(b)+t(' wins',' 胜'))
}
function showError(e){
  $('notice').hidden=false
  put('notice',t('Unchanged · ','未应用 · ')+e.message)
}
function decide(aWins){
  const [a,b]=fixtures[Number($('game').value)],winner=aWins?a:b
  try{
    const next=simulate(spec,a,b,winner)
    history.push({spec,w})
    load(next,Math.max(0,w-Number(winner===spec.target)))
  }catch(e){showError(e)}
}
$('game').onchange=buttons
$('aWins').onclick=()=>decide(true)
$('bWins').onclick=()=>decide(false)
$('undo').onclick=()=>{
  const v=history.pop()
  load({...v.spec,target:spec.target,places:spec.places,ties:spec.ties},v.spec.target===spec.target?v.w:w)
}
$('reset').onclick=()=>start(saved,source)
$('team').onchange=()=>load({...spec,target:Number($('team').value)})
$('places').onchange=()=>load({...spec,places:Number($('places').value)},w)
$('ties').onchange=()=>load({...spec,ties:$('ties').value},w)
$('wins').oninput=()=>select(Number($('wins').value))
for(const s of ['best','worst'])$(s).onclick=()=>{side=s;block=0;explain();standings(current[s].rank)}
$('back').onclick=()=>{block--;explain()}
$('forward').onclick=()=>{block++;explain()}
$('preset').onchange=()=>{
  const key=$('preset').value
  start(examples[key],key)
}
$('lang').onclick=()=>{
  zh=!zh
  document.documentElement.lang=t('en','zh-CN')
  document.title=t('RankDugout · Standings explorer','RankDugout · 名次推演')
  $('lang').lang=t('zh-CN','en');put('lang',t('简体中文','English'))
  for(const [n,en] of words)n.textContent=t(en,n.dataset.zh)
  presets();render()
}
// Keep the draft separate. Only Apply replaces the active league.
let draft
function field(value,id,label){
  const input=node('input')
  input.id=id;input.value=value
  input.setAttribute('aria-label',label)
  if(typeof value==='number')input.inputMode='numeric'
  return input
}
function integer(input){
  if(!/^(0|[1-9]\d{0,4})$/.test(input.value)){
    input.focus()
    throw Error(t('Enter a nonnegative integer.','请填写非负整数。'))
  }
  return Number(input.value)
}
function sheetValue(){
  const teams=draft.teams.map((_,i)=>({
    name:$('name'+i).value,wins:integer($('won'+i)),other:integer($('out'+i))
  }))
  const games=[]
  for(let i=0;i<teams.length;i++)for(let j=i+1;j<teams.length;j++){
    const count=integer($('pair'+i+'-'+j))
    if(count)games.push([i,j,count])
  }
  return {...draft,teams,games}
}
function totals(){
  const names=draft.teams.map((_,i)=>$('name'+i).value)
  const left=names.map((_,i)=>Number($('out'+i).value))
  names.forEach((name,i)=>{
    put('row'+i,name);put('col'+i,name)
    for(let j=i+1;j<names.length;j++){
      const item=$('pair'+i+'-'+j)
      item.setAttribute('aria-label',name+' / '+names[j])
      left[i]+=Number(item.value);left[j]+=Number(item.value)
    }
  })
  left.forEach((v,i)=>put('left'+i,Number.isSafeInteger(v)?v:'?'))
}
function drawSheet(){
  const {teams,games}=draft
  $('add').disabled=teams.length>=16
  $('drop').disabled=teams.length<=2
  const counts=new Map(games.map(([i,j,v])=>[i+'-'+j,v]))
  const header=node('tr')
  header.append(node('th',t('Games','交手')))
  $('pairs').replaceChildren(header)
  $('roster').replaceChildren()
  teams.forEach(({name,wins,other},i)=>{
    const tr=node('tr'),gamesRow=node('tr')
    const col=node('th'),title=node('th')
    col.id='col'+i;title.id='row'+i;title.scope='row'
    header.append(col);gamesRow.append(title)
    for(const [val,id,label] of [[name,'name',t('Name','队名')],[wins,'won',t('Wins','胜场')],[other,'out',t('Outside','对外')]]){
      const td=node('td')
      td.append(field(val,id+i,label+' '+(i+1)))
      tr.append(td)
    }
    const total=node('td')
    total.id='left'+i;tr.append(total)
    $('roster').append(tr)
    teams.forEach((_,j)=>{
      const td=node('td')
      if(j>i){
        const key=i+'-'+j
        td.append(field(counts.get(key)??0,'pair'+key,''))
      }else td.textContent='–'
      gamesRow.append(td)
    })
    $('pairs').append(gamesRow)
  })
  totals()
}
$('sheet').oninput=totals
function attempt(fn){
  put('problem','')
  try{fn()}catch(e){put('problem',e.message)}
}
function display(raw){
  $('sheet').hidden=raw;$('raw').hidden=!raw
  $('formView').setAttribute('aria-pressed',!raw)
  $('rawView').setAttribute('aria-pressed',raw)
  if(raw)$('json').value=JSON.stringify(draft,null,2)
  else drawSheet()
}
$('rawView').onclick=()=>attempt(()=>{
  if($('raw').hidden){draft=sheetValue();display(true)}
})
$('formView').onclick=()=>attempt(()=>{
  if($('sheet').hidden){draft=parse($('json').value);display(false)}
})
$('add').onclick=()=>attempt(()=>{
  draft=sheetValue()
  let i=draft.teams.length+1
  while(draft.teams.some(v=>v.name.toLowerCase()==='team '+i))i++
  draft.teams.push({name:'Team '+i,wins:0,other:0})
  drawSheet()
  $('name'+(draft.teams.length-1)).focus()
})
$('drop').onclick=()=>attempt(()=>{
  draft=sheetValue()
  draft.teams.pop()
  const n=draft.teams.length
  draft.games=draft.games.filter(([,j])=>j<n)
  draft.target=Math.min(draft.target,n-1)
  draft.places=Math.min(draft.places,n)
  drawSheet()
})
$('edit').onclick=()=>{
  ticket++
  draft=structuredClone(spec)
  put('problem','')
  display(false)
  $('editor').showModal()
}
$('cancel').onclick=()=>$('editor').close()
$('apply').onclick=()=>attempt(()=>{
  const value=$('raw').hidden?JSON.stringify(sheetValue()):$('json').value
  start(parse(value),'file')
  $('editor').close()
})
$('open').onclick=()=>$('file').click()
$('file').onchange=async()=>{
  const f=$('file').files[0];$('file').value=''
  if(!f)return
  const id=++ticket
  try{
    if(f.size>maxBytes)throw Error(t('File exceeds 16 KiB','文件超过 16 KiB'))
    const text=new TextDecoder('utf8',{fatal:true}).decode(await f.arrayBuffer())
    if(ticket===id)start(parse(text),'file')
  }catch(e){if(ticket===id)showError(e)}
}
for(const [id,name] of Object.entries({league:'league.json',audit:'audit.json',bounds:'bounds.csv',resultsFile:'results.csv',paths:'paths.json'})){
  $(id).onclick=()=>{
    const type=name.endsWith('.json')?'application/json':'text/csv;charset=utf-8',a=node('a')
    a.href=URL.createObjectURL(new Blob([outputs(current)[name]],{type}));a.download=name;a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),8000)
  }
}
start(saved,source)
