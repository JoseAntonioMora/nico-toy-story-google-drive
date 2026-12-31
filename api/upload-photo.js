import Busboy from 'busboy';
import {FieldValue} from 'firebase-admin/firestore';
import {getAdminDb} from '../lib/admin.js';
import {uploadDriveFile,trashDriveFile} from '../lib/drive.js';
import {fail,checkOrigin,effectiveCount} from '../lib/security.js';
import {familySession,eventRef,photosRef,albumLockRef,errorResponse} from '../lib/portal.js';

export const config={api:{bodyParser:false}};
const MAX=3*1024*1024;
function parse(req) {
  return new Promise((resolve,reject)=>{
    let parser; try{parser=Busboy({headers:req.headers,limits:{files:1,fileSize:MAX,fields:0,parts:2}});}catch{return reject(fail(400,'Carga multipart inválida.'));}
    let buffer,name='foto.jpg',tooLarge=false,invalid=false;
    parser.on('file',(key,stream,info)=>{
      if(key!=='photo'||info.mimeType!=='image/jpeg'){invalid=true;stream.resume();return;}
      name=info.filename;
      const chunks=[];stream.on('data',x=>chunks.push(x));stream.on('limit',()=>tooLarge=true);stream.on('error',reject);
      stream.on('end',()=>buffer=Buffer.concat(chunks));
    });
    parser.on('error',reject);
    req.on('aborted',()=>reject(fail(400,'Carga cancelada.')));
    parser.on('close',()=>{
      if(tooLarge) return reject(fail(413,'La foto supera 3 MB.'));
      if(invalid||!buffer||buffer.length<4||buffer[0]!==255||buffer[1]!==216||buffer[2]!==255) return reject(fail(400,'Se requiere una fotografía JPEG válida.'));
      resolve({buffer,name});
    });
    req.pipe(parser);
  });
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST') return res.status(405).json({error:'Método no permitido.'});
  let db,event,family,photo,epoch,reserved=false,driveId,completed=false;
  try {
    checkOrigin(req);
    db=getAdminDb(); family=await familySession(req,db);
    const {buffer,name}=await parse(req);
    event=eventRef(db);photo=photosRef(db).doc();
    const info=await db.runTransaction(async tx=>{
      const [es,fs]=await Promise.all([tx.get(event),tx.get(family.ref),tx.get(albumLockRef(db))]);
      const e=es.data()||{}, f=fs.data();
      if(!f||f.version!==family.auth.version) throw fail(401,'Vuelve a iniciar sesión.');
      if(e.resetting) throw fail(409,'El álbum se está reiniciando. Intenta después.');
      const count=effectiveCount(f,e);
      if(count>=20) throw fail(409,'Tu familia ya subió 20 fotografías.');
      const epoch=e.albumEpoch||0;
      tx.update(family.ref,{albumEpoch:epoch,photoCount:count+1});
      // Serialize reservations with reset without notifying public album listeners.
      tx.set(albumLockRef(db),{reservationRevision:FieldValue.increment(1)},{merge:true});
      tx.create(photo,{familyId:family.ref.id,albumEpoch:epoch,pendingUntil:Date.now()+300000});
      return {epoch,surname:f.surname};
    });
    epoch=info.epoch;reserved=true;
    const safe=String(name||'foto.jpg').replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,80);
    const file=await uploadDriveFile({buffer,name:photo.id+'_'+safe,mimeType:'image/jpeg'});driveId=file.id;
    // Keep the ID available to a later reset if finishing the transaction fails.
    await photo.update({driveFileId:driveId});
    await db.runTransaction(async tx=>{
      const [es,ps]=await Promise.all([tx.get(event),tx.get(photo)]);
      const e=es.data()||{};
      if(e.resetting||(e.albumEpoch||0)!==epoch||!ps.exists) throw fail(409,'El álbum cambió durante la carga.');
      tx.update(photo,{guestName:info.surname,mimeType:'image/jpeg',fileName:safe,driveFileId:driveId,pendingUntil:FieldValue.delete(),createdAt:FieldValue.serverTimestamp()});
      tx.set(event,{albumRevision:FieldValue.increment(1)},{merge:true});
    });
    completed=true;
    return res.status(201).json({ok:true,photoId:photo.id});
  } catch(error) {
    if(reserved&&!completed) {
      // If finalization committed but acknowledgement was interrupted, do not remove a published photo.
      try {
        const s=await photo.get();
        if(s.data()?.createdAt) return res.status(201).json({ok:true,photoId:photo.id});
        if(driveId) await trashDriveFile(driveId);
        await db.runTransaction(async tx=>{
          const [p,f]=await Promise.all([tx.get(photo),tx.get(family.ref)]);
          if(!p.exists||p.data().createdAt) return;
          if(f.exists&&(f.data().albumEpoch||0)===epoch) tx.update(family.ref,{photoCount:Math.max(0,Number(f.data().photoCount||0)-1)});
          tx.delete(photo);
        });
      } catch(cleanup){console.error('upload cleanup:',cleanup);}
    }
    return errorResponse(res,error);
  }
}
