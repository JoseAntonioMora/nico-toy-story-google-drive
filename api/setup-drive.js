import { getDriveAccessToken } from './_lib/drive.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido.' });
  const supplied = req.headers['x-setup-key'];
  if (!process.env.DRIVE_SETUP_KEY || supplied !== process.env.DRIVE_SETUP_KEY) {
    return res.status(401).json({ error: 'Clave de configuración incorrecta.' });
  }
  try {
    const token = await getDriveAccessToken();
    const response = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'NICO_CUMPLE_2', mimeType: 'application/vnd.google-apps.folder' }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || 'No se pudo crear la carpeta en Drive.');
    return res.status(201).json({ ok: true, folderId: data.id, name: data.name, message: 'Copia folderId a GOOGLE_DRIVE_FOLDER_ID y vuelve a desplegar.' });
  } catch (error) {
    console.error('setup-drive:', error);
    return res.status(500).json({ error: error.message || 'No se pudo configurar Google Drive.' });
  }
}
