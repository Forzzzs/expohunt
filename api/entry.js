import {readFileSync} from 'node:fs';
import {opening, opensAt} from '../lib/opening.js';

export default function entry(req,res) {
 const now=Date.now();
 const html=now < opensAt
   ? readFileSync('game/countdown.html','utf8').replace('{{now}}',now).replace('{{opening}}',opening)
   : readFileSync('game/index.html','utf8');
 res.writeHead(200,{'X-Hunt-Time':String(now),'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store'});
 res.end(html);
}
