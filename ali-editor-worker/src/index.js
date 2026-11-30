/* ALI Visual Editor publishing API — Cloudflare Worker.
   Secrets: GITHUB_TOKEN, ADMIN_EMAILS.
   Admin auth: Firebase ID tokens signed by Google, verified with RS256.
   Restricts GitHub writes to a single JSON file and a dedicated image folder.
 */
const decoder=new TextDecoder();
const encoder=new TextEncoder();
const DATA_PATH="data/ali-visual-content.json";
const UPLOAD_PREFIX="assets/ali-editor/uploads/";
const allowedMime={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
const json=(v,status=200,extra={})=>new Response(JSON.stringify(v),{
 status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff",...extra}
});
function cors(origin){return {"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type,authorization","access-control-max-age":"600","vary":"Origin"};}
function checkOrigin(request,env){
 const origin=request.headers.get("Origin");
 return origin===env.ALLOWED_ORIGIN;
}
function b64urlToBytes(s){
 const base=s.replace(/-/g,"+").replace(/_/g,"/");
 const bin=atob(base+"=".repeat((4-base.length%4)%4));
 return Uint8Array.from(bin,c=>c.charCodeAt(0));
}
function bytesToB64(data){
 const u8=data instanceof Uint8Array?data:new Uint8Array(data);
 let out="";
 for(let i=0;i<u8.length;i+=16384)out+=String.fromCharCode(...u8.subarray(i,i+16384));
 return btoa(out);
}
async function verifyFirebase(jwt,env){
 const parts=jwt.split(".");if(parts.length!==3)throw Error("TOKEN_INVALID");
 let header,payload;
 try{header=JSON.parse(decoder.decode(b64urlToBytes(parts[0])));payload=JSON.parse(decoder.decode(b64urlToBytes(parts[1])));}catch(_){throw Error("TOKEN_INVALID");}
 const now=Math.floor(Date.now()/1000),pid=env.FIREBASE_PROJECT;
 if(header.alg!=="RS256"||typeof header.kid!=="string"||!header.kid)throw Error("TOKEN_ALG");
 if(payload.aud!==pid||payload.iss!=="https://securetoken.google.com/"+pid)throw Error("TOKEN_AUDIENCE");
 if(!payload.sub||typeof payload.sub!=="string"||payload.sub.length>128)throw Error("TOKEN_SUB");
 if(typeof payload.exp!=="number"||payload.exp<=now||typeof payload.iat!=="number"||payload.iat>now+60)throw Error("TOKEN_EXPIRED");
 if(typeof payload.auth_time!=="number"||payload.auth_time>now+60)throw Error("TOKEN_AUTH_TIME");
 if(payload.email_verified!==true||typeof payload.email!=="string")throw Error("EMAIL_NOT_VERIFIED");
 // Google publishes public JWKs with short caching; the signing key is chosen by kid.
 const response=await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",{cf:{cacheTtl:1800,cacheEverything:true}});
 if(!response.ok)throw Error("KEYS_UNAVAILABLE");
 const keys=await response.json();
 const jwk=Array.isArray(keys.keys)&&keys.keys.find(k=>k.kid===header.kid&&k.kty==="RSA"&&(!k.alg||k.alg==="RS256"));
 if(!jwk)throw Error("TOKEN_KEY_UNKNOWN");
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
 const signature=b64urlToBytes(parts[2]);
 const ok=await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,signature,encoder.encode(parts[0]+"."+parts[1]));
 if(!ok)throw Error("TOKEN_BAD_SIGNATURE");
 const adminEmails=(env.ADMIN_EMAILS||"").split(",").map(s=>s.trim().toLowerCase()).filter(Boolean);
 if(!adminEmails.length||!adminEmails.includes(payload.email.toLowerCase()))throw Error("NOT_ADMIN");
 return {email:payload.email,uid:payload.sub};
}
async function git(env,path,opts={}){
 const url="https://api.github.com/repos/"+encodeURIComponent(env.GITHUB_OWNER||"Lehuy17")+"/"+encodeURIComponent(env.GITHUB_REPO||"aliacademy")+"/contents/"+path.split("/").map(encodeURIComponent).join("/");
 const response=await fetch(url,{...opts,headers:{
  "Accept":"application/vnd.github+json","Authorization":"Bearer "+env.GITHUB_TOKEN,
  "X-GitHub-Api-Version":"2022-11-28","User-Agent":"ALI-Visual-Editor-Worker",
  ...(opts.headers||{})}});
 let body={};try{body=await response.json();}catch(_){}
 if(!response.ok){throw Object.assign(new Error("GITHUB_"+response.status),{status:response.status,detail:(body.message||"GitHub rejected this request").slice(0,180)});}
 return body;
}
async function current(env){
 const file=await git(env,DATA_PATH);
 return {sha:file.sha,content:JSON.parse(decoder.decode(b64urlToBytes(file.content.replace(/\s/g,""))))};
}
function validImage(path){
 return typeof path==="string"&&(
  /^\/assets\/ali-editor\/uploads\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(path)
  ||/^https:\/\/(?:images\.unsplash\.com|res\.cloudinary\.com)\/[^\s"'<>]{1,1900}$/i.test(path)
 );
}
function short(v,max){return typeof v==="string"?v.slice(0,max):"";}
function validateContent(obj){
 if(!obj||typeof obj!=="object"||obj.version!==1)throw Error("CONTENT_VERSION");
 const s=obj.spotlight||{},g=obj.gallery||{},h=obj.hero||{};
 if(s.image&&!validImage(s.image))throw Error("IMAGE_NOT_UPLOADED");
 const items=Array.isArray(g.items)?g.items:[];
 if(items.length>30)throw Error("TOO_MANY_IMAGES");
 const ids=new Set();
 const cleaned=items.map((item)=>{
  if(!item||typeof item!=="object"||!validImage(item.src))throw Error("INVALID_GALLERY_IMAGE");
  if(typeof item.id!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(item.id)||ids.has(item.id))throw Error("DUPLICATE_IMAGE_ID");
  ids.add(item.id);
  return {id:item.id,src:item.src,caption:short(item.caption,150),alt:short(item.alt,160)};
 });
 const out={version:1,hero:{description:short(h.description,450)},
  spotlight:{enabled:!!s.enabled,title:short(s.title,120),description:short(s.description,400),image:short(s.image,2000),alt:short(s.alt,160)},
  gallery:{enabled:g.enabled!==false,title:short(g.title,130),subtitle:short(g.subtitle,400),items:cleaned},
  updatedAt:new Date().toISOString()};
 if(JSON.stringify(out).length>65000)throw Error("CONTENT_TOO_LARGE");
 return out;
}
function inspectImage(mime,bytes){
 if(!bytes||bytes.length<12||bytes.length>4*1024*1024)return false;
 if(mime==="image/jpeg")return bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(mime==="image/png")return bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71;
 if(mime==="image/webp")return decoder.decode(bytes.slice(0,4))==="RIFF"&&decoder.decode(bytes.slice(8,12))==="WEBP";
 return false;
}
async function handle(request,env){
 const url=new URL(request.url),path=url.pathname;
 if(request.method==="GET"&&path==="/api/status")return json({ok:true,configured:!!(env.GITHUB_TOKEN&&env.ADMIN_EMAILS&&env.FIREBASE_PROJECT),service:"ALI Visual Editor"});
 if(!env.GITHUB_TOKEN||!env.ADMIN_EMAILS||!env.FIREBASE_PROJECT) return json({error:"NOT_CONFIGURED"},503);
 const auth=request.headers.get("Authorization")||"";
 if(!auth.startsWith("Bearer "))return json({error:"LOGIN_REQUIRED"},401);
 let identity;
 try{identity=await verifyFirebase(auth.slice(7),env);}catch(e){return json({error:e.message==="NOT_ADMIN"?"NOT_ADMIN":"INVALID_SESSION"},403);}
 if(request.method==="GET"&&path==="/api/current"){
  const currentFile=await current(env);return json({ok:true,sha:currentFile.sha,content:currentFile.content,editor:identity.email});
 }
 if(request.method!=="POST")return json({error:"METHOD_NOT_ALLOWED"},405);
 if(request.headers.get("content-type")?.split(";")[0]!=="application/json")return json({error:"JSON_REQUIRED"},415);
 if(Number(request.headers.get("content-length")||0)>6*1024*1024)return json({error:"REQUEST_TOO_LARGE"},413);
 let body;try{body=await request.json();}catch(_){return json({error:"BAD_JSON"},400);}
 if(path==="/api/upload"){
  const mime=body&&body.mime,ext=allowedMime[mime],data=body&&body.data;
  if(!ext||typeof data!=="string"||data.length>5.7e6||! /^[A-Za-z0-9+/=]+$/.test(data))return json({error:"INVALID_IMAGE"},400);
  let bytes;try{bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));}catch(_){return json({error:"INVALID_IMAGE_BASE64"},400);}
  if(!inspectImage(mime,bytes))return json({error:"INVALID_IMAGE_BYTES"},400);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).slice(0,12).map(v=>v.toString(16).padStart(2,"0")).join("");
  const id="ali-"+Date.now().toString(36)+"-"+digest;
  const dest=UPLOAD_PREFIX+id+"."+ext;
  const uploaded=await git(env,dest,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({
   message:"ALI Editor: add approved media",content:data,branch:"main"})});
  return json({ok:true,path:"/"+dest,commit:uploaded.commit?.sha||""});
 }
 if(path==="/api/publish"){
  if(typeof body.baseSha!=="string"||! /^[0-9a-f]{40}$/.test(body.baseSha))return json({error:"BASE_VERSION_REQUIRED"},409);
  let cleaned;try{cleaned=validateContent(body.content);}catch(e){return json({error:e.message},400);}
  const old=await current(env);
  if(old.sha!==body.baseSha)return json({error:"CONFLICT_REFRESH_REQUIRED"},409);
  const encoded=bytesToB64(encoder.encode(JSON.stringify(cleaned,null,2)+"\n"));
  const updated=await git(env,DATA_PATH,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({
   message:"ALI Editor: publish homepage media by "+identity.email,
   content:encoded,sha:old.sha,branch:"main"})});
  return json({ok:true,commit:updated.commit?.sha||"",sha:updated.content?.sha||"",content:cleaned});
 }
 return json({error:"NOT_FOUND"},404);
}
export default {async fetch(request,env){
 const origin=request.headers.get("Origin")||"";
 if(!checkOrigin(request,env))return json({error:"ORIGIN_NOT_ALLOWED"},403);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors(origin)});
 try{
  const response=await handle(request,env);
  const headers=new Headers(response.headers);for(const [k,v]of Object.entries(cors(origin)))headers.set(k,v);
  headers.set("referrer-policy","no-referrer");headers.set("x-frame-options","DENY");
  return new Response(response.body,{status:response.status,headers});
 }catch(e){
  return json({error:e.status===409?"CONFLICT_REFRESH_REQUIRED":"SERVER_ERROR",detail:e.detail||e.message||""},e.status===409?409:500,cors(origin));
 }
}};
