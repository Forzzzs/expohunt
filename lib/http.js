export function apiHandler(execute,{secure=false,vercel=false}={}){
 return async(req,res)=>{
   const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))};
   res.setHeader('Cache-Control','private, no-store');
   res.setHeader('X-Content-Type-Options','nosniff');
   try{
     const url=new URL(req.url,'http://local');
     const path=url.pathname.split('/').pop();
     const token=req.headers.cookie?.match(/(?:^|;\s*)__Host-huntpj=([a-f0-9]{64})(?:;|$)/)?.[1]||'';
     const ip=vercel?(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'').split(',')[0].trim():req.socket.remoteAddress;
     let body={};
     if(path==='state'){
       if(req.method!=='GET')return send(405,{error:'Metode tidak valid.'});
     }else{
       if(!['issue','advance','configure','login','logout','redeem'].includes(path))return send(404,{error:'Rute tidak ditemukan.'});
       if(req.method!=='POST'||req.headers['x-campus']!=='1'||req.headers['content-type']?.split(';')[0]!=='application/json')return send(403,{error:'Permintaan ditolak.'});
       if(req.headers.origin!=='https://'+req.headers.host||['cross-site','same-site'].includes(req.headers['sec-fetch-site']))return send(403,{error:'Asal tidak sesuai.'});
       if(vercel&&req.body!==undefined)body=req.body;
       else{
        let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>1024)return send(413,{error:'Data terlalu besar.'})}
        try{ body=JSON.parse(raw) }catch{return send(400,{error:'Data tidak valid.'})}
       }
       if(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>1024)return send(400,{error:'Data tidak valid.'});
     }
     const staff=url.searchParams.get('pj')==='1'&&!!token;
     const {status,data,cookie}=await execute({path,body,token,staff,ip});
     if(cookie!==undefined&&status===200){
       res.setHeader('Set-Cookie','__Host-huntpj='+cookie+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(cookie?43200:0)+(secure?'; Secure':''));
     }
     send(status,data);
   }catch{
     send(503,{error:'Layanan belum tersedia. Coba lagi.'});
   }
 };
}
