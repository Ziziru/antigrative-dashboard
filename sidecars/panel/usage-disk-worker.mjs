// Only projected numeric usage enters this worker. The owner authorizes publication.
import {parentPort,workerData} from 'node:worker_threads';
import {DatabaseSync} from 'node:sqlite';
import {createReadStream} from 'node:fs';
import {lstat,stat} from 'node:fs/promises';
import {dirname,toNamespacedPath} from 'node:path';
import {TrajectoryJson} from './trajectory-json.mjs';
import {classifyQuotaGroupId} from './usage.mjs';
import {DEFAULT_TIME_ZONE,classifyRequestOwnership,syncAndSummarizeIndex,syncOwnershipIndex} from './usage-index.mjs';
const keys=['uncached','cacheRead','cacheWrite','output'],HASH=/^[a-f0-9]{64}$/;
const rowTotal=r=>keys.reduce((n,k)=>n+(r[k]??0),0);
const valid=r=>r&&HASH.test(r.id)&&typeof r.model==='string'&&r.model.length<=120&&(r.at===null||Number.isSafeInteger(r.at)&&r.at>=0)&&keys.every(k=>r[k]===null||Number.isSafeInteger(r[k])&&r[k]>=0);
const budget=256*1024*1024,cancel=new Int32Array(workerData.cancel),sleeper=new Int32Array(new SharedArrayBuffer(4));let operations=0,lastYield=Date.now();
function check(){if(Atomics.load(cancel,0))throw Error('Usage operation cancelled');if(++operations%512===0){const now=Date.now();if(now-lastYield>=25){Atomics.wait(sleeper,0,0,1);lastYield=Date.now();}}}
function database(file,{trackAccount=false}={}){const db=new DatabaseSync(toNamespacedPath(file));db.exec(`PRAGMA journal_mode=DELETE;PRAGMA synchronous=FULL;PRAGMA temp_store=FILE;PRAGMA cache_size=-2048;PRAGMA mmap_size=0;PRAGMA max_page_count=65536;CREATE TABLE records(id TEXT PRIMARY KEY,j TEXT NOT NULL${trackAccount?',acct INTEGER NOT NULL DEFAULT 0':''});CREATE TABLE meta(account TEXT NOT NULL);`);db.prepare('INSERT INTO meta VALUES(?)').run(workerData.scope);return db;}
async function rows(file,accept,{job=false,expectedAccount=workerData.scope}={}){
 check();if((await lstat(file)).isSymbolicLink())throw Error('Linked usage source rejected');const info=await stat(file);if(info.size>budget)throw Error('Usage source exceeds disk budget');
 if(file.endsWith('.json')){
  const fields=Object.fromEntries(['id','at','model',...keys,'partial','timeBasis'].map(k=>[k,'scalar']));
  const parser=new TrajectoryJson({projection:{schema:'scalar',account:'scalar',records:{'*':fields}},recordKeys:['records'],onRecord:(kind,i,row)=>{check();if(!valid(row))throw Error('Invalid usage record');accept(row);}});
  for await(const chunk of createReadStream(file,{encoding:'utf8',highWaterMark:16384})){check();parser.write(chunk);}
  const value=parser.end();if(value.schema!==1||value.account!==expectedAccount)throw Error('Invalid usage account');
 }else{
  const db=new DatabaseSync(toNamespacedPath(file),{readOnly:true});try{
   if(!job&&db.prepare('SELECT account FROM meta').get()?.account!==expectedAccount)throw Error('Invalid usage account');
   for(const row of db.prepare(job?'SELECT j FROM usage ORDER BY rowid':'SELECT j FROM records ORDER BY rowid').iterate()){check();const value=JSON.parse(row.j);if(!valid(value))throw Error('Invalid usage record');accept(value);}
  }finally{db.close();}
 }
}
// Apply precisely the same sparse-field merge used by the legacy JSON ledger.
function mergedRecord(row,old){const record={...row,at:row.at??old?.at??null,timeBasis:row.at===null&&old?.at!==null&&old?.at!==undefined?old.timeBasis:row.timeBasis};for(const key of keys)record[key]=row[key]??old?.[key]??null;return record;}
async function openLedger(file,{readOnly=true}={}){
  const info=await lstat(file);
  if(!info.isFile()||info.size>budget)throw Error('Invalid usage ledger');
  // SQLite also creates journal files beside this long hashed path on Windows.
  const db=new DatabaseSync(toNamespacedPath(file),{readOnly});
  try{
    if(db.prepare('SELECT account FROM meta').get()?.account!==workerData.scope)throw Error('Invalid usage account');
    return db;
  }catch(error){db.close();throw error;}
}

// A changed SQLite ledger needs only a transaction on the changed requests.
// The previous merge phase never mutates the source; recheck ownership at
// publication just as the main thread does before renaming a new ledger.
async function applyDelta(){
  const db=await openLedger(workerData.previous,{readOnly:false});
  try{
    db.exec('PRAGMA synchronous=FULL;PRAGMA max_page_count=65536;PRAGMA busy_timeout=5000;');
    db.prepare('ATTACH DATABASE ? AS delta').run(toNamespacedPath(workerData.staging));
    if(db.prepare('SELECT account FROM delta.meta').get()?.account!==workerData.scope)throw Error('Invalid usage account');
    check();
    db.exec(`BEGIN IMMEDIATE;
      INSERT INTO main.records(id,j) SELECT id,j FROM delta.records WHERE true
      ON CONFLICT(id) DO UPDATE SET j=excluded.j;`);
    check();
    const granted=new Promise(resolve=>parentPort.once('message',resolve));
    parentPort.postMessage({readyToCommit:true});
    if(!await granted)throw Error('Usage operation cancelled');
    db.exec('COMMIT');
    return {committed:true};
  }finally{db.close();}
}

async function merge(){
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
  let previous,db,put,get;
  try{
   if(workerData.previous?.endsWith('.sqlite'))previous=await openLedger(workerData.previous);
   const lookup=previous?.prepare('SELECT j FROM records WHERE id=?');
   // Do not even create a staging database for an identical observation.
   // For an existing SQLite source, stage just the changed rows.
   const begin=()=>{
     db=database(workerData.staging);
     db.exec('BEGIN');
     put=db.prepare('INSERT INTO records(id,j) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET j=excluded.j');
     get=db.prepare('SELECT j FROM records WHERE id=?');
   };
   if(!previous)begin();
   const mergeRow=row=>{
     check();
     const saved=get?.get(row.id)??lookup?.get(row.id),old=saved?JSON.parse(saved.j):null;
     if(saved&&!valid(old))throw Error('Invalid usage record');
     const next=JSON.stringify(mergedRecord(row,old));
     if(saved?.j===next)return;
     if(!db)begin();
     put.run(row.id,next);
   };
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
  if(workerData.previous&&!previous)await rows(workerData.previous,mergeRow);
  if(workerData.jobDb)await rows(workerData.jobDb,acceptJobRow,{job:true});
  else for(const row of workerData.records||[]){if(!valid(row))throw Error('Invalid usage record');mergeRow(row);}
  check();
  if(!db)return {changed:false,hasHistoricalLocal};
  db.exec('COMMIT');
  if(workerData.filterForeign&&workerData.jobDb&&addedFromJob===0&&!workerData.previous)return {changed:false,hasHistoricalLocal};
  return {changed:true,delta:!!previous,hasHistoricalLocal};
 }finally{db?.close();previous?.close();indexDb?.close();}
}
async function queryIndex(job){
  const options={
    directory:job.rootDirectory||(job.scope==='all'?job.directory:dirname(job.directory)),
    scope:job.scope,
    timeZone:job.timeZone||DEFAULT_TIME_ZONE,
    localScope:job.localScope,
    dirtyFiles:job.dirtyFiles?.length?new Set(job.dirtyFiles):null,
    onCheck:check,
  };
  if(job.action==='ownership'){
    return classifyRequestOwnership({...options,includeLocal:job.includeLocal,requestIds:job.requestIds});
  }
  return syncAndSummarizeIndex({
    ...options,buckets:job.buckets,now:job.now,source:job.source,
    quotaAccount:job.quotaAccount,quotaGroups:job.quotaGroups,quotaWindowSpecs:job.quotaWindowSpecs,
    classifyQuotaGroupId,
  });
}
async function respond(job){
  try{
    const result=job.action==='merge'?await merge():job.action==='apply'?await applyDelta():await queryIndex(job);
    parentPort.postMessage({ok:true,result});
  }catch{parentPort.postMessage({ok:false,error:'Usage disk processing failed'});}
}

// UsageLedger serializes index requests. Each request discovers its sources
// and closes its DB handles before replying, including on failure.
if(workerData.action==='index')parentPort.on('message',respond);
else await respond(workerData);
