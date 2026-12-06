/* Adaptive OCR v1.2.0. All pixels stay in the browser. Baseline remains authoritative. */
(function(root){
'use strict';
const VERSION='1.2.0';
const zones={name:[.015,.16,.65,.32],date:[.66,.32,.98,.44],times:[.50,.40,.79,.59],car:[.015,.69,.58,.84]};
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
function regionCanvas(source,box,key){
 const [a,b,c,d]=zones[key];const x=box.x+box.w*a,y=box.y+box.h*b,w=box.w*(c-a),h=box.h*(d-b);
 const scale=Math.min(2.5,Math.max(1,1000/w)),pad=12,cv=document.createElement('canvas');cv.width=Math.round(w*scale)+pad*2;cv.height=Math.round(h*scale)+pad*2;
 const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(source,x,y,w,h,pad,pad,cv.width-pad*2,cv.height-pad*2);
 // Lighten saturated red/blue ink only in supplemental regions, then gentle grayscale contrast.
 const im=ctx.getImageData(0,0,cv.width,cv.height),p=im.data;
 for(let i=0;i<p.length;i+=4){const r=p[i],g=p[i+1],b=p[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b);let v=.299*r+.587*g+.114*b;if(hi-lo>38&&hi>105)v=Math.max(v,hi*.95);v=Math.max(0,Math.min(255,(v-128)*1.24+145));p[i]=p[i+1]=p[i+2]=v;}
 ctx.putImageData(im,0,0);return cv;
}
function digits(s){return String(s||'').replace(/[๐-๙]/g,c=>String('๐๑๒๓๔๕๖๗๘๙'.indexOf(c)));}
function nameCandidate(text){
 const candidates=[];
 for(const line of String(text||'').split(/\r?\n/)){
  // Columns separated by wide whitespace are not part of the name.
  const s=line.trim().replace(/^[|:;\-\s]+/,'').split(/\s{2,}|\|/)[0].trim().replace(/\s+/g,' ');
  if(!/^[ก-๙ ]+$/.test(s)||/(?:การรถไฟ|ประเทศไทย|ตั๋ว|ใบเสร็จ|สถานี|ครฟ|ขบวน|ชั้น|ราค|บาท|ออก|ถึง|ด่วน)/.test(s))continue;
  const parts=s.split(' ');if(/^(?:ชาย|หญิง)(?: |$)/.test(s)||parts.length<2||parts.length>4||parts.some(w=>w.length<2)||s.length<8||s.length>80)continue;
  candidates.push(s);
 }
 const unique=[...new Set(candidates)];return unique.length===1?unique[0]:'';
}
function clocks(text){return [...digits(text).matchAll(/(?:^|[^\d])([01]?\d|2[0-3])\s*[:.]\s*([0-5]\d)(?!\d)/g)].map(m=>m[1].padStart(2,'0')+':'+m[2]);}
function candidate(key,text,p){
 if(key==='name')return {name:nameCandidate(text)};
 if(key==='date'){
  const dates=[...new Set(digits(text).split(/\r?\n/).map(s=>root.parseThaiDate(s)).filter(Boolean))];return {date:dates.length===1?dates[0]:''};
 }
 if(key==='car'){
  const vals=[...new Set([...digits(text).matchAll(/คัน\s*ที่\s*([0-9]{1,3})(?!\d)/g)].map(m=>String(Number(m[1]))).filter(n=>Number(n)>0))];return {car:vals.length===1?vals[0]:''};
 }
 if(key==='times'){
  // Need two distinct, ordered clock readings from the ticket's time block. Never invent punctuation or digits.
  const found=clocks(text);if(found.length!==2||found[0]===found[1]||(p.departure&&p.departure!==found[0])||(p.arrival&&p.arrival!==found[1]))return {};
  return {departure:found[0],arrival:found[1]};
 }return {};
}
async function refine(source,baseline,worker,{enabled=true,onProgress=()=>{},isActive=()=>true}={}){
 const merged={...baseline},passes=[],origins=Object.fromEntries(Object.entries(baseline).filter(([,v])=>v).map(([k])=>[k,'baseline']));
 const jobs=[];if(!baseline.name)jobs.push('name');if(!baseline.date)jobs.push('date');if(!baseline.departure||!baseline.arrival)jobs.push('times');if(!baseline.car)jobs.push('car');
 if(!enabled||!jobs.length)return {parsed:merged,passes,origins,reason:enabled?'ไม่มีช่องเป้าหมายที่ขาด':'baseline only'};
 if(!baseline.train||!baseline.klass||(!baseline.origin&&!baseline.destination))return {parsed:merged,passes,origins,reason:'ไม่ยืนยันรูปแบบตั๋วจากรอบแรก — กรอกเองหรือถ่ายใหม่'};
 const paper=findPaper(source);if(!paper)return {parsed:merged,passes,origins,reason:'ไม่มั่นใจตำแหน่งกระดาษ — ไม่อ่านเสริม'};
 for(const key of jobs){
  if(!isActive())break;
  const start=performance.now();onProgress(key,passes.length+1,jobs.length);
  try{
   const cv=regionCanvas(source,paper,key);
   // Local job options; default block mode is explicitly restored before any later baseline job.
   const r=await worker.recognize(cv,{tessedit_pageseg_mode:key==='date'?'7':'6'}),data=r.data||{};
   if(!isActive())break;
   const confidence=Number(data.confidence),accepted=[];let values={};
   if(Number.isFinite(confidence)&&confidence>=(key==='name'?65:60))values=candidate(key,data.text||'',merged);
   for(const [field,value] of Object.entries(values)){if(!merged[field]&&value){merged[field]=value;origins[field]='region:'+key;accepted.push(field);}}
   passes.push({key,confidence,elapsed:(performance.now()-start)/1000,text:data.text||'',accepted});
  }catch(e){passes.push({key,elapsed:(performance.now()-start)/1000,error:String(e.message||e),accepted:[]});break;}
 }
 return {parsed:merged,passes,origins,paper,reason:'อ่านเสริมเฉพาะช่องว่าง'};
}
root.TCAdaptiveOCR={VERSION,findPaper,regionCanvas,nameCandidate,candidate,refine};
})(window);
