import React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { Camera, MapPin, Music2, Pause, Play, Rocket, Star, Upload, Users } from 'lucide-react';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, firebaseConfigured } from './firebase';

const EVENT_ID = 'nico-2-2027';
const MAP_URL = 'https://maps.app.goo.gl/yH26kLneKEMfUSfh6';

function Reveal({ children, className = '' }) {
  return <motion.div className={className} initial={{ opacity: 0, y: 42 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.18 }} transition={{ duration: .75, ease: 'easeOut' }}>{children}</motion.div>;
}

function App() {
  const [guestName, setGuestName] = useState('');
  const [guestId, setGuestId] = useState(() => localStorage.getItem('nicoGuestId') || '');
  const [registeredName, setRegisteredName] = useState(() => localStorage.getItem('nicoGuestName') || '');
  const [photos, setPhotos] = useState([]);
  const [revealed, setRevealed] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [musicStarted, setMusicStarted] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const [adminKey, setAdminKey] = useState('');
  const [adminMessage, setAdminMessage] = useState('');
  const audioRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!firebaseConfigured) return;
    const stop = onSnapshot(doc(db, 'events', EVENT_ID), snap => setRevealed(Boolean(snap.data()?.photosRevealed)));
    return stop;
  }, []);

  useEffect(() => {
    if (!firebaseConfigured || !guestId) { setPhotos([]); return; }
    const stop = onSnapshot(collection(db, 'events', EVENT_ID, 'photos'), snap => {
      setPhotos(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    });
    return stop;
  }, [guestId]);

  const ownPhotos = useMemo(() => photos.filter(p => p.guestId === guestId), [photos, guestId]);

  const toggleMusic = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try { await audio.play(); setMusicOn(true); setMusicStarted(true); }
      catch { setMusicOn(false); setMusicStarted(false); }
    } else { audio.pause(); setMusicOn(false); }
  };

  const registerGuest = async (e) => {
    e.preventDefault();
    const clean = guestName.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    if (!firebaseConfigured) { setUploadMessage('Configura Firebase para habilitar el registro.'); return; }
    const id = crypto.randomUUID();
    try {
      await setDoc(doc(db, 'events', EVENT_ID, 'guests', id), { name: clean, photoCount: 0, createdAt: serverTimestamp() });
      localStorage.setItem('nicoGuestId', id); localStorage.setItem('nicoGuestName', clean);
      setGuestId(id); setRegisteredName(clean); setGuestName(''); setUploadMessage('¡Listo! Ya puedes compartir tus fotos.');
    } catch (err) { setUploadMessage('No se pudo registrar. Revisa la configuración de Firebase.'); console.error(err); }
  };

  const compressPhoto = async (file) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw new Error('Usa fotografías JPG, PNG o WebP. Los archivos HEIC deben convertirse antes.');
    }
    const bitmap = await createImageBitmap(file);
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) throw new Error('No se pudo procesar una de las fotografías.');
    if (blob.size > 3 * 1024 * 1024) throw new Error('Una fotografía sigue pesando más de 3 MB. Selecciona otra imagen.');
    return blob;
  };

  const uploadPhotos = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length || !guestId) return;
    if (ownPhotos.length + files.length > 20) { setUploadMessage(`Puedes subir hasta 20 fotos. Ya tienes ${ownPhotos.length}.`); return; }
    setUploading(true); setUploadMessage('Preparando y subiendo tus fotos…');
    try {
      for (let index = 0; index < files.length; index++) {
        const blob = await compressPhoto(files[index]);
        const form = new FormData();
        form.append('guestId', guestId);
        form.append('photo', blob, `${files[index].name.replace(/\.[^.]+$/, '') || 'foto'}.jpg`);
        const response = await fetch('/api/upload-photo', { method: 'POST', body: form });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'No se pudo subir una fotografía.');
        setUploadMessage(`Subiendo fotografías… ${index + 1} de ${files.length}`);
      }
      setUploadMessage('¡Fotos compartidas! Gracias por ser parte de la aventura.');
    } catch (err) {
      console.error(err);
      setUploadMessage(err.message || 'Ocurrió un error al subir. Intenta de nuevo.');
    } finally { setUploading(false); }
  };

  const revealPhotos = async (e) => {
    e.preventDefault(); setAdminMessage('Verificando clave…');
    try {
      const response = await fetch('/api/reveal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId: EVENT_ID, key: adminKey }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo revelar el álbum.');
      setRevealed(true); setAdminMessage('¡Álbum revelado para todos los invitados!'); setAdminKey('');
    } catch (err) { setAdminMessage(err.message); }
  };

  return <>
    <audio ref={audioRef} src="/assets/musica.mp3" loop preload="none" />
    <button className="music-bubble" onClick={toggleMusic} aria-label={musicOn ? 'Pausar música' : 'Reproducir música'}>
      <span className="radio-icon"><Music2 size={20}/></span><span className="music-label">{musicOn ? 'Pausar' : 'Música'}</span>{musicOn ? <Pause size={17}/> : <Play size={17}/>}
    </button>
    <header className="hero sky" id="inicio">
      <div className="cloud cloud-one"/><div className="cloud cloud-two"/><div className="cloud cloud-three"/><div className="cloud cloud-four"/><div className="cloud cloud-five"/><div className="cloud cloud-six"/><div className="cloud cloud-seven"/>
      <div className="hero-stars">✦　✧　✦</div>
      <motion.div className="hero-content hero-art-content" initial={{ opacity: 0, scale: .92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: .9 }}>
        <p className="eyebrow">¡ATENCIÓN, JUGUETES!</p>
        <div className="hero-art-row">
          <img className="hero-side-character" src="/assets/buzz.png" alt="Buzz Lightyear" />
          <img className="hero-fiesta" src="/assets/fiesta.png" alt="Nico cumple 2 años - invitación Toy Story" />
          <img className="hero-side-character" src="/assets/woody.png" alt="Woody" />
        </div>
        <p className="hero-subtitle">Una aventura de otro planeta te espera</p>
        <a className="scroll-cue" href="#invitacion">¡Despega conmigo! <span>↓</span></a>
      </motion.div>
      <div className="cloud-floor"/>
    </header>

    <main>
      <section className="section invitation sky-section" id="invitacion">
        <div className="sky-cloud-layer" aria-hidden="true"><i/><i/><i/><i/></div>
        <img className="toy-float toy-alien" src="/assets/alien.png" alt="Alien de Toy Story" />
        <Reveal><div className="section-kicker">⭐ UNA MISIÓN MUY ESPECIAL ⭐</div><h2>¡Estás invitado!</h2><p className="lead">Prepara tu traje espacial y tu sombrero de vaquero…</p></Reveal>
        <Reveal className="ticket-wrap"><article className="ticket">
          <div className="ticket-top"><span>NICO'S TOYS</span><span>INVITACIÓN OFICIAL</span></div>
          <div className="ticket-main"><p className="ticket-small">CELEBRAMOS EL CUMPLEAÑOS DE</p><h3>NICO</h3><div className="age">2 <small>AÑITOS</small></div>
            <div className="details-grid"><div><span>📅 FECHA</span><strong>23 de enero de 2027</strong></div><div><span>🕙 HORA</span><strong>10:00 AM</strong></div></div>
            <a className="location-link" href={MAP_URL} target="_blank" rel="noreferrer"><MapPin size={19}/> Ver ubicación del festejo</a>
          </div><div className="ticket-bottom">¡NO FALTES, VAQUERO! <span>🚀</span></div>
        </article></Reveal>
      </section>

      <section className="section jump-section sky-section">
        <div className="sky-cloud-layer" aria-hidden="true"><i/><i/><i/><i/></div>
        <img className="toy-float toy-rex" src="/assets/rex.png" alt="Rex" />
        <img className="toy-float toy-jessie" src="/assets/jessie.png" alt="Jessie" />
        <Reveal><div className="buzz-callout"><div className="buzz-copy"><span className="space-tag">COMANDO ESTELAR</span><h2>¡A BRINCAR<br/>HASTA EL INFINITO!</h2><p>Te invito a brincar para festejar mi cumpleaños</p><strong>“Two infinity and beyond”</strong></div><img src="/assets/buzz.png" alt="Buzz Lightyear"/></div></Reveal>
      </section>

      <section className="section hosts-section sky-section">
        <div className="sky-cloud-layer" aria-hidden="true"><i/><i/><i/><i/></div>
        <img className="toy-float toy-slinky" src="/assets/slinky.png" alt="Slinky" />
        <img className="toy-float toy-hamm" src="/assets/hamm.png" alt="Hamm" />
        <Reveal><div className="woody-card"><img src="/assets/woody.png" alt="Woody"/><div><span className="section-kicker">TUS ANFITRIONES</span><h2>Fer y Toño</h2><p>¡Te esperamos para compartir una tarde llena de juegos, risas y mucha diversión!</p></div></div></Reveal>
      </section>

      <section className="section rsvp-section sky-section" id="registro">
        <div className="sky-cloud-layer" aria-hidden="true"><i/><i/><i/><i/></div>
        <img className="toy-float toy-potato" src="/assets/mr-potato-head.png" alt="Mr. Potato Head" />
        <Reveal><span className="section-kicker">REPORTE A LA BASE</span><h2>¿Vienes a la misión?</h2><p className="lead">Registra tu nombre para unirte a la aventura.</p>
          {!guestId ? <form className="guest-form" onSubmit={registerGuest}><label htmlFor="guest">Nombre del invitado</label><input id="guest" value={guestName} onChange={e => setGuestName(e.target.value)} placeholder="Ej. Fer" maxLength={60} required/><button className="primary-btn" type="submit">¡Me apunto! <Rocket size={18}/></button></form> : <div className="registered"><Users/><div><strong>¡Hola, {registeredName}!</strong><span>Ya estás en la lista de la tripulación.</span></div></div>}
          {uploadMessage && <p className="status-message" role="status">{uploadMessage}</p>}
        </Reveal>
      </section>

      <section className="section album-section sky-section" id="album">
        <div className="sky-cloud-layer" aria-hidden="true"><i/><i/><i/><i/></div>
        <img className="toy-float toy-bopeep" src="/assets/bo-peep.png" alt="Bo Peep" />
        <img className="toy-float toy-forky" src="/assets/forky.png" alt="Forky" />
        <Reveal><span className="section-kicker">RECUERDOS DE LA MISIÓN</span><h2>El álbum de la aventura</h2><p className="lead">Comparte hasta 20 fotos de la celebración. ¡Entre todos construiremos este recuerdo!</p>
          {!guestId ? <div className="album-locked"><Camera/><p>Primero registra tu nombre para poder subir fotografías.</p></div> : <div className="upload-panel"><div className="upload-count">{ownPhotos.length} / 20 fotos utilizadas</div><button className="primary-btn" disabled={uploading || ownPhotos.length >= 20} onClick={() => fileRef.current?.click()}><Upload size={18}/>{uploading ? 'Subiendo…' : 'Subir mis fotos'}</button><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={uploadPhotos}/><p className="hint">Máximo 20 imágenes por invitado · JPG, PNG o WebP · hasta 3 MB después de optimizar.</p></div>}
          {photos.length > 0 && <div className="photo-grid">{photos.map(photo => <figure className={`photo-card ${revealed ? 'revealed' : 'blurred'}`} key={photo.id}><img src={photo.url} alt={`Foto compartida por ${photo.guestName || 'un invitado'}`}/><figcaption>{revealed ? photo.guestName : '¡Un recuerdo secreto!'}</figcaption></figure>)}</div>}
          {photos.length === 0 && <div className="album-empty"><Camera size={34}/><p>Las fotos aparecerán aquí conforme las compartan los invitados.</p></div>}
          <p className="reveal-note">{revealed ? '✨ ¡Sorpresa! Todas las fotos están reveladas.' : '🔒 Las fotos permanecerán borrosas hasta que los anfitriones revelen el álbum.'}</p>
        </Reveal>
      </section>

      <section className="admin-section"><details><summary>Acceso de anfitriones</summary><form onSubmit={revealPhotos} className="admin-form"><label htmlFor="admin-key">Clave para revelar todas las fotos</label><input id="admin-key" type="password" value={adminKey} onChange={e => setAdminKey(e.target.value)} placeholder="Clave de administrador" required/><button type="submit">Revelar álbum</button></form>{adminMessage && <p className="status-message">{adminMessage}</p>}</details></section>
    </main>
    <footer><div className="footer-clouds">☁　☁　☁</div><div className="footer-characters"><img src="/assets/buzz.png" alt="Buzz Lightyear"/><img src="/assets/woody.png" alt="Woody"/></div><p>“Hasta el infinito… ¡y más allá!”</p><strong>NICO · 2 AÑOS · 2027</strong><small>Hecho con mucho cariño por Fer y Toño</small></footer>
    {!firebaseConfigured && <div className="setup-banner">Vista de demostración: configura las variables de Firebase para activar registro y álbum.</div>}
  </>;
}

export default App;
