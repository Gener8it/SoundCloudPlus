// Registered before Navigate. Don't touch sign-in, embeds or external documents.
(()=>{
 if(window!==window.top||location.origin!=='https://soundcloud.com')return;
 const mount=()=>{
   if(!document.head)return false;
   const style=document.createElement('style');
   style.id='desk-first-paint';
   style.textContent='html:not(.desk-loaded){background:#101012!important}html:not(.desk-loaded) body{opacity:0!important;pointer-events:none!important}';
   document.head.append(style);
   // Only the completed desktop shell releases this guard. On failure the
   // native retry screen stays available, including on slow connections.
   return true
 };
 if(!mount()){
   const observer=new MutationObserver(()=>{if(mount())observer.disconnect()});
   observer.observe(document,{subtree:true,childList:true})
 }
})();
