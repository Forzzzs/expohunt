const $=s=>document.querySelector(s), action=$('#action'), side=$('#side'), modal=$('#dialog');
const paths={
 users:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1.5A4.5 4.5 0 0 1 6.5 14h5a4.5 4.5 0 0 1 4.5 4.5V20M16 5a3.5 3.5 0 0 1 0 6.5M19 14.5q3 .8 3 5"/>',
 store:'<path d="M3 10 5 4h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M9 10l1-6m5 6-1-6M4 13v7h16v-7M10 20v-4h4v4"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.8 2.8 0 1 1 4 2.6Q12 12.2 12 13.5M12 17h.01"/>',
 cup:'<path d="M6 4h12v6a6 6 0 0 1-12 0ZM6 6H2q0 6 4.5 6M18 6h4q0 6-4.5 6M12 16v4m-4 1h8"/>',
 down:'<path d="m6 9 6 6 6-6"/>',close:'<path d="m5 5 14 14M5 19 19 5"/>',
 eye:'<path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3"/>',
 check:'<path d="m4 12 5 5L20 6"/>',plus:'<path d="M5 12h14M12 5v14"/>',
 history:'<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l3 2"/>',
 ticket:'<path d="M2 5h20v4a3 3 0 0 0 0 6v4H2v-4a3 3 0 0 0 0-6ZM15 6v2m0 3v2m0 3v2"/>'
};
const icon=(name,size=19)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true">${paths[name]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const title=(name,text)=>`<div class="label"><span class="symbol ${name==='cup'?'gold':''}">${icon(name,24)}</span><h2>${text}</h2></div>`;
const numbers=Array.from({length:12},(_,i)=>i+1);
function place(rank){
 if(!rank||rank>3)return rank||'–';
 const [rim,fill,text]=[['#f2a01a','#ffd651','#9d5807'],['#a1aac1','#dce2ee','#566480'],['#db8149','#ffb885','#924319']][rank-1];
 return `<svg aria-label="Peringkat ${rank}" width="31" height="34" viewBox="0 0 32 36"><path fill="${rim}" d="M8 19 3 34l6-2 4 4 4-14 4 14 4-5 5 2-6-15Z"/><circle cx="16" cy="14" r="13" fill="${rim}"/><circle cx="16" cy="14" r="10" fill="${fill}" stroke="white" stroke-opacity=".65"/><text x="16" y="19" font-family="DM,sans-serif" font-weight="bold" font-size="14" fill="${text}" text-anchor="middle">${rank}</text></svg>`;
}

const number=n=>String(n).padStart(2,'0');
const time=stamp=>new Date(stamp).toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta',hour12:false});
const newKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
const isPJ=()=>location.hash?['#pj','#panitia'].includes(location.hash):['/pj','/panitia'].includes(location.pathname);
let selected=null,expanded=false,state=null,showRanks=false,epoch=0,busy=false,offline=false,readId=0,reading=false;
async function api(path,body){

 const options=body?{method:'POST',headers:{'Content-Type':'application/json','X-Campus':'1'},body:JSON.stringify(body)}:{};
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),16000);
 try{
  const res=await fetch('/api/'+path,{...options,signal:ctrl.signal});
  const result=await res.json();
  if(!res.ok)throw Object.assign(new Error(result.error),{status:res.status});
  return result;
 }catch(err){if(err.status)throw err;if(err.name==='AbortError')throw Error('Waktu tunggu habis. Silakan coba lagi.');throw Error('Koneksi terputus. Periksa jaringan lalu coba lagi.')}
 finally{clearTimeout(timer)}
}
const live=()=>`<span class="live ${offline?'off':''}">${offline?'Terputus':state?.clock?.finished?'Selesai':'Live'}</span>`;
function board(){
 const scores=state.board.map((score,i)=>({score,id:i+1})).sort((a,b)=>b.score-a.score||a.id-b.id);
 let rank=0;
 side.innerHTML=`<div class="line">${title('cup','Papan peringkat')}${live()}</div>
 <div class="scores">${scores.slice(0,expanded?12:5).map(({score,id},i)=>{
   if(i===0||scores[i-1].score!==score)rank=score?i+1:0;
   return `<div class="score ${rank&&rank<4?'r'+rank:'plain'}"><span class="place">${place(rank)}</span>XII-${id}<strong>${score}<small>poin</small></strong></div>`;
 }).join('')}</div><button class="more ${expanded?'up':''}" aria-expanded="${expanded}">${expanded?'Tampilkan lebih sedikit':'Lihat semua kelas'} ${icon('down',17)}</button>`;
 $('.more').onclick=()=>{expanded=!expanded;board();if(!expanded)side.scrollIntoView({block:'nearest'});$('.more').focus({preventScroll:true})}
}
function canClaim(id,now=serverTime()){
 const clock=state?.clock;
 return [clock?.active,clock?.previous].some(session=>
   session?.pausedAt===null&&now<session.claimUntil&&session.classes?.includes(id));
}
function updateClasses(now){
 if(selected===null){
  for(const button of action.querySelectorAll('.classBtn')){
   const disabled=!canClaim(+button.dataset.id,now);
   if(button.disabled!==disabled)button.disabled=disabled;
  }
  return;
 }
 const enabled=canClaim(selected,now);
 const again=$('#again');
 if(again&&again.disabled===enabled)again.disabled=!enabled;
 const input=$('#code');
 if(input&&!busy&&input.disabled===enabled){
  input.disabled=!enabled;
  $('form button').disabled=!enabled||input.value.length!==5;
  $('#availability').textContent=enabled?'':state?.clock?.active?.pausedAt!=null&&state.clock.active.classes?.includes(selected)
   ?'Sesi kelasmu sedang dijeda. Tunggu sampai sesi dilanjutkan.'
   :'Klaim kelas ini sudah ditutup. Pilih Ganti kelas untuk kembali.';
 }
}
function choose(){
 selected=null;
 action.innerHTML=title('users','Pilih kelasmu')+'<div class="classes">'+numbers.map(n=>`<button class="classBtn" data-id="${n}" disabled>XII-${n}</button>`).join('')+'</div>';
 updateClasses(serverTime());
 action.querySelectorAll('button').forEach(el=>el.onclick=()=>{
  if(!canClaim(+el.dataset.id))return;
  selected=+el.dataset.id;redeem();
 });
}
function redeem(){
 const id=selected,token=epoch;
 if(!canClaim(id))return choose();
 action.innerHTML=`<div class="line">${title('ticket','Klaim kode')}<button class="link" id="change">Ganti kelas</button></div>
 <p class="lead">Poin akan masuk ke <b>XII-${id}</b>. Pastikan kelasmu benar.</p>
 <form><label for="code">Kode 5 digit dari PJ</label><div class="digits"><input type="text" id="code" name="code" autocomplete="off" inputmode="numeric" maxlength="5" required pattern="[0-9]{5}" aria-describedby="err">${'<span aria-hidden="true"></span>'.repeat(5)}</div>
 <button class="primary" disabled>${icon('ticket',22)} Klaim kode</button><p role="alert" id="err" class="error"></p></form>
 <p id="availability" role="status"></p>
 <p class="footnote">Klaim paling lambat 10 menit setelah sesi kelasmu selesai.</p>`;
 $('#change').onclick=choose;
 const input=$('#code'),submit=$('form button'),err=$('#err');
 let key=newKey();
 function draw(){
   input.value=input.value.replace(/\D/g,'').slice(0,5);
   action.querySelectorAll('.digits span').forEach((el,i)=>{el.textContent=input.value[i]||'–';el.className=(input.value[i]?'filled ':'')+(i===Math.min(4,input.selectionStart)?'current':'')});
   submit.disabled=busy||!canClaim(id)||input.value.length!==5;
 }
 input.oninput=()=>{key=newKey();err.textContent='';draw()};input.onkeyup=input.onclick=draw;
 input.onpaste=e=>{e.preventDefault();input.value=e.clipboardData.getData('text').replace(/\D/g,'').slice(0,5);input.oninput()};
 draw();input.focus({preventScroll:true});
 $('form').onsubmit=async e=>{
   e.preventDefault();if(busy||!canClaim(id)||input.value.length!==5)return;
   busy=true;input.readOnly=true;submit.disabled=true;$('#change').disabled=true;err.textContent='';
   try{
     const r=await api('redeem',{classId:id,code:input.value,key});
     if(token!==epoch)return;
     action.innerHTML=`<div class="receipt" role="status"><div class="symbol">${icon('check',40)}</div><h2>+1 untuk XII-${id}!</h2><p>Kode <b>${r.code}</b> dari Stand ${number(r.booth)} berhasil diklaim.</p><button class="primary" id="again">Klaim kode lain</button></div><button class="link" id="change">Ganti kelas</button>`;
     $('#again').onclick=redeem;$('#change').onclick=choose;
   }catch(ex){if(token===epoch){err.textContent=ex.message;input.readOnly=false;submit.disabled=false;$('#change').disabled=false;input.select()}}
   finally{busy=false;if(token===epoch)updateClasses(serverTime());refresh()}
 }
}
function login(){
 action.innerHTML=`${title('store','Masuk panitia')}
 <form><label for="booth">Akun panitia</label><div class="field"><select id="booth" name="booth" autocomplete="username">${numbers.map(n=>`<option value="${n}">Stand ${number(n)}</option>`).join('')}<option value="13">WEBDEV</option></select>${icon('down')}</div>
 <label for="pass">Kata sandi</label><div class="field"><input id="pass" autocomplete="current-password" type="password" required placeholder="Masukkan kata sandi" maxlength="100"><button type="button" id="eye" aria-label="Tampilkan kata sandi">${icon('eye')}</button></div>
 <button class="primary" type="submit"><span aria-live="polite">Masuk</span></button><p class="error" role="alert" id="err"></p></form>`;
 const pass=$('#pass'),btn=$('.primary'),err=$('#err');
 $('#eye').onclick=()=>{pass.type=pass.type==='text'?'password':'text';$('#eye').setAttribute('aria-label',pass.type==='text'?'Sembunyikan kata sandi':'Tampilkan kata sandi')};
 $('form').onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const form=e.currentTarget,account=$('#booth'),eye=$('#eye'),label=btn.querySelector('span');
  const booth=Number(account.value),here=epoch;
  busy=true;readId++;reading=false;
  btn.disabled=pass.disabled=eye.disabled=account.disabled=true;
  form.setAttribute('aria-busy','true');
  btn.setAttribute('aria-busy','true');
  err.textContent='';label.textContent='Sedang masuk…';
  const hint=setTimeout(()=>{label.textContent='Masih menghubungkan…'},4500);
  try{
   const result=await api('login',{booth,password:pass.value});
   if(here!==epoch)return;
   clearTimeout(hint);
   label.textContent='Membuka panel…';
   const next=result.panel||await api('state?pj=1');
   if(here!==epoch)return;
   if(booth===13?!next.admin:next.pj?.id!==booth)throw Error('Sesi belum aktif. Silakan masuk kembali.');
   pass.value='';
   showRanks=false;issuance=null;offline=false;state=next;syncClock();
   drawStaff();
  }catch(ex){
   if(here===epoch)err.textContent=ex.message;
  }finally{
   clearTimeout(hint);busy=false;
   if(form.isConnected){
    btn.disabled=pass.disabled=eye.disabled=account.disabled=false;
    form.removeAttribute('aria-busy');btn.removeAttribute('aria-busy');
    label.textContent='Masuk';
    if(err.textContent)pass.focus();
   }
   if(here!==epoch&&isPJ())refresh();
  }
 }
}
let issuance=null;
function layout(double=false){
 $('.layout').classList.toggle('solo',!double);
 side.hidden=!double;
 if(!double)side.innerHTML='';
}
function signOut(){
 $('#logout').onclick=async()=>{
  if(busy)return;
  busy=true;
  try{await api('logout',{});issuance=null;route()}
  catch(e){$('#err').textContent=e.message}
  finally{busy=false;refresh()}
 };
}
const classNames=list=>list.map(n=>'XII-'+n).join(' · ');
function dashboard(p){
 const last=p.rows[0],round=state.round;
 const left=10-p.total;
 action.innerHTML=`<div class="line">${title('store','Stand '+number(p.id))}<button id="logout" class="link">Keluar</button></div>
 <div class="line quota"><b>${state.sessionNo?'Sesi '+state.sessionNo:'Menunggu sesi 1'}</b><span>${left} dari 10 kode tersisa</span></div>
 <div class="sessionClasses">${classNames(state.classes)}</div>
 <div class="meter" aria-hidden="true">${Array.from({length:10},(_,i)=>'<span class="'+(i<p.total?'filled':'')+'"></span>').join('')}</div>
 <div class="stub"><p>Kode terakhir</p><strong>${last?.code||'– – – – –'}</strong><p>${!last?'Belum ada kode di sesi ini.':last.classId?'Diklaim XII-'+last.classId+' · '+time(last.redeemed)+' WIB':(phase()==='closed'?'Hangus · ':'Menunggu klaim · ')+time(last.issued)+' WIB'}</p></div>
 <button class="primary" id="issue" ${!left||offline||phase()!=='running'?'disabled':''}>${offline?'Menunggu koneksi':phase()!=='running'?phase()==='paused'?'Sesi dijeda':'Menunggu Webdev':left?icon('plus',22)+' Buat kode baru':'Kuota sesi ini habis'}</button>
 <p class="reminder">Ingatkan peserta untuk klaim paling lambat 10 menit setelah sesi mereka selesai. Setelah itu, kode hangus.</p>
 ${!left?'<p class="footnote">Tunggu WEBDEV membuka sesi berikutnya.</p>':''}
 <p id="err" role="alert" class="error"></p>
 <div class="totals"><div><b>${p.total}</b>Dibuat</div><div><b>${p.total-p.used}</b>${phase()==='closed'?'Hangus':'Menunggu'}</div><div><b>${p.used}</b>Diklaim</div></div>
 <button class="link switcher" id="ranks">${icon(showRanks?'history':'cup')}${showRanks?'Lihat riwayat sesi':'Lihat peringkat kelas'}</button>`;
 const err=$('#err'),btn=$('#issue'),out=$('#logout');
 signOut();
 $('#ranks').onclick=()=>{if(!busy){showRanks=!showRanks;drawStaff();if(innerWidth<801)side.scrollIntoView({block:'start'})}};
 btn.onclick=async()=>{
  if(busy||!left||offline||phase()!=='running')return;
  if(!issuance||issuance.booth!==p.id||issuance.round!==round)issuance={key:newKey(),booth:p.id,round};
  busy=true;btn.disabled=out.disabled=true;err.textContent='';
  try{
   const r=await api('issue',issuance);issuance=null;showRanks=false;
   if(action.contains(btn)&&r.round===round){
     action.querySelector('.stub strong').textContent=r.code;
     action.querySelector('.stub p:last-child').textContent=r.classId?'Diklaim XII-'+r.classId:'Menunggu klaim · '+time(r.issued)+' WIB';
   }
  }catch(ex){err.textContent=ex.message;if(ex.status)issuance=null;else btn.textContent='Coba lagi'}
  finally{busy=false;await refresh();out.disabled=false;btn.disabled=offline||phase()!=='running'||state?.pj?.total>=10}
 };
}
function records(p){
 const scroll=$('.records')?.scrollTop||0;
 side.innerHTML=`<div class="line">${title('history',state.sessionNo?'Riwayat sesi '+state.sessionNo:'Riwayat')}${live()}</div>`+(p.total?
 `<div class="records">${p.rows.map(r=>`<div class="record"><b>${r.code}</b><span class="status ${r.classId?'done':''}">${r.classId?'Diklaim · XII-'+r.classId:phase()==='closed'?'Hangus':'Menunggu'}</span><small>Dibuat ${time(r.issued)}</small><small style="text-align:right">${r.classId?time(r.redeemed)+' WIB':'Belum diklaim'}</small></div>`).join('')}</div>`:
 '<div class="empty"><img src="ticket.svg" alt=""><h3>Belum ada kode</h3></div>');
 if($('.records'))$('.records').scrollTop=scroll;
}
function webdev(){
 const {round,sessionNo,classes,mask,prior}=state,counts=state.admin.counts,total=counts.reduce((a,b)=>a+b,0);
 const stage=phase(),paused=stage==='paused',live=stage==='running'||paused;
 const expected={round,expectedMask:mask,revision:state.revision};
 const remaining=numbers.filter(n=>!((prior|mask)&(1<<(n-1))));
 action.innerHTML=`<div class="line">${title('store','Kontrol sesi')}<button id="logout" class="link">Keluar</button></div>
 <div class="line session"><span class="pill">WEBDEV · ${sessionNo?'Sesi '+sessionNo:'Persiapan'}</span><b>${total} / 120 kode</b></div>
 <div class="line sessionClasses"><span>${classNames(classes)}</span>${total||!live?'':'<button id="editClasses" class="link">Ubah kelas</button>'}</div>
 ${live?`<button class="primary" id="pause" ${offline?'disabled':''}>${paused?'Lanjutkan':'Jeda'} sesi ${sessionNo}</button>`:
 remaining.length?`<button class="primary" id="advance" ${offline?'disabled':''}>Mulai sesi ${sessionNo+1}</button>`:'<p class="footnote">Semua kelas sudah mendapat sesi.</p>'}
 <p class="footnote">${live?'Jeda menghentikan waktu, pembuatan kode, dan klaim sesi ini.':'Sesi berjalan 40 menit dan berakhir otomatis.'} Masa klaim sesi sebelumnya tetap berjalan.</p>
 <div class="booths">${counts.map((n,i)=>`<div class="booth"><div class="line"><b>Stand ${number(i+1)}</b><span>${n} / 10</span></div><div class="track"><i style="width:${n*10}%"></i></div></div>`).join('')}</div>
 <p class="error" id="err" role="alert"></p>`;
 signOut();
 if($('#pause'))$('#pause').onclick=async()=>{
  if(busy||offline)return;
  const btn=$('#pause');
  btn.disabled=busy=true;$('#err').textContent='';
  try{await api('configure',{...expected,action:paused?'resume':'pause'})}
  catch(e){if(action.contains(btn))$('#err').textContent=e.message}
  finally{busy=false;await refresh();btn.disabled=false}
 };
 function configure(edit){
  if(busy||offline)return;
  const choices=edit?numbers.filter(n=>!(prior&(1<<(n-1)))):remaining;
  const picked=new Set(edit?classes:choices.slice(0,4));
  const target=edit?sessionNo:sessionNo+1;
  modal.innerHTML=`<h2 id="dialogTitle">${edit?'Kelas untuk sesi':'Mulai sesi'} ${target}</h2>
  <p class="lead">${edit?'Daftar kelas terkunci saat kode pertama dibuat.':'Pilih kelas yang ikut. Waktu 40 menit berjalan saat kamu menekan Mulai. Setiap stand mendapat 10 kode.'}</p>
  <div class="classPicker">${choices.map(n=>`<button type="button" data-class="${n}" aria-pressed="${picked.has(n)}">XII-${n}</button>`).join('')}</div>
  <div class="confirm"><button id="cancel" class="link">Batal</button><button class="primary" id="yes">${edit?'Simpan kelas':'Mulai sesi '+target}</button></div>`;
  const yes=$('#yes');
  modal.querySelectorAll('[data-class]').forEach(btn=>btn.onclick=()=>{
   const n=Number(btn.dataset.class);
   if(picked.has(n))picked.delete(n);else picked.add(n);
   btn.setAttribute('aria-pressed',String(picked.has(n)));
   yes.disabled=!picked.size;
  });
  $('#cancel').onclick=()=>modal.close();modal.showModal();
  yes.onclick=async()=>{
   if(busy||offline||!picked.size)return;
   busy=true;modal.close();$('#err').textContent='';
   const controls=action.querySelectorAll('button');
   controls.forEach(b=>b.disabled=true);
   const trigger=$(edit?'#editClasses':'#advance'),label=trigger.textContent;
   trigger.textContent=edit?'Menyimpan…':'Membuka sesi…';
   try{await api(edit?'configure':'advance',{...expected,action:edit?'edit':'start',classes:[...picked]})}
   catch(ex){if(isPJ()&&$('#err'))$('#err').textContent=ex.message}
   finally{busy=false;await refresh();controls.forEach(b=>b.disabled=false);trigger.textContent=label}
  };
 }
 if($('#advance'))$('#advance').onclick=()=>configure(false);
 if($('#editClasses'))$('#editClasses').onclick=()=>configure(true);
}
function drawStaff(){
 layout(true);
 if(state.admin){webdev();board()}
 else{dashboard(state.pj);if(showRanks)board();else records(state.pj)}
}
let syncedAt=0,displayedStage='';
const serverTime=()=>state?.clock?state.clock.now+performance.now()-syncedAt:0;
function phase(){
 const active=state?.clock?.active;
 if(!active)return 'waiting';
 if(active.pausedAt!==null)return 'paused';
 if(serverTime()<active.endsAt)return 'running';
 return serverTime()<active.claimUntil?'grace':'closed';
}
function duration(ms){
 const seconds=Math.max(0,Math.ceil(ms/1000));
 return number(Math.floor(seconds/60))+':'+number(seconds%60);
}
let tickTimer,pollTimer,pollDelay;
function syncTimers(){
 // Only a server-confirmed finish stops polling. Between sessions the next
 // start still needs to reach every visible participant and stand.
 if(state?.clock?.finished){
  clearInterval(pollTimer);
  clearInterval(tickTimer);
  pollTimer=tickTimer=pollDelay=undefined;
  return;
 }
 tickTimer??=setInterval(()=>{if(!document.hidden)tick()},500);
 const delay=!isPJ()?30000:state?.admin?4000:15000;
 if(pollDelay===delay)return;
 clearInterval(pollTimer);
 pollDelay=delay;
 pollTimer=setInterval(()=>{
  if(!document.hidden&&(!isPJ()||offline||state?.pj||state?.admin))refresh(true);
 },delay);
}
function syncClock(){
 syncTimers();
 syncedAt=performance.now();
 displayedStage=phase();
 tick();
}
function tick(){
 const clock=state?.clock,active=clock?.active,stage=phase(),now=serverTime();
 if(!isPJ())updateClasses(now);
 $('#network').hidden=!offline;
 const label=active?'Sesi '+active.sessionNo:'';
 $('#clockLabel').textContent=!clock?'Memeriksa sesi…':({
  waiting:'Menunggu sesi 1 dimulai',running:label+' berlangsung',paused:label+' dijeda',
  grace:label+' selesai',closed:label+' selesai'
 })[stage];
 $('#countdown').textContent=!active?'':stage==='closed'?'Klaim ditutup':stage==='grace'?'':duration(active.endsAt-(active.pausedAt??now));
 const grace=stage==='grace'?active:clock?.previous;
 const visible=grace&&grace.claimUntil>now;
 $('.grace').hidden=!visible;
 if(visible){
  $('#graceLabel').textContent='Sisa waktu klaim sesi '+grace.sessionNo;
  $('#graceTime').textContent=duration(grace.claimUntil-now);
 }
 if(stage!==displayedStage&&!busy){
  displayedStage=stage;
  if(state?.admin||state?.pj){
   if(modal.open&&$('#yes'))modal.close();
   drawStaff();
  }
 }
}
function route(){
 epoch++;readId++;reading=false;state=null;expanded=false;showRanks=false;offline=false;issuance=null;
 if(modal.open)modal.close();
 const staff=isPJ();
 $('#student').classList.toggle('on',!staff);$('#staff').classList.toggle('on',staff);
 $('#tagline').hidden=staff;
 syncClock();layout();if(staff)login();else choose();

 refresh();
}
async function refresh(poll=false){
 if(busy||(poll===true&&reading))return;
 reading=true;
 const serial=++readId,token=epoch,staff=isPJ();
 try{
  const next=await api('state?pj='+(staff?1:0));
  if(serial!==readId||token!==epoch||busy)return;
  const prev=state;
  const signature=data=>JSON.stringify(data,(name,value)=>name==='now'?undefined:value);
  const lastStage=displayedStage;
  const changed=offline||!prev||signature(prev)!==signature(next);
  offline=false;state=next;syncClock();
  if(!changed&&lastStage===displayedStage)return;

  if(!staff)return;
  if(lastStage!==displayedStage||prev?.round!==state.round||prev?.mask!==state.mask||prev?.revision!==state.revision||!!prev?.admin!==!!state.admin||prev?.pj?.id!==state.pj?.id){
    if(modal.open&&$('#yes'))modal.close();
    showRanks=false;issuance=null;
  }
  if(state.pj||state.admin)drawStaff();
  else if(prev?.pj||prev?.admin){layout();login()}
 }catch(e){
  if(serial!==readId||token!==epoch||busy)return;
  offline=true;tick();
  if(staff&&(state?.admin||state?.pj)){
    if(modal.open&&$('#yes'))modal.close();
    drawStaff();
  }
 }finally{if(serial===readId)reading=false}
}
$('#help').onclick=()=>{
 const steps=[
 ['Kunjungi stand','Minta kode 5 digit dari penjaga stand. Pilih kelasmu dan klaim kode untuk mendapat satu poin.'],
 ['Satu kode, satu klaim','Kode hanya berlaku untuk kelas yang terdaftar di sesi saat kode dibuat.'],
 ['Batas klaim','Klaim selama sesi 40 menit atau paling lambat 10 menit setelahnya. Setelah itu kode hangus, meski sesi berikutnya sudah dimulai.'],
 ['Jika sesi dijeda','Pembuatan dan klaim kode sesi itu berhenti sementara. Batas klaim sesi sebelumnya tetap berjalan.']
 ];
 modal.innerHTML=`<div class="line"><h2 id="dialogTitle">Campus Hunt Ticket</h2><button aria-label="Tutup" id="close">${icon('close')}</button></div>`+steps.map(([t,d],i)=>`<div class="step"><span class="symbol">${i+1}</span><div><b>${t}</b><p>${d}</p></div></div>`).join('')+'<button class="primary">Mengerti</button>';
 modal.querySelectorAll('button').forEach(b=>b.onclick=()=>modal.close());modal.showModal()
};
window.addEventListener('hashchange',route);
function resync(){
 if(!document.hidden&&!state?.clock?.finished)refresh(true);
}
document.addEventListener('visibilitychange',resync);
window.addEventListener('online',resync);
window.addEventListener('pageshow',e=>{if(e.persisted)route()});
route();
