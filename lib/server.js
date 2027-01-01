import {locked} from "./opening.js";
import {apiHandler} from './http.js';
import {createHash,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
const endpoint='https://ryairdmdavqgdsohtkfd.supabase.co/functions/v1/expo-hunt';
const unavailable={status:503,data:{error:'Layanan belum tersedia. Coba lagi.'}};
async function execute({path,body,token,staff,ip}){
 if((path==='issue'||path==='advance'||path==='configure')&&!token)return {status:401,data:{error:'Masuk kembali sebagai panitia.'}};
 if(!process.env.EXPO_GATEWAY||!process.env.EXPO_ACCOUNTS)return unavailable;
 const {booth,code,classId,key,round,classes,expectedMask,action,revision}=body;
 let verifiedId=null;
 if(path==='login'&&typeof body.password==='string'&&body.password.length<=100){
   const accounts=booth===13?process.env.EXPO_ACCOUNTS:process.env.HUNT_STAND_ACCOUNTS;
   if(!accounts)return unavailable;
   const a=JSON.parse(accounts).find(a=>a.id===booth);
   if(a&&timingSafeEqual(await derive(body.password,a.salt,32),Buffer.from(a.hash,'hex')))verifiedId=booth;
 }
 const result=await fetch(endpoint,{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
  headers:{'x-region':'ap-southeast-1','Content-Type':'application/json','x-expo-gateway':process.env.EXPO_GATEWAY},
  body:JSON.stringify({path,body:{booth,code,classId,key,round,classes,expectedMask,action,revision},token,staff,verifiedId,withPanel:path==='login',
    ip:createHash('sha256').update(ip).digest('hex')})
 });
 if(!result.ok)return unavailable;
 return await result.json();
}
const handle=apiHandler(execute,{secure:true,vercel:true});
export default function handler(req,res){
 if(!locked(res))return handle(req,res);
}
