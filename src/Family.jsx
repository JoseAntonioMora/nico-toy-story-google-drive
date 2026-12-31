import React,{useState,useEffect,useRef} from 'react';
import {portal,compressPhoto} from './client.js';
import {Camera,Upload,X,ChevronLeft,ChevronRight} from 'lucide-react';

export function LoginForm({role,onLogin}) {
  const [username,setUsername]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const admin=role==='admin';
  async function submit(e){
    e.preventDefault();setBusy(true);setMessage('');
    try{const data=await portal(admin?'adminLogin':'familyLogin',{username,password});setPassword('');await onLogin(data);}
    catch(err){setMessage(err.message);}finally{setBusy(false);}
  }
  return <form className="stack form-card" onSubmit={submit}>
    <label>{admin?'Usuario':'Apellido de la familia'}<input value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username" maxLength={100} required placeholder={admin?'Tu usuario':'Ej. Pérez López'}/></label>
    <label>Contraseña<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required maxLength={100}/></label>
    <button className="primary-btn" disabled={busy}>{busy?'Ingresando…':'Ingresar'}</button>
    {message&&<p className="notice error" role="alert">{message}</p>}
  </form>;
}
export function Rsvp({family,onChange,onLogout}) {
  const [status,setStatus]=useState(family.rsvp.status==='pending'?'yes':family.rsvp.status);
  const [adults,setAdults]=useState(family.rsvp.adults||[]),[children,setChildren]=useState(family.rsvp.children||[]);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const changeCount=(setter,n)=>setter(old=>Array.from({length:n},(_,i)=>old[i]||''));
  const fields=(values,setter,type)=>values.map((value,i)=><label key={type+i}>{type} {i+1}<input value={value} onChange={e=>setter(old=>old.map((v,j)=>i===j?e.target.value:v))} required minLength={2} maxLength={100} placeholder="Nombre completo"/></label>);
  function countSelect(label,values,setter,max){return <label>{label}<select value={values.length} onChange={e=>changeCount(setter,Number(e.target.value))}>{Array.from({length:max+1},(_,i)=><option key={i} value={i}>{i}</option>)}</select></label>;}
  async function save(e){e.preventDefault();setBusy(true);setMessage('');try{const data=await portal('rsvp',{status,adults,children});onChange(data.family);setMessage(status==='yes'?'¡Asistencia confirmada!':'Gracias por avisarnos.');}catch(err){setMessage(err.message);}finally{setBusy(false);}}
  return <div className="form-card stack">
    <div className="account-line"><div><strong>Familia {family.surname}</strong><p>{family.leader}</p></div><button className="secondary-btn" onClick={onLogout}>Salir</button></div>
    <div className="seat-summary"><div><strong>{family.adultSeats}</strong><span>Adultos</span></div><div><strong>{family.childSeats}</strong><span>Niños</span></div></div>
    <p className="notice">Estado: <strong>{family.rsvp.status==='yes'?'Confirmada':family.rsvp.status==='no'?'No asistirán':'Pendiente'}</strong></p>
    <form className="stack" onSubmit={save}>
      <fieldset className="rsvp-options"><legend>¿Podrán acompañarnos?</legend><label><input type="radio" name="rsvp" checked={status==='yes'} onChange={()=>setStatus('yes')}/> Sí, asistiremos</label><label><input type="radio" name="rsvp" checked={status==='no'} onChange={()=>setStatus('no')}/> No podremos</label></fieldset>
      {status==='yes'&&<><div className="two-cols">{countSelect('Adultos que asistirán',adults,setAdults,family.adultSeats)}{countSelect('Niños que asistirán',children,setChildren,family.childSeats)}</div>{fields(adults,setAdults,'Adulto')}{fields(children,setChildren,'Niño')}</>}
      <button className="primary-btn" disabled={busy}>{busy?'Guardando…':'Guardar confirmación'}</button>
    </form>
    {message&&<p className="notice" role="status">{message}</p>}
  </div>;
}

export function Gallery({family,onFamilyChange,signal,signalReady,active}) {
  const [photos,setPhotos]=useState([]),[size,setSize]=useState(10),[cursors,setCursors]=useState([null]),[next,setNext]=useState(null);
  const [loading,setLoading]=useState(false),[message,setMessage]=useState(''),[uploading,setUploading]=useState(false),[selected,setSelected]=useState(null),[refresh,setRefresh]=useState(0),[apiRevealed,setApiRevealed]=useState(false),[apiReset,setApiReset]=useState(false);
  const input=useRef(null),dialog=useRef(null),lastRevision=useRef(null),lastRefresh=useRef(0),lastEpoch=useRef(null);
  const cursor=cursors.at(-1),revealed=signalReady?!!signal.photosRevealed:apiRevealed,resetting=signalReady?!!signal.resetting:apiReset;
  // Refresh the first page at most once per 15 seconds while the album is visible.
  // Other pages stay stable so the viewer is not sent back to page one during browsing.
  useEffect(()=>{
    if(!family||!signalReady||!active)return;
    const revision=signal.albumRevision||0, epoch=signal.albumEpoch||0;
    if(lastEpoch.current!==epoch){
      lastEpoch.current=epoch;
      portal('familyMe').then(d=>onFamilyChange(d.family)).catch(()=>{});
      setCursors([null]);setSelected(null);
    }
    if(resetting){setPhotos([]);setSelected(null);setCursors([null]);return;}
    if(lastRevision.current===revision||cursor)return;
    const wait=Math.max(0,15000-(Date.now()-lastRefresh.current));
    const timer=setTimeout(()=>{lastRevision.current=revision;lastRefresh.current=Date.now();setRefresh(v=>v+1);},wait);
    return()=>clearTimeout(timer);
  },[signal.albumRevision,signal.albumEpoch, family?.id, resetting, signalReady, active,cursor]);
  useEffect(()=>{
    if(!family||!active||(signalReady&&resetting))return;
    let alive=true;
    setLoading(true);
    portal('gallery',{size,cursor}).then(d=>{
      if(!alive)return;
      if(d.stale){setCursors([null]);return;}
      setPhotos(d.photos);setNext(d.next);setApiRevealed(!!d.revealed);setApiReset(!!d.resetting);
    }).catch(err=>alive&&setMessage(err.message)).finally(()=>alive&&setLoading(false));
    return()=>{alive=false;};
  },[family?.id,size,cursor,refresh,resetting,active]);
  useEffect(()=>{
    if(!family||signalReady||!active)return;
    const timer=setInterval(()=>setRefresh(v=>v+1),15000);
    return()=>clearInterval(timer);
  },[family?.id,signalReady,active]);
  useEffect(()=>{
    if(selected&&revealed&&!resetting){if(!dialog.current?.open)dialog.current?.showModal();}
    else if(dialog.current?.open)dialog.current.close();
  },[selected,revealed,resetting]);
  async function upload(e){
    const files=Array.from(e.target.files||[]);e.target.value='';
    if(!files.length||uploading)return;
    if(files.length>20-family.photoCount){setMessage('Selecciona como máximo '+(20-family.photoCount)+' fotos.');return;}
    setUploading(true);let done=0;
    try{
      for(const file of files){
        setMessage('Subiendo '+(done+1)+' de '+files.length+'…');
        const blob=await compressPhoto(file),data=new FormData();
        data.append('photo',blob,(file.name.replace(/\.[^.]+$/,'')||'foto')+'.jpg');
        const response=await fetch('/api/upload-photo',{method:'POST',body:data,credentials:'same-origin'});
        let result;try{result=await response.json();}catch{throw Error('La API no respondió.');}
        if(!response.ok)throw Error(result.error||'No se pudo subir la foto.');
        done++;
      }
      setMessage('¡'+done+' fotos compartidas!');
    }catch(err){setMessage(done+' de '+files.length+' subidas. '+err.message);}
    finally{setUploading(false);setCursors([null]);setRefresh(v=>v+1);try{onFamilyChange((await portal('familyMe')).family);}catch{}}
  }
  if(!family)return <div className="form-card centered"><Camera size={32}/><p>Ingresa con tu familia para compartir y ver las fotos.</p><a className="secondary-btn" href="#registro">Ir al acceso</a></div>;
  return <>
    <div className="form-card stack centered"><strong>{family.photoCount} de 20 fotos utilizadas por familia</strong><button className="primary-btn" disabled={uploading||resetting||family.photoCount>=20} onClick={()=>input.current.click()}><Upload size={19}/> {uploading?'Subiendo…':'Subir fotos'}</button><input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={upload}/><p className="muted">JPG, PNG o WebP · optimizadas automáticamente.</p>{message&&<p className="notice" role="status">{message}</p>}</div>
    <p className="reveal-note">{resetting?'Reinicio en curso. Vuelve en unos minutos.':revealed?'¡Álbum revelado! Toca una fotografía para ampliarla.':'Las fotos se mantienen borrosas hasta el final de la fiesta.'}</p>
    {!resetting&&<><div className="album-toolbar"><label>Fotos por página <select value={size} onChange={e=>{setSize(Number(e.target.value));setCursors([null]);}}><option value={10}>10</option><option value={20}>20</option></select></label><span>Página {cursors.length}</span></div>
    {loading&&<p role="status">Cargando fotos…</p>}
    {!loading&&!photos.length&&<div className="form-card centered"><Camera/><p>Todavía no hay fotos en esta página.</p></div>}
    <div className="photo-grid">{photos.map(p=><figure className={'photo-card '+(revealed?'revealed':'blurred')} key={p.id}><button className="photo-open" disabled={!revealed} aria-label={'Ampliar fotografía de '+p.guestName} onClick={()=>setSelected(p)}><img src={p.url} loading="lazy" decoding="async" alt={revealed?'Foto de '+p.guestName:'Recuerdo secreto'}/></button><figcaption>{revealed?p.guestName:'Recuerdo secreto'}</figcaption></figure>)}</div>
    <div className="pagination"><button className="secondary-btn" disabled={cursors.length===1||loading} onClick={()=>setCursors(v=>v.slice(0,-1))}><ChevronLeft size={18}/> Anterior</button><button className="secondary-btn" disabled={!next||loading} onClick={()=>setCursors(v=>[...v,next])}>Siguiente <ChevronRight size={18}/></button></div></>}
    <dialog ref={dialog} className="lightbox" onClose={()=>setSelected(null)} onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
      {selected&&<><button className="lightbox-close" aria-label="Cerrar fotografía" onClick={()=>dialog.current.close()}><X/></button><img src={selected.url} alt={'Foto de '+selected.guestName}/><p>{selected.guestName}</p></>}
    </dialog>
  </>;
}
