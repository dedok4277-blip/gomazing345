const {createHash,randomBytes}=require('node:crypto')
const {query,updateLibrary,problem,media,limit,saveFile,removeFile}=require('./storage')
const {readMP3}=require('./mp3')
function label(value){
 if(typeof value!=='string'||!value.trim()||Buffer.byteLength(value.trim())>96||/[\x00-\x1f|<>\\{}]/.test(value))problem(400,'Проверь название и исполнителя. Максимум 96 байт на поле.')
 return value.trim()
}
async function songs(id){
 return query(`SELECT t.id,t.title,t.artist,t.duration_ms,t.bytes,t.media_token,l.position
 FROM gomazing_audio_tracks t LEFT JOIN gomazing_audio_library l ON l.track_id=t.id AND l.account_id=t.account_id
 WHERE t.active=1 AND t.account_id=? ORDER BY l.position IS NULL,l.position,t.id`,[id])
}
function queue(id){
 return query(`SELECT l.track_id AS id,t.title,t.artist,t.duration_ms,t.account_id
 FROM gomazing_audio_library l LEFT JOIN gomazing_audio_tracks t ON t.id=l.track_id AND t.active=1 AND (t.account_id=0 OR t.account_id=l.account_id)
 WHERE l.account_id=? ORDER BY l.position,l.track_id`,[id])
}
async function setQueue(q,id,ids){
 if(ids.length>limit||new Set(ids).size!==ids.length)problem(409,'В плейлисте может быть до 20 разных треков.')
 await q('DELETE FROM gomazing_audio_library WHERE account_id=?',[id])
 for(const [index,song] of ids.entries())await q('INSERT INTO gomazing_audio_library(account_id,track_id,position) VALUES(?,?,?)',[id,song,index])
}
async function upload(id,file,body,quota=limit){
 if(!file||!file.originalname.toLowerCase().endsWith('.mp3'))problem(400,'Выбери MP3-файл.')
 if(body.rights!=='yes')problem(400,'Подтверди право использовать запись.')
 const title=label(body.title),artist=label(body.artist)
 const {audio,duration}=readMP3(file.buffer)
 const token=randomBytes(24).toString('hex')
 const hash=createHash('sha256').update(audio).digest('hex')
 await saveFile(token,audio)
 try{
  return await updateLibrary(id,async(q,ids)=>{
   if(ids.length>=limit)problem(409,'Плейлист заполнен. Убери одну запись.')
   const [dup]=await q('SELECT id FROM gomazing_audio_tracks WHERE account_id=? AND file_hash=?',[id,hash])
   if(dup)problem(409,'У тебя уже есть этот трек.')
   const [total]=await q('SELECT COUNT(*) AS n FROM gomazing_audio_tracks WHERE account_id=? AND active=1',[id])
   if(total.n>=quota)problem(409,'Достигнут лимит загрузок ('+quota+'). Удали ненужный файл.')
   const [row]=await q('SELECT MAX(id) AS last_id FROM gomazing_audio_tracks')
   const next=Math.max(1000000,Number(row.last_id)+1)
   if(next>=2147483647)problem(503,'Каталог заполнен.')
   await q(`INSERT INTO gomazing_audio_tracks(id,account_id,title,artist,duration_ms,url,media_token,file_hash,bytes,active)
   VALUES(?,?,?,?,?,?,?,?,?,1)`,[next,id,title,artist,duration,media+token+'.mp3',token,hash,audio.length])
   await setQueue(q,id,[...ids,next])
   return {id:next}
  })
 }catch(e){await removeFile(token).catch(()=>{});throw e}
}
async function change(id,op,song,previous){
 if(!Number.isSafeInteger(song)||song<=0||!['remove','up','down','delete','add'].includes(op))problem(400,'Неверная команда.')
 const token=await updateLibrary(id,async(q,ids)=>{
  if(JSON.stringify(ids)!==JSON.stringify(previous))problem(409,'Список изменился в игре. Обнови страницу.')
  let i=ids.indexOf(song),token
  if(op==='delete'||op==='add'){
   const [track]=await q('SELECT media_token FROM gomazing_audio_tracks WHERE id=? AND account_id=? AND active=1 FOR UPDATE',[song,id])
   if(!track||!/^([a-f0-9]{48})$/.test(track.media_token))problem(404,'Загрузка не найдена.')
   if(op==='delete'){
    token=track.media_token
    await q('UPDATE gomazing_audio_tracks SET active=0,file_hash=NULL,media_token=NULL WHERE id=? AND account_id=?',[song,id])
    if(i>=0)ids.splice(i,1)
   }else ids.push(song)
  }else if(i===-1)problem(404,'Трека нет в плейлисте.')
  else if(op==='remove')ids.splice(i,1)
  else{
   const j=i+(op==='up'?-1:1)
   if(j<0||j>=ids.length)problem(400,'Невозможно переместить.')
   ;[ids[i],ids[j]]=[ids[j],ids[i]]
  }
  await setQueue(q,id,ids)
  return token
 })
 if(token)await removeFile(token).catch(()=>console.warn('Удалённая запись требует очистки на диске'))
}


module.exports={upload,change,songs,queue,label}
