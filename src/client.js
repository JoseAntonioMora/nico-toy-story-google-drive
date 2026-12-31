export async function portal(action,params={}) {
  const response=await fetch('/api/portal',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({action,...params})});
  let data;try{data=await response.json();}catch{throw new Error('La API no está disponible. Para probarla localmente ejecuta vercel dev.');}
  if(!response.ok) throw Object.assign(new Error(data.error||'Error de conexión.'),{status:response.status});
  return data;
}
export async function compressPhoto(file) {
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Usa JPG, PNG o WebP. Convierte HEIC a JPG antes de subir.');
  let image, url;
  try {
    try{image=await createImageBitmap(file);}catch{
      url=URL.createObjectURL(file);image=new Image();
      await new Promise((ok,no)=>{image.onload=ok;image.onerror=no;image.src=url;});
    }
    const scale=Math.min(1,1600/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const blob=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg',.82));
    if(!blob||blob.size>3*1024*1024) throw new Error('No se pudo optimizar la fotografía a menos de 3 MB.');
    return blob;
  } finally {image?.close?.();if(url) URL.revokeObjectURL(url);}
}
