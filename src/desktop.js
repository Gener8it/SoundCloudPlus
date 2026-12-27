(()=>{
 if(window!==window.top||location.origin!=='https://soundcloud.com')return false;
 if(document.getElementById('sound-desk'))return document.documentElement.classList.contains('desk-loaded')?true:null;
 const q=(s,r=document)=>r.querySelector(s),all=(s,r=document)=>Array.from(r.querySelectorAll(s));
 const html=document.documentElement;
 const locale=/*LANG*/;
 const languages={en:'English',es:'Español','pt-BR':'Português (Brasil)',de:'Deutsch',fr:'Français','zh-CN':'简体中文',ja:'日本語',ru:'Русский'};
 const frame=document.createElement('div'),sheet=document.createElement('style');
 frame.id='sound-desk';frame.lang=locale;sheet.textContent=/*PAGECSS*/;
 document.head.append(sheet);document.body.append(frame);
 const ui=frame.attachShadow({mode:'closed'}),host=document.createElement('div'),feature=host.attachShadow({mode:'closed'});
 const css=/*CSS*/;
 ui.innerHTML='<style>'+css+'</style><div class="shell">'+/*HTML*/+'</div>';
 feature.innerHTML='<style>'+css+'</style><div class="shell" id="featured"></div>';
 const $=s=>q(s,ui), hero=q('#featured',feature),surface=$('.shell'),panel=$('main');
 const esc=t=>String(t??'').replace(/[<>"'&]/g,c=>'&#'+c.charCodeAt(0)+';');
 const sec=t=>t.split(':').reduce((n,k)=>60*n+(+k),0);
 const send=msg=>window.chrome?.webview?.postMessage(msg);
 const address=x=>{try{let u=new URL(x,location.origin);return x&&u.origin===location.origin?u.pathname+u.search:''}catch{return ''}};
 const image=x=>{try{const u=new URL(x);return u.protocol==='https:'&&u.hostname.endsWith('.sndcdn.com')?u.href:''}catch{return ''}};
 let prefs=/*PREFS*/;
 try{prefs=JSON.parse(localStorage.getItem('sounddesk-v3'))||prefs}catch{}
 let saved=Array.isArray(prefs.saved)?prefs.saved.map(a=>typeof a==='string'?{path:a,title:decodeSafe(a.split('/').pop()),artist:'[[Закладка]]',art:''}:a).filter(a=>a&&address(a.path)):[];
 function decodeSafe(a){try{return decodeURIComponent(a)}catch{return a}}
 let slide=0,mode='',timer,lastPath='',lastHero='',now={},drag='',lastUI='',firstLogged;
 const readTrack=()=>/*PLAYER*/;
 const control=/*CONTROL*/;
 /*ICONS*/
 /*MARQUEE*/
 /*RECORD*/
 /*SEARCH*/
 /*WORDS*/
 /*SPATIAL*/
 /*REMIX-UI*/
 const links=[
 ['home','home','[[Главная]]','/discover'],['feed','radio','[[Лента]]','/feed'],['library','grid','[[Медиатека]]','/you/library'],
 ['likes','heart','[[Мне нравится]]','/you/likes'],['lists','playlist','[[Плейлисты]]','/you/sets'],['history','history','[[История]]','/you/history'],['saved','save','[[Закладки]]',''],
 ['local','folder','[[Локальные файлы]]',''],
 ['stations','wave','[[Станции]]','/you/stations'],['artists','trend','[[Подписки]]','/you/following'],['albums','grid','[[Альбомы]]','/you/albums']
 ];
 const labels=new Map(links.filter(a=>a[3]).map(a=>[a[3],a[2]]));
 const tr=new Map(Object.entries({'More of what you like':'[[Вам может понравиться]]','Recently Played':'[[Недавно слушали]]','Recently played':'[[Недавно слушали]]','Made for you':'[[Для вас]]','Made For You':'[[Для вас]]','Artists to watch out for':'[[Новые имена]]','Curated by SoundCloud':'[[Выбор редакции]]','Trending by genre':'[[В тренде по жанрам]]','New releases':'[[Новинки]]','Your likes':'[[Мне нравится]]','Your playlists':'[[Ваши плейлисты]]','Liked tracks':'[[Любимые треки]]','Listening history':'[[История прослушивания]]','Playlists':'[[Плейлисты]]','Listening History':'[[История прослушивания]]','Your listening history':'[[История прослушивания]]','Your albums':'[[Альбомы]]','Your stations':'[[Станции]]','Following':'[[Подписки]]','All':'[[Все]]','Tracks':'[[Треки]]','Albums':'[[Альбомы]]','People':'[[Люди]]','Search results':'[[Результаты поиска]]','Upload':'[[Загрузить]]','Sign in':'[[Войти]]','Create account':'[[Регистрация]]','View all':'[[Показать все]]','Shuffle play':'[[Перемешать]]','Filter':'[[Фильтр]]','Next up':'[[Очередь]]','Clear':'[[Очистить]]','Your Library':'[[Медиатека]]','Likes':'[[Мне нравится]]','History':'[[История]]','Library':'[[Медиатека]]','Your Likes':'[[Мне нравится]]','Your Playlists':'[[Плейлисты]]','Overview':'[[Обзор]]','Your recent plays':'[[Недавно слушали]]','Recently played tracks':'[[Недавно слушали]]','Related tracks':'[[Похожие треки]]','Popular tracks':'[[Популярные треки]]'}));
 for(const [en,ru] of Object.entries({
   'Hear the tracks you’ve liked:':'[[Любимые треки]]','Hear the tracks you\'ve liked:':'[[Любимые треки]]','You have no playlists yet':'[[Пока нет плейлистов]]',
   'You have no albums yet':'[[Пока нет альбомов]]','You have no likes yet':'[[Пока нет любимых треков]]','View':'[[Вид]]',
   'Your listening history:':'[[История прослушивания]]','Recently played:':'[[Недавно слушали]]','Your liked tracks':'[[Мне нравится]]',
   'Autoplay station':'[[Автовоспроизведение]]','Shuffle':'[[Перемешать]]','See all':'[[Показать все]]',
   'Go to track':'[[Открыть трек]]','Popular searches':'[[Популярные запросы]]','Play all':'[[Слушать всё]]'
 }))tr.set(en,ru);
 function translate(v){return tr.get(v)||v.replace(/^Mixed for /,'[[Микс для]] ').replace(/^More like /,'[[Похоже на]] ').replace(/^Search results for /,'[[Результаты поиска по запросу]] ')}
 function translateNode(el,text){
   if(!el)return;
   for(const node of el.childNodes)if(node.nodeType===3&&node.textContent.trim()){
     let before=node.textContent.trim(),after=text||translate(before);
     if(after!==before)node.textContent=after
   }
 }
 function toast(text){$('#snack').textContent=text;$('#snack').classList.add('active');clearTimeout(timer);timer=setTimeout(()=>$('#snack').classList.remove('active'),2000)}
 function apply(){
   html.classList.add('scdesk');html.classList.toggle('dlight',!!prefs.light);html.classList.toggle('compact',!!prefs.dense);
   for(const el of [surface,hero]){el.classList.toggle('light',!!prefs.light);el.classList.toggle('dense',!!prefs.dense)}
   send(prefs.light?'light':'dark');
 }
 function persist(){try{localStorage.setItem('sounddesk-v3',JSON.stringify({light:!!prefs.light,dense:!!prefs.dense,saved}))}catch{toast('[[Не удалось сохранить настройки]]')}}
 function nav(){
  $('#nav').innerHTML=links.map(([key,g,title,path],i)=>(i===3?'<h3>[[Моя музыка]]</h3>':key==='stations'?'<h3>[[Обзор]]</h3>':'')+'<button data-nav="'+key+'" title="'+title+'">'+icon(g)+'<span>'+title+'</span></button>').join('');
  $('aside .brand').title='[[Главная]]';$('aside .brand').dataset.nav='home'
 }
 function activeNav(){
   let current=mode||links.find(x=>x[3]===location.pathname)?.[0];
   for(let b of all('[data-nav]',ui))b.classList.toggle('on',b.dataset.nav===current);
   $('.tail button').classList.toggle('on',mode==='settings')
 }
 function hide(){if(mode==='words')words.reset();mode='';panel.hidden=true;html.classList.remove('desk-modal');activeNav()}
 let discordEnabled=false,discordHint='';
 window.addEventListener('desk-update',e=>{
   const {version,state,next}=e.detail||{};
   $('.tail button')?.classList.toggle('has-update',!!next);
   const control=$('[data-act=check-update]');
   if(!control)return;
   control.disabled=state==='checking'||state==='downloading';
   control.querySelector('small').textContent=version;
   control.querySelector('span').textContent=({checking:'[[Проверка обновлений…]]',ready:next,current:'[[Установлена последняя версия]]',downloading:'[[Загрузка обновления…]]'})[state]||'[[Проверить обновления]]'
 });
 send('update-status');
 function updateDiscord(){
   const control=$('[data-act=discord]');
   if(!control)return;
   control.setAttribute('aria-checked',String(discordEnabled));
   control.title=discordHint;
   $('#rpcStatus').textContent=discordEnabled?'[[Вкл.]]':'[[Выкл.]]'
 }
 window.addEventListener('desk-playback-clock',()=>send('playback-clock'));
 let scale=100;
 window.addEventListener('desk-scale',e=>{
   scale=Number(e.detail);const value=$('#scaleValue');if(value)value.textContent=scale+'%'
 });
 /*PAGES*/
 window.addEventListener('desk-presence',e=>{
   discordEnabled=e.detail?.enabled===true;
   discordHint=String(e.detail?.state||'');
   updateDiscord()
 });
 function show(which){
   if(mode==='words')words.reset();
   if(which===mode&&!panel.hidden){hide();return}
   mode=which;panel.hidden=false;html.classList.add('desk-modal');activeNav();
   panel.innerHTML='<div class="line"><h1>'+(mode==='saved'?'[[Закладки]]':'[[Настройки]]')+'</h1><button class="icon" data-act="dismiss" title="[[Закрыть]]">'+icon('close')+'</button></div>'+
   (which==='saved'?'<p class="sub">[[Сохранено на этом компьютере]]</p><br>'+(saved.length?saved.map((x,i)=>'<div class="bookmark"><button class="meta" data-url="'+esc(address(x.path))+'">'+(image(x.art)?'<img alt="" src="'+esc(image(x.art))+'">':icon('save'))+'<span><b>'+esc(x.title)+'</b><small>'+esc(x.artist)+'</small></span></button><button class="icon marked" data-remove="'+i+'" title="[[Убрать из закладок]]">'+icon('save')+'</button></div>').join(''):'<div class="empty">'+icon('save')+'<h2>[[Пока нет закладок]]</h2><p>[[Нажмите на значок закладки в плеере или на главной.]]</p></div>'):
   '<button class="config" data-act="theme">[[Оформление]]<span>'+(prefs.light?'[[Светлое]]':'[[Тёмное]]')+'</span></button><button class="config" data-act="density">[[Карточки]]<span>'+(prefs.dense?'[[Компактные]]':'[[Обычные]]')+'</span></button><div class="config scale">[[Масштаб интерфейса]]<div><button data-act="zoom-out" title="[[Уменьшить]]">−</button><button id="scaleValue" data-act="zoom-reset" title="[[Вернуть 100%]]">'+scale+'%</button><button data-act="zoom-in" title="[[Увеличить]]">+</button></div></div><button class="config" popovertarget="fxMenu">[[Эффекты трека]]<span id="fxSetting"></span></button><button class="config" popovertarget="sceneMenu" title="Ctrl + Shift + S">Spatial Audio<span id="sceneSetting"></span></button><button class="config" data-act="discord" role="switch" aria-label="Discord Rich Presence">Discord Rich Presence<span id="rpcStatus" aria-hidden="true"></span></button><button class="config" data-act="mini">[[Мини-плеер]]<span>Ctrl + M</span></button><button class="config" data-url="/settings">[[Настройки SoundCloud]]'+icon('right')+'</button><button class="config" data-url="/upload">[[Загрузить трек]]'+icon('right')+'</button><p class="sub">Ctrl + K — [[поиск]] &nbsp; · &nbsp; [[Пробел — пауза]] &nbsp; · &nbsp; F5 — [[обновить]]</p>')
   if(mode==="settings"){
     const language=document.createElement('div');
     language.className='config language';
     language.innerHTML='<label for="appLanguage">[[Язык]]</label><span class="langPicker"><select id="appLanguage"></select>'+icon('right')+'</span>'+
       '<div hidden><span>[[Смена языка перезагрузит плеер и остановит воспроизведение.]]</span><button type="button">[[Применить]]</button></div>';
     panel.querySelector('.line').after(language);
     language.insertAdjacentHTML('afterend','<button class="config update" data-act="check-update"><b>SoundCloud+<small></small></b><span aria-live="polite">[[Проверить обновления]]</span></button>');
     send('update-status');
     const select=$('#appLanguage'),confirm=language.querySelector('div');
     for(const [code,name] of Object.entries(languages)){
       const opt=new Option(name,code,false,code===locale);opt.lang=code;select.add(opt)
     }
     select.onchange=()=>{confirm.hidden=select.value===locale};
     select.onkeydown=e=>e.stopPropagation();
     confirm.querySelector('button').onclick=e=>{if(e.isTrusted&&select.value!==locale)send('language:'+select.value)};
     spatial.update();trackFX.update();updateDiscord()
   }
 }
 function toggleSave(item){
   if(!item?.path)return;
   const i=saved.findIndex(x=>x.path===item.path);
   if(i>=0){saved.splice(i,1);toast('[[Закладка удалена]]')}else{saved.unshift({title:item.title,artist:item.artist,path:item.path,art:image(item.art||item.cover)});toast('[[Добавлено в закладки]]')}
   persist();lastHero='';lastUI='';if(mode==='saved'){mode='';show('saved')}tick()
 }
 function navigate(path){
   hide();let href=address(path);if(!href)return;
   if(href===location.pathname+location.search){scrollTo(0,0);return}
   const a=document.createElement('a');a.href=href;a.style.display='none';(q('#app')||document.body).append(a);a.click();a.remove();
 }
 function tileInfo(tile){
   if(!tile)return null;
   let a=q('.playableTile__mainHeading',tile),u=q('.playableTile__usernameHeading',tile),bg=q('.image__full',tile)?.style.backgroundImage||'';
   return {title:a?.textContent.trim()||'',artist:u?.textContent.trim()||'',path:address(q('.playableTile__artworkLink',tile)?.getAttribute('href')||a?.getAttribute('href')),art:image(bg.match(/https:[^"')]+/)?.[0]),tile}
 }
 function picks(){return all('.mixedSelectionModule .playableTile').filter(el=>q('.playButton',el)&&q('.playableTile__mainHeading',el)).slice(0,12)}
 function current(){const items=picks();return tileInfo(items[slide%items.length])}
 function renderHero(home,logged){
   const el=q('#content'),item=home?current():null;
   if(!item||!el){host.remove();lastHero='';return}
   if(!host.isConnected){el.before(host);if(scrollY<95)requestAnimationFrame(()=>scrollTo(0,0))}
   const sig=[item.title,item.artist,item.path,slide,logged,innerWidth,innerHeight].join('|');if(lastHero===sig)return;lastHero=sig;
   const title=esc(item.title),artist=esc(item.artist);
   hero.innerHTML='<section class="hero"><canvas></canvas><div class="feature-copy"><div class="eyebrow">'+icon('wave')+(logged?'[[Для вас]]':'[[Выбор SoundCloud]]')+'</div><h1><button data-act="detail" title="'+title+'">'+title+'</button></h1><p title="'+artist+'">'+artist+'</p><div class="actions"><button class="start" data-act="listen">'+icon('play')+'[[Слушать]]</button><button class="icon '+(saved.some(x=>x.path===item.path)?'marked':'')+'" data-act="save" title="[[Закладка]]">'+icon('save')+'</button></div></div><div class="steps"><button class="icon" title="[[Назад]]" data-act="before">'+icon('left')+'</button><button class="icon" title="[[Далее]]" data-act="after">'+icon('right')+'</button></div></section>';
   if(item.title.length>19)q("h1 button",hero).classList.add("long");paint()
 }
 // Keep the loaded thumbnail until its higher-resolution variant is decoded.
 // Change just the size suffix, retaining the query on generated mix artwork.
 function improveCover(src,size,applyImage){
   const safe=image(src);if(!safe)return;
   const url=new URL(safe);
   const variant=/-(?:large|t(\d+)x\d+)(?=\.(?:jpe?g|png|webp)$)/i;
   const match=url.pathname.match(variant);
   if(!match||Number(match[1]||100)>=size)return;
   url.pathname=url.pathname.replace(variant,'-t'+size+'x'+size);
   const next=new Image();
   next.decoding='async';
   next.src=url.href;
   next.decode().then(()=>{
     if(next.naturalWidth>Number(match[1]||100))applyImage(next.src)
   }).catch(()=>{if(size>500)improveCover(src,500,applyImage)})
 }
 const coverState=new WeakMap();
 function sharpen(el,state){
   const original=el.style.backgroundImage;
   if(!original||!state.near||!el.isConnected)return;
   const size=state.width*devicePixelRatio>500?1080:500;
   if(state.original===original&&state.size===size)return;
   state.original=original;state.size=size;
   const src=original.match(/url\(["']?(https:[^"')]+)/)?.[1];
   if(!src)return;
   improveCover(src,size,url=>{
     if(!el.isConnected||el.style.backgroundImage!==original||state.size!==size)return;
     el.style.backgroundImage='url("'+url+'")';
     state.original=el.style.backgroundImage
   })
 }
 const nearbyCovers=new IntersectionObserver(entries=>{
   for(const entry of entries){
     const state=coverState.get(entry.target);
     state.near=entry.isIntersecting;state.width=entry.boundingClientRect.width;
     sharpen(entry.target,state)
   }
 },{rootMargin:'160px'});
 const coverSizes=new ResizeObserver(entries=>{
   for(const {target,contentRect} of entries){
     const state=coverState.get(target);
     state.width=contentRect.width;sharpen(target,state)
   }
 });
 function watchCovers(){
   for(const el of all('#content .mixedSelectionModule .image__full,#content .listenNetworkInfo__imageLink .image__full')){
     const state=coverState.get(el);
     if(state){if(state.near)sharpen(el,state);continue}
     coverState.set(el,{near:false,width:0});
     nearbyCovers.observe(el);coverSizes.observe(el)
   }
 }
 function galleries(){
   watchCovers();
   for(let m of all('.mixedSelectionModule')){
     const title=q('.mixedSelectionModule__title',m),row=q('.tileGallery__sliderPanel',m);
     if(!title||!row||q('.dk-scroll',title))continue;
     const controls=document.createElement('div');controls.className='dk-scroll';
     for(let [iconName,label,n] of [['left','[[Назад]]',-1],['right','[[Далее]]',1]]){
       let b=document.createElement('button');b.innerHTML=icon(iconName);b.title=label;b.type='button';
       b.onclick=()=>{const r=q('.tileGallery__sliderPanel',m);if(!r)return;
         const next=r.scrollLeft+n*(r.clientWidth+20);r.scrollTo({left:next>r.scrollWidth-3?0:next<0?r.scrollWidth:next,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
       controls.append(b)
     }title.append(controls)
   }
 }
 function fill(el,n){el.value=n;el.style.setProperty('--amount',100*n/el.max+'%')}
 // Read and operate the very same SoundCloud button. The shuffle SVG
 // shares its class with the button, and the title never changes state.
 function playbackMode(name,labels){
   const button=$('#'+name);
   const shortcut=button.getAttribute('aria-keyshortcuts');
   const selector=':is(button,[role=button]).'+name+'Control,.playControls__'+name+' :is(button,[role=button])';
   let source=null,previous='',pending=0;
   const observer=new MutationObserver(refresh);
   function read(){
     if(!source||source.matches(':disabled,.disabled,.m-disabled,[aria-disabled=true]'))return 'unavailable';
     const active=source.matches('.m-active,.active,[aria-pressed=true],[aria-checked=true]');
     if(name==='shuffle')return source.classList.contains('m-shuffling')||active?'on':'off';
     if(source.classList.contains('m-one'))return 'one';
     if(source.classList.contains('m-none'))return 'off';
     return source.classList.contains('m-all')||active?'all':'off'
   }
   function refresh(){
     const current=q('.playControls')?.querySelector(selector)||null;
     if(current!==source){
       observer.disconnect();source=current;
       if(source)observer.observe(source,{attributes:true,attributeFilter:['class','aria-pressed','aria-checked','aria-disabled','disabled']})
     }
     const value=read();
     if(previous===value)return;
     const [label,action]=labels[value];
     const enabled=value!=='unavailable'&&value!=='off';
     button.disabled=value==='unavailable';
     button.title=action?label+' · '+action+' ('+shortcut+')':label;
     button.setAttribute('aria-label',label);
     button.setAttribute('aria-pressed',String(enabled));
     button.dataset.mode=value;
     if(name==='repeat'&&(value==='one'||previous==='one'))button.innerHTML=icon(value==='one'?'repeatOne':'repeat');
     previous=value;
     if(pending){clearTimeout(pending);pending=0;toast(label)}
   }
   function press(){
     refresh();
     if(button.disabled)return;
     clearTimeout(pending);
     pending=setTimeout(()=>{pending=0;toast('SoundCloud [[не изменил режим]]')},1000);
     source.click();
     refresh()
   }
   return {refresh,press}
 }
 const playbackModes={
   shuffle:playbackMode('shuffle',{
     off:['[[Перемешивание выключено]]','[[Перемешать очередь]]'],on:['[[Перемешивание включено]]','[[Вернуть обычный порядок]]'],
     unavailable:['[[Перемешивание недоступно]]']
   }),
   repeat:playbackMode('repeat',{
     off:['[[Повтор выключен]]','[[Повторять трек]]'],one:['[[Повтор трека]]','[[Повторять всю очередь]]'],
     all:['[[Повтор всей очереди]]','[[Выключить повтор]]'],unavailable:['[[Повтор недоступен]]']
   })
 };
 let nextSecond=0,clockFrame=0;
 function renderTime(t){
   clearTimeout(nextSecond);
   if(!t||!frame.isConnected)return;
   words.retime(t);
   const elapsed=$('#elapsed'),duration=$('#duration');
   if(elapsed.textContent!==t.displayElapsed)elapsed.textContent=t.displayElapsed;
   if(duration.textContent!==t.displayDuration)duration.textContent=t.displayDuration;
   if(drag!=='seek')fill($('#seek'),t.totalSeconds>0?1000*t.playSeconds/t.totalSeconds:0);
   // Refresh the digits at the next second without re-rendering the page.
   if(t.precise&&t.playing&&!document.hidden)
     nextSecond=setTimeout(()=>renderTime(readTrack()),Math.ceil(1000*(1-t.playSeconds%1))+12)
 }
 function refreshTime(){
   if(!clockFrame)clockFrame=requestAnimationFrame(()=>{clockFrame=0;renderTime(readTrack())})
 }
 window.addEventListener('desk-scene-state',refreshTime);
 window.addEventListener('desk-playback-clock',refreshTime);
 document.addEventListener('visibilitychange',refreshTime);
 let download={state:'idle'},downloadKey='',probe=null,probeNumber=0;
 const failedSources=new Set();
 function hasDownload(){
   if(!now.title||!now.path||failedSources.has(now.path))return false;
   const info=releaseInfo.get(now.path);
   if(!info)return false;
   if(now.logged&&info.downloadable)return true;
   const comment=info.tags?.comment||'';
   if(!(info.seconds>0||now.totalSeconds>0)||(!info.offerUrl&&!/https:\/\//i.test(comment)))return false;
   if(probe?.info!==info||probe.path!==now.path){
     probe={id:++probeNumber,path:now.path,info,available:false};
     send('check-offer:'+JSON.stringify({id:probe.id,comment,offerTitle:info.offerTitle,offerUrl:info.offerUrl}))
   }
   return probe.available
 }
 window.chrome?.webview?.addEventListener('message',({data})=>{
   if(!probe||data?.offerCheck!==probe.id||probe.path!==now.path)return;
   probe.available=data.available===true;
   renderDownload()
 });
 function renderDownload(){
   const btn=$('#downloadNow'),same=now.path===download.slug;
   const busy=['choosing','saving','tagging'].includes(download.state);
   const done=same&&download.state==='done';
   const visible=busy?same:done||hasDownload();
   const key=[now.path,visible,download.state,download.progress,download.slug].join('|');
   if(key===downloadKey)return;
   downloadKey=key;
   btn.hidden=!visible;
   btn.classList.toggle('marked',done||busy);
   btn.classList.toggle('downloading',busy);
   btn.innerHTML=icon(busy?'close':done?'downloaded':'download');
   const percent=busy&&download.progress>=0?download.progress:null;
   btn.style.setProperty('--saved',(percent??27)+'%');
   btn.classList.toggle('pending',busy&&percent===null);
   btn.ariaLabel=busy?'[[Отменить загрузку]]'+(percent!==null?' · '+percent+'%':''):done?'[[Скачанные]]':'[[Скачать MP3]]';
   btn.title=btn.ariaLabel+(busy||done?'':' · [[Выбор источника (Shift + клик)]]')
 }
 window.addEventListener('desk-download',e=>{
   download=e.detail;
   if(download.state==='unavailable'){
     if(failedSources.size>=64)failedSources.delete(failedSources.keys().next().value);
     failedSources.add(download.slug)
   }
   if(download.state==='done')failedSources.delete(download.slug);
   renderDownload();
   if(download.notice)toast(download.notice)
 });
 function sync(t){
   if(now.path!==t?.path)probe=null;
   now=t||{};
   renderDownload();
   playbackModes.shuffle.refresh();playbackModes.repeat.refresh();
   spatial.update(t);
   trackFX.update(t);
   words.update(t);
   const x=t.title?{title:t.title,artist:t.artist,art:t.cover,path:t.path}:current()||{title:'SoundCloud+',artist:'[[Выберите трек]]'};
   const liked=!!q('.playbackSoundBadge__like.sc-button-selected,.playbackSoundBadge__like[aria-pressed=true]');
   let id=[x.title,x.artist,x.art,x.path,t.playing,liked,t.volume].join('|');
   if(lastUI!==id){
     lastUI=id;setPlayerTitle(x.title);$('#artist').textContent=x.artist;
     $('#art').hidden=!image(x.art);if(image(x.art))$('#art').src=image(x.art);
     $('#likeNow').hidden=!t.title;$('#likeNow').classList.toggle('marked',liked);
     $('#saveNow').disabled=!x.path;$('#saveNow').classList.toggle('marked',saved.some(a=>a.path===x.path));
     $('#toggle').innerHTML=icon(t.playing?'pause':'play');$('#mute').innerHTML=icon(t.volume===0?'mute':'volume');
   }
   renderTime(t);$('#seek').disabled=!t.title;
   releaseInfo.player(t);
   if(drag!=='volume')fill($('#volume'),t.volume)
 }
 let observedQueue=null;
 function closeQueue(){q('.playControls__queue .queue.m-visible .queue__hide')?.click()}
 document.addEventListener('click',e=>{
   if(e.target.closest?.('header.header'))closeQueue()
 },true);
 ui.addEventListener('click',e=>{
   if(e.target.closest?.('#sceneButton,[popovertarget=fxMenu],[data-act=words],[data-act=settings],[data-nav]'))closeQueue()
 },true);
 function syncQueue(){
   const open=!!observedQueue && !!q('.queue.m-visible',observedQueue);
   observedQueue?.classList.toggle('desk-open',open);
   $('[data-act=queue]').setAttribute('aria-expanded',String(open))
 }
 function labelQueue(){
   if(!observedQueue)return;
   const heading=q('.queueFallback__stationMode .queueFallback__heading',observedQueue);
   if(heading){
     translateNode(heading,'[[Автовоспроизведение]]');
     translateNode(q('.queueFallback__stationMode .queueFallback__subheading',observedQueue),'[[Включать похожие треки после очереди]]');
     q('.queueFallback__toggle input',observedQueue)?.setAttribute('aria-label','[[Автовоспроизведение похожих треков]]')
   }
   for(const button of all('.queue__hide,.queue__clear',observedQueue)){
     const caption=button.matches('.queue__hide')?'[[Закрыть очередь]]':'[[Очистить очередь]]';
     if(button.title!==caption){button.title=caption;button.setAttribute('aria-label',caption)}
   }
 }
 const queueObserver=new MutationObserver(records=>{
   if(records.some(r=>r.type==='childList'))labelQueue();
   if(records.some(r=>r.target===observedQueue||r.target.classList?.contains('queue')))syncQueue()
 });
 // A slow page must never fall back to the unstyled service after a timeout.
 let pendingSince=0;
 const pageError=document.createElement('div');
 pageError.className='pageError';pageError.hidden=true;
 pageError.innerHTML='<span role="status">[[Не удалось загрузить интерфейс. Повторите попытку.]]</span><button type="button">'+icon('refresh')+'[[Обновить]]</button>';
 pageError.querySelector('button').onclick=()=>location.reload();
 surface.append(pageError);
 function checkPage(){
   const waiting=document.body.classList.contains('crossfade-iframe-active')
     ?q('iframe.webiIframe:not(.sc-hidden):not(.desk-painted)')
     :q('#app #content:has(.l-listen-hero,.l-user-hero,.listenContent__visual,.l-hero-banner .systemPlaylistHero):not(:has(.ds-host>.ds-page))');
   if(!waiting)pendingSince=0;
   else if(!pendingSince)pendingSince=Date.now();
   pageError.hidden=!pendingSince||Date.now()-pendingSince<12000
 }
 function tick(){
   if(!frame.isConnected)return;
   bindContent();
   const t=readTrack();if(!t)return;
   const home=location.pathname==='/'||/^\/discover\/?$/.test(location.pathname);
   html.classList.toggle('start',home);
   if(lastPath!==location.href){lastPath=location.href;hide();slide=0;lastHero='';pendingSince=0}
   if(firstLogged!==t.logged){firstLogged=t.logged;lastHero='';failedSources.clear();if(t.logged)hide()}
   fitTrack(t);checkPage();refreshSearch();
   for(let filter of all('.l-collection input[placeholder="Filter"]'))filter.placeholder='[[Фильтр]]';
   for(let node of all('.mixedSelectionModule__titleText,.collectionSection__subHeading,.emptyNetworkPage__headline,.header__login,.header__signup,.uploadButton__title,.header__soundInput .uploadButton,.g-tabs-link,.listDisplayToggle__title,.l-collection h1,.searchTitle,.queue__title,.queue__clear,.collectionSection__link,.soundList__heading'))translateNode(node,node.classList.contains('g-tabs-link')?labels.get(node.pathname):null);
   const queue=q('.playControls__queue');
   if(queue!==observedQueue){
     queueObserver.disconnect();observedQueue=queue;
     if(queue){queueObserver.observe(queue,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});labelQueue()}
   }
   syncQueue();
   renderHero(home,t.logged);galleries();sync(t);
 }
 function jump(n){let count=picks().length;if(!count){navigate('/discover');return}slide=(slide+n+count)%count;tick()}
 function playFeatured(){
   const item=current();if(item)q('.playButton',item.tile)?.click();else navigate('/discover')
 }
 function act(e){
   let b=e.target.closest('button,[data-nav]');if(!b)return;
   if(b.hasAttribute('popovertarget')||b.closest('#sceneMenu,#fxMenu'))return;
   let {act:a,nav:n,url,remove,kind}=b.dataset;
   if(n==='saved')return show(n);
   if(n==='local'){if(e.isTrusted)send('library');return}
   if(n)return navigate(links.find(x=>x[0]===n)[3]);
   if(url)return navigate(url);
   if(remove!=null)return toggleSave(saved[Number(remove)]);
   if(kind==='like'){q('.playbackSoundBadge__like')?.click();return}
   switch(a){
    case 'download':
      if(!e.isTrusted)return;
      if(['choosing','saving','tagging'].includes(download.state)){send('cancel-download');return}
      if(download.state==='done'&&download.slug===now.path){send('open-downloads');return}
      if(!/^\/[a-z0-9_-]+\/[a-z0-9_-]+$/i.test(now.path)){toast('[[Скачивание недоступно]]');return}
      if(e.shiftKey)send('download-options:'+now.path+'\n'+JSON.stringify(releaseInfo.get(now.path)?.tags||{}));
      else send('download:'+now.path);
      return;
    case 'before':jump(-1);break;
    case 'after':jump(1);break;
    case 'listen':playFeatured();break;
    case 'detail':navigate(current()?.path);break;
    case 'save':toggleSave(current());break;
    case 'saveNow':toggleSave(now.title?now:current());break;
    case 'current':navigate(now.path||current()?.path||'/discover');break;
    case 'settings':show('settings');break;
    case 'words':words.toggle();break;
    case 'word-retry':words.retry();break;
    case 'word-follow':words.follow();break;
    case 'word-jump':words.jumpTo(+b.dataset.index);break;
    case 'discord':if(e.isTrusted)send('discord');break;
    case 'check-update':if(e.isTrusted)send('check-update');break;
    case 'zoom-in':case 'zoom-out':case 'zoom-reset':send(a);break;
    case 'dismiss':hide();break;
    case 'theme':case 'density':{
     let k=a==='theme'?'light':'dense';prefs[k]=!prefs[k];persist();apply();mode='';show('settings');lastHero='';tick();break}
    case 'mini':send('mini');break;
    case 'toggle':if(!now.title)playFeatured();else q('.playControls__play')?.click();break;
    case 'prev':case 'next':if(!now.title)jump(a==='prev'?-1:1);else q('.playControls__'+a)?.click();break;
    case 'queue':{
     if(q('.dropdownMenu .profileMenu'))q('.header__userNavUsernameButton')?.click();
     if(q('.dropdownMenu .moreMenu'))q('.header__moreButton')?.click();
     if(!control('queue','')){let b=q('.playControls .playbackSoundBadge__showQueue,.playControls [class*="showQueue"],.playControls [class*="queueToggle"],.playControls .queueButton');if(b)b.click();else toast('[[Сначала включите трек]]')}
     break
    }
    case 'shuffle':case 'repeat':playbackModes[a].press();return;
    case 'mute':if(!control(a,''))toast('[[Управление пока недоступно]]');break;
   }
   setTimeout(tick,120)
 }
 for(let root of [ui,feature])root.addEventListener('click',act);
 ui.addEventListener('click',e=>{
   if(html.dataset.deck==='strip'&&e.target.closest('#playing,#wordsButton,#sceneButton,#fxButton,[data-act=queue]'))send('cloud-expand')
 },true);
 for(let id of ['seek','volume']){
   const el=$('#'+id);
   const finish=()=>{if(drag===id)drag='';el.parentElement.classList.remove('adjusting');setTimeout(tick,120)};
   el.oninput=()=>{
     drag=id;fill(el,+el.value);
     if(id==='volume'){
       control(id,el.value);
       $('#level').textContent=el.value+'%';el.parentElement.classList.add('adjusting');
       $('#mute').innerHTML=icon(+el.value?'volume':'mute')
     }
   };
   el.onchange=()=>{if(id==='seek')control(id,el.value);finish()};
   el.onpointercancel=el.onlostpointercapture=el.onblur=finish;
   el.onpointerup=()=>{if(drag===id)finish()}
 }
 window.addEventListener('keydown',e=>{
   if(html.dataset.deck==='page'&&e.code==='Space'&&!e.target.closest?.('input,textarea,button,[contenteditable=true]')&&!ui.activeElement){
     e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)send('local-toggle');return
   }
   if(e.ctrlKey&&e.shiftKey&&e.code==='KeyS'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)spatial.toggle();return}
   if(e.key==='Escape'&&(spatial.open()||trackFX.open()||(CSS.supports('selector(:open)')&&$('#appLanguage')?.matches(':open')))){e.stopPropagation();return}
   if(e.ctrlKey&&e.code==='KeyL'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)words.toggle();return}
   if(e.ctrlKey&&e.code==='KeyK'){e.preventDefault();hide();q('.headerSearch__input')?.focus();q('.headerSearch__input')?.select()}
   if(e.key==='Escape'&&mode)hide();
   if(e.code==='Space'&&ui.activeElement?.tagName==='BUTTON'){e.stopPropagation()}
 },true);
 for(let ev of ['focusin','click'])document.addEventListener(ev,e=>{if(mode&&e.target.closest?.('header.header'))hide()},true);
 let resize;window.addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(tick,130)});
 // One layout pass before paint, even if a page arrives in several fragments.
 let queued=false,observedContent=null,observedHeader=null;
 function scheduleLayout(){
   if(queued)return;
   queued=true;
   requestAnimationFrame(()=>{queued=false;tick()})
 }
 const contentObserver=new MutationObserver(scheduleLayout);
 const headerObserver=new MutationObserver(scheduleLayout);
 function bindContent(){
   const header=q('#app header.header');
   if(header!==observedHeader){
     observedHeader=header;headerObserver.disconnect();
     if(header)headerObserver.observe(header,{childList:true,subtree:true})
   }
   const content=q('#content');
   if(content===observedContent)return;
   observedContent=content;contentObserver.disconnect();
   if(content)contentObserver.observe(content,{childList:true,subtree:true});
   scheduleLayout()
 }
 new MutationObserver(scheduleLayout).observe(document.body,{attributes:true,attributeFilter:['class'],childList:true});
 const appRoot=q('#app');
 if(appRoot)new MutationObserver(scheduleLayout).observe(appRoot,{childList:true});
 document.addEventListener('load',e=>{if(e.target?.matches?.('iframe.webiIframe'))scheduleLayout()},true);
 window.addEventListener('popstate',scheduleLayout);
 bindContent();
 nav();apply();tick();
 html.classList.add('desk-loaded');
 document.getElementById('desk-first-paint')?.remove();
 setInterval(tick,750);return true
})()







