import { createPixelTools } from './pixel-tools.js';

function draw(ctx,t) {
  const {rect,pixel,circle,bg,star}=createPixelTools(ctx);
  bg();
  [[8,8],[17,16],[26,7],[43,9],[53,17],[58,7]].forEach(([x,y],i)=>star(x,y,Math.sin(t*1.4+i)>0.5));
  [[10,26,13],[17,31,10],[52,25,15],[44,34,10]].forEach(([x,y,h],i)=>{
    for(let j=0;j<h;j++){let w=Math.floor(j*.37);rect(x-w,y+j,w*2+1,1,i%2?'#0b1916':'#10231b');}
    rect(x,y+h,1,5,'#182620');
  });
  circle(32,40,15,'#100b07');circle(32,42,11,'#21120b');circle(32,44,8,'#361d10');
  rect(11,54,42,1,'#151a15');rect(16,55,32,1,'#0e120f');
  [[22,50],[27,53],[33,53],[39,51],[43,48],[18,48]].forEach(([x,y],i)=>{
    rect(x,y,5,3,'#343632');rect(x+1,y,3,1,i<4?'#65615a':'#4a4943');
  });
  for(let i=0;i<15;i++){pixel(23+i,50-Math.floor(i/5),'#8f4c2e');pixel(25+i,47+Math.floor(i/5),'#78412a');pixel(23+i,51-Math.floor(i/5),'#4a2b1d');}
  rect(22,49,3,3,'#b78050');rect(37,48,3,3,'#ab754a');
  let flick=Math.sin(t*6),sway=Math.round(Math.sin(t*5)*2);
  const flame=(x,y,rows,color)=>rows.forEach((w,i)=>{if(w>0)rect(x-Math.floor(w/2)+(i<5?sway:0),y+i,w,1,color);});
  flame(32,29+(flick>.3?1:0),[1,2,3,3,5,5,7,7,9,10,12,13,14,14,12,10,8,5],'#b94724');
  flame(31,34,[1,2,3,4,5,6,7,8,10,11,11,10,8,6],'#f68c37');
  flame(32,39,[1,2,3,4,5,6,7,7,5,3],'#ffc75a');
  flame(31,43,[1,2,4,4,3],'#ffe0a0');
  for(let i=0;i<10;i++){
    let p=(t*.43+i*.113)%1,x=32+Math.round(Math.sin(p*7+i*2)*p*10),y=43-Math.floor(p*24);
    pixel(x,y,p<.45?'#ffb84a':p<.8?'#a95a2e':'#503022');
  }
}

export default {draw};
