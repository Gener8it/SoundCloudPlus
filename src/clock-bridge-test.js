// Run from the source directory with node clock-bridge-test.js.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context=vm.createContext({
  window:new EventTarget(),Event,notify(){},clearTimeout,Symbol,
  document:{querySelector:()=>null},location:{origin:'https://soundcloud.com'},
  navigator:{mediaSession:{playbackState:'playing'}}
});
const api=vm.runInContext(fs.readFileSync(__dirname+'/remix-engine.js','utf8')+'\nremix',context);
context.window[Symbol.for('sounddesk.spatial')]={remix:api.api};
const read=new vm.Script(fs.readFileSync(__dirname+'/player.js','utf8'));
const media=Object.assign(new EventTarget(),{playbackRate:1,preservesPitch:true,currentTime:60.25,duration:180.75});
const pass={connect:()=>pass};
const route=api.bind(media,{createGain:()=>pass},pass,pass);
let changes=0;
context.window.addEventListener('desk-playback-clock',()=>changes++);
route.begin();
function check(rate,position){
 const t=read.runInContext(context);
 assert.equal(t.rate,rate);
 assert.equal(t.playSeconds,position/rate);
 assert.equal(t.totalSeconds,media.duration/rate);
 const toSeconds=s=>s.split(':').reduce((n,k)=>60*n+Number(k),0);
 assert.equal(toSeconds(t.displayElapsed),Math.floor(t.playSeconds));
 assert.equal(toSeconds(t.displayDuration),Math.floor(t.totalSeconds));
 assert.ok(Math.abs(t.playSeconds/t.totalSeconds-position/media.duration)<1e-8);
 assert.ok(t.sampledAt<=Date.now()&&Date.now()-t.sampledAt<100);
}
for(const speed of [80,120,50,200,103,100]){
 api.api.configure({on:true,speed});
 media.dispatchEvent(new Event('ratechange'));
 check(speed/100,60.25)
}
media.currentTime=122.5;
media.dispatchEvent(new Event('seeked'));
check(1,122.5);
assert.equal(changes,8);
api.api.configure({on:true,speed:80});
api.api.configure({on:false});
check(1,122.5);
route.end();
assert.equal(read.runInContext(context).precise,false);
assert.equal(changes,9);
const labels={'.playbackTimeline__timePassed':'0:27','.playbackTimeline__duration':'1:53'};
context.document.querySelector=s=>labels[s]?{innerText:labels[s]}:null;
context.navigator.mediaSession.playbackState='paused';
api.api.configure({on:true,speed:120});
let t=read.runInContext(context);
assert.deepEqual([t.displayElapsed,t.displayDuration,t.elapsed,t.duration],['00:22','01:34','0:27','1:53']);
context.navigator.mediaSession.playbackState='playing';
media.currentTime=27;media.duration=113;
route.begin();
check(1.2,27);
media.duration=10;media.currentTime=4;
t=read.runInContext(context);
assert.deepEqual([t.precise,t.displayElapsed,t.displayDuration],[false,'00:22','01:34']);
api.api.configure({on:false});
t=read.runInContext(context);
assert.deepEqual([t.displayElapsed,t.displayDuration],['00:27','01:53']);
route.end();
console.log('PASS · FX clock, seek, progress, pause, segment fallback and bypass');
