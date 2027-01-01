import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import entry from '../api/entry.js';
import play from '../api/play.js';
import handle from '../lib/server.js';

function response() {
 return {writeHead(status,headers){this.status=status;this.headers=headers},end(body){this.body=body}};
}

test('Campus Hunt terkunci hingga 11 Januari 2027 tepat pukul 07.00 WIB',async t=>{
 const midnight=Date.UTC(2027,0,11);
 let now=midnight-1;
 t.mock.method(Date,'now',()=>now);
 for(const file of ['public/index.html','public/app.js'])assert.equal(existsSync(file),false);
 const page=response();
 entry({},page);
 assert.match(page.body,/countdown.js/);
 assert.match(page.body,/<p>akan dimulai dalam<\/p>/);
 assert.doesNotMatch(page.body,/Cara main|klaim kode|11 January|07[.]00|<time |api\/play/);
 assert.match(page.headers['Cache-Control'],/no-store/);
 assert.equal(page.headers['X-Hunt-Time'],String(now));
 for(const name of ['state','advance','configure','login','logout','issue','redeem','play']){
   const res=response();
   await (name==='play'?play:handle)({url:'/api/'+name},res);
   assert.equal(res.status,423);
   assert.equal(JSON.parse(res.body).opensAt,midnight);
 }
 now=midnight;
 entry({},page);
 assert.match(page.body,/src="\/api\/play"/);
 assert.doesNotMatch(page.body,/countdown.js/);
 const script=response();
 play({},script);
 assert.equal(script.status,200);
 assert.match(script.body,/function refresh/);
});
