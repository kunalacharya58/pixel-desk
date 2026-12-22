const SIZE=64;
const scenes=new Map();
const canvas=new OffscreenCanvas(SIZE,SIZE);
const ctx=canvas.getContext('2d',{alpha:false});
const pixelToolsUrl=new URL('./pixel-tools.js',self.location.href).href;
ctx.imageSmoothingEnabled=false;

function messageError(error) {
  return error instanceof Error?error.message:String(error);
}

self.addEventListener('message',async event=>{
  const data=event.data||{};
  if(data.type==='remove'){
    scenes.delete(data.id);
    return;
  }
  if(data.type==='load'){
    try{
      if(typeof data.id!=='string'||typeof data.source!=='string')throw new Error('Invalid animation preview request.');
      const source=data.source.replace(/(["'])\/animations\/pixel-tools\.js\1/g,JSON.stringify(pixelToolsUrl));
      const moduleUrl=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
      let loaded;
      try{loaded=await import(moduleUrl)}finally{URL.revokeObjectURL(moduleUrl)}
      if(!loaded.default||typeof loaded.default.draw!=='function')throw new Error('Module must default-export an object with draw(ctx, elapsedSeconds).');
      ctx.clearRect(0,0,SIZE,SIZE);
      loaded.default.draw(ctx,0);
      scenes.set(data.id,loaded.default);
      self.postMessage({type:'ready',id:data.id});
    }catch(error){
      self.postMessage({type:'error',id:data.id,message:messageError(error)});
    }
    return;
  }
  if(data.type==='draw'){
    const scene=scenes.get(data.id);
    if(!scene)return;
    try{
      ctx.clearRect(0,0,SIZE,SIZE);
      scene.draw(ctx,data.elapsedSeconds);
      const pixels=ctx.getImageData(0,0,SIZE,SIZE).data;
      self.postMessage({type:'frame',id:data.id,requestId:data.requestId,pixels:pixels.buffer},[pixels.buffer]);
    }catch(error){
      self.postMessage({type:'error',id:data.id,requestId:data.requestId,message:messageError(error)});
    }
  }
});
