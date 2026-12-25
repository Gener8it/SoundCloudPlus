((cmd,value)=>{
 if(location.origin!=='https://soundcloud.com')return false;
 const q=s=>document.querySelector(s);
 const click=b=>{if(!b||b.classList.contains('disabled'))return false;b.click();return true};
 const node=q('.playControls');
 if(cmd==='account')return click(q('.userNav__username,.header__login,.header__loginButton,.loginButton'));
 if(cmd==='select'){
   const a=[...document.querySelectorAll('.playableTile__artworkLink')].find(x=>x.pathname===value);
   return click(a?.closest('.playableTile')?.querySelector('.playButton'))
 }
 if(cmd==='start'){
   if(location.pathname!==value)return false;
   let b=q('.soundTitle__playButton .playButton,.soundTitle__playButton a.sc-button-play,.soundTitle__playButton button.sc-button-play,.soundTitle .playButton');
   return b?.classList.contains('playing')||click(b)
 }
 if(cmd==='page'){
   const a=[...document.querySelectorAll('a[href]')].find(x=>x.origin===location.origin && x.pathname===value && !x.search&&!x.target);
   return click(a)
 }
 if(!node)return false;
 if(cmd==='queue'||cmd==='mute'){
   return click(node.querySelector(cmd==='queue'?'.queueButton,.playbackSoundBadge__queueButton button':'.volume__button'))
 }
 if(cmd==='volume'){
   const el=q('.volume__sliderWrapper');if(!el)return false;
   const base=el.querySelector('.volume__sliderBackground');
   const target=Math.max(0,Math.min(100,Math.round(Number(value))));
   if(base?.getBoundingClientRect().height){
     // Use the player's own audio control so mute, persistence and playback stay in sync.
     let offset=4;
     for(let pass=0;pass<2;pass++){
       const b=base.getBoundingClientRect(), y=Math.round(b.bottom+offset-b.height*target/100);
       for(const type of ['mousedown','mousemove','mouseup']){
         base.dispatchEvent(new MouseEvent(type,{view:window,bubbles:true,cancelable:true,clientX:b.left+b.width/2,clientY:y,buttons:type==='mouseup'?0:1,button:0}));
       }
       const actual=Math.round(100*Number(el.getAttribute('aria-valuenow')));
       if(target===actual)return true;
       offset+=(actual-target)*b.height/100;
     }
     return true
   }
   const current=()=>Math.round(10*Number(el.getAttribute('aria-valuenow')));
   const goal=Math.min(10,Math.max(0,Math.round(Number(value)/10)));
   for(let i=0;i<10&&current()!==goal;i++){
     const up=goal>current(),key=up?'ArrowUp':'ArrowDown',keyCode=up?38:40;
     document.body.dispatchEvent(new KeyboardEvent('keydown',{key,code:key,keyCode,which:keyCode,shiftKey:true,bubbles:true}));
   }
   return current()===goal
 }
 if(cmd==='seek'){
   const el=q('.playbackTimeline__progressWrapper');if(!el)return false;
   const box=el.getBoundingClientRect();const k=Math.max(0,Math.min(1,+value/1000));
   const x=box.left+box.width*k,y=box.top+box.height*.5;
   for(const name of ['mousedown','mousemove','mouseup','click'])el.dispatchEvent(new MouseEvent(name,{view:window,bubbles:true,cancelable:true,clientX:x,clientY:y,buttons:name==='mousedown'||name==='mousemove'?1:0,button:0}));
   return true
 }
 return false
})
