// The same media element feeds this stage and Spatial Audio. The bypass path
// stays connected even if a Web Audio node cannot be allocated.
const remix=(()=>{
 const key='sounddesk-remix-v1',players=new Set(),rooms=new Map();
 // The first band IS the existing 155 Hz shelf, including its storage key.
 const bands=Object.freeze([
   ['bass',155,'lowshelf'],['eq315',315,'peaking'],['eq630',630,'peaking'],
   ['eq1250',1250,'peaking'],['eq2500',2500,'peaking'],['eq5000',5000,'peaking'],
   ['eq10000',10000,'highshelf']
 ].map(([key,hz,type])=>Object.freeze({key,hz,type})));
 const flat=Object.fromEntries(bands.map(b=>[b.key,0]));
 const neutral={on:false,speed:100,wet:0,...flat,lock:false};
 function validate(raw){
   const number=(x,min,max,fallback)=>Number.isFinite(x)?Math.max(min,Math.min(max,Math.round(x))):fallback;
   const speed=number(raw?.speed,50,200,100),wet=number(raw?.wet,0,100,0);
   const result={on:raw?.on===true,speed,wet,lock:raw?.lock===true};
   for(const {key} of bands)result[key]=number(raw?.[key],-6,6,0);
   return result
 }
 let settings={...neutral};
 try{settings=validate(JSON.parse(localStorage.getItem(key)))}catch{}
 function read(){
   let clock={rate:1,position:-1,length:0},error=false;
   for(const p of players){clock=p.clock();error=error||p.error}
   return {...settings,...clock,error,playing:players.size>0}
 }
 function configure(change){
   settings=validate({...settings,...change});
   for(const p of players)p.apply();
   try{localStorage.setItem(key,JSON.stringify(settings))}catch{}
   notify()
 }
 // Stereo room impulse, with a pre-delay, discrete early returns and a
 // damped diffuse field. This is a filter, never an independent sound source.
 function room(rate){
   if(rooms.has(rate))return rooms.get(rate);
   const length=Math.ceil(2.65*rate),ir=new AudioBuffer({numberOfChannels:2,length,sampleRate:rate});
   for(let ear=0;ear<2;ear++){
     const out=ir.getChannelData(ear);
     let seed=8141+ear*941,low=0,energy=0;
     for(let i=Math.round(.026*rate);i<length;i++){
       seed=(Math.imul(seed,1664525)+1013904223)>>>0;
       const t=i/rate-.026,alpha=1-Math.exp(-2*Math.PI*8800/(rate*(1+4*t)));
       low+=alpha*(seed/2147483648-1-low);
       const value=low*Math.min(1,t/.038)*Math.exp(-2.75*t);
       out[i]=value;energy+=value*value
     }
     const gain=.64*Math.sqrt(44100/(rate*energy));
     for(let i=0;i<length;i++)out[i]*=gain;
     for(const [ms,offset,level] of [[19,3,.29],[34,-5,-.21],[49,6,.16],[72,-9,.12]])
       out[Math.round(rate*(ms+ear*offset)/1000)]+=level
   }
   rooms.set(rate,ir);return ir
 }
 function bind(el,ctx,source,destination){
   const pass=ctx.createGain();
   source.connect(pass).connect(destination);
   let graph=null,restore=null,disposeId=0;
   const ramp=(param,v)=>{
     const now=ctx.currentTime;
     param.cancelAndHoldAtTime(now);param.linearRampToValueAtTime(v,now+.034)
   };
   function filter(node,{type,hz}){
     node.type=type;node.frequency.value=hz;
     if(type==='peaking')node.Q.value=1.4;
     return node
   }
   // Estimate the peak across overlapping boosts. The probe is disconnected
   // and never processes audio. One boost keeps the original bass trim.
   let probe;
   function headroom(gains){
     const boosts=gains.filter(v=>v>0);
     if(boosts.length<2)return Math.pow(10,-(boosts[0]||0)/20);
     probe ||= ctx.createBiquadFilter();
     const freq=Float32Array.from({length:192},(_,i)=>20*Math.pow(1000,i/191));
     freq[0]=0;freq[freq.length-1]=ctx.sampleRate/2;
     const mag=new Float32Array(freq.length),phase=new Float32Array(freq.length);
     const total=new Float32Array(freq.length).fill(1);
     for(let i=0;i<bands.length;i++){
       if(gains[i]<=0)continue;
       filter(probe,bands[i]).gain.value=gains[i];
       probe.getFrequencyResponse(freq,mag,phase);
       for(let j=0;j<freq.length;j++)if(Number.isFinite(mag[j]))total[j]*=mag[j]
     }
     return 1/Math.max(...total,Math.pow(10,Math.max(...boosts)/20))
   }
   function build(){
     const filters=bands.map(b=>filter(ctx.createBiquadFilter(),b));
     const dry=ctx.createGain(),wet=ctx.createGain();
     dry.gain.value=wet.gain.value=0;
     const out=filters.reduce((input,node)=>input.connect(node),source);
     out.connect(dry).connect(destination);
     wet.connect(destination);
     return {filters,out,dry,wet,trim:1,gains:[]}
   }
   function addRoom(g){
     const cut=ctx.createBiquadFilter(),conv=ctx.createConvolver();
     cut.type='highpass';cut.frequency.value=180;
     conv.normalize=false;conv.buffer=room(ctx.sampleRate);
     g.out.connect(cut).connect(conv).connect(g.wet);
     g.cut=cut;g.conv=conv
   }
   function clearRoom(){
     if(!graph?.conv)return;
     graph.out.disconnect(graph.cut);
     graph.cut.disconnect();graph.conv.disconnect();
     graph.cut=graph.conv=null
   }
   function dispose(){
     if(!graph)return;
     clearRoom();source.disconnect(graph.filters[0]);
     for(const node of graph.filters)node.disconnect();
     graph.dry.disconnect();graph.wet.disconnect();graph=null
   }
   function clean(){
     clearTimeout(disposeId);
     if(graph){
       ramp(graph.dry.gain,0);ramp(graph.wet.gain,0);ramp(pass.gain,1);
       disposeId=setTimeout(dispose,110)
     }
   }
   function adjustRate(){
     if(!players.has(controller))return;
     const s=settings;
     if(s.on&&s.speed!==100){
       if(!restore)restore={speed:el.playbackRate,lock:el.preservesPitch};
       if(el.preservesPitch!==s.lock)el.preservesPitch=s.lock;
       if(Math.abs(el.playbackRate-s.speed/100)>.0001)el.playbackRate=s.speed/100
     }else if(restore){
       el.preservesPitch=restore.lock;el.playbackRate=restore.speed;restore=null
     }
   }
   function apply(){
     controller.error=false;
     try{
       adjustRate();
       const gains=bands.map(b=>settings[b.key]);
       if(!settings.on||(!settings.wet&&!gains.some(Boolean))){clean();return}
       clearTimeout(disposeId);
       graph ||= build();
       const {wet}=settings;
       if(wet&&!graph.conv)addRoom(graph);
       if(!wet&&graph.conv)disposeId=setTimeout(clearRoom,110);
       const amount=wet/100;
       if(gains.some((v,i)=>v!==graph.gains[i])){
         graph.trim=headroom(gains);
         gains.forEach((v,i)=>ramp(graph.filters[i].gain,v));
         graph.gains=gains
       }
       const trim=graph.trim;
       ramp(pass.gain,0);
       ramp(graph.dry.gain,trim*Math.cos(amount*1.12));
       ramp(graph.wet.gain,trim*.93*Math.sin(amount*1.12))
     }catch{controller.error=true;clean()}
   }
   function flush(){
     if(!graph)return;
     clearTimeout(disposeId);dispose();
     pass.gain.cancelScheduledValues(ctx.currentTime);pass.gain.setValueAtTime(1,ctx.currentTime)
   }
   const controller={apply,error:false,clock:()=>({
     rate:el.playbackRate,
     position:Number.isFinite(el.currentTime)?el.currentTime:-1,
     length:Number.isFinite(el.duration)?el.duration:0
   })};
   const clockChanged=()=>window.dispatchEvent(new Event('desk-playback-clock'));
   el.addEventListener('ratechange',()=>{
     if(!players.has(controller))return;
     try{adjustRate()}catch{controller.error=true}
     clockChanged()
   });
   el.addEventListener('playing',()=>{try{adjustRate()}catch{controller.error=true}});
   el.addEventListener('seeking',()=>{if(graph?.conv)flush()});
   el.addEventListener('seeked',()=>{if(players.has(controller)){apply();clockChanged()}});
   return {
     begin(){players.add(controller);apply();clockChanged()},
     end(){players.delete(controller);flush();
       if(restore){el.preservesPitch=restore.lock;el.playbackRate=restore.speed;restore=null}
       clockChanged()
     }
   }
 }
 return {bind,api:Object.freeze({bands,read,configure,resetEQ:()=>configure(flat),reset:()=>configure(neutral)})}
})();
