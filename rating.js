'use strict';
const $=id=>document.getElementById(id), kiosk=document.body.dataset.mode==='kiosk';
let staff=null, pending=0, sending=false, syncing=false, resetTimer, reasonTimer, activeReceipt=null;
const RETURN_MS=3000, HOLD_MS=5000;
const queueKey='tc-rating-v1';
function switchView(id){cancelHold();for(const x of document.querySelectorAll('section.container'))x.classList.toggle('hidden',x.id!==id);}
function displayStaff(s){staff=s;$('staffNameDisplay').textContent=s.name;const img=$('staffPhoto');img.classList.add('hidden');$('staffPlaceholder').classList.remove('hidden');img.removeAttribute('src');try{const url=tcPhotoUrl(s.photoUrl);if(url)img.src=url;}catch{}switchView('ratingView');syncQueue();}
async function init(){if(kiosk){switchView('loginView');return;}const id=new URLSearchParams(location.search).get('id');if(!id){$('loadingTitle').textContent='กรุณาสแกน QR พนักงาน';$('loadingMsg').textContent='ยังสามารถใช้บริการอื่นของสถานีได้';return;}try{displayStaff(await tcApi(TC_CONFIG.ratingApi,'getStaff',{staffId:id}));}catch(e){$('loadingTitle').textContent='ไม่สามารถเปิดหน้าประเมิน';$('loadingMsg').textContent=e.message;}}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{displayStaff(await tcApi(TC_CONFIG.ratingApi,'login',{staffId:$('staffId').value.trim(),password:$('password').value}));e.target.reset();$('loginStatus').textContent='';}catch(err){$('loginStatus').textContent=err.message;}finally{b.disabled=false;}});
const avatar=$('staffAvatar'), photo=$('staffPhoto');
photo.addEventListener('load',()=>{if(staff&&photo.naturalWidth){photo.classList.remove('hidden');$('staffPlaceholder').classList.add('hidden');}});
photo.addEventListener('error',()=>{photo.classList.add('hidden');$('staffPlaceholder').classList.remove('hidden');});
let holdTimer=null, holdPointer=null, holdKey=null;
function cancelHold(){clearTimeout(holdTimer);holdTimer=null;holdPointer=null;holdKey=null;avatar.classList.remove('holding');}
function canHold(){return kiosk&&staff&&!sending&&!pending&&!$('ratingView').classList.contains('hidden')&&$('serviceOverlay').classList.contains('hidden');}
function logoutStaff(){if(!canHold())return;cancelHold();clearTimeout(resetTimer);clearTimeout(reasonTimer);activeReceipt=null;stopMic();staff=null;pending=0;$('feedbackInput').value='';$('staffNameDisplay').textContent='';photo.removeAttribute('src');photo.classList.add('hidden');$('staffPlaceholder').classList.remove('hidden');$('loginForm').reset();$('loginStatus').textContent='';switchView('loginView');}
function startHold(){if(!canHold()||holdTimer!==null)return;avatar.classList.add('holding');holdTimer=setTimeout(()=>{if(canHold())logoutStaff();else cancelHold();},HOLD_MS);}
if(kiosk){
 avatar.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0||!canHold())return;e.preventDefault();holdPointer=e.pointerId;try{avatar.setPointerCapture(e.pointerId);}catch{}startHold();});
 avatar.addEventListener('pointermove',e=>{if(e.pointerId!==holdPointer)return;const r=avatar.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)cancelHold();});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])avatar.addEventListener(event,e=>{if(e.pointerId===holdPointer)cancelHold();});
 avatar.addEventListener('contextmenu',e=>e.preventDefault());avatar.addEventListener('dragstart',e=>e.preventDefault());
 avatar.addEventListener('keydown',e=>{if(![' ','Enter'].includes(e.key))return;e.preventDefault();if(!e.repeat&&canHold()&&holdTimer===null){holdKey=e.key;startHold();}});
 avatar.addEventListener('keyup',e=>{if(e.key===holdKey){e.preventDefault();cancelHold();}});avatar.addEventListener('blur',cancelHold);window.addEventListener('blur',cancelHold);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelHold();});
}
function openService(type){cancelHold();stopMic();if(type==='fondue'){if(!TC_CONFIG.fondueApi){alert('ยังไม่ได้ตั้งค่า Station Fondue');return;}window.open(TC_CONFIG.fondueApi+'?page=form','_blank','noopener');return;}$('serviceFrame').src='scanner.html?mode='+(kiosk?'kiosk':'qr');$('serviceOverlay').classList.remove('hidden');}
let serviceSending=false;function closeService(){if(serviceSending){alert('กำลังส่งคำขอ กรุณารอผลยืนยัน');return;}if(!$('serviceOverlay').classList.contains('hidden')){if(!confirm('ปิดบริการและล้างข้อมูลที่ยังไม่ได้ส่ง?'))return;finishService();}}
function finishService(){serviceSending=false;$('serviceFrame').src='about:blank';$('serviceOverlay').classList.add('hidden');$('feedbackInput').value='';}
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===$('serviceFrame').contentWindow){if(e.data==='TC_ASSIST_CLOSE')finishService();if(e.data==='TC_ASSIST_SENDING')serviceSending=true;if(e.data==='TC_ASSIST_IDLE')serviceSending=false;}});
function handleRatingClick(score){if(!staff||sending||pending)return;stopMic();pending=score;if(score>=4)submitFinalRating('');else{switchView('reasonView');reasonTimer=setTimeout(()=>submitFinalRating(''),5000);}}
function readQueue(){try{const q=JSON.parse(localStorage.getItem(queueKey)||'[]');return Array.isArray(q)?q:[];}catch{return [];}}
function updateQueue(){const n=readQueue().length;$('queueStatus').textContent=n?'คะแนนรอส่ง '+n+' รายการ':'';}
function receiptText(item,message){if(activeReceipt===item.requestId)$('ratingResult').textContent=message;}
async function syncQueue(){if(syncing||!navigator.onLine)return;syncing=true;try{for(const item of readQueue()){try{await tcApi(TC_CONFIG.ratingApi,'submitRating',item);localStorage.setItem(queueKey,JSON.stringify(readQueue().filter(x=>x.requestId!==item.requestId)));receiptText(item,'บันทึกคะแนนเรียบร้อย');}catch(e){receiptText(item,'เก็บคะแนนไว้ในเครื่อง รอส่งอัตโนมัติ');}}}finally{syncing=false;updateQueue();}}
function returnToRating(){clearTimeout(resetTimer);activeReceipt=null;sending=false;pending=0;$('returnStatus').textContent='';$('feedbackInput').value='';if(staff)switchView('ratingView');}
function scheduleReturn(){ $('again').classList.add('hidden');$('returnStatus').textContent='กลับหน้าประเมินอัตโนมัติใน 3 วินาที';clearTimeout(resetTimer);resetTimer=setTimeout(returnToRating,RETURN_MS);}
async function submitFinalRating(reason){if(!pending||sending||!staff)return;clearTimeout(reasonTimer);sending=true;const item={requestId:tcId(),staffId:staff.staffId,score:pending,feedback:[$('feedbackInput').value.trim(),reason].filter(Boolean).join(' · ').slice(0,500),timestamp:new Date().toISOString()};pending=0;activeReceipt=item.requestId;switchView('thankyouView');$('again').classList.add('hidden');$('returnStatus').textContent='';$('ratingResult').textContent='กำลังบันทึก';
 try{localStorage.setItem(queueKey,JSON.stringify([...readQueue(),item]));}catch(e){
  // Storage unavailable: never silently discard a rating to meet the timer.
  try{await tcApi(TC_CONFIG.ratingApi,'submitRating',item);receiptText(item,'บันทึกคะแนนเรียบร้อย');scheduleReturn();}catch(err){receiptText(item,'บันทึกไม่สำเร็จ กรุณาประเมินใหม่');$('again').classList.remove('hidden');}return;
 }
 $('ratingResult').textContent='รับคะแนนแล้ว กำลังส่งข้อมูล';updateQueue();scheduleReturn();syncQueue();
}
$('again').addEventListener('click',returnToRating);window.addEventListener('online',syncQueue);setInterval(syncQueue,60000);
let recognition, recording=false;const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;if(Speech){recognition=new Speech();recognition.lang='th-TH';recognition.interimResults=false;recognition.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)$('feedbackInput').value=($('feedbackInput').value+' '+e.results[i][0].transcript).trim().slice(0,500);};recognition.onend=recognition.onerror=()=>{recording=false;$('micBtn').classList.remove('mic-recording');};$('micBtn').onpointerdown=e=>{e.preventDefault();if(recording)return;try{recognition.start();recording=true;$('micBtn').classList.add('mic-recording');$('micBtn').setPointerCapture(e.pointerId);}catch{}};for(const event of ['pointerup','pointercancel','lostpointercapture'])$('micBtn').addEventListener(event,stopMic);}else $('micBtn').classList.add('hidden');function stopMic(){if(recording){recording=false;try{recognition.stop();}catch{}}}init();
