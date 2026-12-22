import { createPixelTools } from './pixel-tools.js';

const fishArt=['...aaa....','..abbaa..a','.abbbbba.a','abbbbebaab','.abbbbba.a','..abbaa..a','...aaa....'];

function draw(ctx,t) {
  const {rect,pixel,sprite,bg}=createPixelTools(ctx);
  bg();
  rect(5,15,54,36,'#06171e');rect(5,15,54,1,'#2b5661');rect(5,50,54,3,'#192d2b');rect(5,53,54,1,'#48635a');rect(5,16,1,35,'#28414a');rect(58,16,1,35,'#28414a');
  for(let i=0;i<5;i++)rect(8+i*10+Math.sin(t*1.2+i)*2,18+i%2,5,1,'#12343e');
  for(let i=0;i<20;i++){let x=7+((i*17)%50),y=51+(i%2);pixel(x,y,['#536359','#304b45','#6a6d59'][i%3]);}
  [12,18,48,53].forEach((x,i)=>{
    let h=[10,6,12,8][i];
    for(let j=0;j<h;j++){
      let bend=Math.round(Math.sin(t*1.6+j*.35+i)*j*.18);
      rect(x+bend,49-j,2,1,i%2?'#397a65':'#24604e');
      if(j%3===2)rect(x+bend+(i%2?2:-2),49-j,2,1,'#4d9775');
    }
  });
  const fishes=[
    {y:29,s:0.65,p:0,a:'#db8546',b:'#f6ba68',e:'#30231e'},
    {y:39,s:0.45,p:2.4,a:'#4f8fb5',b:'#88d6d3',e:'#143342'},
    {y:23,s:0.37,p:4,a:'#ab687a',b:'#e9a0aa',e:'#412b37'}
  ];
  fishes.forEach((f,i)=>{
    let phase=t*f.s+f.p,x=27+Math.sin(phase)*17,y=f.y+Math.round(Math.sin(t*1.3+i)*2);
    let reverse=Math.cos(phase)>0;
    sprite(Math.round(x),y,fishArt,{a:f.a,b:f.b,e:f.e},reverse);
    if(Math.floor(t*4+i)%2===0)pixel(Math.round(x)+(reverse?8:1),y+6,f.a);
  });
  for(let i=0;i<7;i++){
    let progress=(t*.13+i*.167)%1,x=9+((i*13)%46)+Math.round(Math.sin(t+i)*1),y=48-Math.floor(progress*29);
    pixel(x,y,'#447584');
    if(i%3===0){pixel(x+1,y-1,'#8bb5bc');pixel(x+1,y+1,'#31555e');pixel(x+2,y,'#447584');}
  }
}

export default {draw};
