// Chromium automation adapter. The Blood driver provides trial order, fixture and request plan.
import {openNative} from './controls.mjs'
import {chromium} from '../lab/node_modules/playwright-core/index.mjs'
import {spawn,execFileSync,execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {once} from 'node:events'
import {readFileSync,writeFileSync,openSync,closeSync,existsSync,mkdirSync} from 'node:fs'
import {performance} from 'node:perf_hooks'
import os from 'node:os'
import assert from 'node:assert/strict'
const [product,trial,dir,run]=process.argv.slice(2)
const plan=JSON.parse(readFileSync(dir+'/plan.json'))
const ri=product==='insight', file=dir+'/'+trial+'-'+product
const wait=ms=>new Promise(r=>setTimeout(r,ms))
let native,meter
const redis=(...a)=>execFileSync('lab/redis-7.2.7/src/redis-cli',['-p','36581',...a]).toString()
assert(redis('INFO','server').includes('run_id:'+run))
const cpu=()=>redis('INFO','cpu').split('\n').filter(x=>/^used_cpu_(sys|user):/.test(x)).reduce((s,x)=>s+Number(x.split(':')[1]),0)
const du=path=>Number(execFileSync('du',['-sk',path]).toString().split(/\s/)[0])
let app,browser,page,probe,interval,api,headers
let record={product,trial,load:os.loadavg(),rows:[],rss:[]}
let stage='start', sampling=false
async function memory(){
 if(sampling)return
 sampling=true
 try{
  let list=(await promisify(execFile)('ps',['-axo','pid=,ppid=,rss=,comm='])).stdout.trim().split('\n').map(l=>[...l.trim().split(/\s+/,3),l.includes('Renderer)')])
  const descendants=new Set([String(app.pid)])
  for(let j=0;j<5;j++)for(let [id,parent] of list)if(descendants.has(parent))descendants.add(id)
  let backend=0,renderer=0,helper=0,webContent=0
  for(let [id,,rss,isContent] of list){
   if(id==app.pid)backend+=+rss
   else if(descendants.has(id)){if(isContent)webContent+=+rss;else helper+=+rss}
  }
  record.rss.push({stage,backend,renderer,webContent,helper,total:backend+renderer+webContent+helper})
 } finally{sampling=false}
}
async function startup(){
 const t=performance.now()
 if(ri){
  app=spawn('bench/desktop.sh',[],{stdio:'ignore'})
  for(let i=0;i<400;i++){
   if(app.exitCode!==null)throw Error('desktop exited')
   try{
    let r=await fetch('http://127.0.0.1:36583/json/list')
    if((await r.json()).some(x=>x.type==='page'&&x.url.includes('renderer/index.html')))break
   }catch{}
   await wait(30)
  }
  browser=await chromium.connectOverCDP('http://127.0.0.1:36583')
  let context=browser.contexts()[0]
  page=context.pages().find(p=>p.url().includes('renderer/index.html'))
  await page.getByText('fixture',{exact:true}).first().waitFor({timeout:30000})
  record.startup=performance.now()-t
 }else{
  native=await openNative({id:run,exe:process.env.CURRENT_BIN||'current'})
  app=native.app
  record.executable=process.env.CURRENT_BIN||"current"
  assert.equal(native.ready.profiles,1)
  assert.equal(native.ready.screen,0)
  record.startup=performance.now()-t
 }
}
async function footprint(label){
 // Sample visibility outside the timed blocks. The unmodified earlier build did not log it.
 const state=ri?null:await native.send(label==='keys'?'readRow':'state')
 if(label==='keys'&&state?.rendered!==undefined)assert.equal(state.rendered,state.keys[0].name)
 const visible=ri?await page.evaluate(()=>document.visibilityState==='visible'):state.visible??null
 const list=execFileSync('/bin/ps',['-axo','pid=,ppid=,rss=,comm=']).toString().trim().split('\n').map(l=>l.trim().split(/\s+/,3).map(Number))
 const ids=new Set([app.pid])
 for(let i=0;i<6;i++)for(let [pid,ppid] of list)if(ids.has(ppid))ids.add(pid)
 const processes=[]
 for(let [pid,ppid,rss] of list)if(ids.has(pid)){
  const cmd=execFileSync('ps',['-ww','-p',String(pid),'-o','args=']).toString()
  let role=pid===app.pid?'main':cmd.match(/--utility-sub-type=([^\s]+)/)?.[1]||cmd.match(/--type=([^\s]+)/)?.[1]||'other'
  processes.push({pid,role,rss})
 }
 const path=file+'-'+label+'.footprint.json'
 execFileSync('/usr/bin/footprint',['-f','bytes','-j',path,...processes.flatMap(({pid})=>['-p',String(pid)])],{maxBuffer:8000000})
 const data=JSON.parse(readFileSync(path))
 assert(!data.errors.length)
 const groups={main:0,renderer:0,gpu:0,other:0}
 for(let p of processes){
  const info=data.processes.find(x=>x.pid===p.pid)
  p.privateBytes=Object.values(info.categories).reduce((n,m)=>n+m.dirty,0)
  p.footprint=info.footprint
  p.peak=info.auxiliary.phys_footprint_peak
  const group=p.role==='gpu-process'?'gpu':p.role in groups?p.role:'other'
  groups[group]+=p.privateBytes
 }
 const total=data['total footprint']
 record[label]={visible,processes,total,groups,shared:total-Object.values(groups).reduce((a,b)=>a+b,0),clean:data.summary.total.clean}
}
function beginMeter(){
 const fd=openSync(file+'.usage','w')
 meter=spawn('bin/lab',['watch',...record.profiles.processes.map(p=>String(p.pid))],{stdio:['ignore',fd,'inherit']})
 closeSync(fd)
}
async function endMeter(){
 assert.deepEqual(record.profiles.processes.map(p=>p.pid),record.after.processes.map(p=>p.pid))
 assert(meter.exitCode===null)
 meter.kill()
 await once(meter,'exit')
 meter=null
 const samples=readFileSync(file+'.usage','utf8').trim().split('\n').map(row=>row.split(' ').slice(1).map(Number))
 assert(samples.length>=300)
 record.sweeps=samples.length
 for(let kind of ['resident','physical']){
  const offset=kind==='resident'?0:1
  let peak=0
  for(let row of samples){
   const parts=record.profiles.processes.map((p,i)=>row[i*2+offset])
   const sum=parts.reduce((x,y)=>x+y,0)
   if(sum>peak){peak=sum;record[kind]={sum,parts}}
  }
 }
}
async function listView(){
 let keys
 if(ri){
  {
  let req=page.waitForRequest(r=>r.url().endsWith('/api/databases'))
  await page.reload()
  let r=await req, db=await (await r.response()).json()
  assert.equal(db.length,1);assert.equal(db[0].host,'127.0.0.1');assert.equal(db[0].port,36581)
  api=r.url()+'/'+db[0].id+'/'
  headers={'x-window-id':r.headers()['x-window-id'],'content-type':'application/json'}
  await page.getByText('fixture',{exact:true}).first().waitFor()
  }
  const isKeys=r=>new URL(r.url()).pathname.endsWith('/keys')&&r.request().method()==='POST'
  const first=page.waitForResponse(isKeys)
  await page.getByText('fixture',{exact:true}).first().click()
  let r=await first
  const btn=page.getByTestId('view-type-browser-btn')
  if(r.request().postDataJSON().count!==500){
   const switched=page.waitForResponse(isKeys,{timeout:9000})
   await btn.click({timeout:7000})
   r=await switched
  }
  const payload=r.request().postDataJSON()
  assert.equal(payload.count,500)
  let data=(await r.json())[0]
  keys=data.keys.map(k=>typeof k.name==="string"?k.name:Buffer.from(k.name.data).toString())
  await page.getByText(keys[0],{exact:true}).first().waitFor({timeout:9000})
 }else{
  const first=await native.send('connect')
  assert.equal(first.screen,1)
  let d=await native.send('filter','*',{index:500})
  keys=d.keys.map(k=>k.name)
  assert.equal(keys.length,d.rows)
 }
 assert(keys.length>=500)
 const ref=dir+'/view.json'
 if(existsSync(ref))assert.deepEqual(keys,JSON.parse(readFileSync(ref)))
 else writeFileSync(ref,JSON.stringify(keys))
 record.displayed=keys.length
}
async function operation(task){
 if(!ri){
  const response=await native.send(task.form.action,task.form.key||task.form.pattern||'')
  const ms=response.ns/1e6
  assert(!/rejected|unavailable|not found/i.test(response.status),response.status)
  if(task.name==='analysis')return {ms,result:response.history.match(/(\d+) usable draws/)?.[1]}
  if(task.name==='inspect'){
   assert.equal(response.screen,4)
   let [key,type,ttl,size,value]=response.selection
   return {ms,result:[[key,type,+ttl,+size,value]]}
  }
  assert.equal(response.screen,1)
  assert.equal(response.keys.length,response.rows)
  return {ms,result:response.keys.map(k=>[k.name,k.kind,+k.ttl,+k.bytes])}
 }
 return page.evaluate(async ({api,headers,task})=>{
  const t=performance.now()
  async function read(path){
   const r=await fetch(api+path,{method:'POST',headers,body:JSON.stringify(task.payload)})
   if(!r.ok)throw Error('Redis Insight '+path+' HTTP '+r.status)
   return r.text()
  }
  const a=await read(task.path)
  const b=task.extra?await read(task.extra):null
  const ms=performance.now()-t
  const d=JSON.parse(a)
  let result
  if(task.name==='analysis')result=d.progress.processed
  else result=b?[[d.name,d.type,d.ttl,d.size,JSON.parse(b).value]]:d[0].keys.map(k=>[k.name,k.type,k.ttl,k.size])
  return {ms,result}
 },{api,headers,task})
}
async function block(task){
 let warm=await operation(task)
 let expected=warm.result
 if(task.name!=='analysis'){
  assert(expected.length>0)
  assert(expected.every(([k,t,l,m])=>k&&t==='string'&&l===-1&&m>0),JSON.stringify(expected[0]))
  if(task.name==='inspect')assert.equal(expected[0][4],'v'.repeat(32))
  let ref=dir+'/'+task.name+'.json'
  if(existsSync(ref))assert.deepEqual(expected,JSON.parse(readFileSync(ref)))
  else writeFileSync(ref,JSON.stringify(expected))
 }else{
  if(ri)assert(expected>=2000,JSON.stringify(expected))
  else assert.equal(expected,'2000')
 }
 let times=[]
 const log=openSync(file+'-'+task.name+'.ping','w')
 probe=spawn('bin/lab',['ping',run],{stdio:['ignore',log,'inherit']})
 closeSync(log)
 await wait(8)

 stage=task.name
 let wall=performance.now(),before=cpu()
 for(let i=0;i<task.repeats;i++){
  let {ms,result}=await operation(task)
  assert.deepEqual(result,expected)
  times.push(ms)
 }
 let cpuMs=(cpu()-before)*1000
 record.rows.push({name:task.name,matched:task.name==='analysis'?expected:expected.length,times,cpuMs,wallMs:performance.now()-wall})
}
function disk(){return ri?[du('lab/ri-safe'),du('lab/electron-safe')]:[du('lab/native-app'),0]}
async function timed(task){await block(task);probe.kill();probe=null}
try{
 await startup()
 await wait(4500)
 await footprint("profiles")
 beginMeter()
 stage='idle'
 await memory()
 interval=setInterval(()=>memory().catch(()=>{}),85)
 record.diskStart=disk()
 const log=openSync(file+'-idle.ping','w')
 probe=spawn('bin/lab',['ping',run],{stdio:['ignore',log,'inherit']});closeSync(log)
 await wait(1100)
 probe.kill();probe=null
 stage="open"
 await listView()
 await wait(4500)
 await footprint("keys")
 for(let task of plan){
  if(!ri&&task.name==='analysis')await native.send('growth')
  await timed(task)
 }
 stage="settle"
 await wait(4500)
 await footprint("after")
 await endMeter()
 record.diskEnd=disk()
 writeFileSync(file+'.json',JSON.stringify(record,null,1))
 console.log(product,trial,record.startup.toFixed(1),record.rows.map(x=>[x.name,x.times.length,x.matched]))
}finally{
 clearInterval(interval)
 meter?.kill()
 probe?.kill()
 if(browser)await browser.close().catch(()=>{})
 for(let proc of [app])if(proc&&proc.exitCode===null){
  proc.kill();await Promise.race([once(proc,'exit'),wait(1200)]);if(proc.exitCode===null&&proc.signalCode===null)proc.kill('SIGKILL')
 }
}
