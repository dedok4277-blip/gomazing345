document.querySelector('.mobile').onclick=()=>document.querySelector('nav').classList.toggle('open')
document.addEventListener('submit',e=>{
 if(e.target.action.endsWith('/delete')&&!confirm('Удалить запись?'))e.preventDefault()
})