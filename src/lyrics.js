// Lyrics live only in this application's shadow tree. No words are persisted in the profile.
const words=(()=>{
 const trigger=$('#wordsButton'),cache=new Map();
 let identity='',request='',serial=0,waiting=0,watch=0,alarm=0,lines=[],nodes=[],active=-2,follow=true;
 const stamp=t=>[t.path,t.title,t.artist,t.duration].join('\n');
 const open=()=>mode==='words'&&!panel.hidden;
 let shownRate=0;
 function timecode(t){
   const n=Math.floor(t),pad=x=>String(x).padStart(2,'0');
   return (n>=3600?Math.floor(n/3600)+':':'')+pad(Math.floor(n/60)%60)+':'+pad(n%60)
 }
 // Keep cached cues, highlighting and seeking on the original media timeline.
 // Only the labels on the player clock change when the speed changes.
 function retime(t){
   if(!lines.length||!open())return;
   const rate=t.rate>=.5&&t.rate<=2?t.rate:1;
   if(rate===shownRate)return;
   shownRate=rate;
   $('#lyricScroll').classList.toggle('hourCues',lines[lines.length-1].at/rate>=3600);
   lines.forEach((line,i)=>{
     if(!line.text)return;
     const node=nodes[i],label=timecode(line.at/rate);
     node.firstElementChild.textContent=label;
     node.title='[[Перейти к]] '+label;
     node.setAttribute('aria-label',label+' · '+line.text)
   })
 }
 function reset(){
   clearTimeout(waiting);clearTimeout(alarm);clearInterval(watch);
   if(request)send('lyrics:stop');
   request='';identity='';lines=[];nodes=[];active=-2;follow=true;
   trigger.setAttribute('aria-pressed','false');
   panel.classList.remove('song-words')
 }
 function position(){
   // Prefer the active media clock. Some streams expose only a timeline in the player.
   const duration=sec(now.duration),elapsed=sec(q('.playbackTimeline__timePassed [aria-hidden=true]')?.textContent?.trim()||now.elapsed);
   const clock=window[Symbol.for('sounddesk.spatial')]?.remix?.read();
   if(clock?.position>=0&&Math.abs(clock.position-elapsed)<2&&(!clock.length||Math.abs(clock.length-duration)<2))
     return clock.position;
   for(const audio of all('audio,video')){
     if(Number.isFinite(audio.duration)&&Math.abs(audio.duration-duration)<2&&Math.abs(audio.currentTime-elapsed)<2)
       return audio.currentTime
   }
   const progress=q('.playbackTimeline__progressBar');
   if(progress&&progress.parentElement){
     const bar=progress.getBoundingClientRect(),width=progress.parentElement.getBoundingClientRect().width;
     const ft=duration*bar.width/width;
     if(width&&ft>0&&Math.abs(elapsed-ft)<1.5)return ft
   }
   return Number.isFinite(elapsed)?elapsed:sec(now.elapsed)
 }
 function center(instant=false){
   const area=$('#lyricScroll'),node=nodes[Math.max(0,active)];
   if(area)area.style.setProperty('--word-height',area.clientHeight+'px');
   if(area&&node)area.scrollTo({top:node.offsetTop+node.offsetHeight*.5-area.clientHeight*.42,
     behavior:instant||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 function at(t){
   let lo=0,hi=lines.length;
   while(lo<hi){const mid=(lo+hi)>>1;if(lines[mid].at<=t)lo=mid+1;else hi=mid}
   return lo-1
 }
 function trackTime(force=false){
   if(!open()||!lines.length||!nodes.length)return;
   const i=at(position());
   if(!force&&i===active)return;
   if(nodes[active])nodes[active].removeAttribute('aria-current');
   active=i;
   if(nodes[i])nodes[i].setAttribute('aria-current','true');
   if(follow)center(force)
 }
 function following(yes){
   if(!lines.length)return;
   follow=yes;
   const b=$('#lyricFollow');
   if(b){b.setAttribute('aria-pressed',String(yes));b.innerHTML=icon('wave')+(yes?'[[Автопрокрутка]]':'[[К текущей строке]]')}
   if(yes)trackTime(true)
 }
 function notice(title,body,retry=false){
   const area=$('#lyricScroll');if(!area)return;
   area.innerHTML='<div class="wordNotice" role="status">'+icon('lyrics')+'<strong>'+esc(title)+'</strong><span>'+esc(body)+'</span>'+(retry?'<button data-act="word-retry">[[Повторить поиск]]</button>':'')+'</div>';
   area.classList.toggle('is-loading',!retry&&!!request)
 }
 function display(result,failed=false,pending=false){
   if(!pending){clearTimeout(alarm);request=''}
   const area=$('#lyricScroll');
   if(!area)return;
   area.classList.remove('is-loading');
   if(!result?.lines?.length){
     notice(failed?'[[Не удалось завершить поиск]]':'[[Текст не найден]]',failed?'[[Проверьте подключение и повторите попытку.]]':'[[Для этой версии трека нет надёжного совпадения.]]',true);
     return
   }
   const synced=result.synced;
   const timing=result.timingSource&&result.timingSource!==result.source?'[[Метки от]] '+result.timingSource:'[[Синхронный текст]]';
   $('#wordSource').textContent=result.source+'  ·  '+(synced?timing:pending?'[[Ищем временные метки…]]':'[[Без временных меток]]');
   if(!synced&&area.dataset.plainSource===result.source)return;
   area.dataset.plainSource=synced?'':result.source;
   $('#lyricFollow').hidden=!synced;
   area.classList.toggle('wordSync',synced);
   area.replaceChildren();
   const list=document.createElement('div');list.className='wordList';
   nodes=result.lines.map((l,i)=>{
     const el=document.createElement(synced&&l.text?'button':'div');
     el.className='wordLine';
     if(!l.text)el.classList.add('wordGap');
     if(synced&&l.text){
       el.dataset.act='word-jump';el.dataset.index=i;
       const time=document.createElement('time');time.setAttribute('aria-hidden','true');
       const text=document.createElement('span');text.textContent=l.text;el.append(time,text)
     }else el.textContent=l.text|| (synced?'•••':'');
     list.append(el);return el
   });
   area.append(list);area.scrollTop=0;
   if(!synced)return;
   lines=result.lines;shownRate=0;retime(readTrack()||now);
   for(const event of ['wheel','touchstart','pointerdown'])area.addEventListener(event,e=>{
     if(event!=='pointerdown'||e.target===area)following(false)
   },{passive:true});
   area.onkeydown=e=>{if(['PageUp','PageDown','ArrowUp','ArrowDown','Home','End'].includes(e.key))following(false)};
   area.onfocusin=e=>{if(e.target.matches('button:focus-visible'))following(false)};
   following(true);
   watch=setInterval(()=>{if(!document.hidden)trackTime()},125)
 }
 function load(t,retry=false){
   reset();identity=stamp(t);
   trigger.setAttribute('aria-pressed','true');panel.classList.add('song-words');
   panel.scrollTop=0;
   const art=image(t.cover);
   panel.innerHTML='<div class="wordPage"><div class="wordHeader">'+
     (art?'<img alt="" src="'+esc(art)+'">':'<div class="wordArt">'+icon('lyrics')+'</div>')+
     '<div class="wordTitle"><strong>'+esc(t.title||'[[Текст песни]]')+'</strong><span>'+esc(t.artist)+'</span></div>'+
     '<button class="wordFollow" id="lyricFollow" data-act="word-follow" hidden></button>'+
     '<button class="icon" data-act="dismiss" title="[[Закрыть]] (Esc)" aria-label="[[Закрыть текст]]">'+icon('close')+'</button></div>'+
     '<div id="lyricScroll" tabindex="0" role="region" aria-label="[[Текст песни]]"></div>'+
     '<div class="wordSource" id="wordSource">[[Текст песни]]</div></div>';
   if(!t.title){notice('[[Выберите трек]]','[[Текст появится здесь, если найдётся точное совпадение.]]');return}
   if(!retry&&cache.has(identity)){display(cache.get(identity));return}
   request='lyrics:'+(++serial);
   notice('[[Ищем текст и метки…]]','[[Проверяем описание, Genius и каталоги синхронных текстов.]]');
   waiting=setTimeout(()=>{
     if(!open()||!request)return;
     send(request);
     alarm=setTimeout(()=>{if(open()&&request){send('lyrics:stop');display(null,true)}},18500)
   },360)
 }
 window.chrome?.webview?.addEventListener('message',e=>{
   const data=e.data;
   if(!open()||data?.type!=='song-words'||!request||data.id!==request)return;
   const t=readTrack();
   if(t&&identity!==stamp(t)){load(t);return}
   if(data.key!==identity){display(null,true);return}
   if(!data.pending&&data.result?.lines?.length){
     if(cache.size>=14)cache.delete(cache.keys().next().value);
     cache.set(identity,data.result)
   }
   display(data.result,data.failed,data.pending)
 });
 function toggle(){
   if(open()){hide();return}
   if(mode)hide();
   mode='words';panel.hidden=false;html.classList.add('desk-modal');activeNav();
   load(readTrack()||now)
 }
 function update(t){
   if(!open())return;
   if(stamp(t)!==identity){load(t);return}
   const art=image(t.cover),head=$('.wordHeader');
   if(art&&head&&q('img',head)?.src!==art){
     const p=document.createElement('img');p.alt='';p.src=art;head.firstElementChild.replaceWith(p)
   }
 }
 function jumpTo(index){
   const line=lines[index],total=now.totalSeconds*now.rate||sec(now.duration);if(!line||!total)return;
   if(control('seek',line.at*1000/total)){following(true);setTimeout(()=>trackTime(true),180)}
   else toast('[[Перемотка пока недоступна]]')
 }
 window.addEventListener('resize',()=>{if(open()&&follow&&lines.length)center(true)});
 return {toggle,update,reset,retime,jumpTo,retry:()=>load(readTrack()||now,true),follow:()=>following(!follow)}
})();
