// Fixed virtual speakers for headphones. This receives two PCM channels, not
// Atmos objects. Everything, including the reference impulses, stays local.
const createHeadphoneScene=(()=>{
 const pi=Math.PI;
 const banks=new Map();
 function power(x){
   let result=0;
   for(const v of x)result+=v*v;
   return result
 }
 function peakIndex(a){
   let best=0;
   for(let i=1;i<a.length;i++)if(Math.abs(a[i])>Math.abs(a[best]))best=i;
   return best
 }

 // Query the engine's HRTFs once, with isolated unit impulses, never with
 // music. This also removes the renderer's common block latency. Angles are
 // measured left of centre. The right half of the room is mirrored.
 async function responses(rate){
   const positions=[[54,0],[112,8],[66,21],[149,11]];
   const stride=Math.ceil(rate*.046),lead=Math.floor(rate*.015);
   const env=new OfflineAudioContext(2,stride*positions.length,rate);
   const pulse=env.createBuffer(1,stride,rate);
   pulse.getChannelData(0)[lead]=1;
   positions.forEach(([yaw,elevation],i)=>{
     const x=yaw*pi/180,y=elevation*pi/180,src=env.createBufferSource();
     src.buffer=pulse;
     const pan=new PannerNode(env,{panningModel:'HRTF',rolloffFactor:0,
       positionX:-Math.sin(x)*Math.cos(y),positionY:Math.sin(y),positionZ:-Math.cos(x)*Math.cos(y)});
     src.connect(pan).connect(env.destination);
     src.start(i*stride/rate)
   });
   const rendered=await env.startRendering();
   return positions.map((_,i)=>{
     const pair=[0,1].map(ch=>rendered.getChannelData(ch).slice(i*stride+lead,(i+1)*stride));
     const index=peakIndex(pair[0]),start=Math.max(0,index-Math.ceil(rate*.002));
     if(!pair.every(y=>power(y)>1e-6)||index===0)throw Error('No binaural response');
     return pair.map(y=>y.slice(start,start+Math.ceil(rate*.009)))
   })
 }

 // Short transforms used only while preparing a filter, outside audio rendering.
 function fft(re,im,inverse=false){
   const n=re.length;
   for(let i=1,j=0;i<n;i++){
     let bit=n>>1;
     for(;j&bit;bit>>=1)j^=bit;
     j^=bit;
     if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}
   }
   for(let block=2;block<=n;block*=2){
     const phase=(inverse?2:-2)*pi/block;
     for(let k=0;k<block/2;k++){
       const c=Math.cos(phase*k),s=Math.sin(phase*k);
       for(let i=k;i<n;i+=block){
         const j=i+block/2,a=c*re[j]-s*im[j],b=s*re[j]+c*im[j];
         re[j]=re[i]-a;im[j]=im[i]-b;re[i]+=a;im[i]+=b
       }
     }
   }
   if(inverse)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}
 }

 // Remove the common ear response from the front pair. Regularisation keeps
 // notches in the near ear from turning into loud peaks in the other ear.
 function front([near,far],rate){
   const n=2**Math.ceil(Math.log2(rate*.032));
   const a=new Float64Array(n),b=new Float64Array(n),c=new Float64Array(n),d=new Float64Array(n);
   a.set(near);c.set(far);fft(a,b);fft(c,d);
   for(let i=0;i<n;i++){
     const k=1/(a[i]**2+b[i]**2+.055*(rate/44100)**2);
     const re=(a[i]*c[i]+b[i]*d[i])*k,im=(a[i]*d[i]-b[i]*c[i])*k;
     // Keep the delayed contralateral arrival, but do not collapse the
     // existing stereo image into the centre with heavy speaker crossfeed.
     const scale=.135/Math.max(1,Math.hypot(re,im)/.76);
     c[i]=re*scale;d[i]=im*scale
   }
   fft(c,d,true);
   const out=c.slice(0,Math.ceil(rate*.007));
   for(let i=0;i<out.length;i++)out[i]*=.5+.5*Math.cos(pi*i/out.length);
   // Keep sub-bass in the original stereo channels.
   return band(out,rate,490,10500)
 }
 function band(x,rate,lo,hi){
   const a=1-Math.exp(-2*pi*lo/rate),b=1-Math.exp(-2*pi*hi/rate);
   let bass=0,low=0;
   return x.map(v=>{bass+=(v-bass)*a;low+=b*(v-bass-low);return low})
 }
 function add(dst,kernel,gain,start=0){
   for(let i=0;i<kernel.length&&i+start<dst.length;i++)dst[i+start]+=kernel[i]*gain
 }

 // Spread a set of virtual directions into many quiet arrivals. A single
 // delayed copy makes the whole image lean to one side, and can sound like
 // a second drum hit. Here the phase comes from a sparse, deterministic
 // cloud of HRTFs. Bound its spectrum to keep resonances out of the mix.
 function diffuse(pairs,rate,seed,startMs,spanMs,cutoff){
   const n=2**Math.ceil(Math.log2(rate*.084));
   const re=new Float64Array(n),im=new Float64Array(n);
   const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
   for(let i=0;i<52;i++){
     const [a,b]=pairs[i%pairs.length],t=(i+random())/52;
     const delay=Math.round((startMs+spanMs*t)*rate/1000)-peakIndex(a);
     const amp=(random()>.5?1:-1)*Math.sin(Math.PI*t)*Math.exp(-1.7*t);
     add(re,a,amp,delay);add(re,b,-amp*.72,delay)
   }
   const floor=power(re)*.035;
   fft(re,im);
   for(let i=0;i<n;i++){
     const hz=Math.min(i,n-i)*rate/n;
     const high=hz**2/Math.hypot(hz**2,cutoff**2);
     const low=1/Math.hypot(1,(hz/12300)**2);
     const scale=high*low/Math.sqrt(re[i]*re[i]+im[i]*im[i]+floor);
     re[i]*=scale;im[i]*=scale
   }
   fft(re,im,true);
   const taps=re.slice(0,Math.floor(rate*.068));
   for(let i=0;i<taps.length;i++){
     const ms=i*1000/rate;
     const fade=Math.max(0,Math.min(1,(ms-2.7)/3.3,(68-ms)/22));
     taps[i]*=fade*fade*(3-2*fade)
   }
   return taps
 }

 // In a fixed scene the 16-channel encoder, the Omnitone HOA decoder and
 // early reflections are linear. Render their stereo impulse matrix once
 // per sample rate, then run that matrix in the native convolver per track.
 async function omniIR(rate){
   const stride=Math.ceil(rate*.035);
   const directions=[[91,16],[123,5],[153,38]];
   const length=(2+directions.length)*stride;
   const stage=new OfflineAudioContext(2,length,rate);
   const renderer=Omnitone.createHOARenderer(stage,{ambisonicOrder:3});
   await renderer.initialize();
   // Cancel Omnitone's WebGL axis conversion for our front/left/up basis.
   renderer.setRotationMatrix3([-1,0,0,0,1,0,0,0,-1]);
   const encoded=stage.createBuffer(16,length,rate);
   function emit(channel,azimuth,elevation,ms,gain){
     const a=azimuth*pi/180,e=elevation*pi/180;
     const x=Math.cos(a)*Math.cos(e),y=Math.sin(a)*Math.cos(e),z=Math.sin(e);
     // Third-order real spherical harmonics, ACN / SN3D.
     const basis=[1,y,z,x,Math.sqrt(3)*x*y,Math.sqrt(3)*y*z,(3*z*z-1)/2,
       Math.sqrt(3)*z*x,Math.sqrt(.75)*(x*x-y*y),
       Math.sqrt(.625)*y*(3*x*x-y*y),Math.sqrt(15)*x*y*z,Math.sqrt(.375)*y*(5*z*z-1),
       .5*z*(5*z*z-3),Math.sqrt(.375)*x*(5*z*z-1),Math.sqrt(3.75)*z*(x*x-y*y),
       Math.sqrt(.625)*x*(x*x-3*y*y)];
     const at=channel*stride+16+Math.round(ms*rate/1000);
     basis.forEach((v,i)=>encoded.getChannelData(i)[at]+=gain*v)
   }
   for(let ch=0;ch<2;ch++){
     const s=ch?-1:1;
     emit(ch,62*s,0,0,1);
     // Lateral and overhead reflections arrive after the direct image.
     emit(ch,92*s,18,4.7+ch*1.3,.32);
     emit(ch,-122*s,8,7.9+ch*2.6,.24);
     emit(ch,145*s,32,14.4-ch*2,-.18);
     emit(ch,-66*s,49,18.3+ch*2,.14);
   }
   // Decode three separate side and rear directions in the same pass.
   // Their responses supply the room field even on centred vocal mixes.
   directions.forEach(([a,e],i)=>emit(2+i,a,e,0,1));
   const source=stage.createBufferSource();
   source.buffer=encoded;source.connect(renderer.input);
   renderer.output.connect(stage.destination);source.start();
   const decoded=await stage.startRendering();
   const result=new AudioBuffer({numberOfChannels:4,length:Math.ceil(.068*rate),sampleRate:rate});
   const taps=[0,1,2,3].map(i=>result.getChannelData(i));
   const early=Math.round(.0035*rate);
   for(let ch=0;ch<2;ch++){
     const pair=[ch,1-ch].map(ear=>decoded.getChannelData(ear).slice(ch*stride,(ch+1)*stride));
     const start=peakIndex(pair[0].subarray(0,early));
     const gain=pair[0][start];
     if(!Number.isFinite(gain)||Math.abs(gain)<1e-5||peakIndex(pair[1].subarray(0,early))<=start)
       throw Error('Invalid Omnitone stereo response');
     // Equalize the common near-ear response (including decoder delay)
     // before mixing with dry PCM. Limit the inverse at spectral nulls.
     const near=taps[ch*3],far=taps[ch+1];
     const n=2**Math.ceil(Math.log2(stride*2));
     const a=new Float64Array(n),b=new Float64Array(n);
     a.set(pair[0].subarray(0,early));fft(a,b);
     near[0]=1;
     for(const [ear,dst] of [[0,near],[1,far]]){
       const re=new Float64Array(n),im=new Float64Array(n);
       re.set(pair[ear]);
       if(!ear)re.fill(0,0,early);
       fft(re,im);
       for(let i=0;i<n;i++){
         const hz=Math.min(i,n-i)*rate/n;
         const k=1/(a[i]*a[i]+b[i]*b[i]+.07*(rate/44100)**2);
         const r=(re[i]*a[i]+im[i]*b[i])*k,t=(im[i]*a[i]-re[i]*b[i])*k;
         const scale=1/Math.max(1,Math.hypot(r,t)/1.15)/Math.hypot(1,(hz/14200)**3);
         re[i]=r*scale;im[i]=t*scale
       }
       fft(re,im,true);
       const field=re.slice(0,stride);
       for(let i=0;i<stride;i++)field[i]*=Math.max(0,Math.min(1,(i/rate-.00008)/.00012,(.034-i/rate)/.01));
       const shaped=band(field,rate,385,16500);
       for(let i=0;i<stride;i++)dst[i]+=shaped[i]*(i/rate<.0035 ? .78 : 1.28)
     }
   }
   // The direct pair must be perfectly mirrored. Only reflections differ.
   for(let i=0;i<early;i++){
     taps[0][i]=taps[3][i]=(taps[0][i]+taps[3][i])/2;
     taps[1][i]=taps[2][i]=(taps[1][i]+taps[2][i])/2
   }
   const room=directions.map((_,i)=>[0,1].map(ear=>{
     const start=(2+i)*stride;
     return decoded.getChannelData(ear).slice(start,start+Math.ceil(.009*rate))
   }));
   const centreField=diffuse(room,rate,39571,5,28,315);
   const sideField=diffuse(room,rate,61873,8,32,340);
   const pole=Math.exp(-2*pi*160/rate);
   for(let src=0;src<2;src++)for(let ear=0;ear<2;ear++){
     const dst=taps[2*src+ear],sign=src===ear?1:-1;
     // Keep the dry attack aligned. Split the mid and side feeds above
     // the bass, leaving headroom for the diffuse late energy.
     for(let i=0;i<stride;i++)dst[i]*=.72;
     dst[0]+=.095*sign;
     for(let i=0,low=1-pole;i<rate*.014;i++,low*=pole)
       dst[i]+=((src===ear ? .18 : 0)-.095*sign)*low;
     // Opposite ear signs keep the new returns out of the mono sum.
     add(dst,centreField,(ear?-1:1)*.39);
     add(dst,sideField,sign*.20)
   }
   if(taps.some(x=>!Number.isFinite(power(x))||power(x)>4))throw Error('Omnitone gain out of range');
   return result
 }

 async function makeIR(rate){
   const [primary,rear,wall,back]=await responses(rate);
   const result=new AudioBuffer({numberOfChannels:4,length:Math.ceil(.096*rate),sampleRate:rate});
   // True stereo matrix, ordered by input and then output (LL, LR, RL, RR).
   const matrix=[0,1,2,3].map(i=>result.getChannelData(i));
   const cross=front(primary,rate);
   // M = (L+R)/2, S = (L-R)/2. Give the centre its own diffuse
   // reflections too, so mono and voice-heavy mixes still have space.
   const centreField=diffuse([wall,rear,back],rate,72497,4.2,17,245);
   const sideField=diffuse([rear,back,wall],rate,191107,7,23,260);
   const pole=Math.exp(-2*pi*175/rate);
   for(let ch=0;ch<2;ch++){
     const direct=matrix[ch*3],other=matrix[1+ch];
     // The low shelf converges to the same gain on mid and side at DC.
     // This anchors kick and bass while making room for the diffuse field.
     const mid=.775,side=1.0;
     direct[0]=(mid+side)/2;other[0]=(mid-side)/2;
     for(let i=0,low=1-pole;i<rate*.014;i++,low*=pole){
       direct[i]+=(.992-(mid+side)/2)*low;
       other[i]+=(side-mid)/2*low
     }
     add(direct,cross,-1);add(other,cross,1)
   }
   for(let src=0;src<2;src++)for(let ear=0;ear<2;ear++){
     const dst=matrix[2*src+ear];
     // The new side components cancel when folded down to mono. No
     // time-varying pan, pitch shift, or latency on the direct sound.
     add(dst,centreField,(ear?-1:1)*.33);
     add(dst,sideField,(ear===src?1:-1)*.155)
   }
   // Preserve the energy in a fixed band of *physical* frequencies.
   // At 2x sample rate a fixed-bandwidth FIR occupies half as much of
   // the Nyquist interval, so the sum of its squared taps must halve.
   const rateScale=Math.sqrt(44100/rate);
   function reflect(pair,right,ms,gain,l,r){
     const ear=pair.map(x=>band(x,rate,520,9800));
     const norm=gain*rateScale/Math.sqrt(power(ear[0])+power(ear[1]));
     const start=Math.round(ms*rate/1000)-peakIndex(ear[0]);
     for(let input=0;input<2;input++)for(let output=0;output<2;output++){
       add(matrix[input*2+output],ear[output^right],norm*(input?r:l),start)
     }
   }
   // Stagger the nearest wall returns and keep the rear images separate.
   reflect(wall,0,4.8,.098,.84,.18);reflect(wall,1,6.1,.098,.18,.84);
   reflect(rear,0,9.3,.164,.65,-.35);reflect(rear,1,12.7,.164,-.35,.65);
   reflect(back,0,16.3,-.097,.75,-.12);reflect(back,1,17.8,-.097,-.12,.75);
   reflect(wall,0,21.5,.065,-.14,.66);reflect(wall,1,23.1,.065,.66,-.14);

   // A short, repeatable, frequency-damped diffuse tail. No feedback loop.
   let seed=17657;
   for(const channel of matrix){
     const noise=new Float32Array(Math.round(.079*rate));
     for(let i=0;i<noise.length;i++){
       seed=(Math.imul(seed,1664525)+1013904223)>>>0;
       const t=i/rate;
       noise[i]=(seed/2147483648-1)*Math.min(t/.005,1)*Math.exp(-t*62)
     }
     const tail=band(noise,rate,460,5900);
     add(channel,tail,.086*rateScale/Math.sqrt(power(tail)),Math.floor(rate*.017));
     if(!(power(channel)<3))throw Error('Unexpected scene response')
   }
   return result
 }
 function prepare(rate,mode='space'){
   const key=mode+'@'+rate;
   if(!banks.has(key)){
     const task=(mode==='omnitone'?omniIR(rate):makeIR(rate)).catch(e=>{banks.delete(key);throw e});
     banks.set(key,task)
   }
   return banks.get(key)
 }

 // Nonlinear only for peaks at the top of the wet signal. The ordinary
 // stereo route never touches the waveshaper or convolution.
 let curve;
 function softPeak(){
   if(!curve)curve=Float32Array.from({length:16385},(_,i)=>{
     const x=(i/8192-1)*2,t=Math.abs(x);
     return t<=.84?x:Math.sign(x)*(.84+.15*Math.tanh((t-.84)/.15))
   });
   return curve
 }
 function mix(ctx,input,output,ir){
   const stereo=ctx.createGain(),trim=ctx.createGain(),wet=ctx.createGain();
   stereo.channelCount=2;stereo.channelCountMode='explicit';stereo.channelInterpretation='speakers';
   trim.gain.value=.5;
   wet.gain.value=0;
   const convolution=ctx.createConvolver();
   convolution.normalize=false;convolution.buffer=ir;
   const limiter=ctx.createWaveShaper();limiter.curve=softPeak();
   stereo.connect(convolution).connect(trim).connect(limiter).connect(wet).connect(output);
   input.connect(stereo);
   return {level:wet.gain,dispose(){
     input.disconnect(stereo);
     for(const x of [stereo,convolution,trim,limiter,wet])x.disconnect()
   }}
 }
 const sweeps=new WeakMap();
 function ramp(param,target,now,seconds=.06){
   const last=sweeps.get(param);
   const from=last?last.from+(last.to-last.from)*Math.min(1,Math.max(0,(now-last.start)/last.seconds)):param.value;
   param.cancelAndHoldAtTime(now);
   param.setValueAtTime(from,now);
   param.linearRampToValueAtTime(target,now+seconds)
   sweeps.set(param,{start:now,from,to:target,seconds})
 }
 return {prepare,mix,ramp}
})();
