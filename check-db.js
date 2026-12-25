// One connection. No account data, schema changes or session initialization.
const mysql=require('mysql2/promise')
const env=process.env
async function check(){
 if(!env.DB_HOST||!env.DB_NAME||!env.DB_USER||!env.DB_PASSWORD)throw Error('Missing config')
 const conn=await mysql.createConnection({
  host:env.DB_HOST,port:Number(env.DB_PORT||3306),database:env.DB_NAME,
  user:env.DB_USER,password:env.DB_PASSWORD,connectTimeout:12000,
  ssl:env.DB_TLS==='on'?{rejectUnauthorized:true,verifyIdentity:true,...(env.DB_CA?{ca:require('fs').readFileSync(env.DB_CA)}:{})}:undefined
 })
 try{
  await conn.query('START TRANSACTION READ ONLY')
  const tables=['gomazing_accounts','gomazing_owned_vehicles','gomazing_vehicle_audio','gomazing_audio_tracks','gomazing_audio_catalog_state','gomazing_audio_library','gomaz_news','gomaz_products','gomaz_music','gomaz_purchases','sessions']
  const [cols]=await conn.query('SELECT TABLE_NAME t,COLUMN_NAME c,COLUMN_KEY k FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (?) ORDER BY ORDINAL_POSITION',[tables])
  for(const name of tables) console.log(name,cols.filter(r=>r.t===name).map(r=>r.c+(r.k==='PRI'?'*':'')).join(' ')||'—')
  if(cols.some(r=>r.t==='gomazing_audio_catalog_state'&&r.c==='ready')){
   const [[state]]=await conn.query('SELECT ready,revision FROM gomazing_audio_catalog_state WHERE id=1')
   console.log('Audio:',state||'no catalog row')
  }
  await conn.query('ROLLBACK')
 }finally{await conn.end()}
}
check().catch(err=>{console.error(err.code||'DB_ERROR');process.exitCode=1})
