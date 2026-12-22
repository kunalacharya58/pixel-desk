import { createPixelTools } from './pixel-tools.js';

function draw(ctx,t) {
  const {rect,pixel,sprite,circle,bg,star}=createPixelTools(ctx);
  bg();
  circle(46,12,6,'#e5ba82');circle(48,10,5,'#000000');
  [[10,9],[19,15],[31,8],[55,24],[8,27],[38,19]].forEach(([x,y],i)=>star(x,y,Math.sin(t*1.6+i*2)>0.45));
  rect(15,51,34,2,'#191411');rect(19,53,26,1,'#100e0d');
  rect(10,45,44,3,'#254342');rect(8,48,48,3,'#254342');rect(10,51,44,2,'#172c2c');rect(13,46,37,2,'#3c6965');
  rect(11,49,2,1,'#a6c3ab');rect(51,49,2,1,'#a6c3ab');
  let breathe=Math.sin(t*2)>0?1:0;
  rect(41,41,8,5,'#a95d33');rect(46,37-breathe,5,7+breathe,'#a95d33');rect(44,35-breathe,5,4,'#e2a15c');rect(44,36-breathe,2,3,'#78422a');rect(37,44,11,4,'#c47740');
  rect(24,33-breathe,13,2+breathe,'#9a512e');rect(20,35-breathe,22,3+breathe,'#d78a48');rect(18,38,26,7,'#d78a48');rect(21,45,20,3,'#b86937');rect(23,36-breathe,14,3,'#eba75f');rect(36,38,6,4,'#eaa25a');
  rect(29,34-breathe,2,4,'#aa5f35');rect(34,36-breathe,2,3,'#aa5f35');rect(38,40,3,2,'#aa5f35');
  rect(25,43,13,4,'#edc895');rect(28,46,8,2,'#d9ac76');rect(36,45,5,2,'#f3d8a5');
  sprite(13,28,[
    'oo.........oo','oao.......oao','oaaao...oaaao','oaaaoooooaaao',
    '.oaaaahaaaao.','.oaaaaaaaaao.','oaaadaaaadaao','oaeeaaaeeaaao',
    'oaaaaaaaanaco','oaaccncccaaao','.oaccccccaao.','..ooooooooo..'
  ],{o:'#8d4b2e',a:'#e6a05c',h:'#f4bd73',d:'#b96e3e',e:'#422b25',n:'#704338',c:'#f6d39f'});
  rect(14,29,2,2,'#ec9c8a');rect(24,29,2,2,'#ec9c8a');
  rect(14,41,8,4,'#e9aa69');rect(16,44,8,3,'#f5d39c');rect(19,45,1,1,'#ba875f');rect(22,45,1,1,'#ba875f');
  for(let i=0;i<3;i++){
    let phase=(t*.55+i*.33)%1,x=28+Math.floor(phase*9),y=27-Math.floor(phase*10);
    let col=phase<.7?'#a5b6bb':'#435258';
    sprite(x,y,['zzz','..z','.z.','zzz'],{z:col});
  }
}

export default {draw};
