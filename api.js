async function tcApi(url, action, payload={}) {
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url||'')) throw new Error('ยังไม่ได้ตั้งค่า URL ระบบตลิ่งชันใน config.js');
 const response=await fetch(url,{method:'POST',redirect:'follow',headers:{'Content-Type':'text/plain'},body:JSON.stringify({...payload,action}),credentials:'omit'});
 if(!response.ok) throw new Error('เชื่อมต่อระบบไม่สำเร็จ');
 const result=await response.json(); if(!result.success)throw new Error(result.message||'ระบบไม่ยืนยันผล'); return result;
}
function tcId(){return crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');}
