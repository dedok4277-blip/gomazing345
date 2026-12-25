const path=require('node:path')
const fs=require('node:fs/promises')
const {db}=require('../db')
const env=process.env
const limit=20
const media=(env.PUBLIC_URL?.startsWith('https://')?env.PUBLIC_URL.replace(/\/$/,''):'https://gomazing5.online')+'/media/music/'
const dir=path.resolve(env.MUSIC_DIR||path.join(__dirname,'../uploads/music'))
const sqlFiles=env.MUSIC_STORAGE==='mysql'
const chunk=256*1024
const query=async(sql,params=[])=>(await db.execute(sql,params))[0]
function problem(http,message){throw Object.assign(Error(message),{http})}
async function initialize(){
 if(!/^https:\/\/[a-z0-9.-]{1,253}\/media\/music\/$/.test(media))throw Error('Incorrect PUBLIC_URL')
 if(!['127.0.0.1','localhost','::1'].includes(env.DB_HOST)&&!env.PUBLIC_URL?.startsWith('https://')&&!sqlFiles)throw Error('Local files cannot be served by the live game')
 if(sqlFiles){
  // Optional, separate from the gaming tables. Do not initialize this for disk storage.
  await db.query('CREATE TABLE IF NOT EXISTS gomaz_mp3_parts (token CHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, seq SMALLINT UNSIGNED NOT NULL, payload MEDIUMBLOB NOT NULL, PRIMARY KEY(token,seq)) ENGINE=InnoDB')
 }else{
  if(env.RENDER==='true'){
   const mounts=(await fs.readFile('/proc/self/mountinfo','utf8')).split('\n')
   if(!dir.startsWith('/var/data/')||!mounts.some(line=>line.split(' ')[4]==='/var/data'))throw Error('Missing persistent volume')
  }
  await fs.mkdir(dir,{recursive:true})
  await fs.access(dir,2)
 }
}
async function saveFile(token,bytes){
 if(!sqlFiles)return fs.writeFile(path.join(dir,token+'.mp3'),bytes,{flag:'wx'})
 const c=await db.getConnection()
 try{
  await c.beginTransaction()
  for(let i=0;i<bytes.length;i+=chunk)await c.execute('INSERT INTO gomaz_mp3_parts(token,seq,payload) VALUES(?,?,?)',[token,i/chunk,bytes.subarray(i,i+chunk)])
  await c.commit()
 }catch(err){await c.rollback();throw err}finally{c.release()}
}
async function removeFile(token){
 if(sqlFiles)return query('DELETE FROM gomaz_mp3_parts WHERE token=?',[token])
 await fs.unlink(path.join(dir,token+'.mp3'))
}
async function stream(req,res,next){
 const token=/^([a-f0-9]{48})\.mp3$/.exec(req.params.file)?.[1]
 if(!token)return res.sendStatus(404)
 const [row]=await query('SELECT bytes FROM gomazing_audio_tracks WHERE media_token=? AND active=1',[token])
 if(!row)return res.sendStatus(404)
 res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'})
 if(!sqlFiles)return res.sendFile(path.join(dir,token+'.mp3'),{acceptRanges:true},err=>{if(err)next(err)})
 const n=Number(row.bytes)
 if(!n||n>15*1024*1024)return res.sendStatus(404)
 let start=0,end=n-1
 const ranges=req.range(n)
 if(ranges!==undefined){
  if(!Array.isArray(ranges)||ranges.type!=='bytes'||ranges.length!==1)return res.set('Content-Range','bytes */'+n).sendStatus(416)
  start=ranges[0].start;end=ranges[0].end
 }
 const parts=await query('SELECT payload FROM gomaz_mp3_parts WHERE token=? AND seq BETWEEN ? AND ? ORDER BY seq',[token,Math.floor(start/chunk),Math.floor(end/chunk)])
 const bytes=Buffer.concat(parts.map(p=>p.payload)).subarray(start%chunk,start%chunk+end-start+1)
 if(bytes.length!==end-start+1)return res.sendStatus(404)
 if(ranges)res.status(206).set('Content-Range','bytes '+start+'-'+end+'/'+n)
 res.set({'Accept-Ranges':'bytes','Content-Type':'audio/mpeg','Content-Length':String(bytes.length)})
 res.end(req.method==='HEAD'?undefined:bytes)
}
async function updateLibrary(id,fn){
 const conn=await db.getConnection()
 const q=async(sql,args=[])=>(await conn.execute(sql,args))[0]
 try{
  await conn.beginTransaction()
  const [state]=await q('SELECT revision,ready FROM gomazing_audio_catalog_state WHERE id=1 FOR UPDATE')
  if(state?.ready!==1)problem(503,'Игровой мод ещё не подготовил каталог.')
  const list=await q('SELECT track_id FROM gomazing_audio_library WHERE account_id=? ORDER BY position,track_id FOR UPDATE',[id])
  const result=await fn(q,list.map(r=>r.track_id))
  await q('UPDATE gomazing_audio_catalog_state SET revision=revision+1 WHERE id=1')
  await conn.commit()
  return result
 }catch(err){await conn.rollback();throw err}finally{conn.release()}
}
module.exports={query,problem,updateLibrary,saveFile,removeFile,initialize,stream,media,limit}
