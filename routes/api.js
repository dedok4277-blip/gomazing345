const router=require('express').Router()
const bcrypt=require('bcryptjs'),multer=require('multer')
const {A}=require('../db')
const {problem,query,limit}=require('../lib/storage')
const {wrap,userView,metrics,listNews,postNews}=require('../lib/helpers')
const memo=require('../lib/memo'),music=require('../lib/music')
const {promisify}=require('node:util')
const sessionAction=(req,action)=>promisify(req.session[action]).call(req.session)
const env=process.env
const quota=Math.min(limit,Math.max(1,Number(env.MUSIC_PER_PLAYER)||5))
const canUpload=u=>u.isAdmin||u.admin_level>=Number(env.MUSIC_MIN_ADMIN_LEVEL||0)
const attempts=new Map()
setInterval(()=>{for(const [ip,a] of attempts)if(a.until<Date.now())attempts.delete(ip)},60000).unref()
function throttle(req,res,next){
 const a=attempts.get(req.ip)
 const entry=a?.until>Date.now()?a:{n:0,until:Date.now()+600000}
 attempts.set(req.ip,entry)
 if(++entry.n>10)return res.status(429).json({error:'Слишком много попыток. Подожди 10 минут.'})
 next()
}
router.get('/site',wrap(async(req,res)=>{
 const u=res.locals.user
 const flash=req.session.flash
 delete req.session.flash
 res.json({demo:false,dbReady:true,loginEnabled:true,metrics:metrics(),news:await listNews(),user:u?userView(u):null,flash})
}))
router.get('/server',wrap(async(req,res)=>{
 const s=await require('../samp').status()
 res.json({server:s.online?{players:s.players,slots:s.max}:null})
}))
router.get('/top',wrap(async(req,res)=>{
 const k=req.query.by||'money'
 if(!metrics().includes(k))problem(400,'Неизвестный рейтинг.')
 const rows=await memo('top:'+k,15000,()=>query('SELECT '+A.sel('nick','nickname')+', '+A.sel(k,'points')+' FROM '+A.table+' ORDER BY points DESC,id ASC LIMIT 100'))
 res.json(rows)
}))
const dummy=bcrypt.hashSync('disabled',10)
router.post('/login',throttle,wrap(async(req,res)=>{
 const {nickname,password}=req.body||{}
 if(typeof nickname!=='string'||!nickname.trim()||nickname.trim().length>24||typeof password!=='string'||!password||Buffer.byteLength(password)>72)problem(400,'Проверь никнейм и пароль.')
 const [u]=await query('SELECT '+A.userSelect+', '+A.sel('pass','passwd')+' FROM '+A.table+' WHERE nickname=? LIMIT 1',[nickname.trim()])
 const ok=await bcrypt.compare(password,u?.passwd||dummy).catch(()=>false)
 if(!ok||!u?.passwd)problem(401,'Неверный никнейм или пароль.')
 if(u.banned>0)problem(403,'Аккаунт заблокирован.')
 await sessionAction(req,'regenerate')
 req.session.uid=u.id
 await sessionAction(req,'save')
 attempts.delete(req.ip)
 u.isAdmin=Number(u.admin_level)>=A.adminMin
 res.json(userView(u))
}))
router.use((req,res,next)=>res.locals.user?next():res.status(401).json({error:'Войди в личный кабинет.'}))
const mine=" FROM sessions WHERE expires>UNIX_TIMESTAMP() AND JSON_VALID(data) AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.uid'))=?"
async function logout(req,res,all){
 if(all)await query('DELETE'+mine,[String(res.locals.user.id)])
 await sessionAction(req,'destroy')
 res.clearCookie('gomaz.sid',{path:'/'}).json({ok:true})
}
router.post('/logout',wrap((req,res)=>logout(req,res,req.body?.all===true)))
router.post('/password',throttle,wrap(async(req,res)=>{
 const {old,next}=req.body||{}
 if(!req.secure&&process.env.NODE_ENV==='production')problem(403,'Требуется HTTPS.')
 if(typeof old!=='string'||typeof next!=='string'||next.length<6||next.length>64||Buffer.byteLength(next)>72||next===old)problem(400,'Введи другой пароль от 6 до 64 символов, до 72 байт.')
 const id=req.session.uid
 const [row]=await query('SELECT password_hash FROM gomazing_accounts WHERE id=?',[id])
 if(!row||!await bcrypt.compare(old,row.password_hash))problem(400,'Неверный текущий пароль.')
 const changed=await query('UPDATE gomazing_accounts SET password_hash=? WHERE id=? AND BINARY password_hash=?',[(await bcrypt.hash(next,12)).replace(/^\$2a\$/,'$2b$'),id,row.password_hash])
 if(!changed.affectedRows)problem(409,'Данные уже изменились.')
 await logout(req,res,true)
}))
router.get('/me',wrap(async(req,res)=>{
 const u=res.locals.user
 const [[rank],cars,[count],purchases]=await Promise.all([
 query('SELECT COUNT(*)+1 AS place FROM gomazing_accounts WHERE money>? OR (money=? AND id<?)',[u.money,u.money,u.id]),
 query('SELECT v.id,v.model,a.volume,a.repeat_mode FROM gomazing_owned_vehicles v LEFT JOIN gomazing_vehicle_audio a ON a.vehicle_id=v.id WHERE v.owner_id=? ORDER BY v.id',[u.id]).catch(err=>{if(['ER_NO_SUCH_TABLE','ER_TABLEACCESS_DENIED_ERROR'].includes(err.code))return null;throw err}),
 query('SELECT COUNT(*) AS n'+mine,[String(u.id)]),
 query('SELECT product_name,price,delivered FROM gomaz_purchases WHERE user_id=? ORDER BY id DESC LIMIT 20',[u.id])
 ])
 res.json({user:{...userView(u),moneyRank:rank.place},cars,sessions:count.n,purchases})
}))
router.post('/news',wrap(async(req,res)=>{
 if(!res.locals.user.isAdmin)problem(403,'Недостаточно прав.')
 await postNews(req.body)
 res.json({ok:true})
}))
router.get('/music',wrap(async(req,res)=>{
 const id=req.session.uid
 const [state]=await query('SELECT ready FROM gomazing_audio_catalog_state WHERE id=1')
 res.json({songs:await music.songs(id),queue:await music.queue(id),limit,storage:req.app.locals.storage,ready:req.app.locals.storage&&state?.ready===1,canUpload:canUpload(res.locals.user),quota:res.locals.user.isAdmin?limit:quota})
}))
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:15*1024*1024,files:1,fields:3,fieldSize:512,parts:5}}).single('file')
let busy=0
router.post('/music',(req,res,next)=>{
 if(!req.app.locals.storage)problem(503,'Хранилище недоступно.')
 if(!canUpload(res.locals.user))problem(403,'Загрузка недоступна.')
 if(busy>=3)problem(503,'Повтори чуть позже.')
 busy++
 res.once('close',()=>busy--)
 next()
},upload,wrap(async(req,res)=>{
 res.status(201).json(await music.upload(req.session.uid,req.file,req.body,res.locals.user.isAdmin?limit:quota))
}))
router.post('/music/change',wrap(async(req,res)=>{
 if(!req.app.locals.storage)problem(503,'Хранилище недоступно.')
 const {op,id,previous}=req.body||{}
 await music.change(req.session.uid,op,id,previous)
 res.json({ok:true})
}))
module.exports=router
