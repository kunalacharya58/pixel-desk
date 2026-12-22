import { PIXEL_SCENES as BUILT_IN_SCENES } from './animations.js';

const $=id=>document.getElementById(id);
const MAX_SOURCE_BYTES=128*1024;
const ID_PATTERN=/^[a-z0-9][a-z0-9-]{0,39}$/;
const RESERVED_IDS=new Set(BUILT_IN_SCENES.map(scene=>scene.id));
const endpoint=new URL('./.netlify/functions/animations',location.href);
const animationGrid=$('animationGrid');
const replaceSelect=$('replaceAnimation');
const previewTargets=new Map();
const loadedScenes=new Set();
const failedScenes=new Map();
const pendingLoads=new Map();
let customAnimations=[];
let apiAvailable=false;
let previewWorker=null;
let intersectionObserver=null;
let localPreviewId=null;
let localPreviewSource='';
let previewSequence=0;
let previewRequestId=0;
let deleteTarget=null;
let uploading=false;

function setLibraryStatus(message,state='') {
  const status=$('libraryStatus');
  status.textContent=message;
  status.dataset.state=state;
}

function setAddStatus(message,state='') {
  const status=$('addStatus');
  status.textContent=message;
  status.dataset.state=state;
}

function setDeleteStatus(message,state='') {
  const status=$('deleteStatus');
  status.textContent=message;
  status.dataset.state=state;
}

function setPassphraseVisibility(inputId,buttonId,visible,label) {
  $(inputId).type=visible?'text':'password';
  const button=$(buttonId);
  button.textContent=visible?'Hide':'Show';
  button.setAttribute('aria-label',`${visible?'Hide':'Show'} ${label}`);
  button.setAttribute('aria-pressed',String(visible));
}

function updatePublishButton() {
  $('publishButton').disabled=!apiAvailable||uploading||!localPreviewSource;
}

function failTarget(target,message) {
  target.failed=true;
  target.pending=false;
  target.errorBadge.textContent=message||'Preview unavailable';
  target.errorBadge.hidden=false;
  if(target.local&&target.id===localPreviewId)setAddStatus(`Preview failed: ${message}`,'error');
}

function stopPreviewWorker(error) {
  if(previewWorker){
    previewWorker.terminate();
    previewWorker=null;
  }
  pendingLoads.forEach(pending=>{
    clearTimeout(pending.timer);
    pending.reject(error);
  });
  pendingLoads.clear();
  previewTargets.forEach(target=>{
    if(target.type==='worker')failTarget(target,error.message);
  });
}

function handleWorkerMessage(event) {
  const data=event.data||{};
  if(data.type==='ready'){
    loadedScenes.add(data.id);
    failedScenes.delete(data.id);
    const target=previewTargets.get(data.id);
    if(target){
      target.loaded=true;
      target.failed=false;
      target.errorBadge.hidden=true;
    }
    const pending=pendingLoads.get(data.id);
    if(pending){
      clearTimeout(pending.timer);
      pendingLoads.delete(data.id);
      pending.resolve();
    }
    return;
  }
  if(data.type==='error'){
    const message=typeof data.message==='string'?data.message:'Animation preview failed.';
    loadedScenes.delete(data.id);
    failedScenes.set(data.id,message);
    const target=previewTargets.get(data.id);
    if(target)failTarget(target,message);
    const pending=pendingLoads.get(data.id);
    if(pending){
      clearTimeout(pending.timer);
      pendingLoads.delete(data.id);
      pending.reject(new Error(message));
    }
    return;
  }
  if(data.type==='frame'){
    const target=previewTargets.get(data.id);
    if(!target||target.requestId!==data.requestId)return;
    target.pending=false;
    try{
      const pixels=new Uint8ClampedArray(data.pixels);
      target.context.putImageData(new ImageData(pixels,64,64),0,0);
    }catch(error){
      console.error(`Could not display preview for "${data.id}".`,error);
      failTarget(target,'Preview unavailable');
    }
  }
}

function createPreviewWorker() {
  try{
    previewWorker=new Worker(new URL('./animations/preview-worker.js',import.meta.url),{type:'module'});
    previewWorker.addEventListener('message',handleWorkerMessage);
    previewWorker.addEventListener('error',event=>{
      console.error('Animation preview worker failed.',event.error||event.message);
      stopPreviewWorker(new Error('Animation preview worker stopped.'));
    });
  }catch(error){
    console.error('Could not start the animation preview worker.',error);
    previewWorker=null;
  }
}

function loadScenePreview(id,source) {
  if(!previewWorker)return Promise.reject(new Error('Animation previews are not supported by this browser.'));
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{
      if(!pendingLoads.has(id))return;
      pendingLoads.delete(id);
      const error=new Error('Animation preview took too long to load.');
      reject(error);
      stopPreviewWorker(error);
    },15000);
    pendingLoads.set(id,{resolve,reject,timer});
    try{
      previewWorker.postMessage({type:'load',id,source});
    }catch(error){
      clearTimeout(timer);
      pendingLoads.delete(id);
      reject(error);
    }
  });
}

function removeScenePreview(id) {
  previewTargets.delete(id);
  loadedScenes.delete(id);
  failedScenes.delete(id);
  if(previewWorker)previewWorker.postMessage({type:'remove',id});
}

function observeTile(tile,target) {
  if(!('IntersectionObserver'in window)){
    target.visible=true;
    return;
  }
  target.visible=false;
  intersectionObserver.observe(tile);
}

function createTile(animation,isBuiltIn) {
  const tile=document.createElement('article');
  tile.className='animation-tile';
  tile.dataset.previewId=animation.id;
  const art=document.createElement('div');
  art.className='tile-art';
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  canvas.setAttribute('aria-hidden','true');
  const errorBadge=document.createElement('span');
  errorBadge.className='preview-error';
  errorBadge.hidden=true;
  art.append(canvas,errorBadge);

  if(!isBuiltIn){
    const remove=document.createElement('button');
    remove.type='button';
    remove.className='delete-tile';
    remove.textContent='×';
    remove.title=`Delete ${animation.name}`;
    remove.setAttribute('aria-label',`Delete ${animation.name}`);
    remove.disabled=!apiAvailable;
    remove.addEventListener('click',()=>openDeleteDialog(animation));
    tile.append(remove);
  }

  const meta=document.createElement('div');
  meta.className='tile-meta';
  const name=document.createElement('span');
  name.className='tile-name';
  name.textContent=animation.name;
  const kind=document.createElement('span');
  kind.className='tile-kind';
  kind.textContent=isBuiltIn?'Built-in animation':'Custom animation';
  meta.append(name,kind);
  tile.append(art,meta);
  animationGrid.append(tile);

  const context=canvas.getContext('2d',{alpha:false});
  context.imageSmoothingEnabled=false;
  const target={
    id:animation.id,
    type:isBuiltIn?'built-in':'worker',
    scene:isBuiltIn?animation:null,
    canvas,
    context,
    errorBadge,
    local:false,
    visible:false,
    loaded:isBuiltIn||loadedScenes.has(animation.id),
    failed:Boolean(animation.previewError||failedScenes.has(animation.id)),
    pending:false,
    requestId:0,
    lastRequestedAt:-Infinity,
    startedAt:performance.now()
  };
  previewTargets.set(animation.id,target);
  if(target.failed)failTarget(target,animation.previewError||failedScenes.get(animation.id));
  observeTile(tile,target);
}

function renderLibrary() {
  if(intersectionObserver)intersectionObserver.disconnect();
  intersectionObserver='IntersectionObserver'in window?
    new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        const target=previewTargets.get(entry.target.dataset.previewId);
        if(target)target.visible=entry.isIntersecting;
      });
    },{rootMargin:'100px'}):
    null;
  previewTargets.forEach((target,id)=>{if(!target.local)previewTargets.delete(id)});
  animationGrid.replaceChildren();
  const previousSelection=replaceSelect.value;
  replaceSelect.replaceChildren(new Option('Add as a new animation',''));
  customAnimations.forEach(animation=>{
    const option=document.createElement('option');
    option.value=animation.id;
    option.textContent=animation.name;
    replaceSelect.append(option);
  });
  if(customAnimations.some(animation=>animation.id===previousSelection))replaceSelect.value=previousSelection;
  BUILT_IN_SCENES.forEach(scene=>createTile(scene,true));
  customAnimations.forEach(animation=>createTile(animation,false));
  updatePublishButton();
}

function animationModuleUrl(id,version) {
  const url=new URL(endpoint);
  url.searchParams.set('id',id);
  url.searchParams.set('v',version);
  return url;
}

async function loadCatalog() {
  try{
    const response=await fetch(endpoint,{cache:'no-store'});
    if(response.status===404&&['localhost','127.0.0.1'].includes(location.hostname)){
      customAnimations=[];
      renderLibrary();
      setLibraryStatus('Showing built-in animations. Run npx netlify dev locally to connect the animation library service.');
      return;
    }
    if(!response.ok)throw new Error(`Animation catalog request failed (${response.status}).`);
    const catalog=await response.json();
    if(!Array.isArray(catalog))throw new Error('Animation catalog has an invalid format.');
    apiAvailable=true;
    customAnimations=[];
    const seenIds=new Set(RESERVED_IDS);
    let previewErrors=0;
    for(const entry of catalog){
      if(!entry||typeof entry.id!=='string'||!ID_PATTERN.test(entry.id)||typeof entry.name!=='string'||
        entry.name.trim().length<1||typeof entry.version!=='string'||seenIds.has(entry.id)){
        previewErrors++;
        console.error('Skipping invalid or duplicate animation catalog entry.',entry);
        continue;
      }
      seenIds.add(entry.id);
      const animation={...entry,source:'',previewError:''};
      customAnimations.push(animation);
      try{
        const moduleResponse=await fetch(animationModuleUrl(entry.id,entry.version),{cache:'no-store'});
        if(!moduleResponse.ok)throw new Error(`Animation module request failed (${moduleResponse.status}).`);
        animation.source=await moduleResponse.text();
        if(new Blob([animation.source]).size>MAX_SOURCE_BYTES)throw new Error('Animation module exceeds the 128 KB limit.');
        await loadScenePreview(animation.id,animation.source);
      }catch(error){
        animation.previewError=error.message||'Preview unavailable.';
        previewErrors++;
        console.error(`Could not preview animation "${entry.id}".`,error);
      }
    }
    renderLibrary();
    setLibraryStatus(previewErrors?
      `Showing built-in and custom animations. ${previewErrors} animation preview${previewErrors===1?'':'s'} could not be loaded.`:
      'All available animations are shown. Changes are shared with the Pixel Desk display.');
  }catch(error){
    console.error('Could not load the animation catalog.',error);
    apiAvailable=false;
    customAnimations=[];
    renderLibrary();
    setLibraryStatus('Could not reach the animation service. Built-in animations are still available.','error');
  }
}

function clearLocalPreview() {
  previewSequence++;
  if(localPreviewId)removeScenePreview(localPreviewId);
  localPreviewId=null;
  localPreviewSource='';
  const canvas=$('filePreview');
  canvas.getContext('2d',{alpha:false}).clearRect(0,0,64,64);
  $('previewFileName').textContent='No file selected';
  $('previewDescription').textContent='Choose a JavaScript module to preview it here.';
  updatePublishButton();
}

async function loadLocalPreview(file) {
  const currentSequence=previewSequence;
  if(!file){
    setAddStatus('Choose a JavaScript animation module to preview it.');
    return;
  }
  if(!file.name.toLowerCase().endsWith('.js')){
    setAddStatus('Choose a .js animation module.','error');
    return;
  }
  if(file.size>MAX_SOURCE_BYTES){
    setAddStatus('Animation module exceeds the 128 KB limit.','error');
    return;
  }
  $('previewFileName').textContent=file.name;
  $('previewDescription').textContent='Loading preview…';
  setAddStatus('Loading animation preview…');
  try{
    const source=await file.text();
    if(currentSequence!==previewSequence)return;
    if(!source.includes('export default'))throw new Error('Module must default-export an animation object.');
    const id=`local-preview-${currentSequence}`;
    const canvas=$('filePreview');
    const context=canvas.getContext('2d',{alpha:false});
    context.imageSmoothingEnabled=false;
    const target={
      id,type:'worker',canvas,context,errorBadge:{hidden:true,textContent:''},local:true,
      visible:true,loaded:false,failed:false,pending:false,requestId:0,lastRequestedAt:-Infinity,startedAt:performance.now()
    };
    localPreviewId=id;
    previewTargets.set(id,target);
    await loadScenePreview(id,source);
    if(currentSequence!==previewSequence){
      removeScenePreview(id);
      return;
    }
    localPreviewSource=source;
    $('previewDescription').textContent='Live preview. Only publish modules you trust.';
    setAddStatus('Preview ready.','success');
    updatePublishButton();
  }catch(error){
    if(currentSequence!==previewSequence)return;
    if(localPreviewId)removeScenePreview(localPreviewId);
    localPreviewId=null;
    localPreviewSource='';
    $('previewDescription').textContent='Select a valid animation module to preview it.';
    setAddStatus(error.message||'Could not preview this animation.','error');
    updatePublishButton();
  }
}

function openDeleteDialog(animation) {
  if(!apiAvailable)return;
  deleteTarget=animation;
  $('deleteName').textContent=animation.name;
  $('deletePassphrase').value='';
  setPassphraseVisibility('deletePassphrase','toggleDeletePassphrase',false,'upload passphrase');
  setDeleteStatus('');
  $('deleteDialog').showModal();
  $('deletePassphrase').focus();
}

async function submitDelete(event) {
  event.preventDefault();
  if(!apiAvailable||!deleteTarget)return;
  const passphrase=$('deletePassphrase').value;
  if(!passphrase){
    setDeleteStatus('Enter the upload passphrase to delete this animation.','error');
    return;
  }
  const animation=deleteTarget;
  $('confirmDelete').disabled=true;
  setDeleteStatus(`Removing ${animation.name}…`);
  try{
    const response=await fetch(endpoint,{
      method:'DELETE',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${passphrase}`},
      body:JSON.stringify({id:animation.id})
    });
    let result;
    try{result=await response.json()}catch{throw new Error(`Delete failed (${response.status}); server returned an invalid response.`)}
    if(!response.ok)throw new Error(result.error||`Delete failed (${response.status}).`);
    customAnimations=customAnimations.filter(item=>item.id!==animation.id);
    removeScenePreview(animation.id);
    renderLibrary();
    $('deleteDialog').close();
    setLibraryStatus(`${animation.name} was removed. Refresh Pixel Desk to apply the updated library.`,'success');
  }catch(error){
    console.error('Animation deletion failed.',error);
    setDeleteStatus(error.message||'Could not delete this animation.','error');
  }finally{
    $('deletePassphrase').value='';
    setPassphraseVisibility('deletePassphrase','toggleDeletePassphrase',false,'upload passphrase');
    $('confirmDelete').disabled=false;
  }
}

async function submitAdd(event) {
  event.preventDefault();
  if(!apiAvailable){
    setAddStatus('Publishing requires the Netlify animation service. Use the deployed site or run npx netlify dev.','error');
    return;
  }
  const name=$('animationName').value.trim();
  const passphrase=$('passphrase').value;
  const replaceId=replaceSelect.value||null;
  if(name.length<1||name.length>48){
    setAddStatus('Display name must be between 1 and 48 characters.','error');
    return;
  }
  if(!localPreviewSource){
    setAddStatus('Choose a JavaScript module and wait for its preview to load.','error');
    return;
  }
  if(!passphrase){
    setAddStatus('Enter the upload passphrase.','error');
    return;
  }
  uploading=true;
  updatePublishButton();
  setAddStatus('Publishing animation…');
  try{
    const response=await fetch(endpoint,{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${passphrase}`},
      body:JSON.stringify({name,source:localPreviewSource,replaceId})
    });
    let result;
    try{result=await response.json()}catch{throw new Error(`Upload failed (${response.status}); server returned an invalid response.`)}
    if(!response.ok)throw new Error(result.error||`Upload failed (${response.status}).`);
    const animation=result.animation;
    if(!animation||typeof animation.id!=='string'||!ID_PATTERN.test(animation.id)||
      typeof animation.name!=='string'||typeof animation.version!=='string'){
      throw new Error('The animation service returned an invalid animation record.');
    }
    const customAnimation={...animation,source:localPreviewSource,previewError:''};
    const existingIndex=customAnimations.findIndex(item=>item.id===animation.id);
    if(existingIndex<0)customAnimations.push(customAnimation);
    else customAnimations[existingIndex]=customAnimation;
    try{
      await loadScenePreview(animation.id,localPreviewSource);
    }catch(error){
      customAnimation.previewError=error.message||'Preview unavailable.';
      console.error('Animation was published but its library preview could not be loaded.',error);
    }
    renderLibrary();
    $('addDialog').close();
    setLibraryStatus(`${animation.name} is published. Refresh Pixel Desk to load it.`,'success');
  }catch(error){
    console.error('Animation upload failed.',error);
    setAddStatus(error.message||'Could not publish this animation.','error');
  }finally{
    uploading=false;
    $('passphrase').value='';
    setPassphraseVisibility('passphrase','togglePassphrase',false,'upload passphrase');
    updatePublishButton();
  }
}

function startPreviewLoop() {
  const draw=now=>{
    if(!document.hidden){
      previewTargets.forEach(target=>{
        if(!target.visible||target.failed)return;
        if(target.type==='built-in'){
          try{target.scene.draw(target.context,(now-target.startedAt)/1000)}
          catch(error){
            console.error(`Built-in animation "${target.scene.name}" preview failed.`,error);
            failTarget(target,'Preview unavailable');
          }
          return;
        }
        if(!target.loaded||target.pending||!previewWorker||now-target.lastRequestedAt<120)return;
        const requestId=++previewRequestId;
        target.pending=true;
        target.requestId=requestId;
        target.lastRequestedAt=now;
        previewWorker.postMessage({type:'draw',id:target.id,requestId,elapsedSeconds:(now-target.startedAt)/1000});
      });
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

$('openAdd').addEventListener('click',()=>{
  $('addForm').reset();
  setPassphraseVisibility('passphrase','togglePassphrase',false,'upload passphrase');
  replaceSelect.value='';
  clearLocalPreview();
  if(apiAvailable)setAddStatus('Choose a JavaScript animation module to preview it.');
  else setAddStatus('You can preview a file here; publishing requires the Netlify animation service.','error');
  $('addDialog').showModal();
  $('animationName').focus();
});
$('closeAdd').addEventListener('click',()=>$('addDialog').close());
$('cancelAdd').addEventListener('click',()=>$('addDialog').close());
$('addDialog').addEventListener('close',()=>{
  $('addForm').reset();
  setPassphraseVisibility('passphrase','togglePassphrase',false,'upload passphrase');
  clearLocalPreview();
  setAddStatus('');
});
$('moduleFile').addEventListener('change',()=>{
  clearLocalPreview();
  const file=$('moduleFile').files&&$('moduleFile').files[0];
  loadLocalPreview(file);
});
$('addForm').addEventListener('submit',submitAdd);
$('togglePassphrase').addEventListener('click',()=>{
  setPassphraseVisibility('passphrase','togglePassphrase',$('passphrase').type==='password','upload passphrase');
});
$('closeDelete').addEventListener('click',()=>$('deleteDialog').close());
$('cancelDelete').addEventListener('click',()=>$('deleteDialog').close());
$('deleteDialog').addEventListener('close',()=>{
  $('deletePassphrase').value='';
  setPassphraseVisibility('deletePassphrase','toggleDeletePassphrase',false,'upload passphrase');
  deleteTarget=null;
  setDeleteStatus('');
});
$('toggleDeletePassphrase').addEventListener('click',()=>{
  setPassphraseVisibility('deletePassphrase','toggleDeletePassphrase',$('deletePassphrase').type==='password','upload passphrase');
});
$('deleteForm').addEventListener('submit',submitDelete);

createPreviewWorker();
renderLibrary();
updatePublishButton();
startPreviewLoop();
loadCatalog();
