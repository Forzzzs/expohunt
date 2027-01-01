import {readFileSync} from 'node:fs';
import {locked} from '../lib/opening.js';

export default function play(req,res) {
 if (locked(res)) return;
 const script=readFileSync('game/app.js','utf8');
 res.writeHead(200,{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'private, no-store'});
 res.end(script);
}
