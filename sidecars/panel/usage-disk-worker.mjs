// Only numeric usage records enter this worker. It never publishes ledger files.
import {parentPort,workerData} from 'node:worker_threads';
import {DatabaseSync} from 'node:sqlite';
import {createReadStream} from 'node:fs';
import {lstat,stat} from 'node:fs/promises';
import {dirname} from 'node:path';
import {TrajectoryJson} from './trajectory-json.mjs';
import {classifyQuotaGroupId} from './usage.mjs';
import {DEFAULT_TIME_ZONE,syncAndSummarizeIndex,syncOwnershipIndex} from './usage-index.mjs';
const keys=['uncached','cacheRead','cacheWrite','output'],HASH=/^[a-f0-9]{64}$/;
const rowTotal=r=>keys.reduce((n,k)=>n+(r[k]??0),0);
const valid=r=>r&&HASH.test(r.id)&&typeof r.model==='string'&&r.model.length<=120&&(r.at===null||Number.isSafeInteger(r.at)&&r.at>=0)&&keys.every(k=>r[k]===null||Number.isSafeInteger(r[k])&&r[k]>=0);
const budget=256*1024*1024,cancel=new Int32Array(workerData.cancel),sleeper=new Int32Array(new SharedArrayBuffer(4));let operations=0,lastYield=Date.now();
function check(){if(Atomics.load(cancel,0))throw Error('Usage operation cancelled');if(++operations%512===0){const now=Date.now();if(now-lastYield>=25){Atomics.wait(sleeper,0,0,1);lastYield=Date.now();}}}
function database(file,{trackAccount=false}={}){const db=new DatabaseSync(file);db.exec(`PRAGMA journal_mode=DELETE;PRAGMA synchronous=FULL;PRAGMA temp_store=FILE;PRAGMA cache_size=-2048;PRAGMA mmap_size=0;PRAGMA max_page_count=65536;CREATE TABLE records(id TEXT PRIMARY KEY,j TEXT NOT NULL${trackAccount?',acct INTEGER NOT NULL DEFAULT 0':''});CREATE TABLE meta(account TEXT NOT NULL);`);db.prepare('INSERT INTO meta VALUES(?)').run(workerData.scope);return db;}
async function rows(file,accept,{job=false,expectedAccount=workerData.scope}={}){
 check();if((await lstat(file)).isSymbolicLink())throw Error('Linked usage source rejected');const info=await stat(file);if(info.size>budget)throw Error('Usage source exceeds disk budget');
 if(file.endsWith('.json')){
  const fields=Object.fromEntries(['id','at','model',...keys,'partial','timeBasis'].map(k=>[k,'scalar']));
  const parser=new TrajectoryJson({projection:{schema:'scalar',account:'scalar',records:{'*':fields}},recordKeys:['records'],onRecord:(kind,i,row)=>{check();if(!valid(row))throw Error('Invalid usage record');accept(row);}});
  for await(const chunk of createReadStream(file,{encoding:'utf8',highWaterMark:16384})){check();parser.write(chunk);}
  const value=parser.end();if(value.schema!==1||value.account!==expectedAccount)throw Error('Invalid usage account');
 }else{
  const db=new DatabaseSync(file,{readOnly:true});try{
   if(!job&&db.prepare('SELECT account FROM meta').get()?.account!==expectedAccount)throw Error('Invalid usage account');
   for(const row of db.prepare(job?'SELECT j FROM usage ORDER BY rowid':'SELECT j FROM records ORDER BY rowid').iterate()){check();const value=JSON.parse(row.j);if(!valid(value))throw Error('Invalid usage record');accept(value);}
  }finally{db.close();}
 }
}
// Apply precisely the same sparse-field merge used by the legacy JSON ledger.
function mergedRecord(row,old){const record={...row,at:row.at??old?.at??null,timeBasis:row.at===null&&old?.at!==null&&old?.at!==undefined?old.timeBasis:row.timeBasis};for(const key of keys)record[key]=row[key]??old?.[key]??null;return record;}
async function unchangedDiskRows(){
 // A JSON predecessor still needs migration, even if its rows happen to match.
 // Streaming a full background job twice is intentionally avoided here; this
 // fast path is for the bounded normal-session row array on repeat polling.
 if(!workerData.previous?.endsWith('.sqlite')||!Array.isArray(workerData.records))return false;
 if((await lstat(workerData.previous)).isSymbolicLink())throw Error('Linked usage source rejected');
 const info=await stat(workerData.previous);if(info.size>budget)throw Error('Usage source exceeds disk budget');
 const previous=new DatabaseSync(workerData.previous,{readOnly:true});try{
  if(previous.prepare('SELECT account FROM meta').get()?.account!==workerData.scope)throw Error('Invalid usage account');
  const get=previous.prepare('SELECT j FROM records WHERE id=?');
  for(const row of workerData.records){check();if(!valid(row))throw Error('Invalid usage record');const saved=get.get(row.id);if(!saved)return false;const old=JSON.parse(saved.j);if(!valid(old))throw Error('Invalid usage record');if(JSON.stringify(mergedRecord(row,old))!==JSON.stringify(old))return false;}
  return true;
 }finally{previous.close();}
}
async function merge(){
 if(await unchangedDiskRows())return {changed:false};
 let indexDb=null;
 if(workerData.filterForeign&&workerData.jobDb&&workerData.rootDirectory){
  indexDb=await syncOwnershipIndex({
   directory:workerData.rootDirectory,
   localScope:workerData.localScope||'',
   timeZone:workerData.timeZone||DEFAULT_TIME_ZONE,
   dirtyFiles:Array.isArray(workerData.dirtyFiles)&&workerData.dirtyFiles.length?new Set(workerData.dirtyFiles):null,
   onCheck:check,
   yieldEveryMs:0,
  });
 }
 const db=database(workerData.staging);try{
  const put=db.prepare('INSERT INTO records VALUES(?,?) ON CONFLICT(id) DO UPDATE SET j=excluded.j'),get=db.prepare('SELECT j FROM records WHERE id=?');
  const mergeRow=row=>{check();const value=get.get(row.id),old=value?JSON.parse(value.j):null;put.run(row.id,JSON.stringify(mergedRecord(row,old)));};
  let addedFromJob=0,hasHistoricalLocal=false;
  const isOwn=indexDb?indexDb.prepare('SELECT 1 FROM source_rows WHERE account = ? AND request_id = ? LIMIT 1'):null;
  const isOtherAuth=indexDb?indexDb.prepare('SELECT 1 FROM source_rows WHERE account != ? AND account != ? AND request_id = ? LIMIT 1'):null;
  const isLocal=indexDb&&workerData.localScope?indexDb.prepare('SELECT MAX(total) AS total, MAX(CASE WHEN at IS NOT NULL THEN 1 ELSE 0 END) AS has_at FROM source_rows WHERE account = ? AND request_id = ?'):null;
  const acceptJobRow=row=>{
   if(!workerData.filterForeign){mergeRow(row);addedFromJob++;return;}
   const localScope=workerData.localScope||'';
   if(isOtherAuth?.get(workerData.scope,localScope,row.id))return;
   if(localScope&&workerData.scope===localScope){
    if(Number.isFinite(workerData.historicalBefore)){
     const localInfo=isLocal?.get(localScope,row.id);
     const inLocal=localInfo?.total!==null&&localInfo?.total!==undefined;
     if(!inLocal&&(row.at===null||row.at>=workerData.historicalBefore))return;
    }
    mergeRow(row);addedFromJob++;return;
   }
   if(isOwn?.get(workerData.scope,row.id)){mergeRow(row);addedFromJob++;return;}
   const localInfo=isLocal?.get(localScope,row.id);
   if(localInfo?.total!==null&&localInfo?.total!==undefined){
    if(rowTotal(row)>localInfo.total||(row.at!==null&&!localInfo.has_at))hasHistoricalLocal=true;
    return;
   }
   if(Number.isFinite(workerData.liveFloor)&&row.at!==null&&row.at<workerData.liveFloor){hasHistoricalLocal=true;return;}
   mergeRow(row);addedFromJob++;
  };
  db.exec('BEGIN');
  if(workerData.previous)await rows(workerData.previous,mergeRow);
  if(workerData.jobDb)await rows(workerData.jobDb,acceptJobRow,{job:true});
  else for(const row of workerData.records||[]){if(!valid(row))throw Error('Invalid usage record');mergeRow(row);}
  check();db.exec('COMMIT');
  const count=db.prepare('SELECT count(*) n FROM records').get().n;
  if(workerData.filterForeign&&workerData.jobDb&&addedFromJob===0&&(!workerData.previous||workerData.previous.endsWith('.sqlite'))){
   return {changed:false,records:count,hasHistoricalLocal};
  }
  return {changed:true,records:count,hasHistoricalLocal};
 }finally{db.close();if(indexDb){try{indexDb.close();}catch{}}}
}
async function summarize(){
 const rootDirectory=workerData.rootDirectory||(workerData.scope==='all'?workerData.directory:dirname(workerData.directory));
 return syncAndSummarizeIndex({
  directory:rootDirectory,
  scope:workerData.scope,
  buckets:workerData.buckets||null,
  now:workerData.now,
  timeZone:workerData.timeZone||DEFAULT_TIME_ZONE,
  source:workerData.source||'desktop-local',
  localScope:workerData.localScope||'',
  quotaAccount:workerData.quotaAccount||null,
  quotaGroups:workerData.quotaGroups||null,
  quotaWindowSpecs:workerData.quotaWindowSpecs||null,
  dirtyFiles:Array.isArray(workerData.dirtyFiles)&&workerData.dirtyFiles.length?new Set(workerData.dirtyFiles):null,
  classifyQuotaGroupId,
  onCheck:check,
  yieldEveryMs:0,
 });
}
try{const result=workerData.action==='merge'?await merge():await summarize();parentPort.postMessage({ok:true,result});}catch{parentPort.postMessage({ok:false,error:'Usage disk processing failed'});}
