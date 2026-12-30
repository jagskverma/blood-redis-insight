// Real AppKit control events. Only the disposable auth fixture on port 36584.
import {openNative} from './controls.mjs'
import {spawn,execFileSync} from 'node:child_process'
import {readFileSync,readdirSync,mkdtempSync,mkdirSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import assert from 'node:assert/strict'
process.env.CURRENT_LAB_OFFSCREEN='1'
const redis='lab/redis-7.2.7/src/', port=36584, password=randomBytes(18).toString('hex')
const cwd=mkdtempSync('lab/native-qa-'),out='evidence/optimized/'
mkdirSync(out,{recursive:true})
let server,d
const cli=(...args)=>execFileSync(redis+'redis-cli',['-p',String(port),...args],{env:{...process.env,REDISCLI_AUTH:password}}).toString().trim()
async function start(){
 server=spawn(redis+'redis-server',['--bind','127.0.0.1','--port',String(port),'--save','','--appendonly','no','--dir',process.cwd()+'/'+cwd,'--dbfilename','ui-only.rdb','--requirepass',password])
 await new Promise((ok,no)=>{server.once('exit',no);server.stdout.on('data',data=>{if(data.toString().includes('Ready to accept'))ok()})})
 assert(cli('INFO','server').includes('process_id:'+server.pid+'\r\n'))
 assert.equal(cli('DBSIZE'),'0')
}
async function launch(){
 const id=cli('INFO','server').match(/^run_id:(\w+)/m)[1]
 d=await openNative({cwd,port,id,secret:password,exe:process.env.CURRENT_BIN||'current'})
}
const send=(...a)=>d.send(...a)
const shot=name=>d.shot(out+name+'.png')
async function close(){d.app.stdin.end();await once(d.app,'exit')}
try{
 await start()
 cli('set','qa:title','<script>test</script>','EX','600')
 for(let args of [['hset','qa:hash','field','example'],['lpush','qa:list','entry'],['sadd','qa:set','member'],['zadd','qa:zset','17','winner'],['xadd','qa:stream','*','flag','seen']])cli(...args)
 for(let i=0;i<3;i++)cli('mset',...Array.from({length:100},(_,j)=>['product:'+(i*100+j),'fixture']).flat())
 await launch()
 assert.equal(d.ready.profiles,0)
 assert.match((await send('wrong')).status,/rejected/)
 let page=await send('connect')
 assert.equal(page.screen,1)
 assert.equal(page.visible,false)
 assert(page.rows>=200)
 await shot('keys')
 // Read actual AppKit cells after reuse, including the bottom of a long page.
 const checkRow=async (index,expected)=>{
  await send('scroll','',{index})
  for(let i=0;i<20;i++){
   await new Promise(resolve=>setTimeout(resolve,25))
   const cell=await send('readRow','',{index})
   if(cell.rendered===expected)return
  }
  assert.fail('Incorrect rendered key at row '+index)
 }
 for(const index of [0,page.rows-1,37,0])await checkRow(index,page.keys[index].name)
 const repeat=await send('browse')
 assert.equal(repeat.keys.length,page.keys.length)
 for(const [i,key] of repeat.keys.entries()){
  const old=page.keys[i]
  if(key.name==='qa:title'){
   assert(+key.ttl>0&&+key.ttl<=+old.ttl)
   assert.deepEqual({...key,ttl:old.ttl},old)
  }else assert.deepEqual(key,old)
 }
 let last=await send('next')
 assert.equal(page.rows+last.rows,306)
 assert.match(last.cursor,/End of scan/)
 let filtered=await send('filter','qa:*',{kind:'hash',index:500})
 assert.deepEqual(filtered.keys.map(x=>x.name),['qa:hash'])
 await checkRow(0,'qa:hash')
 assert.match((await send('row')).value,/example/)
 assert.equal((await send('back')).rows,1)
 for(let [k,v] of Object.entries({hash:'example',list:'entry',set:'member',zset:'winner',stream:'seen',title:'<script>test</script>'})){
  let key=await send('inspect','qa:'+k)
  assert.equal(key.screen,4)
  assert(key.value.includes(v))
  assert.equal(key.canEdit,k==='title')
  if(k!=='title')await send('back')
 }
 await shot('inspector')
 assert.match((await send('save','requires confirmation')).status,/Confirm/)
 cli('set','qa:title','concurrent','KEEPTTL')
 assert.match((await send('save','stale',{confirm:true})).status,/Nothing saved/)
 assert.equal(cli('get','qa:title'),'concurrent')
 await send('back')
 await send('inspect','qa:title')
 assert.match((await send('save','edited\nvalue',{confirm:true})).status,/Changes saved/)
 assert.equal(cli('get','qa:title'),'edited\nvalue')
 assert(+cli('TTL','qa:title')>0)
 await send('back')
 assert.match((await send('inspect','qa:missing')).status,/not found/)
 cli('set','qa:big','x'.repeat(6000))
 assert.equal((await send('inspect','qa:big')).canEdit,false)
 await send('back')
 execFileSync(redis+'redis-cli',['-p',String(port),'-x','SET','qa:binary'],{input:Buffer.from([0,255]),env:{...process.env,REDISCLI_AUTH:password}})
 let binary=await send('inspect','qa:binary')
 assert(!binary.canEdit&&binary.value.startsWith('0x'))
 await send('work')
 assert.equal((await send('run','GET qa:title')).value,'edited\nvalue')
 await shot('workbench')
 assert.match((await send('run','FLUSHALL')).value,/listed read/)
 assert.equal(cli('DBSIZE'),'308')
 await send('growth')
 assert.match((await send('capture')).history,/Baseline/)
 cli('set','qa:title','x'.repeat(2000))
 assert.match((await send('capture')).history,/Change over/)
 await shot('growth')
 for(let file of readdirSync(cwd+'/.current')){
  const text=readFileSync(cwd+'/.current/'+file,'utf8')
  assert(!text.includes(password)&&!text.includes('edited')&&!text.includes('xxxx')&&!text.includes('qa:title'))
 }
 server.kill()
 await once(server,'exit')
 assert.match((await send('browse')).status,/unavailable/)
 await start()
 assert.equal((await send('browse')).rows,0)
 await close()
 await launch()
 assert.equal(d.ready.profiles,1)
 await shot('profiles')
 assert.equal((await send('saved')).name,'QA')
 assert.equal((await send('connect')).screen,1)
 assert.match((await send('growth')).history,/Change over/)
 assert.match((await send('disconnect')).status,/Disconnected/)
 await close()
 console.log('PASS native AppKit buttons, visible cells after scrolling and refresh, table selection, auth failure, reconnect, profile reload, cursor, type + glob, six types, missing/binary/long values, literal markup, confirmation, stale edit, multiline edit, TTL preservation, read-only queries, summary privacy and reload, disconnect')
}finally{if(server&&server.exitCode===null)server.kill();if(d&&d.app.exitCode===null)d.app.kill()}
