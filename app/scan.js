'use strict';
// The photo and live frames never leave this device.
const PairCodes=(()=>{
 let current;
 function stop(){if(current){current.getTracks().forEach(t=>t.stop());current=null;}}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
 function paint(text){
   const qr=qrcode(0,'M');qr.addData(text);qr.make();
   const n=qr.getModuleCount(),c=document.createElement('canvas'),ctx=c.getContext('2d');
   c.width=c.height=(n+8)*6;
   c.className='pair-code';c.setAttribute('aria-label','Jabbity pairing QR code');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#000';
   for(let r=0;r<n;r++)for(let x=0;x<n;x++)if(qr.isDark(r,x))ctx.fillRect((x+4)*6,(r+4)*6,6,6);
   return c;
 }
 function decode(src){
   const c=document.createElement('canvas'),w=src.videoWidth||src.width,h=src.videoHeight||src.height;
   if(!w||!h)return;
   const scale=Math.min(1,1024/Math.max(w,h));
   c.width=Math.round(w*scale);c.height=Math.round(h*scale);
   const ctx=c.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(src,0,0,c.width,c.height);
   const pixels=ctx.getImageData(0,0,c.width,c.height);
   return jsQR(pixels.data,pixels.width,pixels.height)?.data;
 }
 function attach(container,field,kind,btn,message){
   const v=document.createElement('video'),image=document.createElement('input');
   v.muted=true;v.playsInline=true;v.hidden=true;image.type='file';image.accept='image/*';image.hidden=true;
   const finish=text=>{
     if(!text||!text.startsWith(kind+'.')||text.length>256){message(kind==='J1'?'Ask them to open Show my code and scan it again.':'Use a Jabbity invitation code.');return;}
     field.value=text;field.dispatchEvent(new Event('input'));message('Code read. Check the details before continuing.');
   };
   image.onchange=async()=>{
     try{
       if(!image.files[0])return;
       const bm=await createImageBitmap(image.files[0]);
       try{finish(decode(bm));}finally{bm.close();}
     }catch{message('Could not read this image. Paste the code instead.');}
     finally{image.value='';}
   };
   const scan=btn('Scan QR code',async()=>{
     if(current){stop();return;}
     try{
       const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
       if(!v.isConnected||document.hidden||!v.closest('dialog')?.open){stream.getTracks().forEach(t=>t.stop());return;}
       current=stream;v.srcObject=stream;v.hidden=false;await v.play();
       const until=Date.now()+45000;
       const check=()=>{
         if(current!==stream||Date.now()>until||!v.isConnected||!v.closest('dialog')?.open){
           if(current===stream)stop();v.hidden=true;v.srcObject=null;scan.textContent='Scan QR code';return;
         }
         try{
           const value=decode(v);
           if(value){stop();finish(value);}
         }catch{stop();message('Try a QR image or paste the code.');}
         setTimeout(check,240);
       };
       scan.textContent='Stop camera';check();
     }catch{stop();v.hidden=true;message('Camera unavailable. Choose a QR image or paste the code.');}
   });
   const row=document.createElement('div');row.className='pair-actions';
   row.append(scan,btn('Choose QR image',()=>image.click()));container.append(row,v,image);
 }
 return {paint,attach,stop,decode};
})();
