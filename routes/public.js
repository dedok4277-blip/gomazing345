const router=require('express').Router()
const {db,A}=require('../db')
const {wrap}=require('../lib/helpers')
router.get('/shop',wrap(async(req,res)=>{
 const [products]=await db.query('SELECT * FROM gomaz_products ORDER BY price')
 res.render('shop',{products,canBuy:!!A.c.donate})
}))
for(const [url,key] of Object.entries({login:'login',register:'start',news:'news',rating:'top',play:'start',rules:'rules',cabinet:'profile',music:'audio','cabinet/music':'audio'})){
 router.get('/'+url,(req,res)=>res.redirect('/#'+key))
}
router.get('/news/:id',(req,res)=>res.redirect('/#news/'+Number(req.params.id)))
module.exports=router
