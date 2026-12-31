import { createHmac, createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
export const EVENT_ID = 'nico-2-2027';
export const fail = (status, message) => Object.assign(new Error(message), {status});
export function same(a,b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x,y);
}
export function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
}
export function familyId(value) {return createHash('sha256').update(normalize(value)).digest('hex');}
export function passwordHash(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password,salt,64).toString('hex');
}
export function checkPassword(password,stored) {
  const [salt,hash] = String(stored || '').split(':');
  if (!salt || !hash) {scryptSync(password,'dummy-nico-salt',64);return false;}
  return same(scryptSync(password,salt,64).toString('hex'),hash);
}
function secret() {
  const v=process.env.SESSION_SECRET;
  if (!v || v.length<32) throw fail(503,'Configura SESSION_SECRET en Vercel (mínimo 32 caracteres).');
  return v;
}
function sign(payload) {return createHmac('sha256',secret()).update(payload).digest('base64url');}
export function issueToken(role,id,version) {
  const ttl=role==='admin'?12*3600:7*86400;
  const payload=Buffer.from(JSON.stringify({role,id,version,exp:Math.floor(Date.now()/1000)+ttl})).toString('base64url');
  return {value:payload+'.'+sign(payload),ttl};
}
export function verifyToken(value,role) {
  if (!value || value.length>2048) return null;
  const [payload,sig,extra]=value.split('.');
  if (!payload || !sig || extra || !same(sign(payload),sig)) return null;
  try {const o=JSON.parse(Buffer.from(payload,'base64url').toString());return o.role===role && o.exp>Math.floor(Date.now()/1000)?o:null;}catch{return null;}
}
const cookieName=role=>role==='admin'?'nico_admin_v2':'nico_family_v2';
export function setSession(req,res,role,token) {
  const secure = process.env.VERCEL_ENV==='production' || req.headers['x-forwarded-proto']==='https';
  res.setHeader('Set-Cookie',cookieName(role)+'='+ (token?.value||'')+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+(token?.ttl||0)+(secure?'; Secure':''));
}
export function session(req,role) {
  const name=cookieName(role)+'=';
  const entry=String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name));
  return verifyToken(entry?.slice(name.length),role);
}
export function checkOrigin(req) {
  if (req.headers['sec-fetch-site']==='cross-site') throw fail(403,'Solicitud no permitida.');
  if(req.headers.origin) {
    let host; try{host=new URL(req.headers.origin).host;}catch{throw fail(403,'Origen inválido.');}
    if(host!==req.headers.host && host!==req.headers['x-forwarded-host']) throw fail(403,'Origen inválido.');
  }
}
export function validText(value,label,min=2,max=100) {
  const s=typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
  if(s.length<min||s.length>max) throw fail(400,label+' debe tener entre '+min+' y '+max+' caracteres.');
  return s;
}
export function seats(value) {if(!Number.isInteger(value)||value<0||value>50) throw fail(400,'Los lugares deben ser enteros de 0 a 50.');return value;}
export function newPassword(value) {if(typeof value!=='string'||value.length<8||value.length>100) throw fail(400,'La contraseña familiar debe tener entre 8 y 100 caracteres.');return value;}
export function effectiveCount(family,event) {return (family.albumEpoch||0)===(event.albumEpoch||0)?Number(family.photoCount||0):0;}
export function validRsvp(body,family) {
  if(!['yes','no'].includes(body.status)) throw fail(400,'Selecciona si asistirás.');
  if(body.status==='no') return {status:'no',adults:[],children:[]};
  if(!Array.isArray(body.adults)||!Array.isArray(body.children)||body.adults.length>family.adultSeats||body.children.length>family.childSeats||body.adults.length+body.children.length===0) throw fail(400,'Confirma al menos un lugar sin superar los cupos asignados.');
  return {status:'yes',adults:body.adults.map(n=>validText(n,'Nombre del adulto',2,100)),children:body.children.map(n=>validText(n,'Nombre del niño',2,100))};
}
export function adminVersion() {
  const {ADMIN_USERNAME,ADMIN_PASSWORD}=process.env;
  if(!ADMIN_USERNAME||!ADMIN_PASSWORD||ADMIN_PASSWORD.length<16) throw fail(503,'Configura ADMIN_USERNAME y ADMIN_PASSWORD (mínimo 16 caracteres).');
  return createHmac('sha256',secret()).update(ADMIN_USERNAME+'\0'+ADMIN_PASSWORD).digest('hex');
}
