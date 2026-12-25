(() => {
  if (location.origin !== "https://soundcloud.com") return null;
  const q = s => document.querySelector(s);
  const label = e => (e?.title || e?.innerText || '').trim().slice(0,240);
  const time = s => (q(s+' [aria-hidden=true]')?.innerText || q(s)?.innerText || '').match(/(?:\d+:)?\d+:\d\d/)?.[0] || "0:00";
  const meta = navigator.mediaSession?.metadata;
  const badge = '.playbackSoundBadge';
  let title = label(q(badge+'__titleLink')) || meta?.title || '';
  const artist = label(q(badge+'__lightLink')) || meta?.artist || '';
  const play = q('.playControls__play');
  const badgeCover = q(badge+'__avatar .sc-artwork[style*="background-image"], .playbackSoundBadge .image__full')?.style.backgroundImage.match(/url\(["']?(https:[^"')]+)["']?\)/)?.[1] || q(badge+'__avatar img')?.currentSrc || '';
  const mediaCovers = meta?.title?.trim()===title ? Array.from(meta.artwork||[],a=>a.src) : [];
  const cover = [badgeCover,...mediaCovers].find(url=>/^https:\/\/i\d+\.sndcdn\.com\/artworks-/i.test(url)) || badgeCover || mediaCovers[0] || '';
  const volume=Math.round(100*Number(q('.volume__sliderWrapper')?.getAttribute('aria-valuenow')??1));
  const path=q('.playbackSoundBadge__titleLink')?.pathname||'';
  const logged=!!q('.header__userNavUsernameButton,.header__userNavAvatar,.userNav__avatar');
  const clock=window[Symbol.for('sounddesk.spatial')]?.remix?.read();
  const sampledAt=Date.now();
  const playing=!!play?.classList.contains('playing') || navigator.mediaSession?.playbackState==='playing';
  // Keep the source timeline for lyrics and seeking. Every playback timer,
  // including Discord, uses the same pair of rate-adjusted seconds below.
  const elapsed=time('.playbackTimeline__timePassed'),duration=time('.playbackTimeline__duration');
  const seconds=s=>s.split(':').reduce((n,k)=>60*n+Number(k),0);
  const length=seconds(duration);
  // A segmented stream may report only the duration of a preview or fragment.
  const full=clock?.length>0&&clock.length<864000&&(!length||Math.abs(clock.length-length)<2);
  const precise=clock?.position>=0&&clock.position<864000&&(full||clock.length<=0)&&
    (!length||clock.position<=length+1);
  const total=full?clock.length:length;
  const position=precise?clock.position:seconds(elapsed);
  // Pausing releases the audio nodes and restores the element to 1x. Keep
  // displaying the selected speed until the element starts again.
  const speed=clock?.on&&!clock.playing&&!playing?clock.speed/100:clock?.rate;
  const rate=speed>=.5&&speed<=2?speed:1;
  const playSeconds=(total>0?Math.min(position,total):position)/rate,totalSeconds=total/rate;
  const format=value=>{
    const n=Math.floor(value),pad=x=>String(x).padStart(2,'0');
    return (n>=3600?Math.floor(n/3600)+':':'')+pad(Math.floor(n/60)%60)+':'+pad(n%60)
  };
  return {title,artist,cover,path,volume,logged,playing,elapsed,duration,rate,sampledAt,
    precise,playSeconds,totalSeconds,displayElapsed:format(playSeconds),displayDuration:format(totalSeconds)};
})()


