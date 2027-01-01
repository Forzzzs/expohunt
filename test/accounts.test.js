import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,scryptSync} from 'node:crypto';
import login from '../api/login.js';

test('Sandi stand terpisah dari Webdev dan sandi lama tidak berlaku lagi',async t=>{
 t.mock.method(Date,"now",()=>Date.parse("2027-01-11T07:00:00+07:00"));
 const account=(id,pw)=>{
   const salt=randomBytes(16).toString('hex');
   return {id,salt,hash:scryptSync(pw,salt,32).toString('hex')};
 };
 const saved=process.env;
 t.after(()=>{process.env=saved});
 process.env={...saved,EXPO_GATEWAY:'test',EXPO_ACCOUNTS:JSON.stringify([account(1,'old'),account(13,'admin')]),HUNT_STAND_ACCOUNTS:JSON.stringify([account(1,'new'),account(13,'wrong')])};
 const request=t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({status:200,data:{}})}));
 async function verify(booth,password){
   const req={url:'/api/login',method:'POST',headers:{host:'test.local',origin:'https://test.local','content-type':'application/json','x-campus':'1'},body:{booth,password}};
   await login(req,{setHeader(){},writeHead(){},end(){}});
   return JSON.parse(request.mock.calls.at(-1).arguments[1].body).verifiedId;
 }
 assert.equal(await verify(1,'new'),1);
 assert.equal(await verify(1,'old'),null);
 assert.equal(await verify(13,'admin'),13);
 assert.equal(await verify(13,'wrong'),null);
 delete process.env.HUNT_STAND_ACCOUNTS;
 await verify(1,'old');
 assert.equal(request.mock.callCount(),4);
});
