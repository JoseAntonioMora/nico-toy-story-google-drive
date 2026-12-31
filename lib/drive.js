let cachedToken = null;
let tokenExpiresAt = 0;

export async function getDriveAccessToken() {
  if (cachedToken && Date.now() < tokenExpiresAt - 60_000) return cachedToken;
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } = process.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REFRESH_TOKEN) {
    throw new Error('Faltan las credenciales OAuth de Google Drive.');
  }
  const body = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    refresh_token: GOOGLE_REFRESH_TOKEN,
    grant_type: 'refresh_token',
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error_description || data.error || 'No se pudo renovar el acceso a Google Drive.');
  cachedToken = data.access_token;
  tokenExpiresAt = Date.now() + (data.expires_in || 3600) * 1000;
  return cachedToken;
}

export async function uploadDriveFile({ buffer, name, mimeType }) {
  const token = await getDriveAccessToken();
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
  if (!folderId) throw new Error('Falta GOOGLE_DRIVE_FOLDER_ID.');
  const boundary = `nico_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const metadata = JSON.stringify({ name, mimeType, parents: [folderId] });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`),
    buffer,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}`, 'Content-Length': String(body.length) },
    body,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Google Drive no pudo guardar la fotografía.');
  return data;
}

export async function downloadDriveFile(fileId) {
  const token = await getDriveAccessToken();
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error('No se pudo recuperar la fotografía de Google Drive.');
  return { buffer: Buffer.from(await response.arrayBuffer()), contentType: response.headers.get('content-type') || 'image/jpeg' };
}

// Only trash a file explicitly referenced by the album and belonging to its configured folder.
export async function trashDriveFile(fileId) {
  if(!/^[\w-]{5,150}$/.test(fileId||'')) throw new Error('ID de Drive inválido.');
  const token=await getDriveAccessToken();
  const url='https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(fileId);
  const headers={Authorization:'Bearer '+token};
  const check=await fetch(url+'?fields=id,parents,trashed',{headers});
  if(check.status===404) return;
  if(!check.ok) throw new Error('No se pudo verificar el archivo de Drive.');
  const file=await check.json();
  if(file.trashed) return;
  if(!process.env.GOOGLE_DRIVE_FOLDER_ID || !file.parents?.includes(process.env.GOOGLE_DRIVE_FOLDER_ID)) throw new Error('El archivo no pertenece a la carpeta del álbum.');
  const response=await fetch(url,{method:'PATCH',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({trashed:true})});
  if(!response.ok && response.status!==404) throw new Error('No se pudo mover una fotografía a la papelera.');
}
