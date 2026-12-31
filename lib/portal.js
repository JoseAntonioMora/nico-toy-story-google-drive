import {createHash} from 'node:crypto';
import {getAdminDb} from './admin.js';
import {EVENT_ID,fail,session,adminVersion,same,effectiveCount} from './security.js';

export const eventRef = db => db.doc('events/'+EVENT_ID);
export const familiesRef = db => eventRef(db).collection('families');
export const photosRef = db => eventRef(db).collection('photos');
export const albumLockRef = db => eventRef(db).collection('internal').doc('albumLock');
export async function familySession(req,db=getAdminDb()) {
  const auth=session(req,'family');
  if(!auth || !/^[a-f0-9]{64}$/.test(auth.id)) throw fail(401,'Inicia sesión con tu familia.');
  const ref=familiesRef(db).doc(auth.id), snap=await ref.get();
  if(!snap.exists||snap.data().version!==auth.version) throw fail(401,'Tu sesión terminó. Inicia sesión nuevamente.');
  return {ref,data:snap.data(),auth};
}
export function adminSession(req) {
  const auth=session(req,'admin');
  if(!auth || !same(auth.version,adminVersion())) throw fail(401,'Inicia sesión como anfitrión.');
  return auth;
}
export async function eitherSession(req,db) {
  if(session(req,'admin')) {try{return adminSession(req);}catch{}}
  return familySession(req,db);
}
export function publicFamily(id,f,e={}) {
  return {id,surname:f.surname,leader:f.leader,adultSeats:f.adultSeats,childSeats:f.childSeats,rsvp:f.rsvp||{status:'pending',adults:[],children:[]},photoCount:effectiveCount(f,e)};
}
export async function throttle(req,db,role,account) {
  // Fixed windows by source IP and normalized account, with a ceiling even across IPs.
  const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
  const hash=v=>createHash('sha256').update(v).digest('hex');
  const refs=[eventRef(db).collection('loginLimits').doc(hash(role+'|ip|'+ip)),eventRef(db).collection('loginLimits').doc(hash(role+'|account|'+account))];
  await db.runTransaction(async tx=>{
    const docs=await Promise.all(refs.map(ref=>tx.get(ref)));
    const now=Date.now(), counts=docs.map(s=>s.exists&&s.data().until>now?s.data().count:0);
    if(counts[0]>=30||counts[1]>=12) throw fail(429,'Demasiados intentos. Vuelve a intentar en 15 minutos.');
    refs.forEach((r,i)=>tx.set(r,{count:counts[i]+1,until:counts[i]?docs[i].data().until:now+900000}));
  });
}
export function errorResponse(res,error) {
  if(!error.status) console.error('API:',error);
  return res.status(error.status||500).json({error:error.status?error.message:'Ocurrió un error en el servidor. Revisa los registros de Vercel.'});
}
