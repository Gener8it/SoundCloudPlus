// Run with node lyrics-clock-test.js. All cues and media data are synthetic.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const script=name=>fs.readFileSync(__dirname+'/'+name+'.js','utf8');
const element=()=>({
  children:[],
  dataset:{},classList:{add(){},remove(){},toggle(){}},style:{setProperty(){}},
  setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},
  append(...nodes){this.children.push(...nodes);this.firstElementChild=this.children[0]},
  addEventListener(){},replaceChildren(){this.children=[]},scrollTo(){}
});
const elements=new Map(),$=s=>{
  if(!elements.has(s))elements.set(s,element());
  return elements.get(s)
};
const clock={playing:true,on:true,rate:1,speed:100,position:60.5,length:180.75};
const window=new EventTarget();
window[Symbol.for('sounddesk.spatial')]={remix:{read:()=>clock}};
let seek,followTick,deliver;
window.chrome={webview:{addEventListener:(name,fn)=>{deliver=fn}}};
const test=vm.createContext({
  window,$,q:()=>null,all:()=>[],mode:'words',panel:element(),icon:()=>'',image:()=>'',esc:s=>s,
  sec:s=>s.split(':').reduce((n,k)=>60*n+Number(k),0),
  control:(cmd,k)=>{assert.equal(cmd,'seek');seek=k;return true},
  setInterval:fn=>{followTick=fn},clearInterval(){},clearTimeout(){},setTimeout(){},
  matchMedia:()=>({matches:true}),location:{origin:'https://soundcloud.com'},
  navigator:{mediaSession:{playbackState:'playing'}},
  document:{createElement:element,querySelector:s=>({
    '.playbackSoundBadge__titleLink':{title:'Test'},
    '.playbackTimeline__timePassed':{innerText:'1:00'},
    '.playbackTimeline__duration':{innerText:'3:01'}
  })[s]}
});
const player=new vm.Script(script('player'));
test.readTrack=()=>player.runInContext(test);
test.now=test.readTrack();
const words=vm.runInContext(script('lyrics')+'\nwords',test);
const getNodes=()=>$('#lyricScroll').firstElementChild.children;
let serial=0;
function load(title,synced,lines){
  test.now={...test.readTrack(),title};
  test.readTrack=()=>({...player.runInContext(test),title});
  words.update(test.now);
  deliver({data:{type:'song-words',id:'lyrics:'+(++serial),key:['',title,'','3:01'].join('\n'),
    result:{synced,source:'test',lines}}});
}
const cues=[{at:0,text:'A'},{at:20,text:''},{at:60.5,text:'B'},{at:120,text:'C'}];
load('Test',true,cues);
const node=getNodes()[2];
for(const rate of [1,.5,.8,1.2,1.25,2,1]){
  clock.rate=rate;
  test.now=test.readTrack();
  words.update(test.now);
  words.retime(test.now);
  followTick();
  assert.equal(getNodes()[2],node);
  assert.equal(node.firstElementChild.textContent,test.now.displayElapsed);
  assert.ok(node.title.endsWith(test.now.displayElapsed));
  assert.equal(node['aria-label'],test.now.displayElapsed+' · B');
  assert.equal(node['aria-current'],'true');
  words.jumpTo(2);
  assert.ok(Math.abs(seek-60500/clock.length)<1e-8);
}
clock.position=60.49;followTick();
assert.equal(node['aria-current'],undefined);
assert.equal(getNodes()[1]['aria-current'],'true');
clock.playing=false;clock.speed=80;test.navigator.mediaSession.playbackState='paused';
words.retime(test.readTrack());
assert.equal(node.firstElementChild.textContent,'01:15');
assert.equal(cues[2].at,60.5);
load('Long',true,[{at:3000,text:'D'}]);
assert.equal(getNodes()[0].firstElementChild.textContent,'1:02:30');
load('Plain',false,[{text:'E'}]);
words.retime(test.readTrack());
assert.equal(getNodes()[0].textContent,'E');
console.log('PASS · synced timestamps, fractional highlighting, seeking, pause, hour format and plain text');
