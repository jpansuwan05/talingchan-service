/* Adaptive OCR v1.2.3. All pixels stay in the browser. Validated baseline remains authoritative. */
(function(root){
'use strict';
const VERSION='1.2.3';
const zones={name:[.015,.16,.65,.32],nameLine:[.015,.185,.58,.275],service:[.015,.34,.64,.44],date:[.64,.36,.99,.49],dateWide:[.61,.30,.99,.53],times:[.50,.40,.79,.59],car:[.015,.67,.58,.84],carLine:[.015,.72,.49,.82],route:[.015,.40,.81,.61]};
// Find a large connected, light, low-saturation paper region. Conservative: skip uncertain geometry.
function findPaper(source){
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
 for(let i=0;i<p.length;i+=4){const r=p[i],g=p[i+1],b=p[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);let v=.299*r+.587*g+.114*b;if(hi-lo>38&&hi>105)v=Math.max(v,hi*.95);v=Math.max(0,Math.min(255,(v-128)*1.24+145));p[i]=p[i+1]=p[i+2]=v;}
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
function candidate(key,text,p){
 if(key==='name'||key==='nameLine')return {name:nameCandidate(text)};
 if(key==='service'){const h=String(text||'').split(/\r?\n/).map(root.serviceFromLine).filter(Boolean);const u=[...new Set(h.map(JSON.stringify))];return u.length===1?JSON.parse(u[0]):{};}
 if(key==='route'){const r=root.parseTicket(text);return {origin:r.origin,destination:r.destination,departure:r.departure,arrival:r.arrival};}
 if(key==='date'||key==='dateWide'){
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
 if(key==='times'){
  // Need two distinct, ordered clock readings from the ticket's time block. Never invent punctuation or digits.
  const found=clocks(text);if(found.length!==2||found[0]===found[1]||(p.departure&&p.departure!==found[0])||(p.arrival&&p.arrival!==found[1]))return {};
  return {departure:found[0],arrival:found[1]};
 }return {};
}
function ticketEvidence(b,raw){
 const header=/การรถไฟแห่งประเทศไทย|รถไฟแห่งประเทศไทย/.test(raw),ticket=/รหัสตั๋ว|ใบเสร็จรับเงิน|ตั๋วโดยสาร|ตัวโดยสาร/.test(raw),route=!!(b.origin&&b.destination&&b.departure&&b.arrival);
 return !!((b.train&&b.klass&&(b.origin||b.destination))||(header&&ticket&&(route||b.train||b.car))||(ticket&&route&&b.car));
}
function planJobs(b,raw){const jobs=[];if(!b.train||!b.klass)jobs.push('service');if(!b.date)jobs.push('date');if(!b.origin||!b.destination)jobs.push('route');if(!b.departure||!b.arrival)jobs.push('times');if(!b.name)jobs.push('name');if(!b.car&&!root.noReservedSeat(raw))jobs.push('car');return jobs;}
async function refine(source,baseline,worker,{enabled=true,onProgress=()=>{},isActive=()=>true,rawText='',original=null}={}){
 const merged={...baseline},passes=[],origins=Object.fromEntries(Object.entries(baseline).filter(([,v])=>v).map(([k])=>[k,'baseline']));
 const noSeat=!baseline.car&&root.noReservedSeat(rawText);if(noSeat)origins.car='not-specified';
 const jobs=planJobs(baseline,rawText);
 if(!enabled||!jobs.length)return {parsed:merged,passes,origins,reason:enabled?'ไม่มีช่องเป้าหมายที่ขาด':'baseline only',noSeat};
 if(!ticketEvidence(baseline,rawText))return {parsed:merged,passes,origins,reason:'ไม่ยืนยันรูปแบบตั๋ว — กรอกเองหรือถ่ายใหม่',noSeat};
 const paper=findPaper(source);if(!paper)return {parsed:merged,passes,origins,reason:'ไม่มั่นใจตำแหน่งกระดาษ — ไม่อ่านเสริม',noSeat};
 const need={service:['train','klass'],date:['date'],dateWide:['date'],route:['origin','destination'],times:['departure','arrival'],name:['name'],car:['car'],nameLine:['name'],carLine:['car']};
 let activeNoSeat=noSeat;
 for(let j=0;j<jobs.length&&j<8;j++){
  const key=jobs[j];if(!isActive())break;
  if(need[key].every(k=>merged[k])||(activeNoSeat&&(key==='car'||key==='carLine')))continue;
  const start=performance.now();onProgress(key,j+1,jobs.length);
  try{
   const cv=regionCanvas(source,paper,key,original),psm=key==='dateWide'?'11':['date','service','nameLine','carLine'].includes(key)?'7':'6';
   if(typeof worker.setParameters==='function')await worker.setParameters({tessedit_pageseg_mode:psm});
   const r=await worker.recognize(cv,{tessedit_pageseg_mode:psm}),data=r.data||{};
   if(!isActive())break;
   const confidence=Number(data.confidence),accepted=[];let values={};
   if((key==='car'||key==='carLine')&&!merged.car&&root.noReservedSeat(data.text)){activeNoSeat=true;origins.car='not-specified';}
   if(Number.isFinite(confidence)&&confidence>=((key==='name'||key==='nameLine')?65:60))values=candidate(key,data.text||'',merged);
   // If a supplemental result contradicts an existing field, reject this region as a whole.
   const conflicts=Object.entries(values).filter(([field,value])=>value&&merged[field]&&merged[field]!==value).map(([field])=>field);
   if(!conflicts.length)for(const [field,value] of Object.entries(values)){if(!merged[field]&&value&&!(field==='car'&&activeNoSeat)){merged[field]=value;origins[field]='region:'+key;accepted.push(field);}}
   passes.push({key,confidence,elapsed:(performance.now()-start)/1000,text:data.text||'',accepted,conflicts});
   if(key==='date'&&!merged.date)jobs.push('dateWide');if(key==='name'&&!merged.name)jobs.push('nameLine');if(key==='car'&&!merged.car&&!activeNoSeat)jobs.push('carLine');
  }catch(e){passes.push({key,elapsed:(performance.now()-start)/1000,error:String(e.message||e),accepted:[]});break;}
 }
 return {parsed:merged,passes,origins,paper,reason:'ตรวจรูปแบบและอ่านเสริมจากภาพต้นฉบับเฉพาะจุด',noSeat:activeNoSeat};
}
root.TCAdaptiveOCR={VERSION,findPaper,regionCanvas,nameCandidate,candidate,refine,ticketEvidence,planJobs};
})(window);
