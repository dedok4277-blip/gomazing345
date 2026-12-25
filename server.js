const path=require('node:path')
require('dotenv').config({path:path.join(__dirname,'.env')})
const env=process.env
const remote=env.RENDER==='true'||env.NODE_ENV==='production'
const secure=remote||env.PUBLIC_URL?.startsWith('https://')
const express=require('express'),app=express(),session=require('express-session')
const Store=require('express-mysql-session')(session)
const {pool,db,init,A}=require('./db')
const storage=require('./lib/storage')
const {wrap}=require('./lib/helpers')
const csrf=require('./csrf')
const multer=require('multer')
const crypto=require('node:crypto')
const port=Number(env.PORT||3000)
app.set('view engine','ejs')
app.set('views',path.join(__dirname,'views'))
app.disable('x-powered-by')
if(secure)app.set('trust proxy',1)
app.locals.v='5.1.0'
app.get('/healthz',(_,res)=>res.send('ok'))
app.use((req,res,next)=>{
 res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'; img-src 'self' data:"})
 if(secure&&!req.secure)return res.sendStatus(403)
 if(!remote&&!['127.0.0.1','localhost'].includes(req.headers.host?.split(':')[0]))return res.sendStatus(403)
 if(req.method==='POST'){
  const origin=(secure?'https://':'http://')+req.headers.host
  if(req.get('Origin')!==origin||(remote&&![env.PUBLIC_URL?.replace(/\/$/,''),env.RENDER_EXTERNAL_URL].includes(origin)))return res.sendStatus(403)
  if(req.path.startsWith('/api/')&&req.get('X-Gomazing')!=='1')return res.sendStatus(403)
 }
 next()
})
app.use(require('compression')())
app.use(express.static(path.join(__dirname,'public'),{dotfiles:'deny'}))
app.get('/media/music/:file',wrap(storage.stream))
app.get('/music/files/:file',(req,res,next)=>{
 if(!/^[a-f0-9]{16}\.mp3$/.test(req.params.file))return res.sendStatus(404)
 res.sendFile(path.join(__dirname,'uploads/music',req.params.file),err=>{if(err)next(err)})
})
app.use(express.urlencoded({extended:false,limit:'100kb'}))
app.use(express.json({limit:'96kb'}))
async function start(){
 for(const k of ['DB_HOST','DB_USER','DB_PASSWORD','DB_NAME'])if(!env[k])throw Error('Missing '+k)
 if(remote&&!/^https:\/\/[a-z0-9.-]+\/?$/.test(env.PUBLIC_URL||''))throw Error('Set PUBLIC_URL to the HTTPS site origin')
  if(remote&&(!env.SESSION_SECRET||env.SESSION_SECRET.length<32))console.warn('SESSION_SECRET не задан или короче 32 символов — сгенерирован временный (сессии сбросятся при перезапуске). Укажите SESSION_SECRET на хосте.')
 if(env.DB_TLS!=='on')console.warn('MySQL · TLS отключён. Используйте защищённую сеть или туннель.')
 await init()
 try{await storage.initialize();app.locals.storage=true}
 catch(e){app.locals.storage=false;console.warn('Хранилище MP3 недоступно.',e.code||'Проверьте PUBLIC_URL, MUSIC_DIR и постоянный диск.')}
 app.use(session({name:'gomaz.sid',secret:env.SESSION_SECRET?.length>=32?env.SESSION_SECRET:crypto.randomBytes(32).toString('hex'),
  resave:false,saveUninitialized:false,store:new Store({createDatabaseTable:false},pool),
  cookie:{secure,httpOnly:true,sameSite:'lax',maxAge:43200000}}))
 app.use(wrap(async(req,res,next)=>{
  res.set('Cache-Control','private, no-store')
  res.locals.user=null
  res.locals.num=n=>Number(n).toLocaleString('ru-RU')
  res.locals.val=n=>n==null?'—':res.locals.num(n)
  if(req.session.uid){
   const [[u]]=await db.execute('SELECT '+A.userSelect+' FROM '+A.table+' WHERE id=?',[req.session.uid])
   if(u&&!(u.banned>0)){u.isAdmin=Number(u.admin_level)>=A.adminMin;res.locals.user=u}
   else delete req.session.uid
  }
  next()
 }))
 app.use('/api',require('./routes/api'))
 app.use('/api',(req,res)=>res.status(404).json({error:'Раздел не найден.'}))
 app.use(csrf.attach,(req,res,next)=>{
  res.locals.flash=req.session.flash
  delete req.session.flash
  if(req.method==='POST'&&!csrf.ok(req))return res.status(403).render('error',{code:403,text:'Обнови страницу.'})
  next()
 })
 app.use(require('./routes/public'))
 app.use(require('./routes/cabinet'))
 app.use('/admin',require('./routes/admin'))
 app.use((req,res)=>res.status(404).render('error',{code:404,text:'Страница не найдена.'}))
 app.use((err,req,res,next)=>{
  if(res.headersSent)return next(err)
  const status=err.http||err.status||(err instanceof multer.MulterError?400:500)
  if(status>=500)console.error('Request error',err.code||status)
  const text=err.http?err.message:err instanceof multer.MulterError?'Выбери один MP3 до 15 МБ.':status===404?'Файл не найден.':'Не удалось выполнить запрос.'
  if(req.path.startsWith('/api/'))return res.status(status).json({error:text})
  res.status(status).type('text').send(text)
 })
 app.listen(port,remote?'0.0.0.0':'127.0.0.1',()=>console.log('GOMAZING 5.1 · MySQL OK · '+(remote?env.PUBLIC_URL:'http://127.0.0.1:'+port)))
}
start().catch(e=>{console.error('Ошибка запуска',e.code||(/^(Missing |Set )/.test(e.message)?e.message:'Проверь настройки БД и структуру таблиц.'));process.exit(1)})
