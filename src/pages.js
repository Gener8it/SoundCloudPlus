// Only fetch the public permalink of a visible track or the playing track.
// The upload time (created_at) can precede publication by several weeks.
/*TRACK_TAGS*/const releaseInfo=(()=>{
 const cache=new Map(),pending=new Map();
 const full=new Intl.DateTimeFormat(locale,{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
 const short=new Intl.DateTimeFormat(locale,{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
 function key(path){
   const slug=address(path)?.split('?')[0].replace(/\/$/,'');
   return /^\/[a-z0-9_-]+\/[a-z0-9_-]+$/i.test(slug)?slug:''
 }
 function extract(list,slug){
   if(!Array.isArray(list))return null;
   const t=list.find(x=>x?.hydratable==='sound'&&x.data?.kind==='track'&&key(x.data.permalink_url)===slug)?.data;
   if(!t)return null;
   const seconds=Number(t.full_duration||t.duration)/1000;
   const result={seconds:Number.isFinite(seconds)&&seconds>0?seconds:0,art:image(t.artwork_url),tags:trackTags(t),
     downloadable:t.downloadable===true&&t.has_downloads_left!==false,...trackOffer(t)};
   for(const [field,label] of [['release_date','[[Дата выхода]]'],['display_date','[[Публикация на SoundCloud]]'],['publish_date','[[Публикация на SoundCloud]]']]){
     const iso=t[field]?.match?.(/^\d{4}-\d\d-\d\d/)?.[0];
     if(!iso)continue;
     const date=new Date(iso+'T00:00:00Z');
     if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==iso)continue;
     const text=full.format(date).replace(/\s*г\.$/,'');
     return {...result,iso,text,compact:short.format(date),description:label+' · '+text}
   }
   return result
 }
 async function lookup(slug,controller){
   const deadline=setTimeout(()=>controller.abort(),7000);
   let result=null;
   try{
     const r=await fetch(location.origin+slug,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,mode:'same-origin'});
     if(r.ok){
       const html=await r.text();
       const match=html.match(/window\.__sc_hydration\s*=\s*(\[[\s\S]*?\])\s*;?\s*<\/script>/);
       if(match)result=extract(JSON.parse(match[1]),slug)
     }
   }catch{}finally{clearTimeout(deadline)}
   if(pending.get(slug)!==controller)return;
   pending.delete(slug);
   store(slug,result);
   if(slug===key(location.pathname)||slug===key(now.path))scheduleLayout()
 }
 function store(slug,value){
   if(cache.size>=100)cache.delete(cache.keys().next().value);
   cache.set(slug,{value,until:Date.now()+(value?3600000:180000)})
 }
 function get(path){
   const slug=key(path);if(!slug)return null;
   const entry=cache.get(slug);
   if(entry&&entry.until>Date.now())return entry.value;
   if(!pending.has(slug)){
     const embedded=extract(window.__sc_hydration,slug);
     if(embedded){store(slug,embedded);return embedded}
     const controller=new AbortController();
     pending.set(slug,controller);
     setTimeout(()=>{
       if(slug!==key(location.pathname)&&slug!==key(now.path)){pending.delete(slug);return}
       lookup(slug,controller)
     },180)
   }
   return null
 }
 function player(t){
   const current=key(t.path),page=key(location.pathname);
   for(const [slug,controller] of pending){
     if(slug!==current&&slug!==page){pending.delete(slug);controller.abort()}
   }
   const info=t.title&&current?get(current):null;
   const el=$('#releaseDate'),label=info?.compact||'';
   if(el.textContent!==label)el.textContent=label;
   el.hidden=!label;
   el.title=info?.description||'';
   el.dateTime=info?.iso||'';
   $('#duration').title=el.title
 }
 return {get,player}
})();

// Bind the same release header to both SoundCloud layouts, preserving the live
// waveform, editor, playback queue, comments and account action menus.
const detailPages=(()=>{
 const theme=/*DETAILCSS*/;
 const albums=new Set();
 const strings={
  'Artists featured':'[[Исполнители]]',
  'All':'[[Все]]','Popular tracks':'[[Популярное]]','Tracks':'[[Треки]]','Albums':'[[Альбомы]]','Playlists':'[[Плейлисты]]','Reposts':'[[Репосты]]','Recent':'[[Недавнее]]',
  'Spotlight':'[[В центре внимания]]','Recent tracks':'[[Недавние треки]]','Top tracks':'[[Популярное]]','Popular':'[[Популярное]]','Station':'[[Станция]]','Follow':'[[Подписаться]]','Following':'[[Подписки]]',
  'Unfollow':'[[Отписаться]]','Followers':'[[Подписчики]]','Message':'[[Написать]]','Share':'[[Поделиться]]','More':'[[Ещё]]','Copy Link':'[[Копировать ссылку]]','Copy link':'[[Копировать ссылку]]','Add to Next up':'[[В очередь]]','Next up':'[[Очередь]]','Repost':'[[Репост]]','Like':'[[Нравится]]','Likes':'[[Отметки «Нравится»]]','Play':'[[Слушать]]','Show more':'[[Показать ещё]]','Show less':'[[Свернуть]]','View all':'[[Все]]','View more':'[[Показать ещё]]',
  'Show all':'[[Показать все]]','Details':'[[О треке]]','Comments':'[[Комментарии]]','Newest':'[[Сначала новые]]','Oldest':'[[Сначала старые]]','Reply':'[[Ответить]]','Replies':'[[Ответы]]','Fans':'[[Слушатели]]','Top':'[[Топ]]','First':'[[Первые]]','Related tracks':'[[Похожие треки]]','In playlists':'[[В плейлистах]]','In albums':'[[В альбомах]]','In sets':'[[В подборках]]','In collections':'[[В коллекциях]]','Plays':'[[Прослушивания]]','Popular playlists':'[[Популярные плейлисты]]','Related artists':'[[Похожие исполнители]]','Related playlists':'[[Похожие плейлисты]]','Go to track':'[[Открыть трек]]','More from':'[[Ещё от]]','Recent activity':'[[Недавние действия]]','Track list':'[[Треки]]','Add to playlist':'[[В плейлист]]','Add to Playlist':'[[В плейлист]]','Fans who have played this track the most:':'[[Чаще всего слушают этот трек]]','Fans who have played this track the most':'[[Чаще всего слушают этот трек]]','Edit':'[[Изменить]]','Bio':'[[Об артисте]]','Biography':'[[Об артисте]]','Shuffle':'[[Перемешать]]','Popular searches':'[[Популярные запросы]]'
 };
 Object.assign(strings,{'Albums from this user':'[[Другие альбомы]]','Playlists from this user':'[[Другие плейлисты]]','Tracks from this user':'[[Другие треки]]','Album release date:':'[[Дата выхода альбома]]','Release date:':'[[Дата выхода]]','Official Website':'[[Официальный сайт]]','Online Store':'[[Магазин]]','Likes':'[[Лайки]]','Plays':'[[Слушали]]','Sorted by':'[[Сортировка]]','Buy':'[[Купить]]','Play next':'[[Слушать дальше]]','Copy':'[[Копировать]]','Most popular':'[[Популярные]]','Unlike':'[[Убрать отметку]]','Undo repost':'[[Убрать репост]]'});
 Object.assign(strings,{'Climb the leaderboard':'[[Как войти в топ]]','Complete the steps below:':'[[Выполните эти действия]]','Avatar':'[[Аватар]]','More actions':'[[Другие действия]]','Post comment':'[[Отправить комментарий]]'});
 const lex=new Map(Object.entries(strings).map(([a,b])=>[a.toLowerCase(),b]));
 const plurals=new Intl.PluralRules(locale);
 const relative=new Intl.RelativeTimeFormat(locale,{numeric:'always'});
 function counted(number,kind){
   const forms={tracks:['[[трек]]','[[трека]]','[[треков]]'],following:['[[подписка]]','[[подписки]]','[[подписок]]'],followers:['[[подписчик]]','[[подписчика]]','[[подписчиков]]'],likes:['[[лайк]]','[[лайка]]','[[лайков]]'],reposts:['[[репост]]','[[репоста]]','[[репостов]]']}[kind];
   const category=plurals.select(Number(number.replace(/,/g,'')));
   return number+' '+forms[category==='one'?0:category==='few'?1:2]
 }
 function translateLabels(root,selector){
   for(const e of all(selector,root)){
     if(e.closest('.ds-page,[contenteditable=true],.soundTitle__title,.trackItem__trackTitle,.commentItem__body,.commentBody,.userBadge__usernameLink'))continue;
     for(const n of e.childNodes)if(n.nodeType===3){
       const s=n.textContent.trim();
       if(!s||s.length>70)continue;
       let ru=lex.get(s.toLowerCase());
       const count=s.match(/^([\d.,KM]+) (tracks|followers|likes|reposts)$/i);
       if(count)ru=counted(count[1],count[2].toLowerCase());
       if(/^(tracks|followers)$/i.test(s)&&e.matches('a.MuiTypography-caption')&&n.previousSibling){
         const value=n.previousSibling.textContent.trim();
         ru=counted(value,s.toLowerCase()).slice(value.length+1)
       }
       if(/^([\d.,KM]+ )?plays?$/i.test(s)&&e.closest('.MuiListItem-root'))ru=s.replace(/plays?$/i,'[[просл.]]');
       if(/^[\d,.KM]+\s+comments?$/i.test(s))ru='[[Комментарии]] · '+s.split(' ')[0];
       if(s==='Following'&&e.closest('button'))ru='[[Вы подписаны]]';
       if(ru&&s!==ru)n.textContent=n.textContent.replace(s,ru)
     }
   }
 }
 function translateDate(root,selector){
   for(const el of all(selector,root)){
     if(el.childElementCount)continue;
     const val=el.textContent.trim();
     const match=val.match(/^(\d+|an?) (second|minute|hour|day|week|month|year)s? ago$/i);
     if(match)el.textContent=relative.format(-(Number(match[1])||1),match[2].toLowerCase());
     else if(val==='at')el.textContent='[[на]]'
   }
 }
 const clean=e=>{
   const text=e?.textContent?.replace(/\s+/g,' ').trim()||'';
   return e?.querySelector('.verifiedBadge,svg title')?text.replace(/\s*Verified$/i,''):text
 };
 const bg=e=>image(e?.style?.backgroundImage?.match(/https:[^"')]+/)?.[0]);
 const isOn=e=>!!e?.matches('.sc-button-selected,.playing,.following,[aria-pressed=true],[data-active=true]');
 const idOf=x=>address(x)?.split('?')[0]||'';
 const path=()=>location.pathname.replace(/\/$/,'');
 const stampTime=t=>(t>=3600?Math.floor(t/3600)+':':'')+String(Math.floor(t/60)%60).padStart(t>=3600?2:1,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
 function ensure(doc){
   const el=doc.documentElement;
   if(!doc.head)return false;
   if(!doc.getElementById('desk-detail-style')){
     const s=doc.createElement('style');s.id='desk-detail-style';s.textContent=theme;doc.head.append(s)
   }
   el.classList.toggle('ds-light',!!prefs.light);el.classList.toggle('ds-dense',!!prefs.dense);
   return true
 }
 function collectAlbums(){
   if(location.pathname==='/search/albums'||location.pathname.endsWith('/albums')||location.pathname==='/search'){
     for(const e of all('.searchItem .soundTitle__title,.playableTile__artworkLink,.userStreamItem .soundTitle__title')){
       const slug=idOf(e.getAttribute('href'));
       if(slug.includes('/sets/')&&(location.pathname.endsWith('/albums')||/album|single|ep\b/i.test(clean(q('.releaseDateCompact',e.parentElement)))))albums.add(slug)
     }
   }
 }
 const findName=(node,sel)=>clean(q(sel,node));
 function systemMix(node,root){
   const title=q('.fullHero__titleTextText',node),raw=clean(title)||findName(node,'.fullHero__titleTextTitle>span:not(.sc-label)');
   const related=/^Related tracks:\s*/i.test(raw)||path().startsWith('/discover/sets/personalized-tracks:');
   const name=raw.replace(/^Related tracks:\s*/i,'')||raw;
   const author=q('.fullHero__titleTextLineSmall a',node);
   const sub=findName(node,'.fullHero__titleTextLineSmall').replace(/^Made for (.+)$/i,(_,who)=>'[[Для %s]]'.replace('%s',()=>who));
   const handle=q('.fullHero__artwork .image__full',node),art=bg(handle);
   const count=findName(node,'.genericTrackCount__title'),duration=findName(node,'.genericTrackCount__duration');
   const description=q('.l-hero-content .listenDetails__description',root);
   // The original heading links to the song that seeded this mix.
   if(description){
     let seed=q('.ds-seed',description.parentElement);
     if(related&&title?.href&&name){
       if(!seed){
         seed=document.createElement('button');seed.type='button';seed.className='ds-seed';
         description.before(seed)
       }
       const source=clean(description),suffix=' - '+name;
       const artist=source.endsWith(suffix)?source.slice(0,-suffix.length).replace(/^Based on /i,''):'';
       const key=JSON.stringify([name,artist,art]);
       if(seed._key!==key){
         seed._key=key;
         seed.innerHTML='<span>[[На основе трека]]</span>'+(art?'<img alt="" src="'+esc(art)+'">':'')+
           '<strong>'+esc(name)+'</strong>'+(artist?'<small>'+esc(artist)+'</small>':'')
       }
       seed.onclick=()=>title.click()
     }else seed?.remove()
   }
   translateLabels(root,'.systemPlaylistDetails__controls .sc-button-label,.systemPlaylistDetails__controls .sc-button-label-default');
   return {name,sub,author,art,handle,set:true,tag:related?'[[Похожие треки]]':'[[Плейлист]]',glyph:related?'wave':'playlist',
     play:q('.fullHero__titleButton .playButton',node),like:q('.systemPlaylistDetails__controls .sc-button-like',root),
     meta:[count?counted(count,'tracks'):'',duration,q('.sc-label-private',node)?'[[Приватный]]':'']}
 }
 function classic(node,profile){
   if(profile){
     const root=q('#content'),name=findName(node,'.profileHeaderInfo__userName');
     const handle=q('.profileHeaderInfo__avatar .image__full',node),art=bg(handle),wall=bg(q('.profileHeaderBackground__visual',node));
     const bar=q('.userInfoBar__buttons'),stats=all('.infoStats__stat',root).slice(0,3).map((el,i)=>{
       const count=clean(q('.infoStats__value',el))||clean(el).match(/[\d,.]+[MKКМ]?/i)?.[0];
       return count?counted(count,['followers','following','tracks'][i]):''
     });
     const extra=all('.profileHeaderInfo__additional:not(:has(.creatorBadge))',node).map(clean).filter(Boolean).join(' · ');
     const play=all('.userMain__content :is(.soundTitle__playButton,.playableTile,.trackItem) .playButton',root)
       .find(b=>!b.matches(':disabled,[aria-disabled=true],.sc-button-disabled')&&b.getClientRects().length);
     return {name,art,wall,handle,profile:true,tag:'[[Профиль]]',glyph:'person',verified:!!q('.profileHeader__info .verifiedBadge',node),sub:extra,
       meta:stats,play,follow:bar&&q('.sc-button-follow',bar),radio:bar&&q('.sc-button-startstation',bar),edit:bar&&q('.sc-button-edit',bar)}
   }
   const name=findName(node,'.soundTitle__title'),author=q('.soundTitle__username a',node)||q('.soundTitle__username',node),sub=clean(author);
   const visual=node.classList.contains('visualSound');
   const handle=visual?q('.listen-about .listenInfo .image__full'):q('.fullHero__artwork .image__full',node);
   const set=!!q('.fullHero__tracksSummary .playlistTrackCount',node)||path().includes('/sets/'),count=findName(node,'.genericTrackCount__title');
   const album=set&&(albums.has(path())||/album|альбом/i.test(clean(q('.listenInfo__releaseTitle')))||!!q('.listenDetails .albumBadge,.fullHero.m-album,.listenDetails [itemprop=album]'));
   const tag=set?(album?'[[Альбом]]':'[[Плейлист]]'):'[[Трек]]';
   const date=set?null:releaseInfo.get(path());
   const art=(bg(handle)||date?.art||'').replace(/-(?:large|t(?:50|120|200|240)x\d+)\./,'-t500x500.');
   const duration=findName(node,'.genericTrackCount__duration')||findName(node,'.waveform__time.totalTime,.waveform__time.m-total,.waveform__time--total')||(date?.seconds?stampTime(date.seconds):'');
   const genre=findName(node,'.fullHero__info .sc-tag');
   return {name,sub,author,art,handle,tag,set,verified:!!q('.soundTitle__username .verifiedBadge',node),glyph:set?'playlist':'wave',
     play:q('.soundTitle__playButton .playButton',node),meta:[count?counted(count,'tracks'):'',duration,date?.iso?date:null,genre],
     like:visual?q('.sound__footer .sc-button-like',node):q('.listenEngagement__footer .sc-button-like'),when:!!q('.fullHero__waveform',node)}
 }
 function modern(node){
   const title=q('h1',node);if(!title)return null;
   const byline=title.nextElementSibling;
   const author=byline&&q('a',byline),name=clean(title),sub=clean(author);
   // Spotlight headers only carry a background video. The alternate layout
   // contains the actual cover, even when the video has failed to load.
   const imgs=all(':scope > section:has(h1) img',node.parentElement).filter(el=>image(el.currentSrc||el.src)&&!el.closest('[role=slider],[role=presentation]'));
   const handle=imgs.find(el=>el.src.includes('/artworks-'))||imgs.find(el=>el.alt===name||el.width>=145||Number(el.getAttribute('width'))>=145);
   const art=image(handle?.currentSrc||handle?.src).replace(/-t(?:50|120|240)x\d+\./,'-t500x500.');
   const slider=q('[role=slider][aria-valuemax]',node);
   const secTotal=Number(slider?.getAttribute('aria-valuemax'))/1000;
   const links=byline?all('a',byline):[];
   const genre=clean(links.find(el=>el.getAttribute('href')?.includes('/tags/')));
   const play=q('button',title.parentElement.parentElement.parentElement)||q('button[aria-label="Play"],button[aria-label="Pause"]',node);
   const like=q('button[aria-label="Like"],button[aria-label="Unlike"],button[aria-label="Remove like"]',node);
   const date=releaseInfo.get(path());
   return {name,sub,author,art,handle,tag:'[[Трек]]',glyph:'wave',play,like,meta:[secTotal>0?stampTime(secTotal):'',date?.iso?date:null,genre],
     verified:!!byline?.querySelector('[aria-label="Verified"]'),modern:true}
 }
 function button(action,symbol,label,main=false,active=false){
   return '<button type="button" class="ds-btn'+(main?' ds-primary':'')+(active?' ds-selected':'')+'" title="'+esc(label)+'" aria-label="'+esc(label)+'" data-ds="'+action+'">'+icon(symbol)+(main?'<span>'+esc(label)+'</span>':'')+'</button>'
 }
 function previewArt(doc,img,name){
   if(!img?.naturalWidth)return;
   const modal=doc.createElement('dialog');
   modal.className='ds-preview';
   modal.setAttribute('aria-label',name);
   modal.innerHTML='<img alt=""><button type="button" aria-label="[[Закрыть]]">'+icon('close')+'</button>';
   const picture=q('img',modal);
   picture.src=img.src;
   improveCover(img.src,1080,url=>{if(modal.open)picture.src=url});
   modal.onclick=()=>modal.close();
   modal.onclose=()=>modal.remove();
   doc.body.append(modal);
   modal.showModal()
 }
 function banner(container,info,t){
   if(!info?.name)return;
   const doc=container.ownerDocument;
   let el=q(':scope > .ds-page',container);
   if(!el){
     el=doc.createElement('div');el.className='ds-page';
     container.prepend(el)
   }
   const {profile,play,follow,radio,name,wall,sub,meta,tag,handle,author,like}=info;
   const slug=path(),current=slug===idOf(t.path),playing=isOn(play)||play?.getAttribute('aria-label')==='Pause'||(current&&t.playing);
   const art=info.art||(current&&image(t.cover))||'';
   const marked=saved.some(x=>x.path===slug),following=isOn(follow);
   const liked=isOn(like)||!!like?.matches('[aria-label="Unlike"],[aria-label="Remove like"]');
   const model=[slug,name,art,wall,tag,sub,info.verified,!!play,playing,!!follow,following,!!radio,marked,current,!!like,liked];
   const token=JSON.stringify(model);
   el.onclick=e=>{
     const action=e.target.closest('button[data-ds]')?.dataset.ds;if(!action)return;
     e.preventDefault();e.stopPropagation();
     if(action==='save'){toggleSave({title:name,artist:sub||tag,art,path:slug});return}
     if(action==='words'){if(mode!=='words')words.toggle();return}
     if(action==='art'){previewArt(doc,q('.ds-art img',el),name);return}
     const target={play,follow,radio,author,like}[action];
     if(target?.isConnected){target.click();setTimeout(tick,120)}
   };
   const facts=JSON.stringify(meta);
   if(token===el._model&&facts===el._facts)return;
   const detail=meta.filter(Boolean).map(val=>val.iso?
     '<span><time datetime="'+esc(val.iso)+'" title="'+esc(val.description)+'">'+esc(val.text)+'</time></span>':
     '<span>'+esc(val)+'</span>').join('');
   el._facts=facts;
   // Late metadata must not replace the artwork or the focused play button.
   const previous=q('.ds-facts',el);
   if(token===el._model&&detail&&previous){previous.innerHTML=detail;return}
   el._model=token;
   el.className='ds-page ds-'+(profile?'profile':info.set?'collection':'track');
   const badge=info.verified?'<span class="ds-verified" title="[[Подтверждённый профиль]]">'+icon('check')+'</span>':'';
   const artHTML=art?'<img alt="" draggable="false" src="'+esc(art)+'">':icon(info.glyph);
   let actions='';
   if(play)actions+=button('play',playing?'pause':'play',playing?'[[Пауза]]':'[[Слушать]]',true);
   if(profile){
     if(follow)actions+=button('follow',following?'check':'person',following?'[[Вы подписаны]]':'[[Подписаться]]',true,following);
     if(radio)actions+=button('radio','radio','[[Станция]]')
   }else{
     if(like)actions+=button('like','heart',liked?'[[Убрать отметку]]':'[[Мне нравится]]',false,liked);
     actions+=button('save','save',marked?'[[Убрать из закладок]]':'[[В закладки]]',false,marked);
     if(current)actions+=button('words','lyrics','[[Текст песни]]')
   }
   el.innerHTML=(wall||art?'<img class="ds-ambient" src="'+esc(wall||art)+'" alt="">':'')+
     '<div class="ds-copy"><div class="ds-kind">'+icon(info.glyph)+esc(tag)+'</div>'+
     '<div class="ds-name" role="heading" aria-level="1" title="'+esc(name)+'"><span>'+esc(name)+'</span>'+(profile?badge:'')+'</div>'+
     (sub?'<div class="ds-by">'+(author?'<button type="button" data-ds="author">'+esc(sub)+'</button>':esc(sub))+(profile?'':badge)+'</div>':'')+
     (detail?'<div class="ds-facts">'+detail+'</div>':'')+
     '<div class="ds-controls">'+actions+'</div></div>'+
     '<div class="ds-sleeve">'+(profile?'':'<div class="ds-disc"><i></i></div>')+
     '<button type="button" class="ds-art" data-ds="art" title="'+(profile?'[[Фотография профиля]]':'[[Обложка]]')+'" '+(!art?'disabled':'')+'>'+artHTML+'</button></div>';
   el.classList.toggle('ds-long',name.length>27);
   el.classList.toggle('ds-extra',name.length>59);
   el.classList.toggle('ds-has-wall',!!wall);
   for(const img of all('img',el)){
     img.onerror=()=>{
       const fallback=img.src.replace(/-(t\d+x\d+|original|crop|t\d+x\d+_[^./]+)\./,'-large.');
       if(fallback!==img.src){img.src=fallback;return}
       if(img.classList.contains('ds-ambient')){img.remove();return}
       img.parentElement.disabled=true;img.parentElement.innerHTML=icon(info.glyph)
     }
   }
 }
 function modernTrack(doc,t){
   if(!doc?.body||!ensure(doc))return;
   const section=all('main section',doc).find(x=>q('h1',x)&&q('[role=slider]',x));
   if(!section)return;
   const info=modern(section);
   if(!info?.name||!info.play)return;
   const main=section.closest('main'),group=section.parentElement;
   let copy=q('h1',section).parentElement;
   while(copy!==section&&!q('[role=slider]',copy))copy=copy.parentElement;
   if(copy===section)return;
   main.classList.add('ds-main');group.classList.add('ds-stack');
   // React replaces className on hover and idle. A single frame at display:none
   // makes the waveform measure zero, even if classes are restored next frame.
   const layer=(el,name)=>{if(el.dataset.dsLayer!==name)el.dataset.dsLayer=name};
   layer(section,'player');layer(copy,'body');
   for(let el=copy.parentElement;el!==section;el=el.parentElement)layer(el,'row');
   const wave=q('[role=slider]',copy);
   for(const e of copy.children){
     if(e.contains(wave))layer(e,'wave');
     else if(e.querySelector('h1'))layer(e,'title');
     else if(e.querySelector('button'))layer(e,'actions')
   }
   const sidebar=q('aside',group);
   if(sidebar){
     const grid=sidebar.parentElement?.parentElement;
     if(grid&&grid.parentElement===group){
       grid.classList.add('ds-content-grid');grid.firstElementChild.classList.add('ds-body-column')
     }
   }
   banner(group,info,t);
   for(const input of all('[data-ds-layer=actions] input[type=text]',section)){
     const label=input.placeholder.replace(/^Write a comment.*$/i,'[[Написать комментарий]]').replace(/^Comment at /i,'[[Комментарий к]] ');
     if(input.placeholder!==label)input.placeholder=label
   }
   translateLabels(main,'h2.MuiTypography-h5,h3:not(a h3),button.MuiButton-root,button>span:not([class*=Icon]),button span.MuiBox-root,[role=tab],aside .MuiTypography-overline,aside .MuiTypography-micro,aside a.MuiTypography-caption:is([href$="/tracks"],[href$="/followers"])');
   translateLabels(main,'aside .MuiListItem-root>span.MuiTypography-caption,aside .MuiGrid-root p.MuiTypography-h5,aside .MuiGrid-root span.MuiTypography-caption:not(a *)');
   translateDate(main,'.ds-body-column [role=group] [aria-hidden=true] .MuiTypography-caption,.ds-body-column [role=group]>span.MuiTypography-caption[aria-hidden=true]');
   for(const el of all('[data-ds-layer=actions] button[aria-label]',section)){
     const caption=el.getAttribute('aria-label');const ru=lex.get(caption.toLowerCase());
     if(ru&&el.title!==ru)el.title=ru
   }
 }
 let activeDoc=null,activeFrame=null;
 const pageObserver=new MutationObserver(records=>{
   if(records.some(r=>r.type==='attributes'||r.addedNodes.length||r.removedNodes.length))scheduleLayout()
 });
 function update(t){
   const webi=q('body.crossfade-iframe-active iframe.webiIframe:not(.sc-hidden)');
   const page=webi?.contentDocument||null;
   if(page!==activeDoc||webi!==activeFrame){
     pageObserver.disconnect();
     activeFrame?.classList.remove('desk-painted');
     activeDoc=page;activeFrame=webi;
     if(page)pageObserver.observe(page,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-label','src','aria-valuemax']})
   }
   if(page){
     modernTrack(page,t);
     webi.classList.toggle('desk-painted',!!q('main.ds-main .ds-page',page));
     return
   }
   const root=q('#content');
   if(!root)return;
   const profile=q('.l-user-hero .profileHeader',root),record=q('.l-listen-hero .fullHero,.listenContent__visual .visualSound.listenContext,.l-hero-banner .systemPlaylistHero',root);
   const node=profile||record;
   if(!node){
     const tabs=q('.listenNetworkTabs',root);
     if(tabs){
       const labels={likes:'[[Лайки]]',reposts:'[[Репосты]]',sets:'[[В плейлистах]]',albums:'[[В альбомах]]',recommended:'[[Похожие треки]]'};
       for(const tab of all('.g-tabs-link',tabs)){
         const title=labels[tab.pathname.split('/').pop()];
         if(typeof title==='string')translateNode(tab,title)
       }
       const track=q('.relatedList__explanation strong',root);
       if(track&&track.previousSibling?.nodeType===3&&track.nextSibling?.nodeType===3){
         const [before,after]='[[Слушатели трека «%s» также слушают]]'.split('%s');
         if(track.previousSibling.data!==before)track.previousSibling.data=before;
         if(track.nextSibling.data!==after)track.nextSibling.data=after
       }
     }
     if(location.pathname.endsWith('/albums')||location.pathname.startsWith('/search'))collectAlbums();
     return
   }
   ensure(document);
   const info=node.classList.contains('systemPlaylistHero')?systemMix(node,root):classic(node,!!profile);
   if(!info.name)return;
   node.classList.add('ds-host');node.classList.toggle('ds-set',!!info.set);
   banner(node,info,t);
   if(profile){
     const featured=q('.featuredProfiles__title',node);
     if(featured){
       translateNode(featured,'[[Рекомендованные профили]]');
       featured.setAttribute('aria-expanded',String(!!featured.closest('.expanded')))
     }
     for(const el of all('.profileHeader__edit button,.profileHeaderInfo__avatar .editImage__button',node)){
       const caption=el.matches('.bannerLinksButton')?'[[Ссылки на баннере]]':el.matches('.editImage__button')?'[[Фото профиля]]':'[[Баннер]]';
       const label=q('.sc-button-label',el);
       if(label&&!label.childElementCount&&label.textContent.trim()!==caption)label.textContent=caption;
       if(!q('svg',el))el.insertAdjacentHTML('afterbegin',icon(el.matches('.bannerLinksButton')?'chain':el.matches('.editImage__button')?'person':'photo'));
       if(el.getAttribute('aria-label')!==caption)el.setAttribute('aria-label',caption);
       if(el.title!==caption)el.title=caption
     }
     collectAlbums();
     const titles={'':'[[Обзор]]','popular-tracks':'[[Популярное]]',tracks:'[[Треки]]',albums:'[[Альбомы]]',sets:'[[Плейлисты]]',reposts:'[[Репосты]]','vinyl-store':'[[Магазин]]'};
     for(const el of all('.userInfoBar .g-tabs-link',root)){
       const label=titles[el.pathname.split('/')[2]||''];
       if(typeof label==='string'&&!el.childElementCount&&el.textContent.trim()!==label)el.textContent=label
     }
   }
   translateLabels(root,'.listenInfo__releaseTitle,.userInfo__webProfiles .sc-truncate');
   translateDate(root,'.relativeTime>span[aria-hidden=true]');
   translateLabels(root,'.userstream__header,.userstream__header h2,.userInfoBar .sc-button-label,.infoStats__title,.sidebarHeader__actualTitle,.sidebarHeader__more,.soundActions .sc-button-label,.soundActions .sc-button-label-default,.truncatedAudioInfo__collapse,.userBadge__actions .sc-button-label,.commentsList__title,.listenDetails__trackList h2,.listenDetails__comments h2,.commentItem__replyButton,.userInfo__biography .truncatedUserDescription__collapse');
   for(const el of all('.listenEngagement .commentForm__input,.visualSound.ds-host .commentForm__input',root)){
     if(el.placeholder?.startsWith('Write a comment'))el.placeholder='[[Написать комментарий]]'
   }
 }
 return {update}
})();
function fitTrack(t){
 try{detailPages.update(t)}catch(err){if(!fitTrack.warned){fitTrack.warned=true;console.warn('SoundCloud+: detail view',err.name)}}
}
