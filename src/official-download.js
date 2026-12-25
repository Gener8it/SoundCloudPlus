// Called only inside the temporary SoundCloud view created for one user request.
// Only the service's own Download file command can start a transfer here.
(()=>{
 if(location.origin!=='https://soundcloud.com'||!document.body)return null;
 const slug=location.pathname.replace(/\/$/,'');
 // Some versions clear the initial data after rendering the track header.
 if(!window.__deskSound){
   const track=data=>Array.isArray(data)&&data.find(x=>x.hydratable==='sound'&&x.data?.kind==='track')?.data;
   window.__deskSound=track(window.__sc_hydration);
   if(!window.__deskSound)for(const node of document.scripts){
     const match=!node.src&&node.textContent.match(/window\.__sc_hydration\s*=\s*(\[[\s\S]*\])\s*;?\s*$/);
     if(match)try{window.__deskSound=track(JSON.parse(match[1]));break}catch{}
   }
 }
 const sound=window.__deskSound;
 if(sound?.permalink_url&&new URL(sound.permalink_url).pathname!==slug)return null;
 /*TRACK_TAGS*/
 const unavailable=state=>({
   state,...trackTags(sound),...trackOffer(sound),
   originalSeconds:Number(sound?.full_duration||sound?.duration||0)/1000
 });
 if(/*AUTHOR_ONLY*/false)return sound?unavailable('signed-out'):null;
 if(sound?.downloadable===false)return unavailable('disabled');
 if(sound?.has_downloads_left===false)return unavailable('unavailable');
 // A missing menu in a new layout must not hide an explicit artist offer.
 if(sound&&!window.__deskRequested){
   window.__deskHeaderStart??=Date.now();
   if(Date.now()-window.__deskHeaderStart>7000)return unavailable('unavailable');
 }
 const doc=document.querySelector('iframe.webiIframe:not(.sc-hidden)')?.contentDocument||document;
 const visible=el=>el&&!el.disabled&&!el.matches('[aria-disabled=true],.sc-button-disabled')&&el.getClientRects().length;
 const header=[...doc.querySelectorAll('section[aria-label="Track header"]:has(h1),main section:has(h1):has([role=slider])')].find(visible);
 const classic=doc.querySelector('.listenEngagement')||doc.querySelector('.listenContent__visual,.l-listen-hero');
 if(!header&&!classic)return null;
 const label=b=>(b.getAttribute('aria-label')||b.title||b.textContent).trim();
 const command=b=>visible(b)&&(b.matches('.sc-button-download,.moreActions__download')||
   /^(Download( file| track)?|Скачать( файл| трек)?|Descargar( archivo| pista)?|Baixar( arquivo| faixa)?|Herunterladen|Datei herunterladen|Télécharger( le fichier)?|下载(文件)?|ダウンロード|ファイルをダウンロード)$/i.test(label(b)));
 const buttons=root=>root?[...root.querySelectorAll('button,a,[role=menuitem]')]:[];
 let item=buttons(header||classic).find(command);
 if(!item&&!window.__deskMore){
   const more=buttons(header||classic).find(b=>visible(b)&&(b.matches('.sc-button-more')||
     b.matches('[aria-haspopup=true],[aria-haspopup=menu],[aria-label="More actions"]')&&/more|ещё|еще|más|mais|weitere|mehr|plus|更多|その他/i.test(label(b))));
   if(!more)return null;
   window.__deskMore=Date.now();more.click();return null
 }
 if(!item){
   const menu=[...doc.querySelectorAll('[role=menu],.dropdownMenu .moreActions')].find(visible);
   item=buttons(menu).find(command);
   if(!item)return menu&&Date.now()-window.__deskMore>1600?unavailable('unavailable'):null
 }
 if(window.__deskRequested)return null;
 const info={state:'requested',...trackTags(sound)};
 window.__deskRequested=true;item.click();
 return info
})()
