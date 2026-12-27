import {readFileSync,statSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {parse,outputs,maxBytes,solve} from './io.mjs'
import {examples} from './examples.mjs'
function input(file){
  const stat=statSync(file)
  if(!stat.isFile()||stat.size>maxBytes)throw Error('Expected a JSON file up to 16 KiB')
  return parse(new TextDecoder('utf8',{fatal:true}).decode(readFileSync(file)))
}
function main([action,file,w,dir,...rest]){
  if(rest.length)throw Error('Too many arguments')
  if(action==='demo'&&file===undefined){
    const {spec,wins,best,worst,possible,guaranteed}=solve(examples.east)
    return {team:spec.teams[spec.target].name,wins,best:best.rank,worst:worst.rank,possible,guaranteed,
      reasons:best.blocks.map(b=>({...b,teams:b.teams.map(i=>spec.teams[i].name)}))}
  }
  if(['plan','export','check'].includes(action)&&file&&/^(0|[1-9]\d?)$/.test(w)){
    const r=solve(input(file),Number(w))
    if(action==='plan'&&dir===undefined)return r
    if(action!=='plan'&&dir){
      const files=outputs(r)
      if(action==='export')mkdirSync(dir)
      else if(readdirSync(dir).length!==Object.keys(files).length)throw Error('Unexpected file count')
      for(const [name,body] of Object.entries(files)){
        const dst=join(dir,name)
        if(action==='export')writeFileSync(dst,body,{flag:'wx'})
        else if(statSync(dst).size!==Buffer.byteLength(body)||!readFileSync(dst).equals(Buffer.from(body)))
          throw Error('Mismatch '+name)
      }
      return {wins:r.wins,best:r.best.rank,worst:r.worst.rank,files:Object.keys(files)}
    }
  }
  throw Error('Use demo, plan JOB WINS, export JOB WINS NEW_DIR or check JOB WINS DIR')
}
try{console.log(JSON.stringify(main(process.argv.slice(2)),null,2))}catch(e){console.error(e.message);process.exitCode=2}
