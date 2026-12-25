// The service owns the query and results. The desk owns their layout and controls.
Object.assign(shapes,{
 photo:'M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M15 9a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',
 chain:'M10 14l4-4M7 10l-2 2a5 5 0 0 0 7 7l2-2M17 14l2-2a5 5 0 0 0-7-7l-2 2',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 14h12l1-14M10 10v6m4-6v6',
 upload:'M4 16v4h16v-4M12 15V3m-5 5 5-5 5 5',
 bell:'M6 9a6 6 0 0 1 12 0c0 5 2 6 2 8H4c0-2 2-3 2-8M10 20q2 3 4 0',
 mail:'M3 5h18v14H3ZM3 6l9 7 9-7',
 check:'M5 12l5 5 9-10',
 person:'M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21a8 7 0 0 1 16 0',
 sliders:'M3 8h4m4 0h10M3 16h10m4 0h4M7 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0'
});
const word=e=>e?.textContent.trim().replace(/\s+/g,' ')||'';
function mount(parent,name){
 let el=document.createElement('div');el.className=name;parent.append(el);return el
}
const searchTabs=[['','[[Все]]'],['/sounds','[[Треки]]'],['/people','[[Исполнители]]'],['/albums','[[Альбомы]]'],['/sets','[[Плейлисты]]']];
const filterLabels={'Added any time':'[[За всё время]]','Past hour':'[[За час]]','Past day':'[[За сутки]]','Past week':'[[За неделю]]','Past month':'[[За месяц]]','Past year':'[[За год]]','Any time':'[[За всё время]]','Any length':'[[Длительность]]','To listen to':'[[Для прослушивания]]','To modify commercially':'[[Для переработки]]','To use commercially':'[[Для коммерческого использования]]','To share':'[[Чтобы делиться]]','Any location':'[[Любой город]]'};
const locLabel=s=>filterLabels[s]||s.replace(' min',' [[мин]]');
let hasMenu=false,items=[],selected=-1,drop,queryField,menuKey,seenRoute='',since=0,searchHistory=[];
try{const arr=JSON.parse(localStorage.getItem('desk-queries'));if(Array.isArray(arr))searchHistory=arr.filter(x=>typeof x==='string').slice(0,8)}catch{}
function remember(s,add=true){
 searchHistory=searchHistory.filter(x=>x.toLowerCase()!==s.toLowerCase());
 if(add)searchHistory.unshift(s);searchHistory=searchHistory.slice(0,8);
 try{localStorage.setItem('desk-queries',JSON.stringify(searchHistory))}catch{}
}
function closeMenu(){
 hasMenu=false;selected=-1;if(drop)drop.hidden=true;
 if(queryField){queryField.removeAttribute('aria-activedescendant');queryField.setAttribute('aria-expanded','false')}
}
function submitDesk(s){
 s=s.trim();if(!s){queryField.focus();return}
 remember(s);closeMenu();queryField.value=s;queryField.blur();
 navigate('/search?q='+encodeURIComponent(s));scrollTo(0,0);setTimeout(tick,20)
}
function updateMenu(){
 if(!queryField?.isConnected)return;
 const s=queryField.value.trim();
 drop.previousElementSibling.classList.toggle('has-query',!!s);
 if(!hasMenu||document.activeElement!==queryField)return;
 const suggest=word(q('#searchMenuList .searchMenu__searchForText q')).toLowerCase()===s.toLowerCase()?
   all('#searchMenuList .autocompleteItem__title').map(word).filter(Boolean):[];
 const history=searchHistory.filter(v=>!s||v.toLowerCase().includes(s.toLowerCase()));
 const choices=[...new Set(s?[s,...suggest,...history]:history)].slice(0,8);
 const k=JSON.stringify([s,choices,history]);
 if(k!==menuKey){
  menuKey=k;selected=-1;items=choices;
  drop.innerHTML='<div class="dk-dtop">'+(s?'[[Поиск в SoundCloud]]':choices.length?'[[Недавние запросы]]':'[[Поиск музыки]]')+(!s&&choices.length?'<button data-wipe>[[Очистить]]</button>':'')+'</div>'+
    (choices.length?choices.map((v,i)=>{
      const old=history.includes(v)&&(!s||i!==0);
      return '<div class="dk-option" id="desk-choice-'+i+'" role="option" data-choice="'+i+'">'+icon(old?'history':'search')+'<span>'+esc(v)+'</span>'+(old?'<button title="[[Убрать из истории]]" data-forget="'+i+'">'+icon('close')+'</button>':icon('right'))+'</div>'
    }).join(''):'<div class="dk-hint">[[Введите название трека, исполнителя или альбома]]</div>')
 }
 drop.hidden=false;queryField.setAttribute('aria-expanded','true');
 queryField.setAttribute('aria-controls','desk-matches');
}
function attachField(input){
 queryField=input;const form=input.closest('form');if(!form)return;
 form.querySelectorAll('.dk-field,.dk-drop').forEach(e=>e.remove());
 const buttons=mount(form,'dk-field');
 buttons.innerHTML='<button type="button" class="dk-mag" title="[[Искать]]">'+icon('search')+'</button><kbd>Ctrl K</kbd><button type="button" class="dk-x" title="[[Очистить запрос]]">'+icon('close')+'</button>';
 drop=mount(form,'dk-drop');drop.id='desk-matches';drop.hidden=true;drop.setAttribute('role','listbox');menuKey=null;
 input.placeholder='[[Треки, исполнители, альбомы и плейлисты]]';input.setAttribute('aria-label','[[Поиск музыки]]');input.removeAttribute('aria-owns');
 const showMenu=()=>{hasMenu=true;updateMenu()};
 input.addEventListener('focus',showMenu);input.addEventListener('click',showMenu);
 input.addEventListener('input',showMenu);
 input.addEventListener('blur',closeMenu);
 for(const el of [drop,buttons])el.onmousedown=e=>e.preventDefault();
 buttons.onclick=e=>{
  if(e.target.closest('.dk-x')){input.value='';input.focus();input.dispatchEvent(new Event('input',{bubbles:true}));showMenu()}
  else submitDesk(input.value)
 };
 drop.onclick=e=>{
  e.stopPropagation();
  if(e.target.closest('[data-wipe]')){searchHistory=[];remember('',false);updateMenu();return}
  const b=e.target.closest('[data-choice]');if(!b)return;
  const term=items[+b.dataset.choice];if(!term)return;
  if(e.target.closest('[data-forget]')){remember(term,false);updateMenu()}else submitDesk(term)
 };
 form.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();submitDesk(input.value)},true);
}
window.addEventListener('keydown',e=>{
 if(!queryField||e.target!==queryField||e.isComposing)return;
 if(!['ArrowDown','ArrowUp','Escape','Enter'].includes(e.key))return;
 e.preventDefault();e.stopImmediatePropagation();
 if(e.key==='Escape'){closeMenu();queryField.blur();return}
 if(e.key==='Enter'){submitDesk(items[selected]||queryField.value);return}
 hasMenu=true;updateMenu();if(!items.length)return;
 selected=selected<0?(e.key==='ArrowDown'?0:items.length-1):(selected+items.length+(e.key==='ArrowDown'?1:-1))%items.length;
 all('.dk-option',drop).forEach((el,i)=>{el.setAttribute('aria-selected',String(selected===i));if(selected===i){queryField.setAttribute('aria-activedescendant',el.id);el.scrollIntoView({block:'nearest'})}})
},true);
let menuFrame;
new MutationObserver(()=>{
 if(hasMenu&&!menuFrame)menuFrame=requestAnimationFrame(()=>{menuFrame=0;updateMenu()})
}).observe(document.body,{childList:true,subtree:true});
const menuWords=new Map(Object.entries({
 'View all notifications':'[[Все уведомления]]','View all messages':'[[Все сообщения]]','No messages':'[[Пока нет сообщений]]',
 'No notifications':'[[Нет новых уведомлений]]','No new notifications':'[[Нет новых уведомлений]]',
 'started following you':'[[теперь подписан на вас]]','liked your track':'[[оценил ваш трек]]',
 'reposted your track':'[[сделал репост вашего трека]]','commented on your track':'[[оставил комментарий к треку]]',
 'Like':'[[Нравится]]','Unlike':'[[Убрать отметку]]','Undo repost':'[[Убрать репост]]','Remove repost':'[[Убрать репост]]',
 'Add to queue':'[[В очередь]]','Play next':'[[Слушать дальше]]','Start station':'[[Станция]]','Add to Next Up':'[[В очередь]]',
 'Follow':'[[Подписаться]]','Unfollow':'[[Отписаться]]','Edit':'[[Изменить]]','View all':'[[Показать все]]','Cancel':'[[Отменить]]',
 'Remove from playlist':'[[Удалить из плейлиста]]','Remove from Next Up':'[[Убрать из очереди]]',
 'Who to follow':'[[Кого слушать]]','Try Artist Pro':'[[Попробовать Artist Pro]]','Distribute':'[[Дистрибуция]]',
 'About us':'[[О SoundCloud]]','Legal':'[[Правовая информация]]','Copyright':'[[Авторские права]]','Mobile apps':'[[Мобильные приложения]]',
 'Artist Membership':'[[Тарифы для артистов]]','Newsroom':'[[Новости]]','Jobs':'[[Вакансии]]','Developers':'[[Разработчикам]]',
 'SoundCloud Store':'[[Магазин SoundCloud]]','Support':'[[Поддержка]]','Keyboard shortcuts':'[[Горячие клавиши]]','Subscription':'[[Подписка]]',
 'Add to Next up':'[[В очередь]]','Add to Playlist':'[[В плейлист]]','Add to playlist':'[[В плейлист]]','Station':'[[Станция]]','Report':'[[Пожаловаться]]',
 'Make public':'[[Сделать публичным]]','Make private':'[[Сделать приватным]]',
 'Share':'[[Поделиться]]','Copy Link':'[[Копировать ссылку]]','Copy link':'[[Копировать ссылку]]','Repost':'[[Репост]]','Download file':'[[Скачать файл]]',
 'Remove from Next up':'[[Убрать из очереди]]','Profile':'[[Профиль]]','Sign out':'[[Выйти]]','Settings':'[[Настройки]]','Messages':'[[Сообщения]]','Notifications':'[[Уведомления]]',
 'Likes':'[[Мне нравится]]','Playlists':'[[Плейлисты]]','Stations':'[[Станции]]','Following':'[[Подписки]]','Followers':'[[Подписчики]]','Tracks':'[[Треки]]','Albums':'[[Альбомы]]','Help':'[[Помощь]]',
 'History':'[[История]]','Insights':'[[Статистика]]','Sign in':'[[Войти]]','Create account':'[[Регистрация]]','Added':'[[Добавлено]]','Your profile':'[[Мой профиль]]',
 'Search results':'[[Результаты поиска]]','Discover Tracks and Playlists':'[[Музыка и плейлисты]]','See all':'[[Показать все]]'
}));
 const accountIcons=new Map(Object.entries({
   Profile:'person',Likes:'heart',Stations:'radio',Following:'people','Who to follow':'discover',
   'Try Artist Pro':'star','Artist Pro':'star',Tracks:'wave',Insights:'chart',Distribute:'upload'
 }).map(([label,glyph])=>[menuWords.get(label)||label,glyph]));
 const notificationDate=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric'});
 function localizePopup(){
   for(const button of all('.imageEditDropdown button')){
     const label=q('.sc-button-label',button)||button;
     const remove=button.matches('.imageDeleteButton');
     const caption=remove?'[[Удалить изображение]]':({'Replace image':'[[Заменить изображение]]','Upload image':'[[Загрузить изображение]]'})[word(label)];
     if(caption){
       translateNode(label,caption);
       if(button.getAttribute('aria-label')!==caption)button.setAttribute('aria-label',caption);
       if(button.title!==caption)button.title=caption
     }
     if(!q('svg',button))button.insertAdjacentHTML('afterbegin',icon(remove?'trash':'upload'))
   }
   for(const node of all('.dropdownContent__header h2,.dropdownContent__headerButton,.dropdownContent__footerLink,.dropdownContent__main>.notificationBadge--messageItem,.dropdownContent__main>.sc-text-light,.notificationBadge__main>.sc-text-secondary,.dropdownContent__main>.empty,.dropdownMenu .sc-button-label,.dropdownMenu .sc-button-alt-labels span,.userDialogBadge .sc-button-label,.userDialogBadge .sc-button-alt-labels span')){
     for(const child of node.childNodes){
       if(child.nodeType!==3)continue;
       const word=child.data.trim();
       const localized=word==='Following'&&node.closest('.sc-button-follow')?'[[Вы подписаны]]':menuWords.get(word);
       if(localized&&localized!==word)child.data=child.data.replace(word,localized)
     }
   }
   for(const el of all('.notificationBadge__main time.relativeTime span:not(.sc-visuallyhidden)')){
     if(!/^\d{1,2} [A-Za-z]+ \d{4}$/.test(el.textContent))continue;
     const date=Date.parse(el.textContent);
     if(Number.isFinite(date)){
       const value=notificationDate.format(date);
       if(el.textContent!==value)el.textContent=value
     }
   }
 }
 // SoundCloud computes the old popup coordinates before translated labels
 // and our paddings have settled. Keep the menu inside the visible player.
 function placeActions(){
   const menu=q('.dropdownMenu:has(.imageEditDropdown)');
   if(menu){
     const opener=all('.profileHeader button[aria-owns]').find(b=>b.getAttribute('aria-owns')===menu.id);
     if(opener){
       const at=opener.getBoundingClientRect(),r=menu.getBoundingClientRect();
       const min=parseFloat(getComputedStyle(html).getPropertyValue('--d-head'))+6;
       const bottom=($('footer').offsetHeight?$('footer').getBoundingClientRect().top:innerHeight)-8;
       const y=at.bottom+6+r.height<=bottom?at.bottom+6:at.top-r.height-6;
       menu.style.setProperty('--pos-x',Math.max(8,Math.min(at.left,html.clientWidth-r.width-10))+'px');
       menu.style.setProperty('--pos-y',Math.max(min,Math.min(y,bottom-r.height))+'px')
     }
   }
   const card=q('.dialog:has(.userDialogBadge)');
   if(card){
     const bounds=card.getBoundingClientRect();
     const edge=$('footer').getBoundingClientRect().top-6;
     const tx=bounds.left-(parseFloat(card.style.getPropertyValue('--shift-x'))||0);
     const ty=bounds.top-(parseFloat(card.style.getPropertyValue('--shift-y'))||0);
     const minTop=parseFloat(getComputedStyle(html).getPropertyValue('--d-head'))+5;
     card.style.setProperty('--shift-x',Math.max(6,Math.min(tx,html.clientWidth-6-bounds.width))-tx+'px');
     card.style.setProperty('--shift-y',Math.max(minTop,Math.min(ty,edge-bounds.height))-ty+'px')
   }
   const popup=q('.dropdownMenu:has(.moreActions)');
   if(!popup)return;
   const target=q('.sc-button-more.sc-button-selected');
   const r=popup.getBoundingClientRect(),at=target?.getBoundingClientRect();
   const w=document.documentElement.clientWidth,foot=$('footer').getBoundingClientRect().top;
   const x=at?at.right-r.width:r.x,y=at?(at.bottom+6+r.height<foot?at.bottom+6:at.top-r.height-6):r.y;
   popup.style.setProperty('--pos-x',Math.max(8,Math.min(x,w-r.width-10))+'px');
   popup.style.setProperty('--pos-y',Math.max(8,Math.min(y,foot-r.height-8))+'px')
 }
 new MutationObserver(()=>{localizePopup();placeActions()}).observe(document.body,{childList:true});
 window.addEventListener('resize',placeActions);
 window.addEventListener('scroll',placeActions,{passive:true});
 function toolbar(){
 localizePopup();
  for(const link of all('.profileMenu .headerMenu__link')){
    const text=word(link),label=menuWords.get(text)||text,glyph=accountIcons.get(label);
    if(label!==text)translateNode(link,label);
    if(!glyph||link.dataset.deskIcon===glyph&&q('.desk-link-icon',link))continue;
    q('.desk-link-icon',link)?.remove();
    link.dataset.deskIcon=glyph;
    link.insertAdjacentHTML('afterbegin','<span class="desk-link-icon">'+icon(glyph)+'</span>')
  }
 for(const el of all('.moreActions__button,.streamSidebar .sc-button-label,.header__loginMenu .sc-button-label,.dropdownMenu .moreMenu__link,.userNavMenu a,.mixedModularHome h1,.l-mixed-modular h1,#content h1.sc-text-h1')){
   const label=menuWords.get(word(el));if(label)translateNode(el,label)
 }
 for(const [selector,g,title] of [['.header__userNavActivitiesButton','bell','[[Уведомления]]'],['.header__userNavMessagesButton','mail','[[Сообщения]]'],['.header__moreButton','more','[[Меню]]'],['.header__right .uploadButton','upload','[[Загрузить]]']]){
  const el=q(selector);if(!el||q('.dk-sym',el))continue;
  const sym=mount(el,'dk-sym');sym.innerHTML=icon(g)+(g==='upload'?'<span>[[Загрузить]]</span>':'');
  el.classList.add('dk-toolbar');el.title=title;el.setAttribute('aria-label',title)
 }
}
const feedDates=new Intl.RelativeTimeFormat(locale,{numeric:'auto'});
function styleFeed(){
 const feed=q('#content .stream');
 if(!feed)return;
 const layout=feed.closest('.l-fluid-fixed');
 if(!layout)return;
 const side=q('.streamSidebar',layout),title=q('.stream__title',feed);
 translateNode(title,'[[Лента]]');
 for(const label of all('.streamFilter__label,.streamFilter__item .sc-visuallyhidden',feed))translateNode(label,'[[Репосты]]');
 const disclosure=(parent,cls,text,region)=>{
   if(!parent||!region||q('.'+cls,parent))return;
   const button=document.createElement('button');
   button.type='button';button.className=cls+' dk-disclosure';button.textContent=text;
   button.setAttribute('aria-expanded','false');
   button.onclick=()=>button.setAttribute('aria-expanded',String(region.classList.toggle('dk-expanded')));
   parent.prepend(button)
 };
 if(side){
   disclosure(layout,'dk-sidebar-toggle','[[Рекомендации и история]]',side.parentElement);
   disclosure(side,'dk-tools-toggle','[[Инструменты артиста]]',q('.homeCreditTracker',side));
   for(const [selector,label] of [['.whoToFollowModule','[[Кого читать]]'],['.likesModule','[[Мне нравится]]'],['.historyModule','[[История]]'],['.artistShortcutsModule','[[Новинки]]']]){
     const block=q(selector,side);if(!block)continue;
     const name=q('.sidebarHeader__actualTitle',block);
     const count=selector==='.likesModule'&&word(name)?.match(/[0-9][0-9.,]*/)?.[0];
     translateNode(name,label+(count?' · '+count:''));
     translateNode(q('.sidebarHeader__more',block),selector==='.whoToFollowModule'?'[[Обновить список]]':'[[Показать все]]')
   }
 }
 for(const line of all('.soundContext__line',feed)){
   const repost=q('.soundContext__repost',line);
   if(repost){
     const tail=repost.nextSibling;
     if(tail?.nodeType===3&&/^\s*(a|an) (track|playlist|album)\s*$/i.test(tail.textContent)){
       repost.dataset.kind=tail.textContent.includes('track')?'track':'set';tail.textContent=' '
     }
     if(repost.dataset.kind)translateNode(repost,repost.dataset.kind==='track'?'[[Репост записи]]':'[[Репост плейлиста]]')
   }
   const time=q('time.relativeTime span:not(.sc-visuallyhidden)',line);
   const ago=time?.textContent.trim().match(/^(\d+|an?) (second|minute|hour|day|week|month|year)s? ago$/i);
   if(ago){const value=feedDates.format(-(Number(ago[1])||1),ago[2].toLowerCase());if(time.textContent!==value)time.textContent=value}
 }
}
function filterPanel(root){
 const source=all('.searchOptions__filterWrapper,.searchTags',root);
 return source.map(group=>{
   const tag=group.classList.contains('searchTags'),links=all('a[href]',group).filter(a=>a.getAttribute('href')&&address(a.href));
   if(!links.length)return '';
   const label=tag?'[[Жанр]]':locLabel(word(q('.searchOptions__filterCategory-text',group)));
   return '<label><span>'+esc(label)+'</span><select aria-label="'+esc(label)+'"><option value="">'+esc(label)+'</option>'+links.map(a=>'<option value="'+esc(address(a.href))+'">'+esc(locLabel(word(a)))+'</option>').join('')+'</select></label>'
 }).join('')
}
function resultHeader(root,query,params){
 let head=q('.dk-results',root);
 if(!head){
   head=document.createElement('div');head.className='dk-results';root.prepend(head);
   head.onclick=e=>{const el=e.target.closest('[data-route]');if(el){navigate(el.dataset.route);scrollTo(0,0);setTimeout(tick,20)}};
   head.onchange=e=>{if(e.target.value){navigate(e.target.value);scrollTo(0,0);setTimeout(tick,30)}}
 }
 const filters=filterPanel(root),extra=Array.from(params.keys()).some(k=>k.startsWith('filter.'));
 const key=JSON.stringify([location.href,filters]);if(key===head._key)return;head._key=key;
 const href=esc('?q='+encodeURIComponent(query));
 head.innerHTML='<div class="dk-kicker">'+icon('wave')+'[[Результаты поиска]]</div><div class="dk-query" title="'+esc(query)+'">'+esc(query||'[[Поиск]]')+'</div><div class="dk-tabs">'+searchTabs.map(([slug,label])=>'<button data-route="/search'+slug+href+'" aria-pressed="'+(location.pathname==='/search'+slug)+'">'+label+'</button>').join('')+'</div>'+
   (filters||extra?'<div class="dk-filters">'+icon('sliders')+filters+(extra?'<button data-route="'+esc(location.pathname)+href+'">[[Сбросить]]</button>':'')+'</div>':'')
}
function resultItem(li){
 const src=q('.searchItem',li);if(!src)return;
 const user=q('.userItem',src),title=q(user?'.userItem__title a':'.soundTitle__title',src);
 if(!title)return;
 const author=q('.soundTitle__username',src),path=address(title.getAttribute('href')),artist=word(q('.soundTitle__usernameText',src))||word(author);
 const bg=q('.userItem__coverArt .image__full,.sound__artwork .image__full',src)?.style.backgroundImage||'';
 const art=image(bg.match(/https:[^"')]+/)?.[0]),name=word(title);
 const details={title:name,artist,path,art};
 const play=q('.soundTitle .playButton',src),follow=q('.sc-button-follow',src);
 const action=s=>q('.sound__soundActions '+s,src)||q('.sound__footer '+s,src);
 const like=action('.sc-button-like'),more=action('.sc-button-more'),queue=action('.sc-button-queue');
 const marked=b=>!!b?.matches('.sc-button-selected,[aria-pressed=true],.following');
 const liked=marked(like),following=marked(follow),playing=!!play?.classList.contains('playing'),book=saved.some(x=>x.path===path);
 const release=word(q('.releaseDateCompact',src));
 const kind=user?'[[Исполнитель]]':path.includes('/sets/')?(/Album|EP|Single/i.test(release)||location.pathname==='/search/albums'?'[[Альбом]]':'[[Плейлист]]'):'[[Трек]]';
 const stat=q(user?'.userItem__stats .sc-ministats':'.sound__soundStats .sc-ministats-plays',src);
 const count=stat?word(q('span[aria-hidden=true]',stat)).replace(/ followers| plays/g,''):'';
 const line=user?word(q('.userItem__details',src))||'[[Профиль]]':artist;
 const verified=!!q('.userItem__verifiedBadge',src);
 let row=q('.dk-hit',li);if(!row)row=mount(li,'dk-hit');
 const key=JSON.stringify([details,line,kind,count,playing,book,liked,following,verified,!!play,!!like,!!more,!!queue,!!follow]);
 if(key===row._key&&row._src===src)return;row._key=key;row._src=src;
 const btn=(cmd,g,label,on=false)=>'<button data-do="'+cmd+'" title="'+label+'" class="dk-tool '+(on?'dk-on':'')+'">'+icon(g)+'</button>';
 row.classList.toggle('dk-person',!!user);row.classList.toggle('dk-playing',playing);
 row.innerHTML='<button class="dk-cover" data-do="'+(play?'play':'detail')+'" title="'+(play?(playing?'[[Пауза]]':'[[Слушать]]'):'[[Профиль]]')+'">'+(art?'<img alt="" src="'+esc(art)+'">':icon(user?'person':'wave'))+(play?'<span>'+icon(playing?'pause':'play')+'</span>':'')+'</button>'+
   '<div class="dk-copy"><button data-do="detail" title="'+esc(name)+'">'+esc(name)+'</button>'+(verified?'<b title="[[Подтверждённый профиль]]">'+icon('check')+'</b>':'')+'<button data-do="author">'+esc(line)+'</button></div>'+
   '<div class="dk-count">'+(count?icon(user?'person':'play')+esc(count):'')+'</div><div class="dk-type">'+kind+'</div>'+
   '<div class="dk-actions">'+(user?(follow?'<button data-do="follow" class="dk-follow '+(following?'dk-on':'')+'">'+(following?'[[Вы подписаны]]':'[[Подписаться]]')+'</button>':btn('detail','right','[[Открыть профиль]]')):
   (like?btn('like','heart',liked?'[[Убрать отметку]]':'[[Мне нравится]]',liked):'')+btn('save','save',book?'[[Убрать из закладок]]':'[[В закладки]]',book)+(queue?btn('queue','queue','[[В очередь]]'):'')+(more?btn('more','more','[[Ещё]]'):btn('detail','right','[[Открыть]]')) )+'</div>';
 row.onclick=e=>{
  const b=e.target.closest('[data-do]');if(!b)return;
  const cmd=b.dataset.do;
  if(cmd==='save')return toggleSave(details);
  if(cmd==='detail'||cmd==='author')return navigate(cmd==='author'&&author?author.getAttribute('href'):path);
  const target={play:q('.soundTitle .playButton',src),like:action('.sc-button-like'),more:action('.sc-button-more'),follow:q('.sc-button-follow',src),queue:action('.sc-button-queue')}[cmd];
  if(cmd==='more'&&target){
   target.style.transform='none';
   const orig=target.getBoundingClientRect(),anchor=b.getBoundingClientRect();
   target.style.transform='translate('+(anchor.left-orig.left)+'px,'+(anchor.top-orig.top)+'px)'
  }
  if(target?.isConnected){target.click();setTimeout(tick,120)}else navigate(path)
 }
}
function refreshSearch(){
 const input=q('.headerSearch__input');if(input&&input!==queryField)attachField(input);
 toolbar();updateMenu();styleFeed();placeActions();
 const results=/^\/search(\/|$)/.test(location.pathname),params=new URLSearchParams(location.search),query=params.get('q')||'';
 if(seenRoute!==location.href){
   seenRoute=location.href;since=Date.now();
   if(input&&document.activeElement!==input)input.value=results?query:'';
   updateMenu()
 }
 if(!results)return;
 const root=q('#content .l-search');if(!root)return;
 resultHeader(root,query,params);
 const rows=all('.searchList__item',root);
 for(const li of rows){
   if(li.querySelector('.dk-hit')&&rows.length>30){
     const box=li.getBoundingClientRect();
     if(box.bottom<-500||box.top>innerHeight+500)continue
   }
   resultItem(li)
 }
 let empty=q('.dk-message',root);
 if(rows.length){empty?.remove();return}
 if(!empty)empty=mount(root,'dk-message');
 const text=Date.now()-since<3700?'[[Ищем музыку…]]':q('.loading:not(.sc-hidden)',root)&&Date.now()-since>10000?'[[Проверьте подключение и повторите поиск]]':'[[Ничего не найдено. Попробуйте другой запрос.]]';
 if(empty.textContent!==text)empty.textContent=text
}
