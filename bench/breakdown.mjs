import {openNative} from './controls.mjs'
import {readFileSync} from 'node:fs'
import {execFileSync as run} from 'node:child_process'
const exe=process.argv[2]||'current'
const d=await openNative({exe,id:readFileSync('lab/runid','utf8').trim()})
const pid=String(d.app.pid)
const wait=ms=>new Promise(r=>setTimeout(r,ms))
try {
 for(let op of ['start','connect','inspect','growth']){
 if(op!=='start')await d.send(op,'user:record:420000')
 for(let t of [800,3700]){
 await wait(t)
 let file='lab/'+exe+'-'+op+t+'.json'
 run('footprint',['-f','bytes','-j',file,'-p',pid])
 let datum=JSON.parse(readFileSync(file))
 let p=datum.processes[0]
 console.log(op,t,(p.footprint/1048576).toFixed(1),(p.auxiliary.phys_footprint_peak/1048576).toFixed(1),Object.entries(p.categories).sort((a,b)=>b[1].dirty-a[1].dirty).slice(0,7).map(([k,v])=>[k,(v.dirty/1048576).toFixed(1)]))
 }
 }
}finally{d.app.stdin.end()}
