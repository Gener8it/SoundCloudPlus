function trackOffer(sound){
 return {
   offerTitle:String(sound?.purchase_title||'').slice(0,100),
   offerUrl:String(sound?.purchase_url||'').slice(0,2048)
 }
}
function trackTags(sound){
 const t=sound||{},p=t.publisher_metadata||{};
 const str=v=>typeof v==='string'?v.slice(0,4096):'';
 const n=v=>Number.isFinite(+v)&&+v>0&&+v<=65535?Math.round(+v):0;
 return {
   title:str(t.title),artist:str(p.artist||t.user?.username),
   album:str(p.album_title),albumArtist:str(p.album_artist),genre:str(t.genre),
   date:str(t.release_date||p.release_date||t.display_date||t.publish_date),
   composer:str(p.writer_composer||p.composer),publisher:str(t.label_name||p.publisher),
   rights:str(p.c_line||p.p_line),isrc:str(t.isrc||p.isrc),key:str(t.key_signature),
   track:n(p.track_number),disc:n(p.disc_number),bpm:n(t.bpm),comment:str(t.description),
   artwork:str(t.artwork_url)
 };
}
