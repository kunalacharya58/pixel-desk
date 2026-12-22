import { randomUUID, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';

const catalogKey = 'catalog.json';
const maxSourceBytes = 128 * 1024;
const reservedIds = new Set(['cat', 'aquarium', 'campfire']);
const idPattern = /^[a-z0-9][a-z0-9-]{0,39}$/;

function jsonResponse(data, status=200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

async function readCatalog(store) {
  const catalog=await store.get(catalogKey,{type:'json'});
  if(catalog===null)return [];
  if(!Array.isArray(catalog))throw new Error('Stored animation catalog is invalid.');
  return catalog;
}

function isAuthorized(request) {
  const passphrase=process.env.ANIMATION_UPLOAD_PASSPHRASE;
  if(!passphrase)return null;
  const authorization=request.headers.get('authorization')||'';
  if(!authorization.startsWith('Bearer '))return false;
  const provided=Buffer.from(authorization.slice(7));
  const expected=Buffer.from(passphrase);
  return provided.length===expected.length&&timingSafeEqual(provided,expected);
}

export default async function handler(request) {
  try {
    // Netlify refreshes the Blobs context per invocation, so don't retain its token across warm requests.
    const store = getStore({name:'pixel-desk-animations',consistency:'strong'});
    const url=new URL(request.url);
    if(request.method==='GET'){
      const id=url.searchParams.get('id');
      if(id!==null){
        if(!idPattern.test(id))return jsonResponse({error:'Invalid animation id.'},400);
        const source=await store.get(`scenes/${id}.js`);
        if(source===null)return jsonResponse({error:'Animation not found.'},404);
        return new Response(source,{
          headers:{
            'Content-Type':'text/javascript; charset=utf-8',
            'Cache-Control':'no-store',
            'X-Content-Type-Options':'nosniff'
          }
        });
      }
      return jsonResponse(await readCatalog(store));
    }

    if(request.method!=='POST'&&request.method!=='DELETE'){
      return jsonResponse({error:'Method not allowed.'},405);
    }

    const authorized=isAuthorized(request);
    if(authorized===null)return jsonResponse({error:'Upload passphrase is not configured.'},503);
    if(!authorized)return jsonResponse({error:'Incorrect passphrase.'},401);

    let payload;
    try {
      payload=await request.json();
    } catch {
      return jsonResponse({error:'Request body must be valid JSON.'},400);
    }
    if(request.method==='DELETE'){
      const {id}=payload||{};
      if(typeof id!=='string'||!idPattern.test(id)||reservedIds.has(id)){
        return jsonResponse({error:'Invalid animation selected for deletion.'},400);
      }
      const catalog=await readCatalog(store);
      const existing=catalog.find(item=>item&&item.id===id);
      if(!existing)return jsonResponse({error:'Animation not found.'},404);
      await store.setJSON(catalogKey,catalog.filter(item=>item&&item.id!==id));
      try{
        await store.delete(`scenes/${id}.js`);
      }catch(error){
        console.error(`Animation "${id}" was removed from the catalog but its module could not be deleted.`,error);
        return jsonResponse({error:'Animation was removed from the catalog, but its stored module could not be deleted.'},500);
      }
      return jsonResponse({deleted:{id,name:existing.name}});
    }

    const {name,source,replaceId}=payload||{};
    if(replaceId!==undefined&&replaceId!==null&&(typeof replaceId!=='string'||!idPattern.test(replaceId)||reservedIds.has(replaceId))){
      return jsonResponse({error:'Invalid animation selected for replacement.'},400);
    }
    if(typeof name!=='string'||name.trim().length<1||name.trim().length>48){
      return jsonResponse({error:'Animation name must be between 1 and 48 characters.'},400);
    }
    if(typeof source!=='string'||!source.includes('export default')){
      return jsonResponse({error:'Module must export a default animation object.'},400);
    }
    if(Buffer.byteLength(source,'utf8')>maxSourceBytes){
      return jsonResponse({error:'Animation module exceeds the 128 KB limit.'},413);
    }

    const catalog=await readCatalog(store);
    let id;
    if(typeof replaceId==='string'&&replaceId){
      if(!catalog.some(item=>item&&item.id===replaceId))return jsonResponse({error:'Animation selected for replacement was not found.'},404);
      id=replaceId;
    }else{
      id=randomUUID();
    }
    const version=randomUUID();
    const entry={id,name:name.trim(),version};
    await store.set(`scenes/${id}.js`,source);
    const existingIndex=catalog.findIndex(item=>item&&item.id===id);
    if(existingIndex<0)catalog.push(entry);
    else catalog[existingIndex]=entry;
    await store.setJSON(catalogKey,catalog);
    return jsonResponse({animation:entry});
  } catch(error) {
    console.error('Animation service request failed:',error);
    return jsonResponse({error:'Animation service failed. Please try again later.'},500);
  }
}
