const $=s=>document.querySelector(s), page=$('#page'), dialog=$('#dialog')
const esc=v=>String(v??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]))
const icon=(name,size=20)=>`<svg class="icon" width="${size}" height="${size}" aria-hidden="true"><use href="/assets/icons.svg#${name}"/></svg>`
const ctl=(act,name,title,id='',disabled=false)=>`<button class="ctl" data-do="${act}" data-id="${id}" title="${title}" aria-label="${title}" ${disabled?'disabled':''}>${icon(name)}</button>`
const logo=`<a class="brand" href="#home"><img src="/assets/g.svg" width="46" height="38" alt="">GOMAZING</a>`
const social=`<a href="https://t.me/gomaz5" target="_blank" rel="noopener">${icon('send',17)} Telegram</a><a href="https://discord.gg/pKFpXMj4JD" target="_blank" rel="noopener">${icon('messages-square',17)} Discord</a>`

const nav={home:'Главная',news:'Новости',top:'Рейтинг',start:'Как играть',rules:'Правила'}
const tabs={profile:['user-round','Личная информация'],audio:['audio-lines','Аудиосистема'],cars:['car-front','Транспорт'],security:['shield-check','Безопасность'],editor:['newspaper','Редакция']}
const metrics={money:['По деньгам','Состояние','₽','wallet'],level:['По уровню','Уровень','ур.','star'],hours:['По времени','В игре','ч','clock-3']}
const fmt=n=>Number(n).toLocaleString('ru-RU')
const date=s=>new Date(s+'T12:00:00').toLocaleDateString('ru-RU',{year:'numeric',month:'long',day:'numeric'}).replace(' г.','')
const h=(s,tag='h2')=>`<${tag} class="title"><i></i>${s}</${tag}>`
const download=`<a class="primary" href="/Gomazing-Setup.exe" download>${icon('download',21)}Скачать лаунчер</a>`
let site={news:[],user:null,metrics:[]}, route,slide=0,noticeTimer,topRows=[],by='money',limit=10,lib,scene=0,generation=0
function notice(s){const el=$('.toast');el.textContent=s;el.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>el.hidden=true,3800)}
async function api(url,body){
 const opts=body?{method:'POST',headers:{'X-Gomazing':'1'},body}:{}
 if(body&&!(body instanceof FormData)){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(body)}
 const r=await fetch('/api/'+url,opts),v=await r.json().catch(()=>({}))
 if(!r.ok){
  if(r.status===401&&site.user){site.user=null;location.hash='login'}
  throw Error(v.error||'Нет ответа от сервера.')
 }
 return v
}
const section=s=>`<section class="wrap inner">${s}</section>`
const demo=()=>site.demo?'<span class="demo">Тестовые данные</span>':site.localMysql?'<span class="demo">MySQL · только чтение</span>':''
function chrome(){
 document.body.classList.toggle('landing',route==='home')
 const links=Object.entries(nav).map(([k,v])=>`<a href="#${k}" ${route===k?'aria-current="page"':''}>${v}</a>`).join('')+'<a href="/shop">Магазин</a>'
 $('header').innerHTML=`<div class="wrap bar">${logo}<nav>${links}</nav><a href="#${site.user?'profile':'login'}" class="login" aria-label="Личный кабинет">${icon('user-round',18)}<span>${esc(site.user?.nickname||'Личный кабинет')}</span></a><a href="/Gomazing-Setup.exe" class="quick primary" download>Скачать игру ${icon('download',17)}</a><button aria-label="Меню" class="mobile" data-do="menu">${icon('menu',26)}</button></div>`
 $('footer').innerHTML=`<div class="wrap"><div class="foot"><div class="about">${logo}<p>GOMAZING 5.0 — ролевая игра о жизни в современной России. Выбирай профессию, знакомься с игроками и исследуй город на сервере VENERA.</p><div class="actions">${social}</div></div><div><h3>Игрокам</h3><a href="#start">Начать играть</a><a href="#rules">Правила игры</a><a href="#profile">Личный кабинет</a><a href="#audio">Аудиосистема</a></div><div><h3>Проект</h3><a href="#news">Новости</a><a href="#top">Рейтинг игроков</a><a href="/shop">Магазин</a><a href="#help">Помощь</a></div></div><div class="legal"><span>© 2026 GOMAZING 5.0 • VENERA</span><a href="#privacy">Конфиденциальность</a><a href="#help">Помощь</a><b>16+</b></div></div>`
}
const slides=[
 ['venera','GOMAZING','ONLINE','Создай персонажа, собери друзей и выбери свой путь в открытом мире современной России.','/Gomazing-Setup.exe','Скачать игру','download'],
 ['1','СВОЯ','МУЗЫКА','Собери плейлист для своей машины. Загрузи MP3 в личном кабинете и включи его в игре.','audio','Моя музыка','headphones'],
 ['2','ТОП','ИГРОКОВ','Узнай, кто лидирует на VENERA. Найди свой никнейм среди ста лучших игроков сервера.','top','К рейтингу','trophy']
]
async function online(){
 const {server}=await api('server').catch(()=>({}))
 const node=$('#online')
 if(node&&!server)node.innerHTML='<div><b>VENERA</b><small>Игровой сервер</small></div><div><b>5.0.8</b><small>Версия лаунчера</small></div>'
 if(node&&server)node.innerHTML=`<div><b>${fmt(server.players)} / ${fmt(server.slots)} <span class="dot live"></span></b><small>Сейчас в игре</small></div><div><b>VENERA</b><small>Игровой сервер</small></div>`
}
function hero(){
 const [pic,l1,l2,desc,to,label,ic]=slides[slide]
 $('.hero').innerHTML=`<img class="art a${slide}" src="/assets/${pic}.webp" alt="" fetchpriority="high"><div class="shade"></div>
 <div class="wrap stage"><div class="intro"><span class="age">16+</span>
 <h1 class="display ${slide?'ru':''}">${l1}<span>${l2}</span></h1>
 <p>${desc}</p><div class="actions"><a class="primary" ${slide?'':'download'} href="${slide?'#':''}${to}">${icon(ic,21)}${label}</a><button class="tour" data-do="tour"><i>${icon('play',18)}</i><span>Что за игра?<small>Обзор проекта</small></span></button></div>
 <a class="platform" href="#start">${icon('monitor',16)} Для Windows <em></em> Как установить ${icon('arrow-right',14)}</a>
 <div class="server" id="online"><div><b>VENERA</b><small>Игровой сервер</small></div><div><b>5.0.8</b><small>Версия лаунчера</small></div></div></div>
 <div class="pager"><strong>0${slide+1}</strong><div class="track">${slides.map((_,i)=>`<button aria-label="Слайд ${i+1}" class="${i===slide?'current':''}" data-do="slide" data-id="${i}"></button>`).join('')}</div><span>03</span>${ctl('prev','chevron-left','Назад')}${ctl('next','chevron-right','Вперёд')}</div></div>`
 online()
}
function articles(list){
 return `<div class="cards">${list.map(n=>`<button class="story" data-do="article" data-id="${n.id}"><div><img src="/assets/${n.art}.webp" alt=""><b>${esc(n.category)}</b></div><small>${date(n.date)}</small><h3>${esc(n.title)} ${icon('arrow-up-right')}</h3></button>`).join('')}</div>`
}
const instructions=[
 ['download','Скачай лаунчер','Открой Gomazing-Setup.exe на Windows и выбери папку установки. При желании добавь ярлык на рабочий стол.'],
 ['hard-drive','Установи игру','Запусти лаунчер. Для новой установки оставь 27 ГБ свободного места. Если сборка уже есть, укажи её папку.'],
 ['gamepad-2','Заходи на VENERA','Придумай ник в формате Имя_Фамилия латиницей. Нажми «Играть» и зарегистрируй персонажа в игре.']
]
const steps=()=>`<div class="cards steps">${instructions.map(([ic,title,text],i)=>`<div class="panel"><div class="line">${icon(ic,29)}<b>0${i+1}</b></div><h3>${title}</h3><p>${text}</p></div>`).join('')}</div>`
function home(){
 page.innerHTML=`<section class="hero"></section><div class="wrap"><section class="block"><div class="line">${h('Новости проекта')}<a class="more" href="#news">Все новости ${icon('arrow-right',18)}</a></div>${articles(site.news.slice(0,3))}</section>
 <section class="block start-block">${h('Как начать играть')}<div class="guide"><div><b>Шаг 1</b><h2>Скачай игру</h2><p>Установи лаунчер для Windows. Выбери папку и дождись загрузки сборки.</p>${download}</div><img src="/assets/hero.webp" alt="Мир GOMAZING" loading="lazy"><div><b>Шаг 2</b><h2>Войди на сервер</h2><p>Введи ник в формате Имя_Фамилия латиницей и нажми «Играть». Зарегистрируйся на VENERA.</p><a class="secondary" href="#rules">Правила игры</a></div></div></section>
 <section class="community"><h2>Будь на связи</h2><p>Следи за обновлениями и находи друзей на VENERA.</p><div class="actions">${social}</div></section></div>`
 hero()
}
const faq=[
 ['Где создать аккаунт?','Создай персонажа при первом входе на сервер. Для кабинета понадобятся его никнейм и пароль. В локальной версии доступен отдельный тестовый игрок.'],
 ['Нужно ли заново скачивать сборку?','Нет. Укажи установленную папку в лаунчере, дождись проверки и нажми «Играть». При наличии архива можно нажать «Выбрать ZIP на ПК».'],
 ['Что делать, если Google Диск занят?','В версии 5.0.8 лаунчер может переключиться на MEGA. Также можно выбрать «С MEGA» вручную. У обоих сервисов есть ограничения на объём скачивания.'],
 ['Игра не запускается. Что проверить?','Проверь файлы в настройках лаунчера. Убедись, что стартер называется gmzstarter.exe. Если это не помогло, отправь в Discord код ошибки и версию лаунчера.'],
 ['Как включить свою музыку?','В кабинете выбери «Аудиосистема» и загрузи MP3, который ты вправе использовать. Сядь за руль своей машины, открой TAB, выбери аудиосистему и подтверди установку. Установку нельзя перенести в другую машину. Плеер открывается командой /audio, каталог — /music.']
]
const rules=[
 ['01   Ролевая игра','Действуй от лица персонажа. Не используй в игре сведения из чужих трансляций, чатов и голосовых каналов, если персонаж их не получал.'],
 ['02   Взаимодействие','Дай другому игроку возможность ответить на действие. Не нападай на персонажей без игровой причины и не срывай чужие сцены.'],
 ['03   Честная игра','Не используй читы, ошибки игры и автоматизацию для получения преимущества. О найденных проблемах сообщи администрации.'],
 ['04   Общение и музыка','Уважай собеседников. Не публикуй чужие данные и не мешай другим игрокам шумом. Загружай только записи, которые имеешь право воспроизводить рядом с другими людьми.'],
 ['05   Аккаунт','Не передавай доступ к персонажу. Администрации не нужны пароль, коды входа или файлы сессии.']
]
function questions(items){return `<div class="questions">${items.map(([q,a])=>`<details><summary>${q}${icon('chevron-down')}</summary><p>${a}</p></details>`).join('')}</div>`}
function staticPage(){
 if(route==='news')return section(h('Новости проекта','h1')+articles(site.news))
 if(route==='start')return section(h('Как начать играть','h1')+`<div class="banner"><h2>GOMAZING 5.0</h2><p>Лаунчер 5.0.8 для Windows • 1,9 МБ</p>${download}</div>`+steps()+h('Частые вопросы')+questions(faq))
 if(route==='privacy')return section(h('Конфиденциальность','h1')+`<article class="panel prose"><p>При входе сайт сверяет пароль с игровой базой. В браузере сохраняется cookie сеанса на срок до 12 часов. При выходе сессия закрывается. Для ограничения частоты запросов сервер временно учитывает IP-адрес.</p><p>Рейтинг открыто показывает ник и игровой результат. Загруженные MP3 хранятся на сервере и доступны для воспроизведения по прямой ссылке. Такие ссылки могут получить другие игроки. Не загружай личные записи.</p><p>Удалить свой файл можно в аудиосистеме. По вопросам доступа и удаления данных обратись к команде проекта.</p><div class="actions">${social}</div></article>`)
 const r=route==='rules'
 return section(h(r?'Правила игры':'Помощь','h1')+`<p>${r?'Памятка для игроков VENERA. Актуальные решения по спорным ситуациям уточняй у администрации.':'Ответы на вопросы об установке и личном кабинете.'}</p>`+questions(r?rules:faq)+`<div class="actions">${social}</div>`)
}
function modal(html){
 dialog.innerHTML=`<div class="close">${ctl('close','x','Закрыть')}</div>`+html
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
}
function tour(){
 const [pic,name,txt]=[
 [5,'Город и его жители','В одном городе встречаются водители, сотрудники полиции и предприниматели. Придумай своему герою историю и познакомься с другими игроками.'],
 [4,'Выбери свою роль','Стань свидетелем погони, устройся на работу или собери друзей и отправляйся в поездку. У каждой встречи на VENERA свой сценарий.'],
 [1,'Музыка в дороге','Установи аудиосистему в свою машину. Записи из личного кабинета можно включить для пассажиров и тех, кто находится рядом.']
 ][scene]
 modal(`<img class="cover" src="/assets/${pic}.webp" alt=""><article><small>ОБ ИГРЕ &nbsp; / &nbsp; 0${scene+1} из 03</small><h2>${name}</h2><p>${txt}</p><div class="actions">${scene===2?'<a class="primary" href="#start">Начать играть</a>':'<button class="primary" data-do="scene">Дальше '+icon('arrow-right')+'</button>'}${scene?ctl('back','arrow-left','Назад'):''}</div></article>`)
}
function showArticle(id){
 const n=site.news.find(x=>x.id===id)
 modal(`<img class="cover" src="/assets/${n.art}.webp" alt=""><article><small>${esc(n.category)} • ${date(n.date)}</small><h2>${esc(n.title)}</h2><p class="preserve">${esc(n.body)}</p><a class="more" href="#${n.art===1?'audio':'start'}">${n.art===1?'Открыть аудиосистему':'Как начать играть'} ${icon('arrow-right')}</a></article>`)
}
function table(){
 const filter=$('#filter').value.trim().toLowerCase()
 const items=topRows.map((x,i)=>({...x,rank:i+1})).filter(x=>x.nickname.toLowerCase().includes(filter))
 $('#rows').innerHTML=`<div class="row cap"><span>#</span><span>Игрок</span><span>${metrics[by][1]}</span></div>`+
 (items.slice(0,limit).map(r=>`<div class="row"><b class="place p${r.rank}">${r.rank<4?icon('trophy',17):''}${r.rank}</b><strong>${esc(r.nickname)}</strong><span>${fmt(r.points)} ${metrics[by][2]}</span></div>`).join('')||'<p class="empty">В топе нет такого игрока.</p>')
 $('#expand').hidden=items.length<=limit
}
function unavailable(title){
 return section('<div class="panel"><h1>'+title+'</h1><p>Нет связи с игровым сервером. Попробуй обновить страницу чуть позже.</p><div class="actions"><a class="secondary" href="#news">Новости</a><a href="#home">На главную</a></div></div>')
}
async function top(){
 const token=++generation
 if(site.dbReady===false){page.innerHTML=unavailable('Рейтинг игроков');return}
 page.innerHTML=section(`<div class="line">${h('Рейтинг игроков','h1')}${demo()}</div><div class="filters"><div class="pills">${site.metrics.map(m=>`<button data-do="metric" data-key="${m}" class="${m===by?'active':''}">${icon(metrics[m][3],17)}${metrics[m][0]}</button>`).join('')}</div><label class="search">${icon('search',18)}<input id="filter" type="search" placeholder="Поиск по никнейму" aria-label="Поиск по никнейму"></label></div><div class="panel table" id="rows">Загружаем топ…</div><button hidden id="expand" data-do="expand" class="secondary">Показать ещё</button>`)
 const data=await api('top?by='+by)
 if(token!==generation)return
 topRows=data;limit=10;$('#filter').oninput=()=>{limit=10;table()};table()
 
}
function login(){
 if(site.dbReady===false)return unavailable('Личный кабинет')
 if(site.loginEnabled===false)return section('<div class="panel"><h1>Личный кабинет</h1><p>Вход временно закрыт. Пока можно посмотреть рейтинг игроков и новости.</p><div class="actions"><a class="secondary" href="#top">Рейтинг игроков</a><a href="#news">Новости</a></div></div>')
 return `<section class="signin"><form class="panel form" id="auth">${h('Личный кабинет','h1')}<p>${site.demo?'Локальная версия. Используй тестовый аккаунт.':'Введи данные персонажа с сервера VENERA.'}</p>
 <label>Никнейм<input name="nickname" placeholder="Имя_Фамилия" autocomplete="username" required maxlength="24"></label>
 <label>Пароль<div class="pass"><input name="password" type="password" autocomplete="current-password" placeholder="Введи пароль" required maxlength="72">${ctl('eye','eye','Показать пароль').replace('<button','<button type="button"')}</div></label>
 <div role="alert"></div><button class="primary">Войти ${icon('log-in',19)}</button>
 ${site.demo?'<button type="button" class="secondary" data-do="demo">Войти в демо за один клик</button><small>Mnad_Test &nbsp; / &nbsp; Venera5!</small>':'<a class="more" href="#help">Помощь со входом</a>'}</form></section>`
}
const duration=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')
function audioView(){
 const active=lib.queue,rest=lib.songs.filter(t=>t.position===null)
 const row=(t,i,inList)=>{
  const file=lib.songs.find(s=>s.id===t.id)
  return `<div class="song"><span>${inList?i+1:icon('music-2')}</span><div><b>${esc(t.title||'Недоступная запись')}</b><small>${esc(t.artist)} ${t.duration_ms?'• '+duration(t.duration_ms):''}</small></div>
  <div class="buttons">${file?.media_token?ctl('listen','play','Слушать',t.id):file?'<small>Нужен перенос</small>':''}${inList?ctl('up','chevron-up','Выше',t.id,i===0)+ctl('down','chevron-down','Ниже',t.id,i===active.length-1)+ctl('remove','x','Убрать из плейлиста',t.id):file?.media_token?ctl('add','plus','Добавить в игру',t.id):''}${file?.media_token?ctl('delete','trash-2','Удалить файл',t.id):''}</div></div>`
 }
 return `<div class="audio-cover"><h2>Твоя музыка</h2><p>Плейлист в машине на VENERA</p><button class="primary" data-do="upload" ${lib.ready&&lib.canUpload&&lib.songs.length<lib.quota?'':'disabled'}>${icon('cloud-upload')}Загрузить MP3</button></div>
 ${lib.storage===false?'<p class="hint" role="alert">Хранилище музыки пока не подключено. Загрузка и редактирование недоступны.</p>':lib.ready?'':'<p class="hint" role="alert">Игровой сервер ещё не подготовил каталог. Загрузка и редактирование временно недоступны. После запуска мода обнови список.</p>'}<p class="hint">${lib.canUpload?'Загружено '+lib.songs.length+' из '+lib.quota+' MP3.':'Загрузка закрыта для этого аккаунта.'}</p>
 <div class="panel playlist"><div class="line"><h3>Плейлист · ${active.length} / ${lib.limit}</h3>${ctl('reload','refresh-cw','Обновить список')}</div><div id="player"></div>
 ${active.length?active.map((t,i)=>row(t,i,true)).join(''):'<p class="empty">Добавь свой первый MP3. Треки появятся здесь в порядке воспроизведения.</p>'}
 ${rest.length?'<h3>Вне плейлиста</h3>'+rest.map((t,i)=>row(t,i,false)).join(''):''}</div>
 <p class="hint">${site.demo?'В демо треки сохраняются только на этом компьютере.':'Мод проверяет обновления примерно каждые 5 секунд.'} Чтобы открыть плеер в машине, введи <b>/audio</b>. Общий каталог — <b>/music</b>.</p>`
}
function uploadForm(){
 modal(`<article><h2>Загрузить MP3</h2><p>До 15 МБ и 15 минут. Название и исполнитель — до 48 букв кириллицей в каждом поле.</p><form id="upload" class="form"><label>Запись<input type="file" name="file" accept=".mp3,audio/mpeg" required></label>
 <label>Название<input name="title" maxlength="96" required></label><label>Исполнитель<input name="artist" maxlength="96" required></label>
 <label class="agree"><input type="checkbox" name="rights" value="yes" required>У меня есть права на воспроизведение этой записи в игре. Я понимаю, что файл будет доступен по ссылке.</label>
 <div role="alert"></div><button class="primary">Добавить в плейлист</button></form></article>`)
 $('#upload input[type=file]').onchange=e=>{
  const f=e.target.files[0];if(!f)return
  const label=f.name.replace(/\.mp3$/i,'').split(' - ')
  if(label.length>1)$('#upload [name=artist]').value=label.shift()
  $('#upload [name=title]').value=label.join(' - ')
 }
}
function edit(id){
 const n=site.news.find(x=>x.id===id)||{}
 modal(`<article><h2>${id?'Изменить новость':'Новая публикация'}</h2><form class="form" id="post" data-id="${id||0}">
 <label>Заголовок<input name="title" required maxlength="85" value="${esc(n.title)}"></label><label>Рубрика<input name="category" required maxlength="24" value="${esc(n.category||'Проект')}"></label>
 <label>Обложка<select name="art">${['Зимний город','Аудиосистема','Автомобиль','Персонаж','Полиция','Закат'].map((a,i)=>`<option value="${i}" ${i===n.art?'selected':''}>${a}</option>`).join('')}</select></label>
 <label>Текст<textarea name="body" required maxlength="6000" rows="7">${esc(n.body)}</textarea></label><div role="alert"></div><button class="primary">Опубликовать</button></form></article>`)
}
function gameDate(seconds){
 if(!seconds)return 'Нет данных'
 return new Date(Number(seconds)*1000).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'})+' МСК'
}
async function account(){
 const token=++generation
 const key=route==='login'?'profile':route
 if(key==='editor'&&!site.user.admin){location.hash='profile';return}
 page.innerHTML=section(`<div class="line">${h('Личный кабинет','h1')}${demo()}</div><div class="account"><aside class="panel"><div class="who"><b>${esc(site.user.nickname.slice(0,1))}</b><div>${esc(site.user.nickname)}<small>VENERA • ID ${site.user.id}</small></div></div>
 ${Object.entries(tabs).filter(([k])=>k!=='editor'||site.user.admin).map(([k,[ic,v]])=>`<a href="#${k}" class="${k===key?'active':''}">${icon(ic,19)}<span>${v}</span><small>${({profile:'Профиль',audio:'Музыка',security:'Сеансы',cars:'Авто',editor:'Новости'})[k]}</small></a>`).join('')}
  ${site.user.admin?`<a href="/admin">${icon('settings',19)}<span>Управление сайтом</span><small>Админка</small></a>`:''}<button data-do="logout">${icon('log-out',19)}Выйти</button></aside><div id="detail">Загрузка…</div></div>`)
 if(key==='audio'){
  let data
  try{data=await api('music')}catch(error){
   if(token===generation)$('#detail').innerHTML='<div class="panel"><h2>Не удалось загрузить плейлист</h2><p>'+esc(error.message)+'</p><button class="secondary" data-do="reload">Обновить</button></div>'
   return
  }
  if(token!==generation)return
  lib=data;$('#detail').innerHTML=audioView()
  if(!lib.ready)document.querySelectorAll(lib.storage===false?'.song button':'.song button:not([data-do="listen"])').forEach(button=>button.disabled=true)
  return
 }
 const {user,cars,sessions,purchases}=await api('me')
 if(token!==generation)return
 site.user=user
 let html=''
 if(key==='profile')html=`<div class="banner"><small>ПЕРСОНАЖ • VENERA</small><h2>${esc(user.nickname)}</h2><a href="#top" class="more">Рейтинг игроков ${icon('arrow-right',17)}</a></div>
 <div class="stats">${[...site.metrics,'cars'].map(k=>{const m=metrics[k]||['','Транспорт','','car-front'];return `<div class="panel">${icon(m[3],24)}<small>${m[1]}</small><h3>${k==='cars'?(cars?.length??'—'):fmt(user[k])} ${m[2]}</h3></div>`}).join('')}</div>
 <div class="panel dossier"><h3>Данные персонажа</h3><dl>
 <div><dt>Место по деньгам</dt><dd>№ ${fmt(user.moneyRank)}</dd></div>
 <div><dt>Скин</dt><dd>№ ${Number(user.skin)}</dd></div>
 <div><dt>Регистрация</dt><dd>${gameDate(user.registeredAt)}</dd></div>
 <div><dt>Последний вход в игру</dt><dd>${gameDate(user.lastLogin)}</dd></div>
 </dl></div>
 <a class="panel line jump" href="#audio">${icon('headphones',24)} Открыть аудиосистему ${icon('arrow-right')}</a><section class="panel orders"><div class="line"><h3>Покупки</h3><a class="more" href="/shop">В магазин →</a></div>${purchases.map(p=>`<p class="line"><b>${esc(p.product_name)}</b><small>${p.delivered?"Выдано":"В очереди"}</small></p>`).join("")||"<p>Здесь появятся твои покупки.</p>"}</section>`
 if(key==='cars')html=`<div class="panel"><h2>Транспорт</h2>${cars===null?'<p>Сведения о машинах пока недоступны.</p>':cars.map(c=>`<div class="vehicle">${icon('car-front',28)}<div>Автомобиль №${Number(c.id)}<small>${c.volume===undefined?'Данные об аудиосистеме пока недоступны':c.volume===null?'Аудиосистема не установлена':'Аудиосистема • Громкость '+Number(c.volume)+'%'}</small></div></div>`).join('')||'<p>У персонажа пока нет личного транспорта.</p>'}<p>Для установки сядь за руль, открой TAB и выбери аудиосистему. Перенести её в другую машину нельзя.</p></div>`
 if(key==='security')html=`<div class="panel"><h2>Безопасность</h2><p>Активных сеансов на сайте — ${sessions}. Сеанс действует 12 часов. Если входил с чужого компьютера, закрой все сеансы, включая текущий.</p><button class="secondary" data-do="logoutAll">Завершить все сеансы</button></div><form class="panel form orders" id="password"><h3>Смена игрового пароля</h3><label>Текущий пароль<input name="old" type="password" autocomplete="current-password" required></label><label>Новый пароль<input name="next" type="password" autocomplete="new-password" minlength="6" maxlength="64" required></label><div role="alert"></div><button class="primary">Сменить пароль и выйти</button></form>`
 if(key==='editor')html=`<div class="panel"><div class="line"><h2>Новости</h2><button class="secondary" data-do="edit">Новая запись</button></div>${site.news.map(n=>`<button class="line edit" data-do="edit" data-id="${n.id}">${esc(n.title)}${icon('chevron-right')}</button>`).join('')}</div>`
 $('#detail').innerHTML=html
}
async function render(){
 generation++;dialog.close()
 route=location.hash.slice(1)||'home'
 const article=/^news\/(\d+)$/.exec(route);if(article)route="news"
 if(!Object.hasOwn(nav,route)&&!Object.hasOwn(tabs,route)&&!['login','privacy','help'].includes(route))route='home'
 chrome()
 window.scrollTo(0,0)
 document.title=(nav[route]||tabs[route]?.[1]||({login:'Вход',help:'Помощь',privacy:'Конфиденциальность'})[route])+' — GOMAZING 5.0'
 try{
  if(route==='home'){slide=0;home()}
  else if(route==='top')await top()
  else if(route==='login'||tabs[route]){if(site.user)await account();else page.innerHTML=login()}
  else {page.innerHTML=staticPage();if(article&&site.news.some(n=>n.id===Number(article[1])))showArticle(Number(article[1]))}
 }catch(e){page.innerHTML=section(`<p>${esc(e.message)}</p><button class="secondary" data-do="reload">Повторить</button>`)}
}
document.addEventListener('submit',async e=>{
 e.preventDefault()
 const form=e.target,body=new FormData(form),v=Object.fromEntries(body),button=form.querySelector('button.primary'),error=form.querySelector('[role=alert]')
 error.textContent='';button.disabled=true
 try{
  if(form.id==='auth'){
   site.user=await api('login',v)
   if(route==='login')location.hash='profile';else await render()
  }else if(form.id==='password'){await api('password',v);site.user=null;location.hash='login';notice('Пароль изменён. Войди заново.')}else if(form.id==='upload'){
   await api('music',body);dialog.close();await account();notice('Трек добавлен в плейлист')
  }else if(form.id==='post'){
   await api('news',{...v,art:Number(v.art),id:Number(form.dataset.id)})
   site=await api('site');dialog.close();await account();notice('Новость опубликована')
  }
 }catch(err){error.textContent=err.message}finally{button.disabled=false}
})
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-do]'),a=e.target.closest('a')
 if(a){dialog.close();$('nav').classList.remove('open')}
 if(e.target===dialog){
  const r=dialog.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
 }
 if(!b)return
 const op=b.dataset.do,id=Number(b.dataset.id)
 try{
  if(op==='menu')$('nav').classList.toggle('open')
  if(op==='close')dialog.close()
  if(op==='reload')await render()
  if(['slide','next','prev'].includes(op)){slide=op==='slide'?id:(slide+(op==='next'?1:2))%3;hero()}
  if(op==='tour'){scene=0;tour()}
  if(op==='scene'||op==='back'){scene+=op==='scene'?1:-1;tour()}
  if(op==='article')showArticle(id)
  if(op==='expand'){limit+=10;table()}
  if(op==='metric'){by=b.dataset.key;await top()}
  if(op==='eye'){const p=$('#auth [name=password]');p.type=p.type==='password'?'text':'password';b.innerHTML=icon(p.type==='text'?'eye-off':'eye');b.ariaLabel=p.type==='text'?'Скрыть пароль':'Показать пароль'}
  if(op==='demo'&&site.demo){$('#auth [name=nickname]').value='Mnad_Test';$('#auth [name=password]').value='Venera5!';$('#auth').requestSubmit()}
  if(op.startsWith('logout')){await api('logout',{all:op==='logoutAll'});site.user=null;location.hash='home'}
  if(op==='edit')edit(id)
  if(op==='upload')uploadForm()
  if(op==='listen'){
   const t=lib.songs.find(t=>t.id===id)
   $('#player').innerHTML=`<small>${esc(t.title)} • ${esc(t.artist)}</small><audio controls autoplay src="/media/music/${esc(t.media_token)}.mp3"></audio>`
   $('#player audio').onerror=()=>notice('Не удалось воспроизвести файл.')
  }
  if(op==='delete'){modal(`<article><h2>Удалить MP3?</h2><p>Запись исчезнет из библиотеки и плейлиста машины. Отменить удаление нельзя.</p><div class="actions"><button class="primary" data-do="erase" data-id="${id}">Удалить</button><button data-do="close">Отмена</button></div></article>`)}
  if(['add','remove','down','up','erase'].includes(op)){
   b.disabled=true
   await api('music/change',{op:op==='erase'?'delete':op,id,previous:lib.queue.map(t=>t.id)})
   dialog.close();await account()
  }
 }catch(err){b.disabled=false;dialog.close();notice(err.message)}
})
window.addEventListener('hashchange',render)
setInterval(()=>{if(route==='home'&&!document.hidden)online()},30000)
try{site=await api('site');await render();if(site.flash)notice(site.flash)}catch{page.innerHTML=section('<p>Нет связи с сервером. Обнови страницу.</p>')
}
