// Called from the main WebView before SoundCloud starts its audio engine. It
// owns the media elements and audio contexts; we never start playback or
// create a second source for an element.
(()=>{
 if(window!==window.top||location.origin!=='https://soundcloud.com')return;
 const slot=Symbol.for('sounddesk.spatial');
 if(window[slot])return;
 // Load the bundled UMD library in a private CommonJS scope.
 const Omnitone=(()=>{
   const module={exports:{}},exports=module.exports;
   try{
     /*OMNITONE*/
     return module.exports
   }catch{return null}
 })();
 /*SCENE_DSP*/
 /*REMIX_ENGINE*/
 const key='sounddesk-spatial-v1',active=new Set(),routes=new WeakMap();
 let enabled=false,depth=70,available=false,comparing=false,mode='space';
 try{
   const saved=JSON.parse(localStorage.getItem(key));
   if(saved?.enabled===true)enabled=true;
   if(saved?.mode==='omnitone')mode='omnitone';
   if(Number.isInteger(saved?.depth)&&saved.depth>=0&&saved.depth<=100)depth=saved.depth;
   if(!depth)enabled=false
 }catch{}
 function notify(){window.dispatchEvent(new Event('desk-scene-state'))}
 function status(){
   if(!available)return 'unsupported';
   if(!enabled)return 'off';
   let state='idle';
   for(const route of active){
     if(route.state==='on'&&route.context.state==='running')return 'on';
     if(route.state==='failed')state='failed';
     else if(state!=='failed')state='preparing'
   }
   return state
 }
 function configure(on,value,choice=mode){
   if(!available||!Number.isFinite(value))return;
   if(choice!=='space'&&choice!=='omnitone')return;
   mode=choice;
   depth=Math.min(100,Math.max(0,Math.round(value)));
   enabled=!!on&&depth>0;
   comparing=false;
   try{localStorage.setItem(key,JSON.stringify({enabled,depth,mode}))}catch{}
   for(const r of active)r.update();
   notify()
 }
 // Keep the convolution running while comparing. Letting go returns to
 // the current point of the song without rebuilding the scene or changing
 // either the stored preference or the player's volume.
 function compare(hold){
   const next=!!hold&&status()==='on';
   if(comparing===next)return;
   comparing=next;
   for(const r of active)if(r.state==='on')r.update();
   notify()
 }
 window.addEventListener('blur',()=>compare(false));
 window.addEventListener('pagehide',()=>compare(false));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)compare(false)});

 function createRoute(source,nativeConnect){
   const el=source.mediaElement,ctx=source.context;
   const feed=ctx.createGain(),input=ctx.createGain(),dry=ctx.createGain(),output=ctx.createGain();
   const fx=remix.bind(el,ctx,feed,input);
   input.connect(dry).connect(output);
   // A media source has a single output. Track downstream inputs so a
   // targeted disconnect (including an analyser tap) preserves other links.
   const targets=new Map();
   const effects=new Map();
   let job=0,pending='',current=0,selected='';
   const route={context:ctx,state:'idle',output,update,link(args){
     const [node,,index=0]=args;
     if(!targets.has(node))targets.set(node,new Set());
     targets.get(node).add(index);
     begin()
   },unlink(args){
     const [node,,index]=args;
     if(!args.length||typeof node==='number')targets.clear();
     else if(index===undefined)targets.delete(node);
     else{
       const inputs=targets.get(node);
       inputs?.delete(index);
       if(!inputs?.size)targets.delete(node)
     }
     if(!targets.size)end()
   }};
   function setMix(value,target=''){
     if(current===value&&selected===target)return;
     // Both paths start on the same sample. Complementary linear ramps
     // avoid a +3 dB jump in correlated material and clicks on rapid changes.
     const now=ctx.currentTime;
     for(const [name,fx] of effects){
       clearTimeout(fx.timer);
       createHeadphoneScene.ramp(fx.level,name===target?value:0,now);
       if(name!==target)fx.timer=setTimeout(()=>{
         if(selected===name||effects.get(name)!==fx)return;
         if(ctx.state!=='running'&&ctx.state!=='closed'){
           dry.gain.cancelScheduledValues(ctx.currentTime);
           dry.gain.setValueAtTime(1-current,ctx.currentTime)
         }
         fx.dispose();effects.delete(name)
       },230)
     }
     createHeadphoneScene.ramp(dry.gain,1-value,now);
     current=value;selected=target
   }
   function bypass(state){
     job++;pending='';route.state=state;
     setMix(0)
   }
   function update(){
     if(!enabled||!active.has(route)){bypass('idle');return}
     if(effects.has(mode)){
       job++;pending='';setMix(comparing?0:depth/100,mode);route.state='on';return
     }
     if(pending===mode)return;
     const id=++job;
     pending=mode;
     route.state='preparing';
     createHeadphoneScene.prepare(ctx.sampleRate,mode).then(ir=>{
       if(id!==job||!active.has(route)||!enabled||ctx.state==='closed')return;
       pending='';
       effects.set(mode,createHeadphoneScene.mix(ctx,input,output,ir));
       setMix(comparing?0:depth/100,mode);route.state='on';notify()
     }).catch(()=>{
       if(id!==job)return;
       bypass('failed');notify()
     })
   }
   function contextChanged(){
     if(ctx.state==='closed')end();
     else notify()
   }
   function begin(){
     if(!targets.size||el.paused||el.ended||ctx.state==='closed'||active.has(route))return;
     if(location.hostname==='soundcloud.com')window.chrome?.webview?.postMessage('cloud-started');
     ctx.addEventListener('statechange',contextChanged);
     active.add(route);fx.begin();update();notify()
   }
   function end(){
     if(active.delete(route)){
       if(!active.size)comparing=false;
       ctx.removeEventListener('statechange',contextChanged);
       fx.end();bypass('idle');notify()
     }
   }
   nativeConnect.call(source,feed);
   el.addEventListener('play',begin);
   el.addEventListener('playing',begin);
   el.addEventListener('pause',end);
   el.addEventListener('ended',end);
   el.addEventListener('emptied',end);
   el.addEventListener('error',end);
   return route
 }

 // Only forward connections that SoundCloud itself makes from an audio
 // element. Video, streams, unrelated Web Audio nodes and other apps are
 // untouched. Keep overloads, return values and destination disconnects.
 try{
   const proto=MediaElementAudioSourceNode.prototype;
   const connect=proto.connect,disconnect=proto.disconnect;
   if(typeof OfflineAudioContext==='undefined'||typeof PannerNode==='undefined'||
      typeof AudioParam.prototype.cancelAndHoldAtTime!=='function')return;
   Object.defineProperties(proto,{
     connect:{configurable:true,writable:true,value:function(...args){
       if(!(this.mediaElement instanceof HTMLAudioElement))return connect.apply(this,args);
       let r=routes.get(this);
       if(!r){
         try{r=createRoute(this,connect);routes.set(this,r)}
         catch{return connect.apply(this,args)}
       }
       const result=connect.apply(r.output,args);
       r.link(args);
       return result
     }},
     disconnect:{configurable:true,writable:true,value:function(...args){
       const r=routes.get(this);
       if(!r)return disconnect.apply(this,args);
       const result=disconnect.apply(r.output,args);
       r.unlink(args);
       return result
     }}
   });
   available=true
 }catch{}
 finally{
   // Expose settings and a status only. Never expose the nodes or samples.
   Object.defineProperty(window,slot,{value:Object.freeze({configure,compare,remix:remix.api,read:()=>({enabled:enabled&&available,depth,mode,comparing,state:status()})})})
 }
})();
