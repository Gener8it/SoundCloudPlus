const trackFX=(()=>{
 const engine=window[Symbol.for('sounddesk.spatial')],api=engine?.remix;
 const menu=$('#fxMenu'),button=$('#fxButton'),power=$('#fxPower'),pitch=$('#fxPitch');
 const presets=[
   [$('#fxSlow'),{speed:80,wet:40}],
   [$('#fxNormal'),{speed:100,wet:0}],
   [$('#fxFast'),{speed:120,wet:0}]
 ];
 const speed=v=>(v/100).toLocaleString(locale,{minimumFractionDigits:2,maximumFractionDigits:2})+'×';
 const signed=v=>(v>0?'+':'')+v;
 const bands=api?.bands||[],flat=$('#fxFlat');
 const hasEQ=s=>bands.some(({key})=>s[key]);
 const controls=[['Speed','speed',speed],['Reverb','wet',v=>v+'%'],['Bass','bass',v=>signed(v)+' [[дБ]]']];
 for(const {key,hz} of bands){
   const bass=key==='bass',id='Eq'+hz;
   const name=bass?'[[Бас]]':hz<1000?String(hz):(hz/1000).toLocaleString(locale)+'[[к]]';
   const title=(bass?'[[Бас]] · ':'')+hz+' [[Гц]]';
   const band=document.createElement('label');
   band.htmlFor='fx'+id;
   band.title=title+' · [[двойной щелчок для сброса]]';
   band.innerHTML='<output id="fx'+id+'Value" for="fx'+id+'"></output>'+
     '<input type="range" min="-6" max="6" step="1" value="0" aria-label="'+title+'" aria-orientation="vertical" id="fx'+id+'">'+
     '<span>'+name+'</span>';
   $('#fxBands').append(band);
   controls.push([id,key,signed])
 }
 const sliders=controls.map(([id,k,format])=>{
   const range=$('#fx'+id);
   range.oninput=()=>api?.configure({on:true,[k]:+range.value});
   range.ondblclick=()=>api?.configure({[k]:k==='speed'?100:0});
   return {range,output:$('#fx'+id+'Value'),k,format,eq:id.startsWith('Eq')}
 });
 const open=()=>menu.matches(':popover-open');
 const supported=!!api&&engine.read().state!=='unsupported';
 const configure=values=>api?.configure({on:true,...values});
 let last='',waiting=0;
 function update(t=now){
   const s=api?.read()||{speed:100,bass:0,wet:0};
   if(!s.playing&&s.on&&t?.playing){if(!waiting)waiting=Date.now()}else waiting=0;
   const bad=!supported||s.error||!!(waiting&&Date.now()-waiting>3500);
   const desc=speed(s.speed)+' · '+s.wet+'%';
   const label=bad?'[[Недоступно]]':s.on?desc:'[[Выкл.]]';
   const setting=$('#fxSetting');
   if(setting&&setting.textContent!==label)setting.textContent=label;
   const key=JSON.stringify([s.on,s.speed,s.wet,s.lock,bad,...bands.map(b=>s[b.key])]);
   if(key===last)return;
   last=key;
   button.classList.toggle('fxActive',!!s.on&&!bad);
   button.title='[[Эффекты трека]] · '+label;
   button.setAttribute('aria-label',button.title);
   power.setAttribute('aria-checked',String(!!s.on));
   power.setAttribute('aria-label',s.on?'[[Отключить эффекты]]':'[[Включить эффекты]]');
   menu.classList.toggle('fxEnabled',!!s.on);
   pitch.checked=!!s.lock;
   for(const [b,values] of presets)b.setAttribute('aria-pressed',String(!!s.on&&Object.keys(values).every(k=>s[k]===values[k])));
   flat.disabled=!supported||!hasEQ(s);
   for(const {range,k,output,format,eq} of sliders){
     if(+range.value!==s[k])range.value=s[k];
     const value=format(s[k]);output.textContent=value;
     range.setAttribute('aria-valuetext',eq?value+' [[дБ]]':value);
     if(eq)output.classList.toggle('adjusted',s[k]!==0);
     range.style.setProperty('--amount',100*(s[k]-range.min)/(range.max-range.min)+'%')
   }
   const shift=12*Math.log2(s.speed/100);
   const pitchText=s.lock?'[[Исходная высота тона]]':'[[Высота тона]] · '+(shift>0?'+':'')+shift.toLocaleString(locale,{minimumFractionDigits:1,maximumFractionDigits:1})+' [[полут.]]';
   $('#fxState').textContent=bad?'[[Эффекты недоступны для потока]]':!s.on?'[[Эффекты выключены]]':s.speed!==100?pitchText:s.wet||hasEQ(s)?'[[Обычная скорость]]':'[[Исходный звук]]'
 }
 for(const [b,values] of presets)b.onclick=()=>configure(values);
 power.onclick=()=>{
   const s=api.read();
   if(!s.on&&s.speed===100&&!hasEQ(s)&&!s.wet)configure(presets[0][1]);
   else api.configure({on:!s.on})
 };
 pitch.onchange=()=>configure({lock:pitch.checked});
 flat.onclick=()=>api?.resetEQ();
 $('#fxReset').onclick=()=>api?.reset();
 if(!supported)for(const e of all('button:not([popovertarget]),input',menu))e.disabled=true;
 menu.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation()});
 menu.addEventListener('toggle',()=>{button.setAttribute('aria-expanded',String(open()));if(open())update()});
 window.addEventListener('desk-scene-state',()=>update());
 window.addEventListener('blur',()=>{if(open())menu.hidePopover()});
 update();
 return {update,open}
})();
