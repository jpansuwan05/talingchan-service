/* Adaptive OCR v1.3.1. All pixels stay in the browser. Validated baseline remains authoritative. */
(function(root){
'use strict';
const VERSION='1.3.1';
const zones={name:[.015,.16,.65,.32],nameLine:[.015,.185,.58,.275],service:[.015,.34,.64,.44],date:[.64,.36,.99,.49],dateWide:[.61,.30,.99,.53],times:[.50,.40,.79,.59],car:[.015,.67,.58,.84],carLine:[.015,.72,.49,.82],route:[.015,.40,.81,.61],train:[.015,.34,.18,.44],departure:[.53,.405,.75,.49],arrival:[.53,.475,.75,.56],dateRed:[.68,.34,.99,.47],timesRed:[.49,.405,.80,.59]};
// Find a large connected, light, low-saturation paper region. Conservative: skip uncertain geometry.
function findColorPaper(source){
 const scale=Math.min(1,360/Math.max(source.width,source.height)),w=Math.round(source.width*scale),h=Math.round(source.height*scale);
 if(w<60||h<60)return null;
 const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,w,h);
 const rgba=ctx.getImageData(0,0,w,h).data,mask=new Uint8Array(w*h),queue=new Int32Array(w*h);
 for(let i=0;i<mask.length;i++){const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);if(lo>=105&&hi-lo<=Math.max(32,hi*.24))mask[i]=1;}
 let best=null;
 for(let i=0;i<mask.length;i++)if(mask[i]){
  let head=0,tail=1,x0=w,y0=h,x1=0,y1=0;queue[0]=i;mask[i]=0;
  while(head<tail){const q=queue[head++],x=q%w,y=(q/w)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
   if(x>0&&mask[q-1]){mask[q-1]=0;queue[tail++]=q-1;}if(x<w-1&&mask[q+1]){mask[q+1]=0;queue[tail++]=q+1;}if(y>0&&mask[q-w]){mask[q-w]=0;queue[tail++]=q-w;}if(y<h-1&&mask[q+w]){mask[q+w]=0;queue[tail++]=q+w;}
  }
  const bw=x1-x0+1,bh=y1-y0+1,area=bw*bh,fill=tail/area,ratio=bw/bh;
  if(bw<w*.38||bh<h*.36||ratio<1.08||ratio>2.1||fill<.53||area<w*h*.19)continue;
  if(!best||tail>best.count)best={x0,y0,x1,y1,count:tail,fill};
 }
 if(!best)return null;
 const x=Math.max(0,Math.floor(best.x0/scale)),y=Math.max(0,Math.floor(best.y0/scale));
 return {x,y,w:Math.min(source.width-x,Math.ceil((best.x1+1)/scale)-x),h:Math.min(source.height-y,Math.ceil((best.y1+1)/scale)-y),fill:best.fill};
}
// Conservative axis-aligned edge fallback. Uses contrast across each proposed side,
// not brightness alone. Reject weak or competing rectangles instead of guessing.
function findEdgePaper(source){
 const scale=Math.min(1,420/Math.max(source.width,source.height)),w=Math.round(source.width*scale),h=Math.round(source.height*scale);
 if(w<60||h<60)return null;
 const c=document.createElement('canvas');c.width=w;c.height=h;const cx=c.getContext('2d',{willReadFrequently:true});cx.drawImage(source,0,0,w,h);
 const a=cx.getImageData(0,0,w,h).data,g=new Float32Array(w*h);
 for(let i=0;i<g.length;i++)g[i]=.299*a[4*i]+.587*a[4*i+1]+.114*a[4*i+2];
 const gx=new Float32Array(w*h),gy=new Float32Array(w*h);
 for(let y=3;y<h-3;y++)for(let x=3;x<w-3;x++){const i=y*w+x;gx[i]=Math.abs((g[i+1]+g[i+2]-g[i-1]-g[i-2])/2);gy[i]=Math.abs((g[i+w]+g[i+2*w]-g[i-w]-g[i-2*w])/2);}
 // Prefix sums of thresholded edge strength for fast interval scoring.
 const vx=Array.from({length:w},()=>new Float32Array(h+1)),hy=Array.from({length:h},()=>new Float32Array(w+1));
 for(let x=3;x<w-3;x++)for(let y=3;y<h-3;y++){let q=0;for(let d=-2;d<=2;d++)q=Math.max(q,gx[y*w+x+d]);vx[x][y+1]=Math.min(1,q/22);}
 for(let y=3;y<h-3;y++)for(let x=3;x<w-3;x++){let q=0;for(let d=-2;d<=2;d++)q=Math.max(q,gy[(y+d)*w+x]);hy[y][x+1]=Math.min(1,q/22);}
 for(const r of vx)for(let i=1;i<r.length;i++)r[i]+=r[i-1];for(const r of hy)for(let i=1;i<r.length;i++)r[i]+=r[i-1];
 function peaks(arr,n){const ranked=arr.map((r,i)=>({i,s:r[r.length-1]})).filter(o=>o.i>=4&&o.i<n-4).sort((a,b)=>b.s-a.s);const out=[];for(const o of ranked){if(out.every(x=>Math.abs(x-o.i)>5))out.push(o.i);if(out.length>=36)break;}return out.sort((a,b)=>a-b);}
 const xs=peaks(vx,w),ys=peaks(hy,h);let best=null;
 for(let l=0;l<xs.length;l++)for(let r=l+1;r<xs.length;r++){const x0=xs[l],x1=xs[r],bw=x1-x0;if(bw<w*.32)continue;
 for(let t=0;t<ys.length;t++)for(let b=t+1;b<ys.length;b++){const y0=ys[t],y1=ys[b],bh=y1-y0,ratio=bw/bh,area=bw*bh/(w*h);if(ratio<1.12||ratio>1.9||area<.14||area>.93)continue;
 const sides=[(vx[x0][y1]-vx[x0][y0])/bh,(vx[x1][y1]-vx[x1][y0])/bh,(hy[y0][x1]-hy[y0][x0])/bw,(hy[y1][x1]-hy[y1][x0])/bw];
 const avg=sides.reduce((a,b)=>a+b,0)/4,min=Math.min(...sides);if(avg<.38||min<.19)continue;
 // Prefer broad, coherent edges; penalize deviations from common ticket ratio.
 let contrast=0;const step=5;
 for(const [x,dir] of [[x0,1],[x1,-1]]){let v=0,n=0;for(let y=y0+4;y<y1-4;y+=3){if(x-step<0||x+step>=w)continue;v+=g[y*w+x+step*dir]-g[y*w+x-step*dir];n++;}contrast+=Math.min(1,Math.abs(v/Math.max(n,1))/22);}
 for(const [y,dir] of [[y0,1],[y1,-1]]){let v=0,n=0;for(let x=x0+4;x<x1-4;x+=3){if(y-step<0||y+step>=h)continue;v+=g[(y+step*dir)*w+x]-g[(y-step*dir)*w+x];n++;}contrast+=Math.min(1,Math.abs(v/Math.max(n,1))/22);}
 const score=avg+min*.45+area*1.0-Math.abs(ratio-1.33)*.5+contrast*.40;
 if(!best||score>best.score)best={x0,x1,y0,y1,score,avg,min};
 }}
 if(!best||best.score<2.0)return null;
 const {x0,x1,y0,y1}=best,bw=x1-x0,bh=y1-y0;
 // Conservative padding covers slight skew and shadows on outer edges.
 const x=Math.max(0,Math.floor((x0-bw*.045)/scale)),y=Math.max(0,Math.floor((y0-bh*.045)/scale));
 return {x,y,w:Math.min(source.width-x,Math.ceil((x1+bw*.045+1)/scale)-x),h:Math.min(source.height-y,Math.ceil((y1+bh*.085+1)/scale)-y),method:'edge',edgeScore:best.score};
}
function findPaper(source){const p=findColorPaper(source);return p?{...p,method:'color'}:findEdgePaper(source);}
function regionCanvas(source,box,key,original=null){
 const [a,b,c,d]=zones[key];const x=box.x+box.w*a,y=box.y+box.h*b,w=box.w*(c-a),h=box.h*(d-b);
 const raw=original?.image,rot=((original?.rotation||0)%360+360)%360,swap=rot===90||rot===270;
 const density=raw?Math.min((swap?raw.naturalHeight:raw.naturalWidth)/source.width,(swap?raw.naturalWidth:raw.naturalHeight)/source.height):1;
 const scale=Math.min(1400/w,650/h,Math.max(1,Math.min(2.5,Math.max(density,1000/w)))),pad=12,cv=document.createElement('canvas');cv.width=Math.round(w*scale)+pad*2;cv.height=Math.round(h*scale)+pad*2;
 const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);
 if(raw){
  // Draw only the requested region into a small canvas from original pixels (no full-resolution duplicate).
  ctx.save();ctx.beginPath();ctx.rect(pad,pad,cv.width-pad*2,cv.height-pad*2);ctx.clip();ctx.translate(pad,pad);ctx.scale((cv.width-pad*2)/w,(cv.height-pad*2)/h);ctx.translate(-x,-y);ctx.translate(source.width/2,source.height/2);ctx.rotate(rot*Math.PI/180);const rw=swap?source.height:source.width,rh=swap?source.width:source.height;ctx.drawImage(raw,-rw/2,-rh/2,rw,rh);ctx.restore();
 }else ctx.drawImage(source,x,y,w,h,pad,pad,cv.width-pad*2,cv.height-pad*2);
 // Lighten saturated red/blue ink only in supplemental regions, then gentle grayscale contrast.
 const im=ctx.getImageData(0,0,cv.width,cv.height),p=im.data;
 for(let i=0;i<p.length;i+=4){const r=p[i],g=p[i+1],b=p[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);let v=.299*r+.587*g+.114*b;if(key==='timesRed'){v=Math.max(v,r);if(b-r>28&&b-g>15)v=Math.max(v,b*.94);}else if(r-g>12&&r-b>10)v=Math.max(v,r);else if(hi-lo>38&&hi>105)v=Math.max(v,hi*.95);v=Math.max(0,Math.min(255,(v-128)*1.24+145));p[i]=p[i+1]=p[i+2]=v;}
 ctx.putImageData(im,0,0);return cv;
}
function digits(s){return String(s||'').replace(/[๐-๙]/g,c=>String('๐๑๒๓๔๕๖๗๘๙'.indexOf(c)));}
function nameCandidate(text){
 const lines=String(text||'').split(/\r?\n/);
 const candidates=lines.map(l=>({raw:l,value:root.cleanNameCandidate(l)})).filter(x=>x.value);
 const titled=candidates.filter(x=>/^[|:;=\s-]*(?:นางสาว|นาย|นาง|เด็กชาย|เด็กหญิง)/.test(x.raw));
 const unique=[...new Set((titled.length?titled:candidates).map(x=>x.value))];return unique.length===1?unique[0]:'';
}
function clocks(text){return [...digits(text).matchAll(/(?:^|[^\d])([01]?\d|2[0-3])\s*[:.]\s*([0-5]\d)(?!\d)/g)].map(m=>m[1].padStart(2,'0')+':'+m[2]);}
// Conservative time pair: two explicit clocks, in distinct lines in journey order.
// A role label is necessary for a suggestion; both labels for automatic edge recovery.
// Never repair missing clock punctuation, infer digits, or use sale timestamps.
function timePair(text){
 const lines=digits(text).split(/\r?\n/), found=[];
 const dep=/(?:ออก(?:จาก)?|departure|dep\.?)/i,arr=/(?:ถึง|ถง|arrival|arr\.?)/i;
 for(let i=0;i<lines.length;i++){
  const line=lines[i],cs=clocks(line);
  if(!cs.length)continue;
  if(cs.length!==1||/\d{1,2}\s*\/\s*\d{1,2}\s*\/\s*\d{2,4}/.test(line))return null;
  const d=dep.test(line),a=arr.test(line);if(d&&a)return null;
  found.push({value:cs[0],role:d?'departure':a?'arrival':'',line:i});
 }
 if(found.length!==2||found[0].value===found[1].value||found[0].role==='arrival'||found[1].role==='departure'||(!found[0].role&&!found[1].role))return null;
 return {departure:found[0].value,arrival:found[1].value,bothLabels:found[0].role==='departure'&&found[1].role==='arrival'};
}
function timeRecovery(passes,merged){
 const pairPasses=passes.filter(p=>['times','timesRed'].includes(p.key)&&Number.isFinite(p.confidence)&&p.confidence>=50).map(p=>({pass:p,pair:timePair(p.text)})).filter(p=>p.pair);
 if(!pairPasses.length)return {suggestions:{},confirmed:{}};
 const first=pairPasses[0].pair;
 if(pairPasses.some(({pair:p})=>p.departure!==first.departure||p.arrival!==first.arrival))return {suggestions:{},confirmed:{},conflict:true};
 if((merged.departure&&merged.departure!==first.departure)||(merged.arrival&&merged.arrival!==first.arrival))return {suggestions:{},confirmed:{},conflict:true};
 const suggestions={};for(const k of ['departure','arrival'])if(!merged[k])suggestions[k]=first[k];
 // Only auto-fill if both separate passes agree and one is well-supported by both role labels.
 const strong=pairPasses.find(({pass,pair})=>pass.confidence>=75&&pair.bothLabels);
 const distinct=new Set(pairPasses.map(({pass})=>pass.key));
 if(strong&&distinct.size>=2)return {suggestions:{},confirmed:suggestions,confidence:strong.pass.confidence};
 return {suggestions,confirmed:{}};
}
function candidate(key,text,p){
 if(key==='name'||key==='nameLine')return {name:nameCandidate(text)};
 if(key==='service'){const h=String(text||'').split(/\r?\n/).map(root.serviceFromLine).filter(Boolean);const u=[...new Set(h.map(JSON.stringify))];return u.length===1?JSON.parse(u[0]):{};}
 if(key==='route'){const r=root.parseTicket(text);return {origin:r.origin,destination:r.destination,departure:r.departure,arrival:r.arrival};}
 if(key==='date'||key==='dateWide'||key==='dateRed'){
  // Only printed travel-date format, within the journey area. Never use sale timestamps or guess Latin month labels.
  const dates=new Set();
  for(const line of digits(text).split(/\r?\n/)){
   const t=line.trim();
   if(/\d{1,2}\s*\/\s*\d{1,2}\s*\/\s*\d{2,4}|\d{1,2}[:.]\d{2}/.test(t))continue;
   const matches=[...t.matchAll(/(?:^|[^0-9])([0-3]?\d)\s*([ก-ฮ][ก-๙.,\s]{0,20}?)\s*(\d{4})(?!\d)/g)];
   for(const m of matches){
    // OCR may print a comma instead of the period in a Thai month abbreviation.
    // Restrict normalization to the extracted Thai month token, not the whole line.
    let month=m[2].trim().replace(/,/g,'.');
    // Remove only stray Thai vowel/tone marks from the observed November abbreviation, not other months.
    if(month.replace(/[.\s\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g,'')==='พย')month='พ.ย.';
    const iso=root.parseThaiDate(m[1]+' '+month+' '+m[3]);if(iso)dates.add(iso);
   }
  }
  return {date:dates.size===1?[...dates][0]:''};
 }
 if(key==='car'||key==='carLine')return {car:root.parseCoach(text)};
 if(key==='train'){const t=digits(text).trim();const m=t.match(/^(\d{1,4})(?:\s|$)/);return m&&Number(m[1])>0?{train:String(Number(m[1]))}:{};}
 if(key==='departure'||key==='arrival'){const found=[...new Set(clocks(text))];return found.length===1?{[key]:found[0]}:{};}
 if(key==='times'||key==='timesRed'){
  // Need two distinct, ordered clock readings from the ticket's time block. Never invent punctuation or digits.
  const found=clocks(text);if(found.length!==2||found[0]===found[1]||(p.departure&&p.departure!==found[0])||(p.arrival&&p.arrival!==found[1]))return {};
  return {departure:found[0],arrival:found[1]};
 }return {};
}
function ticketEvidence(b,raw){
 const header=/การรถไฟแห่งประเทศไทย|รถไฟแห่งประเทศไทย/.test(raw),ticket=/รหัสตั๋ว|ใบเสร็จรับเงิน|ตั๋วโดยสาร|ตัวโดยสาร/.test(raw),route=!!(b.origin&&b.destination&&b.departure&&b.arrival);
 return !!((b.train&&b.klass&&(b.origin||b.destination))||(header&&ticket&&(route||b.train||b.car))||(ticket&&route&&b.car));
}
function planJobs(b,raw){const jobs=[];if(!b.train||!b.klass)jobs.push('service');if(!b.train)jobs.push('train');if(!b.date)jobs.push('date');if(!b.origin||!b.destination)jobs.push('route');if(!b.departure||!b.arrival)jobs.push('times','timesRed');if(!b.departure)jobs.push('departure');if(!b.arrival)jobs.push('arrival');if(!b.name)jobs.push('name');if(!b.car&&!root.noReservedSeat(raw))jobs.push('car');return jobs;}
async function refine(source,baseline,worker,{enabled=true,onProgress=()=>{},isActive=()=>true,rawText='',original=null,paperOverride=null}={}){
 const merged={...baseline},passes=[],origins=Object.fromEntries(Object.entries(baseline).filter(([,v])=>v).map(([k])=>[k,'baseline']));
 const evidence=Object.fromEntries(Object.keys(origins).map(k=>[k,{source:'baseline',ocrConfidence:null}]));
 const noSeat=!baseline.car&&root.noReservedSeat(rawText);if(noSeat)origins.car='not-specified';
 const jobs=planJobs(baseline,rawText);
 if(!enabled||!jobs.length)return {parsed:merged,passes,origins,reason:enabled?'ไม่มีช่องเป้าหมายที่ขาด':'baseline only',noSeat};
 if(!ticketEvidence(baseline,rawText))return {parsed:merged,passes,origins,reason:'ไม่ยืนยันรูปแบบตั๋ว — กรอกเองหรือถ่ายใหม่',noSeat};
 const manual=paperOverride&&[paperOverride.x,paperOverride.y,paperOverride.w,paperOverride.h].every(Number.isFinite)&&paperOverride.x>=0&&paperOverride.y>=0&&paperOverride.w>=60&&paperOverride.h>=40&&paperOverride.x+paperOverride.w<=source.width&&paperOverride.y+paperOverride.h<=source.height;const paper=manual?{...paperOverride,method:'manual'}:findPaper(source);if(!paper)return {parsed:merged,passes,origins,reason:'ไม่มั่นใจตำแหน่งกระดาษ — ไม่อ่านเสริม',noSeat};
 const need={service:['train','klass'],date:['date'],dateWide:['date'],dateRed:['date'],train:['train'],departure:['departure'],arrival:['arrival'],route:['origin','destination'],times:['departure','arrival'],timesRed:['departure','arrival'],name:['name'],car:['car'],nameLine:['name'],carLine:['car']};
 let activeNoSeat=noSeat;
 for(let j=0;j<jobs.length&&j<13;j++){
  const key=jobs[j];if(!isActive())break;
  if(need[key].every(k=>merged[k])||(activeNoSeat&&(key==='car'||key==='carLine')))continue;
  const start=performance.now();onProgress(key,j+1,jobs.length);
  try{
   const cv=regionCanvas(source,paper,key,original),psm=key==='dateWide'?'11':['date','dateRed','service','train','departure','arrival','nameLine','carLine'].includes(key)?'7':'6';
   if(typeof worker.setParameters==='function')await worker.setParameters({tessedit_pageseg_mode:psm});
   const r=await worker.recognize(cv,{tessedit_pageseg_mode:psm}),data=r.data||{};
   if(!isActive())break;
   const confidence=Number(data.confidence),accepted=[];let values={};
   if((key==='car'||key==='carLine')&&!merged.car&&root.noReservedSeat(data.text)){activeNoSeat=true;origins.car='not-specified';}
   if(Number.isFinite(confidence)&&confidence>=((key==='name'||key==='nameLine')?65:60))values=candidate(key,data.text||'',merged);
   if(key==='departure'||key==='arrival'){const v=values[key],label=key==='departure'?/ออก|departure/i:/ถึง|arrival/i;const corroborated=v&&passes.some(p=>['route','times'].includes(p.key)&&clocks(p.text).includes(v));if(!v||confidence<75||(!label.test(data.text||'')&&(!corroborated||paper.method==='edge')))values={};}
   if(key==='timesRed'||(key==='times'&&paper.method==='edge'))values={};
   if(key==='train'&&(!merged.klass||confidence<80||paper.method==='edge'))values={};
   // If a supplemental result contradicts an existing field, reject this region as a whole.
   const conflicts=Object.entries(values).filter(([field,value])=>value&&merged[field]&&merged[field]!==value).map(([field])=>field);
   if(!conflicts.length)for(const [field,value] of Object.entries(values)){if(!merged[field]&&value&&!(field==='car'&&activeNoSeat)){merged[field]=value;origins[field]='region:'+key;evidence[field]={source:'region:'+key,ocrConfidence:confidence};accepted.push(field);}}
   passes.push({key,confidence,elapsed:(performance.now()-start)/1000,text:data.text||'',accepted,conflicts});
   if(key==='date'&&!merged.date)jobs.push('dateWide');if(key==='dateWide'&&!merged.date)jobs.push('dateRed');if(key==='name'&&!merged.name)jobs.push('nameLine');if(key==='car'&&!merged.car&&!activeNoSeat)jobs.push('carLine');
  }catch(e){passes.push({key,elapsed:(performance.now()-start)/1000,error:String(e.message||e),accepted:[]});break;}
 }
 const timeResult=timeRecovery(passes,merged);
 if(isActive())for(const [field,value] of Object.entries(timeResult.confirmed)){if(!merged[field]){merged[field]=value;origins[field]='region:time-pair-agreement';evidence[field]={source:origins[field],ocrConfidence:timeResult.confidence};}}
 const timeSuggestions=isActive()?timeResult.suggestions:{};
 return {parsed:merged,passes,origins,evidence,paper,timeSuggestions,timeConflict:!!timeResult.conflict,reason:'ตรวจรูปแบบและอ่านเสริมจากภาพต้นฉบับเฉพาะจุด ('+paper.method+')',noSeat:activeNoSeat};
}
root.TCAdaptiveOCR={VERSION,findPaper,findEdgePaper,findColorPaper,regionCanvas,nameCandidate,candidate,refine,ticketEvidence,planJobs,timePair,timeRecovery};
})(window);
