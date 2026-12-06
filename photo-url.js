// Shared display URL conversion for staff photos. No authentication credentials.
function tcPhotoUrl(value){
 const raw=String(value||'').trim(); if(!raw)return '';
 const url=new URL(raw); if(url.protocol!=='https:'||url.username||url.password)throw new Error('กรุณาใช้ URL รูป HTTPS');
 if(url.hostname==='drive.google.com'){
  const match=url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/|$)/);
  const id=match?match[1]:['/open','/uc','/thumbnail'].includes(url.pathname)?url.searchParams.get('id'):null;
  if(!id||! /^[A-Za-z0-9_-]+$/.test(id))throw new Error('กรุณาใช้ลิงก์ไฟล์รูปภาพ Google Drive ไม่ใช่ลิงก์โฟลเดอร์');
  const image=new URL('https://drive.google.com/thumbnail'); image.searchParams.set('id',id);image.searchParams.set('sz','w800');
  const key=url.searchParams.get('resourcekey');if(key)image.searchParams.set('resourcekey',key);return image.href;
 }
 return url.href;
}
