import Busboy from 'busboy';
import { getAdminDb } from './_lib/admin.js';
import { uploadDriveFile } from './_lib/drive.js';
import { FieldValue } from 'firebase-admin/firestore';

export const config = { api: { bodyParser: false } };
const EVENT_ID = 'nico-2-2027';
const MAX_FILE_BYTES = 3 * 1024 * 1024;

function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const bb = Busboy({ headers: req.headers, limits: { files: 1, fileSize: MAX_FILE_BYTES, fields: 2 } });
    let guestId = '';
    let fileBuffer = null;
    let fileName = 'foto.jpg';
    let mimeType = '';
    let tooLarge = false;
    bb.on('field', (name, value) => { if (name === 'guestId') guestId = value; });
    bb.on('file', (name, stream, info) => {
      if (name !== 'photo') { stream.resume(); return; }
      fileName = info.filename || fileName;
      mimeType = info.mimeType || '';
      const chunks = [];
      stream.on('data', chunk => chunks.push(chunk));
      stream.on('limit', () => { tooLarge = true; });
      stream.on('end', () => { fileBuffer = Buffer.concat(chunks); });
    });
    bb.on('error', reject);
    bb.on('finish', () => {
      if (tooLarge) return reject(new Error('La fotografía supera 3 MB.'));
      if (!guestId || !fileBuffer) return reject(new Error('Falta el invitado o la fotografía.'));
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) return reject(new Error('Formato no permitido. Usa JPG, PNG o WebP.'));
      resolve({ guestId, fileBuffer, fileName, mimeType });
    });
    req.pipe(bb);
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido.' });
  let reservation = false;
  let db;
  let guestRef;
  try {
    const parsed = await parseMultipart(req);
    db = getAdminDb();
    guestRef = db.doc(`events/${EVENT_ID}/guests/${parsed.guestId}`);
    let guestName = '';
    await db.runTransaction(async tx => {
      const snap = await tx.get(guestRef);
      if (!snap.exists) throw new Error('No encontramos tu registro. Registra nuevamente tu nombre.');
      const count = Number(snap.data().photoCount || 0);
      if (count >= 20) throw new Error('Ya alcanzaste el límite de 20 fotografías.');
      guestName = snap.data().name;
      tx.update(guestRef, { photoCount: count + 1 });
      reservation = true;
    });

    const cleanName = parsed.fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
    const driveFile = await uploadDriveFile({
      buffer: parsed.fileBuffer,
      name: `${parsed.guestId}_${Date.now()}_${cleanName}`,
      mimeType: parsed.mimeType,
    });
    const photoRef = db.collection(`events/${EVENT_ID}/photos`).doc();
    await photoRef.set({
      guestId: parsed.guestId,
      guestName,
      driveFileId: driveFile.id,
      fileName: cleanName,
      mimeType: parsed.mimeType,
      url: `/api/photo?id=${photoRef.id}`,
      createdAt: FieldValue.serverTimestamp(),
    });
    return res.status(201).json({ ok: true, photoId: photoRef.id });
  } catch (error) {
    if (reservation && guestRef && db) {
      try { await guestRef.update({ photoCount: FieldValue.increment(-1) }); } catch { /* no-op */ }
    }
    const message = error.message || 'No se pudo subir la fotografía.';
    const status = /límite|supera|Formato|Falta|No encontramos/.test(message) ? 400 : 500;
    console.error('upload-photo:', error);
    return res.status(status).json({ error: message });
  }
}
