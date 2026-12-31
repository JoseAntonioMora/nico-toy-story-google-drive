import {getAdminDb} from '../lib/admin.js';
import {downloadDriveFile} from '../lib/drive.js';
import {eitherSession,eventRef,photosRef,errorResponse} from '../lib/portal.js';
import {fail} from '../lib/security.js';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET') return res.status(405).end();
  try {
    const db=getAdminDb(); await eitherSession(req,db);
    const id=String(req.query.id||'');
    if(!/^[\w-]{10,100}$/.test(id)) throw fail(400,'ID inválido.');
    const [state,snap]=await Promise.all([eventRef(db).get(),photosRef(db).doc(id).get()]);
    if(state.data()?.resetting||!snap.exists||!snap.data().createdAt) throw fail(404,'Fotografía no disponible.');
    const {buffer,contentType}=await downloadDriveFile(snap.data().driveFileId);
    // Vercel response size limit; legacy files were limited to 3MB.
    if(buffer.length>3.5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(contentType.split(';')[0])) throw fail(415,'Imagen no compatible.');
    res.setHeader('Content-Type',contentType);
    return res.status(200).send(buffer);
  }catch(error){return errorResponse(res,error);}
}
