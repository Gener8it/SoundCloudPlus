function paint(){
 const canvas=feature.querySelector('.hero canvas');if(!canvas)return;
 const ctx=canvas.getContext('2d'), w=canvas.clientWidth,h=canvas.clientHeight,sc=Math.min(2,devicePixelRatio*1.35);
 if(!w||!h)return;
 canvas.width=w*sc;canvas.height=h*sc;ctx.scale(sc,sc);
 let seed=341,rand=()=>((seed=(seed*16807)%2147483647)/2147483647);
 const pi=Math.PI,tau=2*pi;
 let [a,b,c]=[['#ffae65','#ff783e','#f34510'],['#edc0ff','#c698ff','#884fec'],['#bcf3ce','#77dbcc','#289fa4']][slide%3];
 let bg=ctx.createLinearGradient(0,0,w,h*.9);bg.addColorStop(0,a);bg.addColorStop(.51,b);bg.addColorStop(1,c);ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 ctx.save();
 for(let i=0;i<52;i++){
   let k=i/51;ctx.beginPath();
   ctx.moveTo(w*(.26+.003*i),1.25*h);
   ctx.bezierCurveTo(w*(.55+.10*k),h*(1.1-1.6*k),w*(.44+.18*k),h*(-.17+1.4*k),w*(.8+.06*k),-.2*h);
   ctx.moveTo(w*.8,h*(.45+k*.8));ctx.quadraticCurveTo(w*.93,h*(.65-.36*k),w*1.04,h*(.14-.62*k));
   ctx.lineWidth=.8;ctx.strokeStyle='rgba(90,26,0,.32)';ctx.stroke()
 }
 ctx.restore();
 let grad=ctx.createLinearGradient(w*.22,0,w*.575,0);grad.addColorStop(0,a);grad.addColorStop(1,a+'00');ctx.globalAlpha=.55;ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;
 ctx.save();const r=Math.min(w*.177,h*.78);ctx.translate(w*.776,h*.48);ctx.rotate(-.32);
 function circle(rad,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.arc(0,0,rad,0,tau);ctx.fill()}
 ctx.shadowOffsetX=4;ctx.shadowOffsetY=18;ctx.shadowBlur=36;ctx.shadowColor='#3c0e0099';circle(r,'#141214');
 ctx.shadowColor='transparent';circle(r-.8,'#77716f');circle(r-2,'#09080a');
 let gloss=ctx.createConicGradient(-.36,0,0);
 ['#101014','#212023','#676565','#2f2c2e','#0f0f10','#08080a','#181819','#111114','#100f10','#161517','#4e4b4c','#302e31','#151517','#080809','#101010','#131316','#101014'].forEach((col,i)=>gloss.addColorStop(i/16,col));
 circle(r-3,gloss);
 for(let rr=r-5;rr>r*.395;rr-=.86+rand()*.65){
  ctx.strokeStyle='rgba(0,0,0,'+(.25+rand()*.6)+')';ctx.lineWidth=.4+rand()*.5;
  ctx.beginPath();ctx.arc(0,0,rr,0,tau);ctx.stroke()
 }
 for(let rr of [.949,.943,.82,.814,.689,.674,.556,.543,.427,.421,.396,.365]){
  ctx.beginPath();ctx.arc(0,0,rr*r,0,tau);ctx.lineWidth=1.2;ctx.strokeStyle='#060506bb';ctx.stroke();ctx.beginPath();ctx.arc(0,0,rr*r-.9,0,tau);ctx.lineWidth=.5;ctx.strokeStyle='#ffffff35';ctx.stroke();
 }
 circle(.335*r,'#101012');circle(.33*r,c);circle(.322*r,b);
 ctx.strokeStyle='#161014aa';ctx.lineWidth=.65;ctx.beginPath();ctx.arc(0,0,.3*r,0,tau);ctx.stroke();
 ctx.fillStyle='#241716';ctx.font='700 '+r*.046+'px Segoe UI';ctx.textAlign='center';ctx.textBaseline='middle';
 const label='S O U N D C L O U D   •   S E L E C T S   •   3 3   R P M   •   S T E R E O   •   ';
 for(let i=0;i<label.length;i++){ctx.save();ctx.rotate(i*tau/label.length);ctx.fillText(label[i],0,-r*.26);ctx.restore()}
 ctx.save();ctx.translate(-.115*r,-.177*r);ctx.scale(r*.004,r*.004);ctx.fillStyle='#171113';
 ctx.fill(new Path2D('M25 29V3Q29 .2 35 .6A14 14 0 0 1 48 12C59 11 60 29 48 29Z'));
 ctx.lineWidth=3.3;ctx.strokeStyle='#171113';ctx.lineCap='round';ctx.stroke(new Path2D('M2 19v5m4.7-9v12m4.7-16v16m4.7-20v20m4.7-18v18'));ctx.restore();
 ctx.font='900 '+r*.092+'px Segoe UI';ctx.fillText('SC — 0'+(slide+1),0,.13*r);circle(.033*r,'#fdf1d9');circle(.026*r,'#161415');ctx.restore();
 let pixels=ctx.getImageData(0,0,canvas.width,canvas.height),p=pixels.data;
 for(let i=0;i<p.length;i+=4){let n=(rand()-.5)*14;p[i]+=n;p[i+1]+=n;p[i+2]+=n}ctx.putImageData(pixels,0,0)
}

