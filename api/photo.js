import { getAdminDb } from './_lib/admin.js';
import { downloadDriveFile } from './_lib/drive.js';

const EVENT_ID = 'nico-2-2027';
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const photoId = String(req.query.id || '');
  if (!/^[A-Za-z0-9_-]{10,100}$/.test(photoId)) return res.status(400).end('ID inválido.');
  try {
    const snap = await getAdminDb().doc(`events/${EVENT_ID}/photos/${photoId}`).get();
    if (!snap.exists) return res.status(404).end('Fotografía no encontrada.');
    const photo = snap.data();
    const { buffer, contentType } = await downloadDriveFile(photo.driveFileId);
    res.setHeader('Content-Type', photo.mimeType || contentType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
    return res.status(200).send(buffer);
  } catch (error) {
    console.error('photo:', error);
    return res.status(502).end('No se pudo mostrar la fotografía.');
  }
}
