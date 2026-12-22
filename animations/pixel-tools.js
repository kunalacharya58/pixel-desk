export function createPixelTools(ctx) {
  function rect(x,y,w,h,color) {
    ctx.fillStyle=color;
    ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function pixel(x,y,color) {
    rect(x,y,1,1,color);
  }
  function sprite(x,y,pattern,palette,flip=false) {
    pattern.forEach((row,j)=>[...row].forEach((p,i)=>{
      if(palette[p])pixel(x+(flip?row.length-1-i:i),y+j,palette[p]);
    }));
  }
  function circle(x,y,r,color) {
    for(let dy=-r;dy<=r;dy++){
      let dx=Math.floor(Math.sqrt(r*r-dy*dy));
      rect(x-dx,y+dy,dx*2+1,1,color);
    }
  }
  function bg(color='#000000') {
    rect(0,0,64,64,color);
  }
  function star(x,y,bright) {
    pixel(x,y,bright?'#e7cc9e':'#786653');
    if(bright){
      pixel(x-1,y,'#66513b');
      pixel(x+1,y,'#66513b');
      pixel(x,y-1,'#66513b');
      pixel(x,y+1,'#66513b');
    }
  }
  return {rect,pixel,sprite,circle,bg,star};
}
