import postgres from 'npm:postgres@3.4.7'
import {createHash,timingSafeEqual} from 'node:crypto'
import {Buffer} from 'node:buffer'
import {createService} from './core.js'

const sql=postgres(Deno.env.get('SUPABASE_DB_URL')!,{prepare:false,max:2,idle_timeout:10,connect_timeout:6})
const transaction=(path:string,work:Function)=>sql.begin(path==='state'?'isolation level repeatable read read only':'',async tx=>{
  await tx.unsafe("SET LOCAL ROLE campex_runtime")
  await tx.unsafe("SET LOCAL search_path TO campex,pg_catalog")
  if(path==='advance'||path==='configure'||path==='issue')await tx.unsafe("SELECT pg_advisory_xact_lock(270712)")
  if(path==='redeem')await tx.unsafe('SELECT pg_advisory_xact_lock_shared(270712)')
  return work(async (s:string,...args:any[])=>{
    let i=0
    return await tx.unsafe(s.replaceAll('?',()=>'$'+(++i)),args)
  })
})
const execute=createService({transaction})
const expected=Buffer.from(Deno.env.get('HUNT_GATEWAY_SHA256') || '','hex')
Deno.serve(async req=>{
 const supplied=createHash('sha256').update(req.headers.get('x-expo-gateway')||'').digest()
 if(req.method!=='POST'||expected.length!==32||!timingSafeEqual(expected,supplied))return new Response(null,{status:401})
 try{
  return Response.json(await execute(await req.json()),{headers:{'Cache-Control':'no-store'}})
 }catch(e:any){
  console.error('campus-hunt',e.code,e.name)
  return new Response(null,{status:503})
 }
})
