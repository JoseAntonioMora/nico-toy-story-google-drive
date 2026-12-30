import { getAdminDb } from './_lib/admin.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido.' });
  const { eventId, key } = req.body || {};
  if (!process.env.ADMIN_REVEAL_KEY) return res.status(503).json({ error: 'Falta configurar ADMIN_REVEAL_KEY.' });
  if (key !== process.env.ADMIN_REVEAL_KEY) return res.status(401).json({ error: 'Clave incorrecta.' });
  if (eventId !== 'nico-2-2027') return res.status(400).json({ error: 'Evento no válido.' });
  try {
    await getAdminDb().doc(`events/${eventId}`).set({ photosRevealed: true, revealedAt: new Date() }, { merge: true });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudo actualizar el álbum.' });
  }
}
