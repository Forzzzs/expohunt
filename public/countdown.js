const opensAt = Date.parse(document.querySelector('time').dateTime);
const fields = document.querySelectorAll('[role=timer] b');
let deadline = opensAt - Number(document.body.dataset.now);
let timer;

function tick() {
 clearTimeout(timer);
 if (document.hidden) return;
 const left = deadline - performance.now();
 if (left <= 0) {
   if (navigator.onLine) location.reload();
   return;
 }
 const seconds = Math.ceil(left / 1000);
 const parts = [Math.floor(seconds/86400), Math.floor(seconds/3600)%24, Math.floor(seconds/60)%60, seconds%60];
 fields.forEach((field,i)=>{
   const value=String(parts[i]).padStart(2,'0');
   if (field.textContent!==value) field.textContent=value;
 });
 timer=setTimeout(tick, left%1000 || 1000);
}

// Resync after sleeping, even on devices whose monotonic clock stops during sleep.
async function sync(){
 if (document.hidden) return;
 try {
   const response=await fetch('/api/entry',{method:'HEAD',cache:'no-store'});
   const now=Number(response.headers.get('X-Hunt-Time'));
   if(response.ok && now>0) deadline=performance.now()+opensAt-now;
 } catch { /* Keep counting down from the last server timestamp. */ }
 tick();
}
document.addEventListener('visibilitychange',sync);
window.addEventListener('online',sync);
window.addEventListener('pageshow',event=>{if(event.persisted)sync()});
tick();
