const spatial=(()=>{
 const api=window[Symbol.for('sounddesk.spatial')];
 const button=$('#sceneButton'),menu=$('#sceneMenu'),slider=$('#sceneDepth'),amount=$('#sceneValue'),off=$('#sceneOff'),on=$('#sceneOn'),status=$('#sceneStatus');
 const read=()=>api?.read()||{enabled:false,depth:70,state:'unsupported'};
 const compare=$('#sceneCompare'),caption=compare.querySelector('span');
 const omni=$('#sceneOmni'),credit=$('#sceneCredit');
 let waiting=0,lastPaint='',holdingKey='';
 const shortcuts='Ctrl + Shift + S';
 function update(track=now){
   const {enabled,depth,state,comparing,mode}=read();
   const google=mode==='omnitone';
   if((state!=='idle'&&state!=='preparing')||!track?.playing)waiting=0;
   else if(!waiting)waiting=Date.now();
   const unavailable=state==='unsupported'||state==='failed'||(waiting&&Date.now()-waiting>3500);
   const sound=enabled&&!unavailable&&!comparing;
   const displayed=enabled?depth:0;
   const label=unavailable?'[[Недоступно]]':sound?(google?'Omnitone':'[[Пространство]]')+' · '+displayed+'%':'[[Стерео]]';
   const hint=unavailable?'[[Для этого потока доступно только стерео.]]':
     state==='preparing'?'[[Настраиваем звук…]]':
     state==='idle'?(google?'[[Виртуальные колонки для наушников.]]':'[[Включится с началом воспроизведения.]]'):
     state==='on'?'[[Фиксированная сцена для наушников.]]':'[[Выберите режим для наушников.]]';
   const setting=$('#sceneSetting');
   if(setting&&setting.textContent!==label){setting.textContent=label;setting.classList.toggle('isOn',sound);setting.classList.toggle('isOmni',sound&&google)}
   const paint=[state,enabled,mode,displayed,unavailable,comparing].join('|');
   if(lastPaint===paint)return;
   lastPaint=paint;
   const title='Spatial Audio · '+label+' ('+shortcuts+')';
   if(button.title!==title){
     button.title=title;button.setAttribute('aria-label',title);
     send('scene:'+(state==='unsupported'?'unsupported':unavailable?'unavailable':sound&&google?'omni-'+displayed:comparing?0:displayed))
   }
   button.classList.toggle('sceneActive',sound);
   menu.classList.toggle('sceneActive',sound);
   button.classList.toggle('isOmni',sound&&google);
   menu.classList.toggle('isOmni',enabled&&google&&!unavailable);
   credit.hidden=!sound||!google;
   off.setAttribute('aria-pressed',String(!enabled||comparing));
   on.setAttribute('aria-pressed',String(enabled&&!google&&!comparing));
   omni.setAttribute('aria-pressed',String(enabled&&google&&!comparing));
   compare.hidden=state!=='on';
   status.hidden=!compare.hidden;
   compare.setAttribute('aria-pressed',String(!!comparing));
   const note=comparing?'[[Стерео]] · [[отпустите для возврата]]':'[[Удерживайте для сравнения]]';
   if(caption.textContent!==note)caption.textContent=note;
   omni.disabled=on.disabled=slider.disabled=state==='unsupported';
   if(+slider.value!==displayed)slider.value=displayed;
   if(amount.textContent!==displayed+'%')amount.textContent=displayed+'%';
   slider.setAttribute('aria-valuetext',displayed+'%');
   slider.style.setProperty('--amount',displayed+'%');
   menu.style.setProperty('--size',.76+displayed*.0024);
   menu.style.setProperty('--air',sound ? .45+displayed*.0055 : .23);
   const info=comparing?'[[Сейчас звучит исходное стерео.]]':hint;
   if(status.textContent!==info)status.textContent=info
 }
 function switchMode(value,choice){
   const {state,depth}=read();
   if(state==='unsupported'){toast('[[Пространственный звук недоступен]]');return}
   api.configure(value,depth||70,choice)
 }
 function toggle(){
   const {enabled,state}=read();
   switchMode(!enabled);
   if(state!=='unsupported')toast(!enabled?(read().mode==='omnitone'?'Omnitone':'[[Пространство]]')+' · '+read().depth+'%':'[[Обычное стерео]]')
 }
 on.onclick=()=>switchMode(true,'space');
 omni.onclick=()=>switchMode(true,'omnitone');
 off.onclick=()=>switchMode(false);
 slider.oninput=()=>api?.configure(+slider.value>0,+slider.value);
 function release(){
   holdingKey='';
   api?.compare(false)
 }
 compare.addEventListener('pointerdown',e=>{
   if(e.button!==0||!e.isPrimary||compare.hidden)return;
   try{compare.setPointerCapture(e.pointerId)}catch{}
   api.compare(true)
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture','blur'])compare.addEventListener(event,release);
 compare.addEventListener('contextmenu',e=>e.preventDefault());
 window.addEventListener('keydown',e=>{
   if(ui.activeElement!==compare||!['Space','Enter'].includes(e.code))return;
   e.preventDefault();e.stopImmediatePropagation();
   if(!e.repeat&&!holdingKey){holdingKey=e.code;api.compare(true)}
 },true);
 window.addEventListener('keyup',e=>{
   if(!holdingKey||e.code!==holdingKey)return;
   e.preventDefault();e.stopImmediatePropagation();release()
 },true);
 menu.addEventListener('beforetoggle',e=>{if(e.newState==='closed')release()});
 const pauseMotion=()=>menu.classList.toggle('scene-paused',document.hidden);
 document.addEventListener('visibilitychange',pauseMotion);
 pauseMotion();
 menu.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation()});
 menu.addEventListener('toggle',()=>{
   const open=menu.matches(':popover-open');
   button.setAttribute('aria-expanded',String(open));
   if(open)update()
 });
 window.addEventListener('desk-scene-state',()=>update());
 window.addEventListener('desk-scene-toggle',toggle);
 window.addEventListener('blur',()=>{if(menu.matches(':popover-open'))menu.hidePopover()});
 update();
 return {update,toggle,open:()=>menu.matches(':popover-open')}
})();
