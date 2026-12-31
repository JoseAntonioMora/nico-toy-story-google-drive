import { randomUUID } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '../lib/admin.js';
import { trashDriveFile } from '../lib/drive.js';
import { EVENT_ID, fail, same, normalize, familyId, passwordHash, checkPassword, issueToken, setSession, adminVersion, checkOrigin, validText, seats, newPassword, validRsvp } from '../lib/security.js';
import { eventRef, familiesRef, photosRef, albumLockRef, familySession, adminSession, eitherSession, publicFamily, throttle, errorResponse } from '../lib/portal.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST') return res.status(405).json({error:'Método no permitido.'});
  try {
    checkOrigin(req);
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
    const db=getAdminDb(), event=eventRef(db), families=familiesRef(db), photos=photosRef(db);
    const eventData=async()=> (await event.get()).data()||{};
    const reply=value=>res.status(200).json(value);
    if(body.action==='familyLogin'||body.action==='adminLogin') {
      const role=body.action==='familyLogin'?'family':'admin';
      const who=validText(body.username,'Usuario',1,100);
      if(typeof body.password!=='string'||body.password.length>100||!body.password) throw fail(400,'Introduce tu contraseña.');
      await throttle(req,db,role,normalize(who));
      if(role==='admin') {
        const version=adminVersion();
        if(!same(who,process.env.ADMIN_USERNAME)||!same(body.password,process.env.ADMIN_PASSWORD)) throw fail(401,'Usuario o contraseña incorrectos.');
        setSession(req,res,'admin',issueToken('admin','host',version));
        return reply({ok:true});
      }
      const id=familyId(who),snap=await families.doc(id).get(),f=snap.data();
      if(!checkPassword(body.password,f?.passwordHash)||!f) throw fail(401,'Apellido o contraseña incorrectos.');
      setSession(req,res,'family',issueToken('family',id,f.version));
      return reply({family:publicFamily(id,f,await eventData())});
    }
    if(body.action==='familyLogout'||body.action==='adminLogout') {
      setSession(req,res,body.action==='adminLogout'?'admin':'family',null);return reply({ok:true});
    }
    if(body.action==='familyMe'||body.action==='rsvp') {
      const f=await familySession(req,db);
      if(body.action==='rsvp') {
        const updated=await db.runTransaction(async tx=>{
          const snap=await tx.get(f.ref),data=snap.data();
          if(!data||data.version!==f.auth.version) throw fail(401,'Vuelve a iniciar sesión.');
          const rsvp=validRsvp(body,data);
          tx.update(f.ref,{rsvp:{...rsvp,updatedAt:FieldValue.serverTimestamp()}});
          return {...data,rsvp};
        });
        return reply({family:publicFamily(f.ref.id,updated,await eventData())});
      }
      return reply({family:publicFamily(f.ref.id,f.data,await eventData())});
    }
    if(body.action==='gallery') {
      await eitherSession(req,db);
      const e=await eventData();
      if(e.resetting) return reply({photos:[],next:null,resetting:true});
      const size=body.size===20?20:10;
      let query=photos.orderBy('createdAt','desc');
      if(body.cursor) {
        if(!/^[\w-]{10,100}$/.test(body.cursor)) throw fail(400,'Página inválida.');
        const cursor=await photos.doc(body.cursor).get();
        if(!cursor.exists||!cursor.data().createdAt) return reply({photos:[],next:null,stale:true});
        query=query.startAfter(cursor);
      }
      const snap=await query.limit(size+1).get(), docs=snap.docs.slice(0,size);
      return reply({photos:docs.map(d=>({id:d.id,url:'/api/photo?id='+d.id,guestName:d.data().guestName||'Una familia'})),next:snap.docs.length>size?docs.at(-1).id:null, revealed:!!e.photosRevealed});
    }

    adminSession(req);
    if(body.action==='adminList') {
      const [snap,e]=await Promise.all([families.get(),eventData()]);
      return reply({families:snap.docs.map(d=>publicFamily(d.id,d.data(),e)).sort((a,b)=>a.surname.localeCompare(b.surname,'es')),revealed:!!e.photosRevealed,resetting:!!e.resetting,resetId:e.resetId||null});
    }
    if(body.action==='saveFamily') {
      const surname=validText(body.surname,'Apellido',2,80),leader=validText(body.leader,'Líder',2,100);
      const adultSeats=seats(body.adultSeats),childSeats=seats(body.childSeats);
      if(adultSeats+childSeats<1||adultSeats+childSeats>50) throw fail(400,'Asigna entre 1 y 50 lugares en total.');
      const id=familyId(surname),ref=families.doc(id);
      if(body.id && body.id!==id) throw fail(400,'El apellido de acceso no se puede cambiar; usa un apellido único al crear.');
      const hash=body.password?passwordHash(newPassword(body.password)):null;
      await db.runTransaction(async tx=>{
        const snap=await tx.get(ref),f=snap.data();
        if(body.id && !f) throw fail(404,'Familia no encontrada.');
        if(!body.id && f) throw fail(409,'Ya existe ese apellido. Usa dos apellidos o un alias único.');
        if(!f && !hash) throw fail(400,'Asigna una contraseña.');
        if(f && ((f.rsvp?.adults?.length||0)>adultSeats||(f.rsvp?.children?.length||0)>childSeats)) throw fail(400,'No puedes reducir lugares por debajo de los ya confirmados.');
        const changes={surname,leader,adultSeats,childSeats,updatedAt:FieldValue.serverTimestamp()};
        if(hash) Object.assign(changes,{passwordHash:hash,version:randomUUID()});
        if(!f) Object.assign(changes,{rsvp:{status:'pending',adults:[],children:[]},photoCount:0,albumEpoch:0,createdAt:FieldValue.serverTimestamp()});
        tx.set(ref,changes,{merge:true});
      });
      return reply({ok:true});
    }
    if(body.action==='resetRsvp') {
      if(!/^[a-f0-9]{64}$/.test(body.id||'')) throw fail(400,'Familia inválida.');
      await families.doc(body.id).update({rsvp:{status:'pending',adults:[],children:[]}});
      return reply({ok:true});
    }
    if(body.action==='reveal') {
      await db.runTransaction(async tx=>{
        const s=await tx.get(event);
        if(s.data()?.resetting) throw fail(409,'Primero termina el reinicio.');
        tx.set(event,{photosRevealed:!!body.revealed,albumRevision:FieldValue.increment(1)},{merge:true});
      });
      return reply({ok:true});
    }
    if(body.action==='resetStart') {
      if(body.confirm!=='REINICIAR') throw fail(400,'Escribe REINICIAR para confirmar.');
      const resetId=await db.runTransaction(async tx=>{
        const e=(await tx.get(event)).data()||{};
        if(e.resetting) return e.resetId;
        await tx.get(albumLockRef(db));
        const pending=await tx.get(photos.where('pendingUntil','>',Date.now()).limit(1));
        if(!pending.empty) throw fail(409,'Hay fotos subiendo. Espera unos minutos y vuelve a intentar.');
        const id=randomUUID();
        tx.set(albumLockRef(db),{reservationRevision:FieldValue.increment(1)},{merge:true});
        tx.set(event,{resetting:true,resetId:id,photosRevealed:false,albumRevision:FieldValue.increment(1)},{merge:true});
        return id;
      });
      return reply({resetId});
    }
    if(body.action==='resetStep') {
      const e=await eventData();
      if(!e.resetting||e.resetId!==body.resetId) throw fail(409,'El reinicio ya terminó o cambió. Actualiza el panel.');
      const snap=await photos.limit(8).get();
      if(snap.empty) {
        await db.runTransaction(async tx=>{
          const state=(await tx.get(event)).data()||{};
          if(!state.resetting||state.resetId!==body.resetId) return;
          const left=await tx.get(photos.limit(1));
          if(!left.empty) throw fail(409,'Quedan fotografías por limpiar; reanuda el reinicio.');
          tx.set(event,{resetting:false,resetId:null,photosRevealed:false,albumEpoch:FieldValue.increment(1),albumRevision:FieldValue.increment(1)},{merge:true});
        });
        return reply({done:true,removed:0});
      }
      // Do not delete Firestore metadata until Drive confirms trash; retry safely after interruption.
      const results=await Promise.allSettled(snap.docs.map(async d=>{
        const state=await eventData();
        if(!state.resetting||state.resetId!==body.resetId) throw fail(409,'El reinicio cambió.');
        if(d.data().driveFileId) await trashDriveFile(d.data().driveFileId);
        else if(d.data().createdAt) throw new Error('Foto anterior sin ID de Drive; revisa su documento.');
        await d.ref.delete();
      }));
      const removed=results.filter(r=>r.status==='fulfilled').length;
      if(results.some(r=>r.status==='rejected')) {
        results.filter(r=>r.status==='rejected').forEach(r=>console.error('reset:',r.reason));
        throw fail(502,'No se pudieron retirar todas las fotos de Drive. Revisa los logs y pulsa Reanudar; las familias se conservan.');
      }
      return reply({done:false,removed});
    }
    throw fail(400,'Acción desconocida.');
  } catch(error) {return errorResponse(res,error);}
}
