import { createPixelTools } from '/animations/pixel-tools.js';

function draw(ctx,t) {
  const {bg,rect,pixel}=createPixelTools(ctx);
  bg();

  // Draw on the 64 × 64 canvas with integer coordinates.
  const x=28+Math.round(Math.sin(t)*8);
  rect(x,28,8,8,'#ffc483');
  pixel(x+2,31,'#000000');
  pixel(x+5,31,'#000000');
}

export default {
  draw
};
