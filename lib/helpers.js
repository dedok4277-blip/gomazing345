const {query,problem}=require('./storage')
const {A}=require('../db')
const memo=require('./memo')
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next)
const metrics=()=>['money','level','hours'].filter(k=>A.c[k])
const userView=u=>({id:u.id,nickname:u.username,money:u.money,donate:u.donate,skin:u.skin,level:u.level,hours:u.hours,registeredAt:u.registeredAt,lastLogin:u.lastLogin,admin:u.isAdmin})
async function listNews(){
 return memo('venera.news',15000,async()=>{
  const rows=await query('SELECT id,title,body,DATE_FORMAT(created_at,"%Y-%m-%d") AS date FROM gomaz_news ORDER BY id DESC LIMIT 50')
  return rows.map(({id,title,body,date})=>{
   const match=/^\[gmz:([0-5]):([^\]\n]{1,28})\]\n/.exec(body)
   return {id,title,body:match?body.slice(match[0].length):body,date,category:match?.[2]||'Новости',art:match?Number(match[1]):(id-1)%6}
  })
 })
}
async function postNews(v){
 const {id,art}=v
 const title=String(v.title||'').trim(),body=String(v.body||'').trim(),category=String(v.category||'').trim()
 if(!title||!body||title.length>150||body.length>20000||!Number.isInteger(art)||art<0||art>5||!category||category.length>28||/[\]\n\r]/.test(category))problem(400,'Проверь поля новости.')
 const text='[gmz:'+art+':'+category+']\n'+body
 if(Buffer.byteLength(text)>65535)problem(400,'Слишком длинная новость.')
 if(id)await query('UPDATE gomaz_news SET title=?,body=? WHERE id=?',[title,text,id])
 else await query('INSERT INTO gomaz_news(title,body) VALUES(?,?)',[title,text])
 memo.clear()
}
module.exports={wrap,userView,metrics,listNews,postNews}
