#!/usr/bin/env node
'use strict';
/* ALI-CINEMA-STD-01 — checks every catalog entry; new films require complete QA.
   Existing IDs are grandfathered for migrations only and marked as unreviewed. */
const fs=require('node:fs');
const path=require('node:path');
const cp=require('node:child_process');
const root=path.resolve(__dirname,'..');
const errors=[],warnings=[];
const fail=(id,msg)=>errors.push(id+': '+msg);
const warn=(id,msg)=>warnings.push(id+': '+msg);
function read(rel){return JSON.parse(fs.readFileSync(path.join(root,rel),'utf8'))}
function present(s){return typeof s==='string'&&s.trim().length>0}
function resolveLocal(url,folder,id,label){
 if(!present(url)||!url.startsWith('./'+folder+'/')||url.includes('..')||url.includes('://')||url.includes('#')){
  fail(id,label+' must be local ./'+folder+'/ path');return null;
 }
 const clean=url.split('?')[0];
 const absolute=path.resolve(root,clean);
 if(!absolute.startsWith(root+path.sep)){fail(id,'Invalid path '+url);return null}
 if(!fs.existsSync(absolute)){fail(id,'Missing '+label+': '+clean);return null}
 return absolute;
}
function checkTranslationReview(id,movie,d,editorialRequired){
 const r=d.translationReview;
 // Fixed migration exception: existing unreviewed films remain available, not certified.
 const required=!contextBaselineIds.has(id)||d.status==='reviewed'||movie.subtitleStatus==='reviewed';
 // Explicit one-time public preview authorized by ALI on 2026-12-14.
 // This is NOT a contextual review or a precedent for future films.
 const authorizedBatch=new Set(['tmnt-history-of-the-turtles','harry-potter-sorcerers-stone-sorting','believe-in-the-value-of-gratitude','strong-girl-bong-soon-im-very-strong']);
 const batchPreview=authorizedBatch.has(id)&&!editorialRequired&&d.status==='machine_transcript_bilingual_unreviewed'&&movie.subtitleStatus==='machine_transcript_bilingual_unreviewed'&&movie.qa?.stage==='public_preview_pending_editorial_review'&&movie.qa?.publicPreviewExplicitlyApproved===true&&movie.qa?.previewException==='ali-four-movies-20261214';
 if(batchPreview){
  warn(id,'Explicit one-time public preview: full context and source-audio review pending; not certified under v1.1');
 }
 const report=required&&!batchPreview?fail:warn;
 if(!r||typeof r!=='object'||Array.isArray(r)){
  report(id,'Missing v1.1 contextual translation review');return;
 }
 const stages=['context_edit_from_existing_english_transcript','reviewed_with_source_audio'];
 if(!stages.includes(r.stage))report(id,'Contextual translation review incomplete');
 if(r.checkedCueCount!==d.cues.length)report(id,'Context review must cover all '+d.cues.length+' cues');
 if(typeof r.audioVerified!=='boolean')report(id,'audioVerified must be boolean');
 if(!Array.isArray(r.unresolvedCueNumbers)||r.unresolvedCueNumbers.some(n=>!Number.isInteger(n)||n<1||n>d.cues.length)||new Set(r.unresolvedCueNumbers||[]).size!==(r.unresolvedCueNumbers||[]).length){
  report(id,'Invalid unresolved cue list');
 }else if(r.unresolvedCueNumbers.length)report(id,r.unresolvedCueNumbers.length+' unresolved subtitle cues; review source audio');
 const qaMarker=/\[(?:[^\]]*?(?:cần nghe lại|cần đối chiếu|chưa rõ|cần xác nhận|cần kiểm tra)[^\]]*)\]/iu;
 const marked=d.cues.filter(c=>qaMarker.test(String(c.en||''))||qaMarker.test(String(c.vi||''))).length;
 if(marked)report(id,marked+' cues contain internal review notes');
 if(r.audioVerified===true&&r.stage!=='reviewed_with_source_audio')report(id,'Audio verification and review stage disagree');
 if(r.stage==='reviewed_with_source_audio'&&r.audioVerified!==true)report(id,'Source audio review requires audioVerified=true');
 if(required&&!batchPreview){
  if(!present(r.reviewedBy)||!/^\d{4}-\d{2}-\d{2}$/.test(r.reviewedAt||''))fail(id,'Missing actual contextual reviewer or review date');
  const finalReview=editorialRequired||d.status==='reviewed'||movie.subtitleStatus==='reviewed';
  if(finalReview){
   if(r.stage!=='reviewed_with_source_audio'||r.audioVerified!==true)fail(id,'Full approval requires verification against source audio');
   if(d.status!=='reviewed'||movie.subtitleStatus!=='reviewed')fail(id,'Full approval requires reviewed status in both caption and catalog');
   if(['rightsConfirmed','englishReviewed','vietnameseReviewed','timingsReviewed','desktopMobileTested'].some(k=>movie.qa?.[k]!==true)||!/^\d{4}-\d{2}-\d{2}$/.test(movie.qa?.approvedAt||''))fail(id,'Full approval requires all QA confirmations and approval date');
  }else if(movie.qa?.publicPreviewExplicitlyApproved!==true){
   fail(id,'Public preview requires explicit administrator approval');
  }
 }
}
function checkCaption(id,movie,strict){
 const file=resolveLocal(movie.captions,'captions',id,'caption');
 if(!file)return;
 let d;try{d=JSON.parse(fs.readFileSync(file,'utf8'))}catch(e){fail(id,'Bad caption JSON: '+e.message);return}
 if(!Array.isArray(d.cues)||!d.cues.length){fail(id,'Missing subtitle cues');return}
 if(strict&&d.status!=='reviewed')fail(id,'Captions require editorial status=reviewed');
 if(!strict&&d.status!=='reviewed')warn(id,'Subtitles are not human-reviewed; editorial approval pending');
 if(Number.isFinite(d.duration)&&Number.isFinite(movie.durationSeconds)&&Math.abs(d.duration-movie.durationSeconds)>1)fail(id,'Subtitle length mismatch');
 let prev=-1,overlaps=0;
 for(let n=0;n<d.cues.length;n++){
  const c=d.cues[n];
  if(!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.end<=c.start||c.end>(movie.durationSeconds||d.duration||1e6)+1){fail(id,'Invalid subtitle time at cue '+(n+1));break}
  if(c.start<prev){fail(id,'Captions not sorted at cue '+(n+1));break}
  if(!present(c.en)||!present(c.vi)){fail(id,'Missing EN/VI at cue '+(n+1));break}
  if(c.end-c.start<0.15)warn(id,'Cue '+(n+1)+' is very short');
  if(n>0&&d.cues[n-1].end>c.start+0.3)overlaps++;
  prev=c.start;
 }
 if(overlaps)warn(id,overlaps+' subtitle overlaps need checking');
 checkTranslationReview(id,movie,d,strict);
}
function checkMedia(id,movie){
 const video=resolveLocal(movie.source.url,'media',id,'MP4');
 if(!video)return;
 if(!video.endsWith('.mp4'))fail(id,'Source must be MP4');
 const size=fs.statSync(video).size;
 if(size>=90*1024*1024)fail(id,'MP4 is >= 90 MiB (GitHub Pages limit)');
 let info;
 try{info=JSON.parse(cp.execFileSync('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_type,codec_name,pix_fmt,width,height','-of','json',video],{encoding:'utf8',timeout:20000}))}
 catch(e){fail(id,'ffprobe failed: '+e.message);return}
 const streams=info.streams||[];
 const v=streams.find(s=>s.codec_type==='video'),a=streams.find(s=>s.codec_type==='audio');
 if(!v||v.codec_name!=='h264'||!['yuv420p','yuvj420p'].includes(v.pix_fmt))fail(id,'Video must be H.264 8-bit 4:2:0 (yuv420p/yuvj420p)');
 if(!a||a.codec_name!=='aac')fail(id,'Audio must be AAC');
 if(v&&(v.width>1920||v.height>1080))fail(id,'Video must be 1080p or smaller');
 if(v&&(v.width>1280||v.height>720))warn(id,'1080p high-quality MP4: verify fast playback, seek and total Pages repository size');
 if(Number.isFinite(movie.durationSeconds)&&Math.abs(Number(info.format?.duration)-movie.durationSeconds)>2)fail(id,'MP4 duration mismatch');
 const buf=Buffer.alloc(Math.min(262144,size));
 const fd=fs.openSync(video,'r');
 try{const count=fs.readSync(fd,buf,0,buf.length,0);if(!buf.subarray(0,count).includes(Buffer.from('moov')))warn(id,'MP4 moov metadata not at start; use +faststart')}
 finally{fs.closeSync(fd)}
}
let catalog,baseline,contextBaseline;
try{catalog=read('ali-movies.json');baseline=read('docs/ALI_MOVIE_LEGACY_BASELINE.json');contextBaseline=read('docs/ALI_SUBTITLE_CONTEXT_BASELINE.json')}
catch(e){console.error('FAIL: Cannot load catalog/baseline',e.message);process.exit(1)}
if(!Array.isArray(catalog.movies)||!Array.isArray(baseline.movies)){console.error('FAIL: Invalid catalog');process.exit(1)}
if(!Array.isArray(contextBaseline.movieIds)||contextBaseline.movieIds.length!==34||new Set(contextBaseline.movieIds).size!==34){console.error('FAIL: Invalid fixed v1.1 context baseline');process.exit(1)}
const contextBaselineIds=new Set(contextBaseline.movieIds);
const legacyIds=new Set(baseline.movies.map(m=>m.id));
const seen=new Set();
let newCount=0,oldCount=0;
for(const m of catalog.movies){
 const id=m?.id||'UNKNOWN';
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))fail(id,'Invalid slug');
 if(seen.has(id))fail(id,'Duplicate film ID');
 seen.add(id);
 const legacy=legacyIds.has(id);
 if(legacy)oldCount++;else newCount++;
 const strict=!legacy; // New movie file/format/path validation stays strict in previews too.
 const publicPreview=strict&&m.qa?.stage==='public_preview_pending_editorial_review'&&m.qa?.videoTechnicalChecked===true;
 const editorialRequired=strict&&!publicPreview;
 for(const f of ['title','description','category','duration'])if(!present(m[f]))fail(id,'Missing '+f);
 const p=m.presentation||{};
 if(!legacy&&(p.hideSourceLink!==true||p.background!=='film-blur'||p.layout!=='video-left-captions-right'))fail(id,'Must use default ALI presentation');
 const duration=/^(\d{2,}):([0-5]\d)$/.exec(m.duration||'');
 if(!duration)fail(id,'duration must be mm:ss');
 if(!legacy&&!Number.isFinite(m.durationSeconds))fail(id,'durationSeconds required');
 if(duration&&Number.isFinite(m.durationSeconds)&&Math.abs(+duration[1]*60 + +duration[2]-m.durationSeconds)>1)fail(id,'Duration label mismatch');
 if(legacy&&m.source?.type==='drive'){
  warn(id,'Legacy Drive iframe cannot synchronize. Upgrade to HTML5 before claiming standard compliance');
  continue;
 }
 if(legacy&&m.source?.type==='chunked'){
  warn(id,'Legacy chunked source; not a template for new entries');
  continue;
 }
 if(m.source?.type!=='url'){fail(id,'New/synchronized movies must use HTML5 source.type=url');continue}
 if(strict){
  // Every NEW movie uses its own source, image and caption paths; no cross-film reuse.
  if(m.source.url!=='./media/'+id+'/video.mp4')
   fail(id,'Source must equal ./media/'+id+'/video.mp4');
  if(!/^\.\/media\/[a-z0-9-]+\/poster\.(jpg|jpeg|png|webp)$/.test(m.poster||'')||
     !m.poster.startsWith('./media/'+id+'/'))
   fail(id,'Poster must be a real frame in ./media/'+id+'/poster.*');
  if(m.captions!=='./captions/'+id+'.json')
   fail(id,'Caption path must equal ./captions/'+id+'.json');
  if(m.driveId)fail(id,'Do not publish source Drive ID');
  const qa=m.qa||{};
  if(publicPreview){
   warn(id,'PUBLIC PREVIEW only: editorial captions, display on mobile and content rights are NOT approved; do not call this film ALI-CINEMA-STD-01 certified');
  }else{
   for(const field of ['rightsConfirmed','englishReviewed','vietnameseReviewed','timingsReviewed','desktopMobileTested'])if(qa[field]!==true)fail(id,'QA approval missing: '+field);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(qa.approvedAt||''))fail(id,'QA date missing');
  }
 }
 resolveLocal(m.poster,'media',id,'poster');
 checkMedia(id,m);
 checkCaption(id,m,editorialRequired);
 if(legacy&&!m.qa?.approvedAt)warn(id,'Migrated legacy entry: human editorial and device QA still required');
}
for(const w of warnings)console.warn('WARN',w);
for(const e of errors)console.error('FAIL',e);
console.log('ALI-CINEMA-STD-01 v1.1:',catalog.movies.length,'movies,',newCount,'new,',oldCount,'legacy,',errors.length,'errors,',warnings.length,'warnings');
if(errors.length)process.exitCode=1;
