import {randomUUID} from 'node:crypto';
import {FieldValue} from 'firebase-admin/firestore';
import {fail,familyId,passwordHash,newPassword,validText,seats} from './security.js';
import {eventRef,familiesRef,photosRef} from './portal.js';

function validId(id) {
  if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)) throw fail(400,'Familia inválida.');
  return id;
}

// Each family has at most 20 album slots. Guard also against inconsistent legacy data
// so renames/deletions never exceed a single Firestore transaction's write budget.
async function relatedPhotos(tx,db,id) {
  const state=await tx.get(eventRef(db));
  if(state.data()?.resetting) throw fail(409,'Espera a que termine el reinicio del álbum.');
  const snapshot=await tx.get(photosRef(db).where('familyId','==',id).limit(401));
  if(snapshot.docs.length>400) throw fail(409,'Hay demasiados registros vinculados a esta familia. Revisa el álbum antes de continuar.');
  if(snapshot.docs.some(p=>Number(p.data().pendingUntil||0)>Date.now())) {
    throw fail(409,'Esta familia está subiendo fotos. Espera unos minutos y vuelve a intentar.');
  }
  return snapshot.docs;
}
function notifyAlbum(tx,db,photos) {
  if(photos.length) tx.set(eventRef(db),{albumRevision:FieldValue.increment(1)},{merge:true});
}

export async function saveFamily(db,body) {
  const surname=validText(body.surname,'Apellido',2,80),leader=validText(body.leader,'Líder',2,100);
  const adultSeats=seats(body.adultSeats),childSeats=seats(body.childSeats);
  if(adultSeats+childSeats<1||adultSeats+childSeats>50) throw fail(400,'Asigna entre 1 y 50 lugares en total.');
  const id=familyId(surname),families=familiesRef(db),target=families.doc(id);
  const oldId=body.id==null?null:validId(body.id),source=oldId?families.doc(oldId):target;
  const hash=body.password?passwordHash(newPassword(body.password)):null;
  return db.runTransaction(async tx=>{
    const snap=await tx.get(source),f=snap.data();
    if(oldId&&!f) throw fail(404,'Familia no encontrada. Actualiza el panel.');
    if(!oldId&&f) throw fail(409,'Ya existe ese apellido. Usa dos apellidos o un alias único.');
    if(!f&&!hash) throw fail(400,'Asigna una contraseña.');
    if(f&&((f.rsvp?.adults?.length||0)>adultSeats||(f.rsvp?.children?.length||0)>childSeats)) throw fail(400,'No puedes reducir lugares por debajo de los ya confirmados.');

    const moved=Boolean(oldId&&oldId!==id),renamed=Boolean(f&&f.surname!==surname);
    if(moved&&(await tx.get(target)).exists) throw fail(409,'Ya existe una familia con ese apellido. Elige otro.');
    // Read all affected documents before writing. The same family document is
    // reserved by uploads and RSVPs, so a concurrent modification retries safely.
    const photos=renamed||moved?await relatedPhotos(tx,db,oldId):[];
    const changes={surname,leader,adultSeats,childSeats,updatedAt:FieldValue.serverTimestamp()};
    if(hash) changes.passwordHash=hash;
    if(hash||moved) changes.version=randomUUID();
    if(!f) Object.assign(changes,{rsvp:{status:'pending',adults:[],children:[]},photoCount:0,albumEpoch:0,createdAt:FieldValue.serverTimestamp()});

    if(moved) {
      // Keep the entire record (password hash, RSVP, album epoch and count).
      // New ID resolves through the existing surname-based login and revokes old sessions.
      tx.create(target,{...f,...changes});
      tx.delete(source);
    } else {
      tx.set(target,changes,{merge:true});
    }
    for(const photo of photos) tx.update(photo.ref,{familyId:id,guestName:surname});
    notifyAlbum(tx,db,photos);
    return {id,renamed,loginChanged:moved};
  });
}

export async function deleteFamily(db,body) {
  const id=validId(body.id),ref=familiesRef(db).doc(id);
  if(body.confirm!==true) throw fail(400,'Confirma que deseas eliminar esta familia.');
  return db.runTransaction(async tx=>{
    const snap=await tx.get(ref);
    if(!snap.exists) throw fail(404,'Familia no encontrada. Actualiza el panel.');
    const photos=await relatedPhotos(tx,db,id);
    // Removing the account removes its invitations and RSVP, but never a Drive file.
    // Detach pictures so re-creating this surname cannot inherit the old attribution.
    for(const photo of photos) tx.update(photo.ref,{familyId:FieldValue.delete(),guestName:'Invitado'});
    tx.delete(ref);
    notifyAlbum(tx,db,photos);
    return {removed:true,preservedPhotos:photos.length};
  });
}
