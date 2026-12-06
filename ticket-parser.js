function normalizeDigit(v){const thai='๐๑๒๓๔๕๖๗๘๙';return String(v||'').replace(/[๐-๙]/g,c=>String(thai.indexOf(c)));}
function firstMatch(text,regex){const m=normalizeDigit(text).match(regex);return m?String(m[1]||'').trim():'';}
// SRT ticket helpers: OCR can omit spaces or periods, especially in dates.
function normalizeThaiOCR(s){return normalizeDigit(s).replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/[|]/g,' ').replace(/[“”]/g,'"').replace(/\s+/g,' ').trim();}
function safeISODate(day,month,year){
 day=Number(day);month=Number(month);year=Number(year);
 if(year<100)year+=(year<=79?2500:1900);
 if(year>=2400)year-=543;
 if(year<2000||year>2100||month<1||month>12||day<1||day>31)return '';
 const dt=new Date(Date.UTC(year,month-1,day));
 return dt.getUTCFullYear()===year&&dt.getUTCMonth()===month-1&&dt.getUTCDate()===day?`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`:'';
}
function parseThaiDate(text){
 const s=normalizeThaiOCR(text);
 const months=[['มกราคม|ม\\.?ค\\.?',1],['กุมภาพันธ์|ก\\.?พ\\.?',2],['มีนาคม|มี\\.?ค\\.?',3],['เมษายน|เม\\.?ย\\.?',4],['พฤษภาคม|พ\\.?ค\\.?',5],['มิถุนายน|มิ\\.?ย\\.?',6],['กรกฎาคม|ก\\.?ค\\.?',7],['สิงหาคม|ส\\.?ค\\.?',8],['กันยายน|ก\\.?ย\\.?',9],['ตุลาคม|ต\\.?ค\\.?',10],['พฤศจิกายน|พ\\.?ย\\.?',11],['ธันวาคม|ธ\\.?ค\\.?',12]];
 const pattern=months.map(x=>'(?:'+x[0]+')').join('|');
 const re=new RegExp('(^|[^0-9])([0-3]?[0-9])\\s*('+pattern+')[.,\\s]*([0-9]{2,4})(?![0-9])','g');
 let m;while((m=re.exec(s))!==null){
   const month=months.find(([p])=>new RegExp('^(?:'+p+')$').test(m[3]));
   const iso=safeISODate(m[2],month&&month[1],m[4]);if(iso)return iso;
 }
 // Common OCR confusion ก.ย. -> กุย or กย: allow ONLY in a ticket journey context, never issuance lines.
 if(/(?:ด่วนพิเศษ|ด่วน|valid\s*ticket|ขบวน)/i.test(s)&&!/(?:ออกตั๋ว|จำหน่าย|issued)/i.test(s)){
   const fuzzy=s.match(/(?:^|[^0-9])([0-3]?\d)\s*(?:กุย|กูย|กย|ก\.ย)[.,\s]*([0-9]{4})(?![0-9])/);
   if(fuzzy)return safeISODate(fuzzy[1],9,fuzzy[2]);
 }
 return '';
}
// Name must come from the passenger area, never from the lower ticket body.
function cleanNameCandidate(line){
 let s=String(line||'').replace(/[\u200B-\u200D\uFEFF]/g,'').trim();
 s=s.replace(/^[|:;=§\-\s]+/,'').replace(/^[ก-ฮ]\s{2,}(?=[ก-ฮ])/,'');
 s=s.split(/\s{2,}|\|/)[0].trim().replace(/\s+[\-.,:;0-9๐-๙\s]+$/,'').trim();
 s=s.replace(/^(?:นางสาว|นาย|นาง|เด็กชาย|เด็กหญิง)\s*/, '').trim();
 if(!/^[\u0E01-\u0E3A\u0E40-\u0E4E ]+$/.test(s)||/^(?:ชาย|หญิง)(?:\s|$)/.test(s)||/(?:การรถไฟ|ประเทศไทย|กรุงเทพ|ชุมพร|ตลิ่งชัน|สถานี|ด่วน|รถนอน|ตั๋ว|ใบเบิก|ใบเสร็จ|โดยสาร|ชั้น|ออก|ถึง|บาท|ขบวน|ประตู|ที่นั่ง|ครฟ)/.test(s))return '';
 const parts=s.split(/\s+/);if(parts.length<2||parts.length>4||parts.some(w=>w.length<2)||s.replace(/ /g,'').length<6||s.length>80)return '';
 return parts.join(' ');
}
const SERVICE_TYPES='ด่วนพิเศษ\\s*ดีเซลราง|ด่วนพิเศษ|ด่วน|รถเร็ว|เร็ว|ธรรมดา|ชานเมือง|ท้องถิ่น';
const SERVICE_DAMAGE={'ดวนฟเศษดิเซลราง':'ด่วนพิเศษดีเซลราง','ด่วนพิเศษดีเขลราง':'ด่วนพิเศษดีเซลราง','ด่วนทิเศษดียลรง':'ด่วนพิเศษดีเซลราง'};
function serviceFromLine(line){
 const m=normalizeDigit(line).match(new RegExp('(?:^|\\s)(?:ขบวน\\s*(?:รถ)?\\s*)?(\\d{1,4})\\s*('+SERVICE_TYPES+'|'+Object.keys(SERVICE_DAMAGE).join('|')+')(?=\\s|$|[0-9])'));
 if(!m||Number(m[1])<1)return null;
 return {train:String(Number(m[1])),klass:SERVICE_DAMAGE[m[2]]||m[2].replace(/ด่วนพิเศษ\s+ดีเซลราง/,'ด่วนพิเศษดีเซลราง')};
}
function noReservedSeat(text){return /ไม่\s*ระบุ?\s*ที่\s*นั่ง/.test(String(text||''));}
function parseCoach(text){
 const coaches=new Set();
 for(const line of normalizeDigit(text).split('\n')){
  for(const m of line.matchAll(/(?:คัน\s*ที่|(?:coach|car)\s*(?:no\.?|number)\s*[:#-]?)[\s:#-]*([0-9]{1,3})(?![0-9])/gi))if(Number(m[1])>0)coaches.add(String(Number(m[1])));
  // OCR variants are only accepted with a distinct seat label and number on the same line.
  for(const m of line.matchAll(/(?:ค้น|ดัน)\s*ที่\s*([0-9]{1,3})\s+ที่\s*นั่ง\s*\/?\s*[0-9]{1,3}(?!\d)/g))if(Number(m[1])>0)coaches.add(String(Number(m[1])));
 }
 return coaches.size===1?[...coaches][0]:'';
}
function parseTicket(text){
 const lines=normalizeDigit(text).replace(/\r/g,'').split('\n').map(x=>x.trim()).filter(Boolean),s=lines.join('\n');
 const headers=lines.map((l,i)=>({i,service:serviceFromLine(l)})).filter(x=>x.service);
 const uniqueServices=[...new Set(headers.map(x=>JSON.stringify(x.service)))];
 const service=uniqueServices.length===1?JSON.parse(uniqueServices[0]):null;
 let train=service?.train||firstMatch(s,/(?:ขบวน\s*(?:รถ)?(?:ที่|เลขที่)?|train\s*(?:no\.?|number)?)[\s:#-]*([0-9]{1,4})/i);
 const klass=service?.klass||'';
 if(!train&&/การรถไฟแห่งประเทศไทย|รถไฟแห่งประเทศไทย/.test(s)){const candidates=[...new Set(lines.map(l=>l.match(/^\s*(\d{1,4})\s+(?:ด่วน|ดวน|ธรรมดา|เร็ว|ชานเมือง|ท้องถิ่น)/)?.[1]).filter(Boolean))];if(candidates.length===1&&Number(candidates[0])>0)train=String(Number(candidates[0]));}
 let name='';
 const gender=/^[\s|:;=\-]*(?:ชาย|หญิง)(?:\s|$)/;
 const headerIndex=headers.length?headers[0].i:lines.length;
 const head=lines.slice(0,headerIndex);
 // Only trust an anchored name: immediately before gender, or a titled line in the passenger header.
 const genderNames=head.map((l,i)=>gender.test(head[i+1]||'')?cleanNameCandidate(l):'').filter(Boolean);
 const titledNames=head.filter(l=>/^[\s|:;=\-]*(?:นางสาว|นาย|นาง|เด็กชาย|เด็กหญิง)/.test(l)).map(cleanNameCandidate).filter(Boolean);
 const nearIssue=[];for(let i=0;i<head.length;i++){if(!/\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}[:.]\d{2}/.test(head[i]))continue;for(let j=i+1;j<Math.min(head.length,i+4);j++){if(gender.test(head[j]))break;const n=cleanNameCandidate(head[j]);if(n)nearIssue.push(n);}}
 const anchored=[...new Set(genderNames.length?genderNames:titledNames.length?titledNames:nearIssue)];
 if(anchored.length===1)name=anchored[0];
 // Read station labels from the same line as departure/arrival times.
 // OCR may split or misspell a station; time anchors are more reliable than a fixed station list.
 const stationCatalog=['สถานีกลางกรุงเทพอภิวัฒน์','กรุงเทพอภิวัฒน์','กรุงเทพ','ชุมทางตลิ่งชัน','ตลิ่งชัน','ธนบุรี','บางบำหรุ','ศาลายา','ชุมพร','สุราษฎร์ธานี','หาดใหญ่','ประจวบคีรีขันธ์','หัวหิน','นครศรีธรรมราช','ตรัง','กันตัง','ยะลา','ปาดังเบซาร์','สุไหงโก-ลก','กันทรารมย์',...((typeof window!=='undefined'&&Array.isArray(window.SRT_STATION_NAMES))?window.SRT_STATION_NAMES:[])];
 const stationAliases={'ขุมพร':'ชุมพร','ซุมพร':'ชุมพร','ชุมพs':'ชุมพร','ชุมทางตลิงชัน':'ชุมทางตลิ่งชัน','ตลิงชัน':'ตลิ่งชัน','บางบําหรุ':'บางบำหรุ','กรุงเทพอภิวัฒน์':'สถานีกลางกรุงเทพอภิวัฒน์','สถานีึกลางกรุงเทพอภิวัฒน์':'สถานีกลางกรุงเทพอภิวัฒน์','กันทรารมมย์':'กันทรารมย์'};
 function canonicalStation(v){return stationAliases[v]||v;} 
 function cleanStationPart(raw){
   return normalizeThaiOCR(raw)
     .replace(/^[\s|:;,.\-–—]+|[\s|:;,.\-–—]+$/g,'')
     .replace(/^[^ก-๙]*?(?=[ก-๙])/,'')
     .replace(/\s{2,}/g,' ')
     .trim();
 }
 function stationFromTimeAnchor(line,anchor){
   // Match the final 'ออก 19:50' / 'ถึง 03:43' phrase. Anything before it is the station candidate.
   const re=anchor==='departure'?/\s*(?:ออก(?:จาก)?|departure|dep\.?)[\s:]*(?:เวลา\s*)?[0-2]?\d[:.]\d{2}\b/i:/\s*(?:ถึง|arrival|arr\.?)[\s:]*(?:เวลา\s*)?[0-2]?\d[:.]\d{2}\b/i;
   const m=line.match(re);if(!m)return '';
   const before=cleanStationPart(line.slice(0,m.index));
   if(!before||!/[ก-๙]{3,}/.test(before)||/\d{3,}/.test(before))return '';
   // Prefer catalog matches when multiple text fragments remain, but retain unknown station names.
   const canonical=stationCatalog.find(st=>before.includes(st));
   if(canonical)return canonicalStation(canonical);
   return canonicalStation(before);
 }
 function validClock(value){
   const m=String(value||'').match(/^(\d{1,2})[:.](\d{2})$/);
   if(!m||Number(m[1])>23||Number(m[2])>59)return '';
   return m[1].padStart(2,'0')+':'+m[2];
 }
 let depart=validClock(firstMatch(s,/(?:ออก(?:จาก)?|departure|dep\.?)[\s:]*(?:เวลา\s*)?([0-2]?\d[:.]\d{2})(?!\d)/i));
 let arrive=validClock(firstMatch(s,/(?:ถึง|arrival|arr\.?)[\s:]*(?:เวลา\s*)?([0-2]?\d[:.]\d{2})(?!\d)/i));
 let origin='',destination='';
 for(const line of lines){
   if(!origin)origin=stationFromTimeAnchor(line,'departure');
   if(!destination)destination=stationFromTimeAnchor(line,'arrival');
 }
 // Recover observed damaged time labels ONLY from consecutive, known-station
 // journey rows after the matching train header. Never guess a missing clock.
 // Examples: ออก -> oof / เวอ์ก; ถึง -> ตง.
 const serviceHeader=/\b([0-9]{1,4})\s*(?:ด่วนพิเศษ|ด่วน|รถเร็ว|เร็ว|ธรรมดา|ชานเมือง|ท้องถิ่น)/;
 function journeyRow(line,role){
   const re=role==='departure'
     ? /(?:^|\s)(?:ออก(?:จาก)?|departure|dep\.?|oof|เวอ์ก)\s*:?\s*(?:เวลา\s*)?([0-2]?\d[:.]\d{2})(?!\d)/gi
     : /(?:^|\s)(?:ถึง|arrival|arr\.?|ตง)\s*:?\s*(?:เวลา\s*)?([0-2]?\d[:.]\d{2})(?!\d)/gi;
   const found=[...line.matchAll(re)];
   if(found.length!==1)return null;
   // Reject rows with multiple possible clocks or contradictory role labels.
   const clocks=[...line.matchAll(/(?:^|[^\d])([0-2]?\d[:.]\d{2})(?!\d)/g)];
   if(clocks.length!==1)return null;
   const m=found[0],clock=validClock(m[1]);
   if(!clock)return null;
   const before=cleanStationPart(line.slice(0,m.index)).replace(/\s+/g,'');
   const station=stationCatalog.find(x=>before===x.replace(/\s+/g,''));
   return station?{station,clock}:null;
 }
 if(train&&(!depart||!arrive||!origin||!destination)){
   const pairs=[];
   for(let i=0;i+1<lines.length;i++){
     const a=journeyRow(lines[i],'departure'),b=journeyRow(lines[i+1],'arrival');
     if(!a||!b||a.station===b.station)continue;
     const preceding=lines.slice(Math.max(0,i-4),i).filter(l=>serviceHeader.test(l));
     const header=preceding.length?preceding[preceding.length-1].match(serviceHeader):null;
     if(!header||String(Number(header[1]))!==String(Number(train)))continue;
     if((origin&&origin!==a.station)||(destination&&destination!==b.station)||(depart&&depart!==a.clock)||(arrive&&arrive!==b.clock))continue;
     pairs.push({a,b});
   }
   if(pairs.length===1){const {a,b}=pairs[0];origin=origin||a.station;destination=destination||b.station;depart=depart||a.clock;arrive=arrive||b.clock;}
 }
 // Independent route rows: only match known station names in the journey block.
 // A stamp elsewhere on the ticket is not a route station.
 if(service&&headers.length===1){
   const block=lines.slice(headers[0].i+1,headers[0].i+7).filter(l=>!/(?:ชั้น|คันที่|ที่นั่ง|ราคา)/.test(l));
   const names=[...new Set([...stationCatalog,...Object.keys(stationAliases)])].sort((a,b)=>b.length-a.length);
   const rowStation=l=>{const t=l.replace(/^[\s|:;,.=\-]+/,'').trim();const n=names.find(x=>t.startsWith(x)&&!/[ก-๙]/.test(t[x.length]||''));return n?canonicalStation(n):'';};
   const rows=block.map((l,i)=>({i,station:rowStation(l)})).filter(x=>x.station);
   if(rows.length===2&&rows[0].station!==rows[1].station&&rows[1].i-rows[0].i<=2){
     if((!origin||origin===rows[0].station)&&(!destination||destination===rows[1].station)){origin=origin||rows[0].station;destination=destination||rows[1].station;}
   }
 }
 // Older/atypical layouts may place station and time on different lines.
 // Only use catalog fallback when there are exactly two distinct matches.
 if(!origin||!destination){
   const matches=[];
   for(const line of lines){for(const st of stationCatalog){
     if(line.includes(st)&&!matches.some(x=>x===st||x.includes(st)))matches.push(st);
   }}
   if(matches.length===2){origin=origin||matches[0];destination=destination||matches[1];}
 }
 let date='';
 // First prefer date on SAME LINE as a train/service designation (not timestamp of sale).
 const journey=lines.filter(line=>{const h=serviceFromLine(line);return (h&&train&&h.train===train)||/(?:valid\s*ticket|ขบวน)/i.test(line);});
 const dated=[...new Set(journey.map(parseThaiDate).filter(Boolean))];
 if(dated.length===1)date=dated[0];
 if(!date&&dated.length===0){const months=lines.filter(l=>/\d\s*(?:กุย|กูย|ก\.?ย\.?|กันยายน|มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|ตุลาคม|พฤศจิกายน|ธันวาคม)/.test(l));if(months.length===1)date=parseThaiDate(months[0]);}
 // A coach number is not a seat number, fare, or ticket ID. Accept only
 // an explicit coach label, and leave ambiguous values for manual confirmation.
 const car=parseCoach(s);
 return {name,train,klass,date,origin:canonicalStation(origin),destination:canonicalStation(destination),departure:depart,arrival:arrive,car};
}

if(typeof module!=="undefined")module.exports={parseTicket,parseThaiDate,cleanNameCandidate,serviceFromLine,noReservedSeat,parseCoach};
