import { PIXEL_SCENES as BUILT_IN_SCENES } from './animations.js';

(() => {
'use strict';
const $=id=>document.getElementById(id);
const canvas=$('screen'),ctx=canvas.getContext('2d',{alpha:false});
ctx.imageSmoothingEnabled=false;
const MAX_ROTATION_SECONDS=15*60;
const defaults={sceneId:'cat',rotate:false,shuffle:false,rotationSeconds:45,awake:true,brightness:100};

async function loadCustomScenes() {
  if(location.protocol==='file:')return {scenes:[],failed:false};
  const endpoint=new URL('./.netlify/functions/animations',location.href);
  const response=await fetch(endpoint,{cache:'no-store'});
  if(response.status===404&&['localhost','127.0.0.1'].includes(location.hostname))return {scenes:[],failed:false};
  if(!response.ok)throw new Error(`Animation catalog request failed (${response.status}).`);
  const catalog=await response.json();
  if(!Array.isArray(catalog))throw new Error('Animation catalog has an invalid format.');
  const scenes=[];
  const ids=new Set(BUILT_IN_SCENES.map(scene=>scene.id));
  let failed=false;
  for(const entry of catalog){
    if(!entry||typeof entry.id!=='string'||! /^[a-z0-9][a-z0-9-]{0,39}$/.test(entry.id)||typeof entry.name!=='string'||typeof entry.version!=='string'||ids.has(entry.id)){
      failed=true;
      console.error('Skipping invalid or duplicate animation catalog entry.',entry);
      continue;
    }
    try{
      const moduleUrl=new URL(endpoint);
      moduleUrl.searchParams.set('id',entry.id);
      moduleUrl.searchParams.set('v',entry.version);
      const animationModule=await import(moduleUrl.href);
      const animation=animationModule.default;
      if(!animation||typeof animation.draw!=='function')throw new Error('Module must default-export an object with draw(ctx, elapsedSeconds).');
      const scene={id:entry.id,name:entry.name,draw:animation.draw};
      const testCanvas=document.createElement('canvas');
      testCanvas.width=testCanvas.height=64;
      const testContext=testCanvas.getContext('2d',{alpha:false});
      scene.draw(testContext,0);
      scene.draw(testContext,1.5);
      scenes.push(scene);
      ids.add(scene.id);
    }catch(error){
      failed=true;
      console.error(`Could not load animation "${entry.id}".`,error);
    }
  }
  return {scenes,failed};
}

function start() {
  const scenes=[...BUILT_IN_SCENES];
  let saved={};
  try{saved=JSON.parse(localStorage.getItem('pixel-desk-v1')||'{}')||{}}catch{}
  const prefs={...defaults,...saved};
  if(typeof saved.sceneId!=='string'){
    const oldIndex=Number.isInteger(saved.scene)?saved.scene:0;
    prefs.sceneId=BUILT_IN_SCENES[oldIndex]?.id||defaults.sceneId;
  }
  delete prefs.scene;
  prefs.brightness=Math.max(20,Math.min(100,Number(prefs.brightness)||100));
  prefs.rotationSeconds=Number.isSafeInteger(prefs.rotationSeconds)&&prefs.rotationSeconds>=1&&prefs.rotationSeconds<=MAX_ROTATION_SECONDS?prefs.rotationSeconds:defaults.rotationSeconds;
  prefs.rotate=Boolean(prefs.rotate);
  prefs.shuffle=Boolean(prefs.shuffle);
  prefs.awake=Boolean(prefs.awake);

  const save=()=>{try{localStorage.setItem('pixel-desk-v1',JSON.stringify(prefs))}catch{}};
  const serviceWorkerReady='serviceWorker'in navigator&&location.protocol!=='file:'?
    navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).catch(error=>{console.error('Service worker registration failed.',error)}):
    Promise.resolve();
  let selectedScene=scenes.findIndex(scene=>scene.id===prefs.sceneId);
  if(selectedScene<0)selectedScene=0;
  let startTime=performance.now(),lastFrame=-Infinity,lastChange=startTime,hideTimer,lock=null,pendingLock=false,shuffleQueue=[];
  let customScenesReady=false;
  const controls=$('controls'),showBtn=$('showControls');
  const sceneButtons=[];
  function addSceneButton(scene,index){
    const button=document.createElement('button');button.className='scene';button.type='button';
    const thumb=document.createElement('canvas');thumb.width=thumb.height=64;thumb.setAttribute('aria-hidden','true');
    scene.draw(thumb.getContext('2d',{alpha:false}),1.5);
    const label=document.createElement('span');label.textContent=scene.name;
    button.append(thumb,label);button.addEventListener('click',()=>choose(index));$('scenes').append(button);
    sceneButtons.push(button);
  }
  scenes.forEach(addSceneButton);
  function choose(index,preserveShuffleQueue=false){
    selectedScene=(index+scenes.length)%scenes.length;
    prefs.sceneId=scenes[selectedScene].id;
    startTime=lastChange=performance.now();
    if(!preserveShuffleQueue)shuffleQueue=[];
    sceneButtons.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===selectedScene)));
    save();
  }
  function nextSceneIndex(){
    if(!prefs.shuffle||scenes.length<2)return selectedScene+1;
    if(!shuffleQueue.length){
      shuffleQueue=Array.from({length:scenes.length},(_,index)=>index).filter(index=>index!==selectedScene);
      for(let index=shuffleQueue.length-1;index>0;index--){
        const swapIndex=Math.floor(Math.random()*(index+1));
        [shuffleQueue[index],shuffleQueue[swapIndex]]=[shuffleQueue[swapIndex],shuffleQueue[index]];
      }
    }
    return shuffleQueue.pop();
  }
  function updatePlaybackMode(){
    $('shuffleOption').hidden=!prefs.rotate;
    $('scenePickerDescription').textContent=prefs.rotate?
      'It plays first, then scenes rotate at the selected interval.':
      'It stays on your display until you choose another.';
    $('rotationSetting').hidden=!prefs.rotate;
    $('autoChangeInfo').hidden=!prefs.rotate;
    $('rotationSummary').textContent=String(prefs.rotationSeconds);
  }
  function openControls(){controls.hidden=false;showBtn.hidden=true;clearTimeout(hideTimer)}
  function closeControls(){controls.hidden=true;showBtn.hidden=false;showBtn.classList.remove('quiet');clearTimeout(hideTimer);hideTimer=setTimeout(()=>showBtn.classList.add('quiet'),2500)}
  function hint(message){$('hint').textContent=message}
  function setBrightness(value){prefs.brightness=+value;canvas.style.opacity=prefs.brightness/100;$('level').value=prefs.brightness+'%';save()}
  async function wake(){
    if(!prefs.awake||document.visibilityState!=='visible'||pendingLock||lock)return;
    if(!('wakeLock'in navigator)){hint('Wake lock unavailable. Set screen timeout manually.');return}
    pendingLock=true;
    try{
      const acquired=await navigator.wakeLock.request('screen');
      if(!prefs.awake){await acquired.release();return}
      lock=acquired;
      acquired.addEventListener('release',()=>{if(lock===acquired)lock=null});
      hint('Screen wake lock active. Tap the artwork to hide controls.');
    }catch{hint('Wake lock unavailable. Set screen timeout manually.')}
    finally{pendingLock=false}
  }
  async function fullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
      else{hint('Fullscreen unavailable. Install from your browser menu instead.');return}
      closeControls();wake();
    }catch{hint('Fullscreen unavailable. Install from your browser menu instead.')}
  }
  function render(now){
    if(customScenesReady&&prefs.rotate&&scenes.length>1&&now-lastChange>=prefs.rotationSeconds*1000){
      choose(nextSceneIndex(),prefs.shuffle);
    }
    if(now-lastFrame>=1000/12){
      try{scenes[selectedScene].draw(ctx,(now-startTime)/1000)}
      catch(error){
        const failedScene=scenes[selectedScene];
        console.error(`Animation "${failedScene.name}" failed while rendering.`,error);
        hint(`"${failedScene.name}" failed to render. Switched back to Sleepy cat.`);
        choose(0);
        scenes[selectedScene].draw(ctx,0);
      }
      lastFrame=now;
    }
    requestAnimationFrame(render);
  }

  $('close').onclick=closeControls;
  showBtn.onclick=openControls;
  $('display').onclick=()=>{controls.hidden?openControls():closeControls();wake()};
  $('fullscreen').onclick=fullscreen;
  $('rotate').checked=prefs.rotate;
  $('rotate').onchange=event=>{
    prefs.rotate=event.target.checked;
    lastChange=performance.now();
    updatePlaybackMode();
    save();
  };
  $('shuffle').checked=prefs.shuffle;
  $('shuffle').onchange=event=>{
    prefs.shuffle=event.target.checked;
    shuffleQueue=[];
    lastChange=performance.now();
    save();
  };
  updatePlaybackMode();
  $('rotationSeconds').value=String(prefs.rotationSeconds);
  $('rotationSeconds').onchange=event=>{
    const seconds=Number(event.target.value);
    if(!Number.isSafeInteger(seconds)||seconds<1||seconds>MAX_ROTATION_SECONDS){event.target.value=String(prefs.rotationSeconds);hint('Enter a whole number from 1 to 900 seconds.');return}
    prefs.rotationSeconds=seconds;lastChange=performance.now();updatePlaybackMode();save();
  };
  $('awake').checked=prefs.awake;$('awake').onchange=async event=>{prefs.awake=event.target.checked;save();if(prefs.awake)wake();else{if(lock){await lock.release();lock=null}hint('Screen wake lock disabled.')}};
  $('brightness').value=prefs.brightness;$('brightness').oninput=event=>setBrightness(event.target.value);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')wake()});
  document.addEventListener('fullscreenchange',()=>{$('fullscreen').innerHTML=document.fullscreenElement?'Exit fullscreen <span>⛶</span>':'Enter fullscreen <span>⛶</span>'});
  document.addEventListener('keydown',event=>{
    if(event.target.matches('input,button'))return;
    if(!prefs.rotate&&event.key==='ArrowRight')choose(selectedScene+1);
    if(!prefs.rotate&&event.key==='ArrowLeft')choose(selectedScene-1);
    if(event.key==='Escape'&&!controls.hidden)closeControls();
    if(event.key===' '){event.preventDefault();controls.hidden?openControls():closeControls()}
  });
  sceneButtons[selectedScene].setAttribute('aria-pressed','true');
  if(scenes[selectedScene].id===prefs.sceneId)save();
  setBrightness(prefs.brightness);closeControls();requestAnimationFrame(render);wake();
  serviceWorkerReady.then(()=>loadCustomScenes()).then(loaded=>{
    loaded.scenes.forEach(scene=>{
      const index=scenes.push(scene)-1;
      addSceneButton(scene,index);
    });
    customScenesReady=true;
    const preferredScene=scenes.findIndex(scene=>scene.id===prefs.sceneId);
    choose(preferredScene<0?0:preferredScene);
    if(loaded.failed)hint('Some custom animations could not be loaded. Built-in scenes are still available.');
  }).catch(error=>{
    customScenesReady=true;
    console.error('Could not load custom animations.',error);
    const preferredScene=scenes.findIndex(scene=>scene.id===prefs.sceneId);
    choose(preferredScene<0?0:preferredScene);
    hint('Some custom animations could not be loaded. Built-in scenes are still available.');
  });
}

try{start()}catch(error){
  console.error('Pixel Desk could not start.',error);
  $('hint').textContent='The display could not start. Reload the page to try again.';
}
})();
