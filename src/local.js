(()=>{
 'use strict';
 const ui=document,locale=document.documentElement.lang;
 const q=(s,r=ui)=>r.querySelector(s),$=q,all=(s,r=ui)=>Array.from(r.querySelectorAll(s));
 const send=value=>chrome.webview.postMessage(value);
 const esc=t=>String(t??'').replace(/[<>"'&]/g,c=>'&#'+c.charCodeAt(0)+';');
 const audio=new Audio();
 let now={},items=[],results=[],current,context,timer,shuffle=false,repeat=0,queue=[],seeking=false,busy=false;
 function toast(text){$('#snack').textContent=text;$('#snack').classList.add('active');clearTimeout(timer);timer=setTimeout(()=>$('#snack').classList.remove('active'),3500)}
 /*ICONS*/
 /*MARQUEE*/
 /*SPATIAL*/
 /*REMIX-UI*/
 const main=$('main'),brand=$('.brand');
 $('aside').remove();main.hidden=false;
 for(const el of all('#wordsButton,#likeNow,#saveNow,#downloadNow,[data-act=queue]'))el.remove();
 const art=$('#art');
 art.hidden=true;art.onerror=()=>{art.hidden=true};
 const detail=document.createElement('dialog');
 detail.id='trackDetails';detail.setAttribute('aria-labelledby','detailTitle');$('.shell').append(detail);
 const cover=(t,full=false)=>t?.artwork?'/'+(full?'cover':'thumb')+'/'+encodeURIComponent(t.id)+'?v='+encodeURIComponent(t.revision):'';
 const number=(n,total)=>n?(total?n+' / '+total:n):'';
 function details(t){
   if(!t)return;
   const fields=[
    ['[[Исполнитель]]',t.artist],['[[Альбом]]',t.album],['[[Исполнитель альбома]]',t.albumArtist],
    ['[[Год]]',t.year],['[[Жанр]]',t.genre],['[[Трек]]',number(t.track,t.tracks)],['[[Диск]]',number(t.disc,t.discs)],
    ['[[Композитор]]',t.composer],['[[Ремикс]]',t.remixer],['BPM',t.bpm],['[[Тональность]]',t.key],
    ['[[Издатель]]',t.publisher],['ISRC',t.isrc],['©',t.copyright],['[[Длительность]]',t.seconds?clock(t.seconds):''],
    ['[[Формат]]',[t.format,t.bitrate?t.bitrate+' kbps':'',t.hz?t.hz+' Hz':''].filter(Boolean).join(' · ')],
    ['[[Комментарий]]',t.comment]
   ];
   detail.innerHTML='<div class="detailHeading"><b>[[О треке]]</b><button class="icon" data-act="dismiss" title="[[Закрыть]]">'+icon('close')+'</button></div>'+
     '<div class="tagBody"><div class="sleeveArt">'+icon('wave')+(t.artwork?'<img alt="[[Обложка]]" src="'+cover(t,true)+'">':'')+'</div>'+
     '<div class="tagText"><h2 id="detailTitle">'+esc(t.title)+'</h2><dl>'+fields.filter(([,v])=>v).map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl></div></div>';
   detail.showModal();detail.scrollTop=0
 }
 detail.addEventListener('click',e=>{if(e.target===detail)detail.close()});
 document.addEventListener('error',e=>{
   if(e.target.matches?.('.lcIcon img,.sleeveArt img')){e.target.parentElement.classList.remove('hasArt');e.target.remove()}
 },true);
 main.innerHTML='<div class="library"><div class="localTop"><button data-act="back">'+icon('left')+'SoundCloud</button></div>'+
 '<div class="localHeading"><h1>[[Локальные файлы]]</h1><label>'+icon('search')+'<input id="filter" type="search" placeholder="[[Поиск музыки]]" aria-label="[[Поиск музыки]]"><kbd>Ctrl K</kbd></label></div>'+
 '<div class="librarySections" role="group" aria-label="[[Локальные файлы]]"><button data-act="library-all" aria-pressed="true">[[Все треки]]</button><button data-act="downloads" aria-pressed="false">'+icon('download')+'[[Скачанные]]<span id="downloadCount"></span></button><button class="openFolder" data-act="download-folder" title="[[Открыть папку]]" hidden>'+icon('folder')+'[[Открыть папку]]</button></div>'+
 '<div class="localBar"><button id="all" data-act="all">'+icon('play')+'[[Слушать всё]]</button><span id="count"></span><div id="import"></div></div>'+
 '<div class="welcome emptyDownloads" hidden>'+icon('download')+'<h2>[[Скачанных треков пока нет]]</h2><p>[[Нажмите кнопку скачивания рядом с закладкой в плеере SoundCloud.]]</p></div>'+
 '<div id="rows"></div><div class="welcome"><div class="crate" aria-hidden="true"><div class="disc"></div><div class="sleeve">'+icon('wave')+'</div></div>'+
 '<h2>[[Музыка с компьютера]]</h2><p>[[Добавьте треки или целую папку. Файлы останутся на компьютере.]]</p><div id="first"></div><small>MP3 · FLAC · WAV · M4A · AAC · OGG · OPUS</small></div></div>';
 $('.localTop').append(brand);brand.onclick=()=>send('back');
 const add=document.createElement('div');add.className='localAdd';add.innerHTML='<button data-act="files">'+icon('add')+'[[Добавить файлы]]</button><button data-act="folder">'+icon('folder')+'[[Добавить папку]]</button>';
 const search=$('#filter'),rows=$('#rows'),volume=$('#volume'),seek=$('#seek');
 const dropHint=document.createElement('div');
 dropHint.className='localDrop';dropHint.hidden=true;
 dropHint.innerHTML=icon('folder')+'<strong>[[Перетащите сюда треки или папки]]</strong><small>MP3 · FLAC · WAV · M4A · AAC · OGG · OPUS</small>';
 $('.shell').append(dropHint);
 let dragTimeout;
 function clearDrop(){clearTimeout(dragTimeout);dropHint.hidden=true}
 function canDrop(e){
   const deck=document.documentElement.dataset.deck;
   return e.isTrusted&&e.dataTransfer?.types.includes('Files')&&!busy&&!detail.open&&(deck==='full'||deck==='page')
 }
 function dragOver(e){
   e.preventDefault();
   if(!canDrop(e)){clearDrop();if(e.dataTransfer)e.dataTransfer.dropEffect='none';return}
   e.dataTransfer.dropEffect='copy';
   dropHint.hidden=false;clearTimeout(dragTimeout);
   dragTimeout=setTimeout(clearDrop,1200)
 }
 window.addEventListener('dragenter',dragOver);
 window.addEventListener('dragover',dragOver);
 window.addEventListener('dragleave',e=>{if(!e.relatedTarget)clearDrop()});
 window.addEventListener('dragend',clearDrop);
 window.addEventListener('blur',clearDrop);
 window.addEventListener('drop',e=>{
   e.preventDefault();clearDrop();
   if(!canDrop(e))return;
   const files=Array.from(e.dataTransfer.files);
   if(!files.length){toast('[[Новых аудиофайлов нет]]');return}
   try{chrome.webview.postMessageWithAdditionalObjects('drop',files)}
   catch{toast('[[Не удалось обновить медиатеку]]')}
 });
 const clock=n=>{n=Math.max(0,Math.floor(n||0));return (n>=3600?Math.floor(n/3600)+':':'')+String(Math.floor(n/60)%60).padStart(2,'0')+':'+String(n%60).padStart(2,'0')};
 audio.addEventListener('loadedmetadata',()=>{if(current&&Number.isFinite(audio.duration))current.seconds=audio.duration});
 const engine=window[Symbol.for('sounddesk.spatial')];
 window.snapshot=()=>{
   const fx=engine?.remix?.read(),rate=fx?.on?fx.speed/100:1;
   const length=Number.isFinite(audio.duration)?audio.duration:current?.seconds||0;
   const pos=audio.currentTime;
   return {title:current?.title||'',artist:current?.artist||'',playing:!!current&&!audio.paused&&!audio.ended&&!audio.error,
     path:current?'local:'+current.id:'',cover:cover(current),sampledAt:Date.now(),precise:true,
     playSeconds:pos/rate,totalSeconds:length/rate,rate,displayElapsed:clock(pos/rate),displayDuration:clock(length/rate)}
 };
 let downloads=false,downloadQueue=false;
 function selectSection(active){
   downloads=active;search.value='';main.scrollTop=0;render()
 }
 function render(){
   const term=search.value.trim().toLocaleLowerCase(locale);
   const saved=items.filter(t=>t.downloaded).reverse(),pool=downloads?saved:items;
   results=pool.filter(t=>!term||[t.title,t.artist,t.album,t.albumArtist,t.year,t.genre,t.composer,t.publisher,t.remixer,t.isrc,t.key,t.format].join(' ').toLocaleLowerCase(locale).includes(term));
   const empty=pool.length===0;
   $('[data-act=library-all]').setAttribute('aria-pressed',String(!downloads));
   $('[data-act=downloads]').setAttribute('aria-pressed',String(downloads));
   $('#downloadCount').textContent=saved.length;
   $('.openFolder').hidden=!downloads;
   $('.welcome:not(.emptyDownloads)').hidden=downloads||!empty;
   $('.emptyDownloads').hidden=!downloads||!empty;
   $('.localBar').hidden=search.parentElement.hidden=empty;
   add.hidden=downloads;
   $(empty?'#first':'#import').append(add);
   $('#count').textContent='[[Треки]] · '+results.length;
   $('#all').disabled=!results.length;
   rows.innerHTML=results.map((t,i)=>'<div class="localRow" data-id="'+esc(t.id)+'"><button class="pick" data-act="pick" title="'+esc(t.title)+'">'+
     '<span class="rank">'+(i+1)+'</span><span class="lcIcon'+(t.artwork?' hasArt':'')+'">'+
     (t.artwork?'<img loading="lazy" decoding="async" alt="" src="'+cover(t)+'">':'')+'<i>'+icon('play')+'</i></span>'+
     '<span class="lcName"><b>'+esc(t.title)+'</b><small>'+esc(t.artist||t.album||t.format)+'</small></span>'+
     '<span class="lcAlbum"><b>'+esc(t.album||'')+'</b><small>'+esc([t.year,t.genre].filter(Boolean).join(' · '))+'</small></span>'+
     '<span class="codec">'+esc(t.format)+'</span><time>'+(t.seconds?clock(t.seconds):'—')+'</time></button>'+
     '<button data-act="info" title="[[О треке]]" class="icon">'+icon('info')+'</button>'+
     '<button data-act="forget" title="[[Убрать из списка]]" class="icon">'+icon('close')+'</button></div>').join('')||
     (empty?'':'<p class="empty">[[Ничего не найдено. Попробуйте другой запрос.]]</p>');
   paint()
 }
 function paint(){
   now=window.snapshot();
   const active=document.documentElement.dataset.deck!=='page'&&current&&$('[data-id="'+current.id+'"]');
   $('.localRow.active')?.classList.remove('active');
   for(const e of all('.lcIcon.live')){e.classList.remove('live');q('i',e).innerHTML=icon('play')}
   if(active){
     active.classList.add('active');
     if(now.playing){const thumb=q('.lcIcon',active);thumb.classList.add('live');q('i',thumb).innerHTML=icon('pause')}
     if(now.totalSeconds)q('time',active).textContent=clock(now.totalSeconds*now.rate)
   }
   setPlayerTitle(current?.title||'[[Локальные файлы]]');
   if(!now.cover){art.hidden=true;art.removeAttribute('src')}
   else if(art.getAttribute('src')!==now.cover){art.hidden=false;art.src=now.cover}
   const year=$('#releaseDate');year.hidden=!current?.year;year.textContent=current?.year||'';
   $('#artist').textContent=current?.artist||current?.format||'[[Выберите трек]]';
   $('#toggle').innerHTML=icon(now.playing?'pause':'play');
   $('#shuffle').setAttribute('aria-pressed',String(shuffle));
   $('#repeat').setAttribute('aria-pressed',String(!!repeat));
   $('#repeat').innerHTML=icon(repeat===1?'repeatOne':'repeat');
   $('#repeat').title=['[[Повтор выключен]]','[[Повтор трека]]','[[Повтор всей очереди]]'][repeat];
   for(const b of all('.controls button'))b.disabled=!current&&!results.length;
   seek.disabled=!current||!now.totalSeconds;
   spatial.update(now);trackFX.update(now);timing()
 }
 function fill(el,v){el.value=v;el.style.setProperty('--amount',100*v/el.max+'%')}
 function timing(){
   const t=window.snapshot();
   if(!seeking)fill(seek,t.totalSeconds?1000*t.playSeconds/t.totalSeconds:0);
   $('#elapsed').textContent=seeking?clock(t.totalSeconds*seek.value/1000):t.displayElapsed;
   $('#duration').textContent=t.displayDuration
 }
 function level(n){
   audio.volume=Math.min(1,Math.max(0,n/100));audio.muted=false;fill(volume,n);
   $('#mute').innerHTML=icon(n?'volume':'mute');$('#level').textContent=n+'%';
   localStorage.setItem('volume',String(n));
   if(n)localStorage.setItem('lastVolume',String(n))
 }
 function reorder(list,first){
   queue=list.map(t=>t.id);
   if(shuffle){
     for(let i=queue.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[queue[i],queue[j]]=[queue[j],queue[i]]}
     const p=queue.indexOf(first);if(p>0)queue.unshift(queue.splice(p,1)[0])
   }
 }
 async function start(id){
   const next=items.find(t=>t.id===id);if(!next)return;
   try{
     if(!context){
       context=new AudioContext();
       context.createMediaElementSource(audio).connect(context.destination)
     }
     if(context.state!=='running')await context.resume();
     if(next!==current||audio.error){
       current=next;audio.src='/audio/'+next.id;
     }
     await audio.play()
   }catch(e){if(e.name!=='AbortError')failed()}
 }
 function failed(){toast('[[Не удалось открыть аудиофайл. Проверьте формат и расположение.]]');paint()}
 function step(delta,auto=false){
   if(!current){
     downloadQueue=downloads;reorder(results);
     if(queue.length)start(queue[delta<0?queue.length-1:0]);
     return
   }
   if(!queue.length)reorder(results);
   if(!queue.length)return;
   let p=queue.indexOf(current?.id);
   if(auto&&repeat===1){audio.currentTime=0;start(current.id);return}
   if(auto&&!repeat&&p===queue.length-1){paint();return}
   start(queue[(p+delta+queue.length)%queue.length])
 }
 function command(action,id){
   switch(action){
    case 'library-all':selectSection(false);break;
    case 'downloads':selectSection(true);break;
    case 'download-folder':send(action);break;
    case 'back':case 'mini':case 'files':case 'folder':send(action);break;
    case 'info':details(items.find(t=>t.id===id));break;
    case 'dismiss':detail.close();break;
    case 'forget':if(!busy)send('forget:'+id);break;
    case 'pick':downloadQueue=downloads;reorder(results,id);if(current?.id===id)command('toggle');else start(id);break;
    case 'all':if(!results.length)return;downloadQueue=downloads;reorder(results);if(current?.id===queue[0])audio.currentTime=0;start(queue[0]);break;
    case 'play':case 'toggle':if(!audio.paused)audio.pause();else if(current)start(current.id);else command('all');break;
    case 'next':step(1);break;
    case 'prev':step(-1);break;
    case 'repeat':repeat=(repeat+1)%3;paint();toast($('#repeat').title);break;
    case 'shuffle':shuffle=!shuffle;reorder(current?(downloadQueue?items.filter(t=>t.downloaded).reverse():items):results,current?.id);paint();toast(shuffle?'[[Перемешивание включено]]':'[[Перемешивание выключено]]');break;
    case 'current':selectSection(downloads&&!!current?.downloaded);$('.localRow.active')?.scrollIntoView({block:'center'});break;
    case 'mute':level(audio.volume?0:Number(localStorage.getItem('lastVolume')||75));break;
    case 'search':search.focus();search.select();break;
    case 'scene':spatial.toggle();break
   }
 }
 search.oninput=render;
 document.addEventListener('click',e=>{
   if(document.documentElement.dataset.deck==='strip'&&e.target.closest('#playing,#fxButton,#sceneButton'))send('expand');
   if(e.target===art&&current){details(current);return}
   const b=e.target.closest('button[data-act]');if(b)command(b.dataset.act,b.closest('[data-id]')?.dataset.id)
 });
 window.addEventListener('keydown',e=>{
   if(detail.open||e.target.closest('#fxMenu,#sceneMenu')||e.defaultPrevented||spatial.open()||trackFX.open())return;
   if(e.ctrlKey&&e.code==='KeyK'){e.preventDefault();command('search');return}
   if(e.code==='Escape'){if(search.value){search.value='';render()}else command('back');return}
   if(e.target===search||e.target.matches('input[type=range]'))return;
   if(document.documentElement.dataset.deck==='page'&&e.code==='Space'){e.preventDefault();if(!e.repeat)send('cloud-toggle');return}
   const action=e.code==='Space'?'toggle':e.shiftKey?({KeyS:'shuffle',KeyL:'repeat',ArrowRight:'next',ArrowLeft:'prev'})[e.code]:null;
   if(action){e.preventDefault();if(!e.repeat)command(action)}
 });
 volume.oninput=()=>{level(+volume.value);$('.tools').classList.add('adjusting')};
 volume.onchange=volume.onblur=()=>$('.tools').classList.remove('adjusting');
 seek.oninput=()=>{seeking=true;timing()};
 seek.onchange=()=>{if(Number.isFinite(audio.duration))audio.currentTime=audio.duration*seek.value/1000;seeking=false;timing()};
 seek.onpointercancel=seek.onblur=()=>{seeking=false;timing()};
 audio.onended=()=>step(1,true);
 audio.onplaying=()=>send('started');
 audio.onerror=()=>{if(current)failed()};
 audio.ontimeupdate=timing;
 for(const event of ['play','playing','pause','loadedmetadata','seeked','ratechange','ended','error','emptied'])audio.addEventListener(event,()=>{paint();send('sync')});
 window.addEventListener('desk-playback-clock',()=>send('playback-clock'));
 window.addEventListener('desk-scene-state',paint);
 chrome.webview.addEventListener('message',({data:m})=>{
   if(m.layout&&m.layout!==document.documentElement.dataset.deck){
     clearDrop();
     document.documentElement.dataset.deck=m.layout;
     paint()
   }
   if(m.items){
     const oldIds=new Set(items.map(t=>t.id));
     items=m.items;
     if(current){
       current=items.find(t=>t.id===current.id);
       if(!current){audio.pause();audio.removeAttribute('src');audio.load()}
     }
     if(!items.length||items.length===1)search.value='';
     const ids=new Set(items.map(t=>t.id));
     if(!current||!queue.length)reorder(items,current?.id);
     else queue=queue.filter(id=>ids.has(id)).concat(items.filter(t=>!oldIds.has(t.id)&&(!downloadQueue||t.downloaded)).map(t=>t.id));
     if(m.imported){selectSection(false);toast('[[Добавлено]] · '+m.imported)}
     else render();
     send('sync')
   }
   if(m.showDownloads)selectSection(true);
   if(m.light!=null){document.documentElement.classList.toggle('dlight',m.light);$('.shell').classList.toggle('light',m.light)}
   if(m.initialVolume!=null)level(Number(localStorage.getItem('volume')??m.initialVolume));
   if(m.active===false)audio.pause();
   if(m.active===true){paint();send('sync')}
   if(m.notice)toast(m.notice);
   if(m.busy!=null){busy=m.busy;for(const b of all('button',add))b.disabled=busy;add.classList.toggle('busy',busy)}
   if(m.action)command(m.action)
 });
 render();send('ready')
})()
