// Offline file import. No HTTP downloads and no changes without --apply.
require('dotenv').config({path:require('node:path').join(__dirname,'.env')})
const {db}=require('./db')
const path=require('node:path')
const fs=require('node:fs/promises')
const crypto=require('node:crypto')
const {query,initialize,saveFile,removeFile,updateLibrary,media}=require('./lib/storage')
const {readMP3}=require('./lib/mp3')
const apply=process.argv.includes('--apply')
async function run(){
 if(!process.env.DB_HOST||!process.env.DB_NAME)throw Error('Missing configuration')
 if(apply)await initialize()
 const tracks=await query(`SELECT t.id,t.account_id,t.url FROM gomazing_audio_tracks t
 JOIN gomaz_music m ON m.id=t.id AND m.owner_id=t.account_id AND BINARY m.url=BINARY t.url
 WHERE t.active=1 AND t.account_id>0 AND t.media_token IS NULL AND t.file_hash IS NULL`)
 let matched=0
 for(const track of tracks){
  const filename=/\/music\/files\/([a-f0-9]{16}\.mp3)$/.exec(track.url)?.[1]
  if(!filename)continue
  const file=path.join(__dirname,'uploads/music',filename)
  try{
   const stat=await fs.lstat(file)
   if(!stat.isFile()||stat.size>15*1024*1024)throw Error('Invalid MP3')
   const {audio,duration}=readMP3(await fs.readFile(file))
   if(apply){
    const token=crypto.randomBytes(24).toString('hex')
    const hash=crypto.createHash('sha256').update(audio).digest('hex')
    await saveFile(token,audio)
    try{
     await updateLibrary(track.account_id,async q=>{
      const result=await q(`UPDATE gomazing_audio_tracks SET media_token=?,url=?,duration_ms=?,bytes=?,file_hash=?
       WHERE id=? AND account_id=? AND BINARY url=BINARY ? AND active=1 AND media_token IS NULL AND file_hash IS NULL`,
       [token,media+token+'.mp3',duration,audio.length,hash,track.id,track.account_id,track.url])
      if(result.affectedRows!==1)throw Error('Already modified')
     })
    }catch(error){await removeFile(token);throw error}
   }
   matched++
  }catch(e){console.warn('Пропущен трек №'+track.id,e.code||'Проверьте файл и готовность каталога.');process.exitCode=1}
 }
 console.log(apply?'Обновлено':'Подготовлено без записи',matched,'из',tracks.length)
}
run().catch(e=>{console.error(e.code||'Ошибка переноса');process.exitCode=1}).finally(()=>db.end())
