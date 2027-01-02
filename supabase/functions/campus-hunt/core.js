import {randomInt,randomBytes,createHash} from 'node:crypto';


const validId=n=>Number.isInteger(n)&&n>=1&&n<=12;
const validKey=k=>typeof k==='string'&&/^[a-f0-9]{32}$/.test(k);
const hash=x=>createHash('sha256').update(x).digest('hex');
const error=(status,message)=>({status,data:{error:message}});
const ok=(data,cookie)=>({status:200,data,cookie});
const fields='code,booth,issued,classId AS "classId",redeemed,round_id AS "round"';
const normalize=row=>({...row,issued:+row.issued,redeemed:row.redeemed===null?null:+row.redeemed});
const empty=()=>Array(12).fill(0);
const classesFor=mask=>Array.from({length:12},(_,i)=>i+1).filter(i=>mask & (1<<(i-1)));
const classMask=list=>list.reduce((m,n)=>m|(1<<(n-1)),0);
const stale=()=>error(409,'Sesi sudah berubah. Periksa sesi terbaru sebelum melanjutkan.');
const duration=40*60_000, grace=10*60_000;
export function createService({transaction,trial=false,clock=Date.now}){
 return async function execute({path,body={},token='',ip='',staff=false,verifiedId=null,withPanel=false}){
  // Public requests never receive counts, tickets, or staff metadata.

  const {booth,code,classId,key,round}=body;
  if(path==='login'&&(!(validId(booth)||booth===13)))return error(400,'Periksa akun panitia.');
  if(path==='redeem'&&(!validId(classId)||!validKey(key)||typeof code!=='string'||!/^\d{5}$/.test(code)))return error(400,'Periksa kelas dan isi 5 digit kode.');
  const sid=hash(token);
  return transaction(path,async query=>{
   const one=async(sql,...params)=>(await query(sql,...params))[0];
   const now=clock();
   const sessions=async()=>query('SELECT id,session_no,class_mask,ends_at,paused_at,revision FROM rounds WHERE ends_at IS NOT NULL ORDER BY id DESC');
   function timeline(rows){
    const active=rows[0];
    const timer=(r,i)=>({
      sessionNo:rows.length-i, endsAt:+r.ends_at,
      classes:classesFor(r.class_mask),
      pausedAt:r.paused_at===null?null:+r.paused_at,
      claimUntil:+r.ends_at+grace
    });
    const previous=rows[1];
    // Webdev may group the 12 classes into any number of sessions.
    const covered=rows.reduce((mask,r)=>mask|r.class_mask,0);
    const finished=covered===0xfff && rows.every(r=>r.paused_at===null && now>=+r.ends_at+grace);
    return {now,finished,active:active?timer(active,0):null,
      previous:previous&&now<+previous.ends_at+grace?timer(previous,1):null};
   }
   const publicState=async()=>ok({trial,clock:timeline(await sessions())});
   if(path==='state'&&!staff)return publicState();
   const settings=async()=>{
    const rows=await sessions(),active=rows[0],mask=active?.class_mask??0;
    const prior=rows.slice(1).reduce((m,r)=>m|r.class_mask,0);
    return {round:active?.id??0,sessionNo:rows.length,mask,classes:classesFor(mask),prior,
      revision:active?.revision??0,clock:timeline(rows)};
   };
   const loadPanel=async id=>{
    const info=await settings(),active=info.round,board=empty();
    for(const r of await query('SELECT classId AS "classId",count(*) AS n FROM tickets WHERE classId IS NOT NULL AND round_id IN (SELECT id FROM rounds WHERE ends_at IS NOT NULL) GROUP BY classId'))board[r.classId-1]=Number(r.n);
    if(id===13){
     const counts=empty();
     for(const r of await query('SELECT booth,count(*) AS n FROM tickets WHERE round_id=? GROUP BY booth',active))counts[r.booth-1]=Number(r.n);
     return {trial,board,...info,admin:{counts}};
    }
    const rows=(await query('SELECT '+fields+' FROM tickets WHERE booth=? AND round_id=? ORDER BY slot DESC',id,active)).map(normalize);
    return {trial,board,clock:info.clock,round:active,sessionNo:info.sessionNo,classes:info.classes,pj:{id,rows,total:rows.length,used:rows.filter(r=>r.classId!==null).length}};
   }
   if(path==='login'||path==='redeem'){
    const minute=Math.floor(now/60000),bucket=hash(path+':'+ip+':'+minute);
    const meter=await one('INSERT INTO throttles(bucket,attempts,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=throttles.attempts+1 RETURNING attempts',bucket,(minute+1)*60000);
    if(meter.attempts>(path==='login'?18:30))return error(429,'Terlalu banyak percobaan. Tunggu sampai menit berikutnya.');
    if(randomInt(40)===0)await query('DELETE FROM throttles WHERE expires<?',now);
    const discount=()=>query('UPDATE throttles SET attempts=attempts-1 WHERE bucket=?',bucket);
    if(path==='login'){
     if(verifiedId!==booth)return error(401,'Akun atau kata sandi salah.');
     await discount();
     await query('DELETE FROM logins WHERE sid=? OR expires<=?',sid,now);
     const raw=randomBytes(32).toString('hex');
     await query('INSERT INTO logins(sid,account,expires) VALUES(?,?,?)',hash(raw),booth,now+43200000);
     return ok(withPanel?{id:booth,panel:await loadPanel(booth)}:{id:booth},raw);
    }
    // Look up the original session even if another session is already underway.
    const issued=await one(`SELECT t.round_id,r.class_mask,r.ends_at,r.paused_at
        FROM tickets t JOIN rounds r ON r.id=t.round_id
        WHERE t.code=? AND r.ends_at IS NOT NULL`,code);
    if(!issued)return error(404,'Kode tidak ditemukan. Periksa kode dari penjaga stand.');
    if(!(issued.class_mask & (1<<(classId-1))))return error(403,'Kode hanya berlaku untuk kelas pada sesi asalnya.');
    if(issued.paused_at!==null)return error(409,'Sesi dijeda. Coba lagi setelah Webdev melanjutkan sesi.');
    if(now>=+issued.ends_at+grace)return error(410,'Kode hangus. Batas klaim 10 menit sudah lewat.');
    // Shared transaction lock protects the clock. Conditional update awards one point.
    const row=await one('UPDATE tickets SET classId=?,redeemed=?,claimKey=? WHERE code=? AND round_id=? AND classId IS NULL RETURNING '+fields,classId,now,key,code,issued.round_id)
      ||await one('SELECT '+fields+' FROM tickets WHERE code=? AND classId=? AND claimKey=?',code,classId,key);
    if(!row)return error(409,'Kode sudah diklaim. Gunakan kode lain.');
    await discount();
    return ok({code:row.code,booth:row.booth,classId:row.classId});
   }
   if(path==='logout'){await query('DELETE FROM logins WHERE sid=?',sid);return ok({ok:true},'')}
   const id=(await one('SELECT account FROM logins WHERE sid=? AND expires>?',sid,now))?.account;
   if(!id)return path==='state'?publicState():error(401,'Masuk kembali sebagai panitia.');
   if(path==='state')return ok(await loadPanel(id));
   // Session configuration and issuance share one transaction lock.
   if(path==='advance'||path==='configure'){
    if(id!==13)return error(403,'Hanya WEBDEV yang bisa mengatur sesi.');
    const info=await settings(),list=body.classes;
    if(round!==info.round||body.expectedMask!==info.mask||body.revision!==info.revision)return stale();
    const active=info.clock.active;
    const paused=active&&active.pausedAt!==null;
    const live=active&&(paused||now<active.endsAt);
    if(path==='configure'&&['pause','resume'].includes(body.action)){
     if(!live||paused!==(body.action==='resume'))return stale();
     if(paused){
      await query('UPDATE rounds SET ends_at=?,paused_at=NULL,revision=revision+1 WHERE id=?',active.endsAt+now-active.pausedAt,round);
     }else{
      await query('UPDATE rounds SET paused_at=?,revision=revision+1 WHERE id=?',now,round);
     }
     return ok({round});
    }
    const edit=path==='configure';
    if(edit?(!live||body.action!=='edit'):(live||body.action!=='start'))return stale();
    if(!Array.isArray(list)||!list.length||list.length>12||!list.every(validId)||new Set(list).size!==list.length)return error(400,'Pilih kelas untuk sesi ini.');
    const mask=classMask(list);
    if(mask & (info.prior|(edit?0:info.mask)))return error(409,'Kelas sudah terdaftar pada sesi lain.');
    if(edit){
     if(await one('SELECT 1 FROM tickets WHERE round_id=? LIMIT 1',round))return error(409,'Kelas sudah dikunci karena kode telah terbit.');
     await query('UPDATE rounds SET class_mask=?,revision=revision+1 WHERE id=?',mask,round);
    }else{
     // Historical IDs stay reserved. Display numbering starts at 1 for timed rounds.
     const row=await one(`INSERT INTO rounds(id,started,session_no,class_mask,ends_at)
       SELECT COALESCE(MAX(id),0)+1,?,COALESCE(MAX(session_no),0)+1,?,? FROM rounds RETURNING id`,now,mask,now+duration);
     return ok({round:row.id});
    }
    return ok({round});
   }
   if(path==='issue'){
    if(!validId(id)||id!==booth)return error(403,'Gunakan akun stand yang sesuai.');
    if(!validKey(key))return error(400,'ID permintaan tidak valid.');
    const info=await settings(),active=info.clock.active;
    if(round!==info.round||!active)return stale();
    if(active.pausedAt!==null||now>=active.endsAt)return error(409,'Pembuatan kode hanya tersedia saat sesi berjalan.');
    const prior=await one('SELECT '+fields+' FROM tickets WHERE booth=? AND issueKey=?',id,key);
    if(prior)return prior.round===round?ok(normalize(prior)):stale();
    const slot=1+Number((await one('SELECT count(*) AS n FROM tickets WHERE round_id=? AND booth=?',round,id)).n);
    if(slot>10)return error(409,'Kuota 10 kode habis. Tunggu WEBDEV membuka sesi berikutnya.');
    const insert=n=>one('INSERT INTO tickets(code,booth,issued,issueKey,round_id,slot) VALUES(?,?,?,?,?,?) ON CONFLICT(code) DO NOTHING RETURNING '+fields,String(n),id,now,key,round,slot);
    for(let i=0;i<32;i++){
      const issued=await insert(randomInt(10000,100000));if(issued)return ok(normalize(issued));
    }
    const taken=new Set((await query('SELECT code FROM tickets')).map(t=>+t.code));
    const start=randomInt(90000);
    for(let i=0;i<90000;i++){
      const candidate=10000+(start+i)%90000;
      if(!taken.has(candidate))return ok(normalize(await insert(candidate)));
    }
    return error(409,'Semua kode lima digit telah diterbitkan.');
   }
   return error(404,'Permintaan tidak ditemukan.');
  });
 }
}
