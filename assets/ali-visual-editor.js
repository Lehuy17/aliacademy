/* ALI Visual Editor — click-to-edit homepage media; local preview and drafts.
   Publishing is ONLY available through the separate authenticated API worker.
   No access tokens or private credentials are stored here.
*/
(()=>{
"use strict";
const $=id=>document.getElementById(id),query=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const DRAFT_KEY="ali.visual.editor.draft.v1",API_KEY="ali.visual.editor.api.v1";
const defaults={
 version:1,hero:{description:""},
 spotlight:{enabled:false,title:"Cùng ALI khám phá thế giới",description:"",image:"",alt:""},
 gallery:{enabled:true,title:"KHOẢNH KHẮC TẠI ALI",subtitle:"Những câu chuyện từ lớp học, sinh viên và sự kiện ALI.",items:[]}
};
const copy=x=>JSON.parse(JSON.stringify(x));
const safeStr=(x,limit=500)=>typeof x==="string"?x.slice(0,limit):"";
function normalize(x){
 x=x&&typeof x==="object"?x:{};
 const hero=x.hero||{},spotlight=x.spotlight||{},gallery=x.gallery||{};
 return {version:1,hero:{description:safeStr(hero.description,450)},
  spotlight:{enabled:!!spotlight.enabled,title:safeStr(spotlight.title,120)||defaults.spotlight.title,
   description:safeStr(spotlight.description,400),image:safeStr(spotlight.image,3000000),alt:safeStr(spotlight.alt,160)},
  gallery:{enabled:gallery.enabled!==false,title:safeStr(gallery.title,130)||defaults.gallery.title,
   subtitle:safeStr(gallery.subtitle,400),
   items:(Array.isArray(gallery.items)?gallery.items:[]).slice(0,30).map((item,i)=>({
    id:/^[a-zA-Z0-9_-]{1,64}$/.test(String(item.id))?item.id:"img"+i,
    src:safeStr(item.src,3000000),alt:safeStr(item.alt,160),caption:safeStr(item.caption,150)
   })).filter(item=>item.src)}
 };
}
let saved=null;try{saved=JSON.parse(localStorage.getItem(DRAFT_KEY)||"null");}catch(_){}
let draft=normalize(saved||defaults),published=copy(defaults),localDraftExists=!!saved;
let workerEndpoint="";try{workerEndpoint=localStorage.getItem(API_KEY)||"";}catch(_){}
let apiConnected=false,adminReady=false,baselineSha="",userEmail="",frameReady=false;
let upTarget={kind:"gallery-add"},working=false,edits=0,history=[],future=[],saveTimer=null,saveOk=true;
const toast=(msg,err=false)=>{
 const n=$("toast");n.textContent=msg;n.style.background=err?"#a5413a":"#253648";
 clearTimeout(toast.timeout);toast.timeout=setTimeout(()=>{n.textContent="";},4700);
};
function status(msg){$("draft-status").innerHTML="";const dot=document.createElement("span");dot.className="status-dot";$("draft-status").append(dot,document.createTextNode(" "+msg));}
function saveLocal(){
 try{localStorage.setItem(DRAFT_KEY,JSON.stringify(draft));saveOk=true;localDraftExists=true;status("Bản nháp đã lưu trên thiết bị");}
 catch(e){saveOk=false;status("Đầy bộ nhớ bản nháp");toast("Không đủ bộ nhớ để lưu bản nháp ảnh. Hãy dùng ít ảnh hơn hoặc xuất bản qua dịch vụ quản trị.",true);}
}
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(saveLocal,550);}
function snapshot(){
 history.push(copy(draft));if(history.length>30)history.shift();future.length=0;
 $("undo").disabled=history.length===0;$("redo").disabled=true;
}
function update(mutator,{snapshotBefore=true,rerenderImages=false}={}){
 if(working)return;
 if(snapshotBefore)snapshot();
 mutator(draft);edits++;
 pushPreview();
 if(rerenderImages)renderImages();
 scheduleSave();
}
function undoRedo(dir){
 const from=dir==="undo"?history:future,to=dir==="undo"?future:history;
 if(!from.length)return;
 to.push(copy(draft));draft=from.pop();
 $("undo").disabled=!history.length;$("redo").disabled=!future.length;
 fillFields();renderImages();pushPreview();scheduleSave();
}
function pushPreview(){
 const f=$("preview-frame");
 if(frameReady&&f.contentWindow)f.contentWindow.postMessage({type:"ALI_EDITOR_DRAFT",content:draft},location.origin);
}
function fillFields(){
 $("spotlight-enabled").checked=draft.spotlight.enabled;
 $("spotlight-alt").value=draft.spotlight.alt;
 $("hero-description").value=draft.hero.description;
 $("spotlight-title").value=draft.spotlight.title;
 $("spotlight-description").value=draft.spotlight.description;
 $("gallery-title").value=draft.gallery.title;
 $("gallery-subtitle").value=draft.gallery.subtitle;
}
function renderImages(){
 const spot=$("spotlight-image-box");
 spot.querySelector("img")?.remove();
 if(draft.spotlight.image){
  const img=document.createElement("img");img.src=draft.spotlight.image;img.alt=draft.spotlight.alt||"Ảnh nổi bật";
  spot.prepend(img);
  $("spotlight-image-hint").textContent="Bấm để thay ảnh";
 }else $("spotlight-image-hint").textContent="Chọn ảnh nổi bật";
 const list=$("photo-items");list.replaceChildren();
 draft.gallery.items.forEach((item,index)=>{
  const card=document.createElement("div");card.className="photo-item";card.dataset.photoId=item.id;
  const img=document.createElement("img");img.src=item.src;img.alt=item.alt||item.caption||"Ảnh ALI";
  const right=document.createElement("div");right.className="photo-edit";
  const caption=document.createElement("input");caption.type="text";caption.maxLength=150;caption.placeholder="Viết chú thích ảnh…";caption.value=item.caption;
  caption.setAttribute("aria-label","Chú thích ảnh "+(index+1));caption.dataset.captionId=item.id;
  const buttons=document.createElement("div");buttons.className="photo-controls";
  const control=(label,action,tip)=>{
   const b=document.createElement("button");b.type="button";b.textContent=label;b.dataset.photoAction=action;b.dataset.photoId=item.id;
   b.title=tip;return b;
  };
  const up=control("↑","up","Đẩy ảnh lên");up.disabled=index===0;
  const down=control("↓","down","Đẩy ảnh xuống");down.disabled=index===draft.gallery.items.length-1;
  const replace=control("Thay ảnh","replace","Tải ảnh khác");
  const remove=control("Xóa","remove","Xóa ảnh khỏi album");remove.classList.add("remove");
  buttons.append(up,down,replace,remove);right.append(caption,buttons);card.append(img,right);list.appendChild(card);
 });
 $("gallery-count").textContent=draft.gallery.items.length+" ảnh";
}
function goTab(name){
 all("[data-tab]").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.tab===name)));
 all(".panel").forEach(p=>p.hidden=p.id!=="panel-"+name);
}
function focusInput(id,tab){
 goTab(tab);
 const target=$(id);if(target){target.focus();target.scrollIntoView({behavior:"smooth",block:"center"});}
}
function selectArea(key){
 $("edit-selection").textContent="Đang chỉnh sửa: "+key.replace(/-|:/g," ");
 if(key==="hero-description")return focusInput("hero-description","copy");
 if(key==="spotlight-title")return focusInput("spotlight-title","copy");
 if(key==="spotlight-description")return focusInput("spotlight-description","copy");
 if(key==="spotlight-image"){goTab("images");upTarget={kind:"spotlight"};$("spotlight-image-box").scrollIntoView({behavior:"smooth",block:"center"});return;}
 if(key==="gallery-title")return focusInput("gallery-title","copy");
 if(key==="gallery-subtitle")return focusInput("gallery-subtitle","copy");
 if(key==="gallery-add"){goTab("images");chooseFile({kind:"gallery-add"});return;}
 if(key.startsWith("gallery-image:")){
  const id=key.split(":")[1];goTab("images");
  query('[data-photo-id="'+id+'"]')?.scrollIntoView({behavior:"smooth",block:"center"});
  chooseFile({kind:"gallery-replace",id});return;
 }
 if(key.startsWith("gallery-caption:")){
  const id=key.split(":")[1];goTab("images");
  query('input[data-caption-id="'+id+'"]')?.focus();return;
 }
}
window.addEventListener("message",event=>{
 if(event.origin!==location.origin||event.source!==$("preview-frame").contentWindow)return;
 const msg=event.data;if(!msg||!msg.type)return;
 if(msg.type==="ALI_EDITOR_READY"){frameReady=true;pushPreview();}
 if(msg.type==="ALI_EDITOR_PUBLISHED"){
  published=normalize(msg.content);
  if(!localDraftExists){draft=copy(published);fillFields();renderImages();}
  pushPreview();
 }
 if(msg.type==="ALI_EDITOR_SELECT"&&typeof msg.key==="string")selectArea(msg.key);
});
function chooseFile(target){
 upTarget=target;
 const input=$("image-file");input.value="";input.click();
}
$("image-file").addEventListener("change",async e=>{
 const file=e.target.files&&e.target.files[0];
 if(!file)return;
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)){toast("Chỉ hỗ trợ ảnh JPG, PNG và WebP.",true);return;}
 if(file.size>12*1024*1024){toast("Ảnh vượt quá 12 MB. Hãy nén ảnh trước khi tải lên.",true);return;}
 try{
  status("Đang tối ưu ảnh…");
  const src=await compressImage(file);
  update(data=>{
   if(upTarget.kind==="spotlight"){data.spotlight.image=src;data.spotlight.enabled=true;}
   else if(upTarget.kind==="gallery-add"){
    if(data.gallery.items.length>=30){toast("Album demo hỗ trợ tối đa 30 ảnh.",true);return;}
    const id="ali_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,7);
    data.gallery.items.push({id,src,alt:"Hình ảnh hoạt động ALI English",caption:""});
   }else if(upTarget.kind==="gallery-replace"){
    const image=data.gallery.items.find(x=>x.id===upTarget.id);if(image)image.src=src;
   }
  },{rerenderImages:true});
  fillFields();toast("Đã thêm ảnh vào bản nháp. Hãy xem trước trước khi xuất bản.");
  setTimeout(()=>{$("preview-frame").contentDocument?.querySelector("#ali-cms-media")?.scrollIntoView({behavior:"smooth",block:"center"});},180);
 }catch(err){toast("Không đọc được ảnh: "+err.message,true);}
});
function compressImage(file){
 return new Promise((resolve,reject)=>{
  const img=new Image();const url=URL.createObjectURL(file);
  img.onload=()=>{
   try{
    const max=1600,ratio=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));
    canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
    const ctx=canvas.getContext("2d");if(!ctx)throw Error("Thiết bị không hỗ trợ tối ưu ảnh");
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    let encoded=canvas.toDataURL("image/webp",.78);
    if(!encoded.startsWith("data:image/webp"))encoded=canvas.toDataURL("image/jpeg",.78);
    URL.revokeObjectURL(url);
    if(encoded.length>3e6)throw Error("Ảnh sau khi nén vẫn quá lớn");
    resolve(encoded);
   }catch(e){URL.revokeObjectURL(url);reject(e);}
  };
  img.onerror=()=>{URL.revokeObjectURL(url);reject(Error("File ảnh không hợp lệ"));};
  img.src=url;
 });
}
$("spotlight-image-box").addEventListener("click",()=>chooseFile({kind:"spotlight"}));
$("spotlight-image-box").addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();chooseFile({kind:"spotlight"});}});
$("add-photo").addEventListener("click",()=>chooseFile({kind:"gallery-add"}));
$("photo-items").addEventListener("click",e=>{
 const btn=e.target.closest("button[data-photo-action]");if(!btn)return;
 const id=btn.dataset.photoId,action=btn.dataset.photoAction;
 if(action==="replace")return chooseFile({kind:"gallery-replace",id});
 update(data=>{
  const i=data.gallery.items.findIndex(x=>x.id===id);if(i<0)return;
  if(action==="remove")data.gallery.items.splice(i,1);
  else if(action==="up"&&i>0)[data.gallery.items[i-1],data.gallery.items[i]]=[data.gallery.items[i],data.gallery.items[i-1]];
  else if(action==="down"&&i<data.gallery.items.length-1)[data.gallery.items[i+1],data.gallery.items[i]]=[data.gallery.items[i],data.gallery.items[i+1]];
 },{rerenderImages:true});
});
$("photo-items").addEventListener("change",e=>{
 const input=e.target.closest("input[data-caption-id]");if(!input)return;
 update(data=>{const item=data.gallery.items.find(x=>x.id===input.dataset.captionId);if(item){item.caption=input.value;item.alt=input.value||"Hình ảnh hoạt động ALI English";}});
});
const fields=[
 ["hero-description",d=>d.hero.description],
 ["spotlight-title",d=>d.spotlight.title],
 ["spotlight-description",d=>d.spotlight.description],
 ["spotlight-alt",d=>d.spotlight.alt],
 ["gallery-title",d=>d.gallery.title],
 ["gallery-subtitle",d=>d.gallery.subtitle]
];
fields.forEach(([id])=>{
 $(id).addEventListener("focus",()=>snapshot());
 $(id).addEventListener("change",()=>{
  const val=$(id).value;
  update(d=>{
   if(id==="hero-description")d.hero.description=val;
   else if(id==="spotlight-title")d.spotlight.title=val;
   else if(id==="spotlight-description")d.spotlight.description=val;
   else if(id==="spotlight-alt")d.spotlight.alt=val;
   else if(id==="gallery-title")d.gallery.title=val;
   else if(id==="gallery-subtitle")d.gallery.subtitle=val;
  },{snapshotBefore:false});
 });
 $(id).addEventListener("input",()=>{
  // Feedback immediately, but history snapshot is taken on field change.
  const val=$(id).value;
  if(id==="hero-description")draft.hero.description=val;
  else if(id==="spotlight-title")draft.spotlight.title=val;
  else if(id==="spotlight-description")draft.spotlight.description=val;
  else if(id==="spotlight-alt")draft.spotlight.alt=val;
  else if(id==="gallery-title")draft.gallery.title=val;
  else if(id==="gallery-subtitle")draft.gallery.subtitle=val;
  pushPreview();scheduleSave();
 });
});
$("spotlight-enabled").addEventListener("change",e=>update(d=>{d.spotlight.enabled=e.target.checked;}));
all("[data-tab]").forEach(button=>button.addEventListener("click",()=>goTab(button.dataset.tab)));
$("save-draft").addEventListener("click",()=>{clearTimeout(saveTimer);saveLocal();toast(saveOk?"Đã lưu bản nháp trên thiết bị.":"Không lưu được toàn bộ ảnh, hãy giảm dung lượng.",!saveOk);});
$("undo").addEventListener("click",()=>undoRedo("undo"));
$("redo").addEventListener("click",()=>undoRedo("redo"));
document.addEventListener("keydown",e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&document.activeElement?.tagName!=="TEXTAREA"&&document.activeElement?.tagName!=="INPUT"){
  e.preventDefault();undoRedo(e.shiftKey?"redo":"undo");
 }
});
all("[data-device]").forEach(b=>b.addEventListener("click",()=>{
 const device=b.dataset.device;$("preview-device").dataset.device=device;
 all("[data-device]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.device===device)));
}));
$("scroll-photos").addEventListener("click",()=>{
 const doc=$("preview-frame").contentDocument;
 (doc&&doc.querySelector("#ali-cms-media"))?.scrollIntoView({behavior:"smooth",block:"center"});
});
$("reset-draft").addEventListener("click",()=>{
 if(!window.confirm("Bỏ toàn bộ chỉnh sửa chưa xuất bản và quay lại nội dung đang công khai?"))return;
 snapshot();draft=copy(published);localDraftExists=false;
 try{localStorage.removeItem(DRAFT_KEY);}catch(_){}
 fillFields();renderImages();pushPreview();toast("Đã khôi phục bản nháp về nội dung công khai.");
});
function getWorkerURL(){
 const v=$("worker-url").value.trim().replace(/\/+$/,"");
 if(!/^https:\/\/[a-z0-9.-]+(?:\:\d+)?$/i.test(v))return "";
 return v;
}
function syncPublishState(){
 $("publish").disabled=!(apiConnected&&adminReady&&baselineSha&&!working);
 $("publish-note").textContent=apiConnected&&!adminReady?"Đã có API, cần đăng nhập bằng email quản trị viên được cấp quyền.":
  !apiConnected?"Chưa kết nối API an toàn. Bạn vẫn có thể sửa và lưu bản nháp tại đây.":
  !baselineSha?"Đang xác minh quyền quản trị và phiên bản dữ liệu…":
  "Đã sẵn sàng xuất bản. Ảnh mới sẽ được tải lên trước khi cập nhật trang chủ.";
}
$("worker-url").value=workerEndpoint;
$("worker-url").addEventListener("change",e=>{
 workerEndpoint=getWorkerURL();
 try{localStorage.setItem(API_KEY,workerEndpoint);}catch(_){}
 apiConnected=false;adminReady=false;baselineSha="";
 syncPublishState();
});
async function callApi(route,method="GET",body=null){
 const endpoint=getWorkerURL();if(!endpoint)throw Error("API URL không hợp lệ. Phải là HTTPS.");
 const token=await window.ALIVisualAuth?.getToken();
 const headers={"Accept":"application/json"};
 if(token)headers.Authorization="Bearer "+token;
 if(body)headers["Content-Type"]="application/json";
 const response=await fetch(endpoint+route,{method,headers,body:body?JSON.stringify(body):undefined,mode:"cors",cache:"no-store"});
 let json;try{json=await response.json();}catch(_){throw Error("API không trả về dữ liệu JSON.");}
 if(!response.ok)throw Error(json.error||json.detail||"HTTP "+response.status);
 return json;
}
async function checkApi(){
 apiConnected=false;adminReady=false;baselineSha="";syncPublishState();
 try{
  const status=await callApi("/api/status");
  if(!status.ok||!status.configured)throw Error("API chưa được cấu hình đầy đủ trong Cloudflare Worker.");
  apiConnected=true;$("api-status").textContent="✓ Đã kết nối dịch vụ xuất bản.";
  if(window.ALIVisualAuth?.getUser())await checkAdmin();
 }catch(err){$("api-status").textContent="Không thể kết nối: "+err.message;toast("Kiểm tra URL API hoặc cấu hình CORS.",true);}
 syncPublishState();
}
async function checkAdmin(){
 if(!apiConnected||!window.ALIVisualAuth?.getUser())return;
 try{
  const data=await callApi("/api/current");if(!data.sha||!data.content)throw Error("API trả về thiếu thông tin.");
  baselineSha=data.sha;adminReady=true;userEmail=data.editor||"";
  $("auth-status").textContent="✓ Có quyền xuất bản: "+userEmail;
  // Do not silently discard the editor's unsaved local draft.
  published=normalize(data.content);if(!localDraftExists){draft=copy(published);fillFields();renderImages();pushPreview();}
 }catch(err){adminReady=false;baselineSha="";$("auth-status").textContent="Không có quyền xuất bản: "+err.message;}
 syncPublishState();
}
$("check-api").addEventListener("click",checkApi);
$("sign-in").addEventListener("click",async()=>{
 try{
  if(!window.ALIVisualAuth)throw Error("Firebase chưa tải xong. Hãy thử lại.");
  await window.ALIVisualAuth.login();
  if(getWorkerURL()&&!apiConnected)await checkApi();else await checkAdmin();
 }catch(err){toast("Không đăng nhập được: "+err.message,true);}
});
$("sign-out").addEventListener("click",async()=>{
 await window.ALIVisualAuth?.logout();adminReady=false;baselineSha="";syncPublishState();
});
window.addEventListener("ali-editor-auth-changed",event=>{
 const {signedIn,email}=event.detail||{};
 $("sign-in").hidden=!!signedIn;$("sign-out").hidden=!signedIn;
 $("auth-status").textContent=signedIn?"Đăng nhập: "+email+" · Đang kiểm tra quyền…":"Chưa đăng nhập.";
 if(!signedIn){adminReady=false;baselineSha="";syncPublishState();}
 else if(apiConnected)checkAdmin();
});
$("publish").addEventListener("click",async()=>{
 if(!apiConnected||!adminReady||!baselineSha)return;
 if(!window.confirm("Xuất bản các ảnh và nội dung đang xem trước lên trang chủ ALI?"))return;
 working=true;syncPublishState();status("Đang xuất bản lên GitHub…");
 try{
  const approved=normalize(draft);
  const imageMap=new Map();
  const upload=async image=>{
   if(!image||!image.startsWith("data:image/"))return image;
   if(imageMap.has(image))return imageMap.get(image);
   const match=image.match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/);
   if(!match)throw Error("Có ảnh bản nháp không đúng định dạng. Hãy thay ảnh đó.");
   status("Đang tải ảnh mới lên kho ảnh ALI…");
   const result=await callApi("/api/upload","POST",{mime:match[1],data:match[2]});
   if(!result.path)throw Error("API không trả về đường dẫn ảnh.");
   imageMap.set(image,result.path);return result.path;
  };
  approved.spotlight.image=await upload(approved.spotlight.image);
  for(const item of approved.gallery.items)item.src=await upload(item.src);
  status("Đang xuất bản nội dung trang chủ…");
  const result=await callApi("/api/publish","POST",{baseSha:baselineSha,content:approved});
  if(!result.ok)throw Error("Máy chủ không xác nhận xuất bản.");
  baselineSha=result.sha;published=normalize(result.content);
  draft=copy(published);localDraftExists=false;
  try{localStorage.removeItem(DRAFT_KEY);}catch(_){}
  fillFields();renderImages();pushPreview();status("Đã gửi bản cập nhật lên GitHub");
  toast("Đã xuất bản mã dữ liệu lên GitHub. Trang công khai sẽ cập nhật sau khi GitHub Pages triển khai.");
  $("api-status").textContent="✓ Commit GitHub: "+(result.commit||"đã ghi");
 }catch(err){
  status("Xuất bản chưa hoàn tất");toast("Chưa xuất bản được: "+err.message,true);
  if(err.message==="CONFLICT_REFRESH_REQUIRED"){$("publish-note").textContent="Nội dung đã bị thay đổi ở nơi khác. Hãy tải lại trang sau khi lưu bản nháp để đồng bộ.";baselineSha="";}
 }finally{working=false;syncPublishState();}
});
fillFields();renderImages();syncPublishState();status(localDraftExists?"Đang tiếp tục bản nháp cũ":"Bản nháp trên trình duyệt");
if(workerEndpoint){$("api-status").textContent="Đã lưu URL API. Bấm Kiểm tra kết nối để xác nhận.";}
})();