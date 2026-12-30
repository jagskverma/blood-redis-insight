import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {copyFileSync} from 'node:fs'
export async function openNative({cwd='lab/native-app',port=36581,id,secret='',exe='current'}){
 const app=spawn(process.cwd()+'/bin/'+exe,['--lab',String(port),id],{cwd,stdio:['pipe','pipe','inherit'],env:{...process.env,CURRENT_LAB_PASSWORD:secret}})
 const it=createInterface({input:app.stdout})[Symbol.asyncIterator]()
 const recv=async()=>{
  let timeout
  try{
   const item=await Promise.race([it.next(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('AppKit response timeout')),15000)})])
   if(item.done)throw Error('AppKit process closed '+(app.signalCode??app.exitCode))
   return JSON.parse(item.value)
  } finally{clearTimeout(timeout)}
 }
 const send=async(action,value='',options={})=>{
  app.stdin.write(JSON.stringify({action,value,confirm:false,index:0,kind:'',...options})+'\n')
  return recv()
 }
 const shot=async path=>{await send('shot');copyFileSync(cwd+'/snapshot.png',path)}
 try{return {app,send,shot,ready:await recv()}}catch(e){app.kill();throw e}
}
