import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {createService} from '../supabase/functions/campus-hunt/core.js';

export async function fixture(){
 const db=new PGlite();
 await db.exec(`
 CREATE ROLE campex_runtime;
 CREATE SCHEMA campex;
 SET search_path TO campex,pg_catalog;
 CREATE TABLE rounds(id int primary key,started bigint not null,session_no int unique,class_mask int);
 CREATE TABLE tickets(code text unique,booth int,issued bigint,classId int,redeemed bigint,round_id int references rounds(id),slot int,claimKey text unique,issueKey text,unique(booth,issuekey),unique(round_id,booth,slot));
 CREATE TABLE logins(sid text primary key,account int,expires bigint);
 CREATE TABLE throttles(bucket text primary key,attempts int,expires bigint);
 INSERT INTO rounds VALUES(6,1,3,4095);
 INSERT INTO tickets VALUES('12345',1,1,1,2,6,1,null,null),('12346',1,1,null,null,6,2,null,null);
 GRANT USAGE ON SCHEMA campex TO campex_runtime;
 GRANT ALL ON tickets,logins,throttles TO campex_runtime;
 GRANT SELECT(id,started,session_no,class_mask),INSERT(id,started,session_no,class_mask),UPDATE(class_mask) ON rounds TO campex_runtime;
 `);
 await db.exec(await readFile('supabase/migrations/20261230090000_campus_hunt_clock.sql','utf8'));
 await db.exec('CREATE TRIGGER lock_class_set BEFORE INSERT OR UPDATE ON campex.rounds FOR EACH ROW EXECUTE FUNCTION campex.check_session_config(); CREATE TRIGGER verify_ticket_class BEFORE INSERT OR UPDATE ON campex.tickets FOR EACH ROW EXECUTE FUNCTION campex.check_ticket_class()');
 await db.exec('SET ROLE campex_runtime');
 let offset=0;
 const transaction=(_,work)=>db.transaction(tx=>work(async(sql,...args)=>{
    let i=0;
    return (await tx.query(sql.replaceAll('?',()=>'$'+(++i)),args)).rows;
 }));
 const service=createService({transaction,clock:()=>offset});
 return {service,set:t=>offset=t,close:()=>db.close()};
}
