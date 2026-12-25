// Both players share the same title viewport. Measure the untransformed
// text, so volume changes and resizes within the overflow range keep phase.
const setPlayerTitle=(()=>{
  const box=$('#track'),label=document.createElement('span');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  box.append(label);
  let loop=null,distance=0;
  function stop(){
    loop?.cancel();loop=null;distance=0;
    box.classList.remove('moving');
    delete label.dataset.repeat
  }
  function fit(){
    const available=box.clientWidth-box.clientLeft-parseFloat(getComputedStyle(box).paddingLeft);
    const width=label.offsetWidth;
    if(reduced.matches||available<=0||width<=available){
      if(loop)stop();
      return
    }
    const step=width+36;
    if(loop&&distance===step)return;
    stop();distance=step;
    label.dataset.repeat=label.textContent;
    box.classList.add('moving');
    const duration=1600+step*1000/34;
    loop=label.animate([
      {transform:'translateX(0)'},
      {transform:'translateX(0)',offset:1600/duration},
      {transform:'translateX(calc(-100% - 36px))'}
    ],{duration,iterations:Infinity,easing:'linear'})
  }
  const sizes=new ResizeObserver(fit);
  sizes.observe(box);sizes.observe(label);
  reduced.addEventListener('change',fit);
  return title=>{
    if(label.textContent===title)return;
    stop();
    $('#playing').title=label.textContent=title;
    requestAnimationFrame(fit)
  }
})();
