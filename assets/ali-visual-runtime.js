/* ALI Visual Editor · public view adapter
   Reads approved content JSON, never evaluates remote HTML.
   In edit preview only, receives same-origin draft messages.
 */
(()=>{
"use strict";
const EDIT = new URLSearchParams(location.search).get("ali_editor")==="1" && window.parent!==window;
const DEFAULT = {
 version:1,hero:{description:""},spotlight:{enabled:false,title:"Cùng ALI khám phá thế giới",description:"",image:"",alt:""},
 gallery:{enabled:true,title:"KHOẢNH KHẮC TẠI ALI",subtitle:"Những câu chuyện từ lớp học, sinh viên và sự kiện ALI.",items:[]}
};
const root=document.querySelector("#home");
if(!root)return;
const safeURL=u=>{
 if(typeof u!=="string"||u.length>5000000)return "";
 if(EDIT&&(u.startsWith("blob:")||u.startsWith("data:image/")))return u;
 if(/^\/assets\/ali-editor\/uploads\/[a-zA-Z0-9_./-]+\.(?:jpe?g|png|webp)$/i.test(u)&&!u.includes(".."))return u;
 if(/^https:\/\/(?:images\.unsplash\.com|res\.cloudinary\.com)\/[^\s"'<>]+$/i.test(u))return u;
 return "";
};
const el=(name,attrs={},text)=>{
 const n=document.createElement(name);
 for(const [k,v] of Object.entries(attrs)){if(k==="class")n.className=v;else if(k==="dataset"){for(const [a,b] of Object.entries(v))n.dataset[a]=b;}else n.setAttribute(k,v);}
 if(text!==undefined)n.textContent=text;return n;
};
const attach=(parent,...children)=>{children.filter(Boolean).forEach(n=>parent.appendChild(n));return parent;};
function clean(raw){
 const data=raw&&typeof raw==="object"?raw:{};
 const s=raw&&raw.spotlight||{},g=raw&&raw.gallery||{},h=raw&&raw.hero||{};
 const str=(v,l=200)=>typeof v==="string"?v.slice(0,l):"";
 return {
  hero:{description:str(h.description,450)},
  spotlight:{enabled:!!s.enabled,title:str(s.title,120),description:str(s.description,400),image:safeURL(s.image),alt:str(s.alt,160)},
  gallery:{enabled:g.enabled!==false,title:str(g.title,130)||DEFAULT.gallery.title,subtitle:str(g.subtitle,400),
   items:(Array.isArray(g.items)?g.items:[]).slice(0,30).filter(x=>x&&typeof x==="object").map((x,i)=>({
    id:/^[a-zA-Z0-9_-]{1,64}$/.test(String(x.id))?String(x.id):"item"+i,
    src:safeURL(x.src),alt:str(x.alt,160),caption:str(x.caption,150)
   })).filter(x=>x.src)}
 };
}
function visual(node,key){if(EDIT)node.setAttribute("data-ali-visual",key);return node;}
let announced=false;
function render(raw){
 const data=clean(raw);
 const existing=document.getElementById("ali-cms-media");
 if(existing)existing.remove();
 const description=root.querySelector(".hero-desc");
 if(description){
  if(!description.dataset.aliOriginal)description.dataset.aliOriginal=description.textContent;
  description.textContent=data.hero.description||description.dataset.aliOriginal;
  visual(description,"hero-description");
 }
 const section=el("section",{id:"ali-cms-media",class:"ali-cms-media"});
 const inside=el("div",{class:"ali-cms-container"});
 let content=false;
 if(data.spotlight.enabled||EDIT){
  const hero=el("div",{class:"ali-cms-spotlight"+(!data.spotlight.enabled?" ali-cms-disabled-preview":"")});
  if(EDIT&&!data.spotlight.enabled)hero.appendChild(el("span",{class:"ali-cms-hidden-label"},"Đang ẩn khi xuất bản"));
  const media=el("div",{class:"ali-cms-spotlight-picture"});
  if(data.spotlight.image){
   const img=el("img",{src:data.spotlight.image,alt:data.spotlight.alt||"Hình ảnh ALI English",loading:"lazy",decoding:"async"});
   visual(img,"spotlight-image");media.appendChild(img);
  }else if(EDIT){visual(media,"spotlight-image");media.appendChild(el("span",{},"＋ Chèn ảnh nổi bật"));}
  const copy=el("div",{class:"ali-cms-spotlight-copy"});
  attach(copy,el("span",{class:"ali-cms-eyebrow"},"ALI ENGLISH · HÌNH ẢNH NỔI BẬT"),
    visual(el("h2",{},data.spotlight.title||"Thêm tiêu đề ảnh"),"spotlight-title"),
    visual(el("p",{},data.spotlight.description||"Thêm đoạn giới thiệu cho ảnh nổi bật."),"spotlight-description"));
  hero.append(media,copy);inside.appendChild(hero);content=true;
 }
 if((data.gallery.enabled&&data.gallery.items.length)||EDIT){
  const block=el("div",{class:"ali-cms-gallery-wrap"});
  const head=el("div",{class:"ali-cms-gallery-head"});
  attach(head,
   el("span",{class:"ali-cms-eyebrow"},"ALI ACADEMY · PHOTO GALLERY"),
   visual(el("h2",{},data.gallery.title),"gallery-title"),
   visual(el("p",{},data.gallery.subtitle),"gallery-subtitle")
  );
  block.appendChild(head);
  const grid=el("div",{class:"ali-cms-gallery-grid"});
  data.gallery.items.forEach((it)=>{
   const card=el("figure",{class:"ali-cms-gallery-card"});
   const img=visual(el("img",{src:it.src,alt:it.alt||it.caption||"Ảnh hoạt động ALI",loading:"lazy",decoding:"async"}),"gallery-image:"+it.id);
   const cap=visual(el("figcaption",{},it.caption||"Thêm chú thích ảnh"),"gallery-caption:"+it.id);
   card.append(img,cap);grid.appendChild(card);
  });
  if(EDIT)grid.appendChild(visual(el("div",{class:"ali-cms-empty-tile"},"＋ Chèn thêm ảnh"),"gallery-add"));
  block.appendChild(grid);inside.appendChild(block);content=true;
 }
 if(content){section.appendChild(inside);root.insertAdjacentElement("afterend",section);}
 if(EDIT){
  document.documentElement.classList.add("ali-cms-edit-preview");
  if(!announced&&window.parent&&window.parent!==window){announced=true;window.parent.postMessage({type:"ALI_EDITOR_READY"},location.origin);}
 }
}
window.ALIVisualContent={render,clean};
if(EDIT){
 window.addEventListener("message",ev=>{
  if(ev.origin!==location.origin||ev.source!==window.parent)return;
  if(ev.data&&ev.data.type==="ALI_EDITOR_DRAFT")render(ev.data.content);
 });
 document.addEventListener("click",ev=>{
  const node=ev.target.closest("[data-ali-visual]");
  if(node){
   ev.preventDefault();ev.stopPropagation();
   window.parent.postMessage({type:"ALI_EDITOR_SELECT",key:node.dataset.aliVisual},location.origin);
   return;
  }
  // Preview is not a live test session; do not navigate or submit from the iframe.
  if(ev.target.closest("a,button,[data-open-exam]")){ev.preventDefault();ev.stopPropagation();}
 },true);
}
fetch("/data/ali-visual-content.json?fetch="+Date.now(),{credentials:"same-origin",cache:"no-store"})
 .then(r=>{if(!r.ok)throw Error("content not found");return r.json();})
 .then(content=>{render(content);if(EDIT)window.parent.postMessage({type:"ALI_EDITOR_PUBLISHED",content},location.origin);})
 .catch(()=>{render(DEFAULT);if(EDIT)window.parent.postMessage({type:"ALI_EDITOR_PUBLISHED",content:DEFAULT},location.origin);});
})();