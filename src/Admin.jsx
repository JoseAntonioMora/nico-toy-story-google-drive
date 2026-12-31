import React,{useEffect,useState} from 'react';
import {LoginForm} from './Family.jsx';
import {portal} from './client.js';
import {Download,Plus,RefreshCw,LogOut,Pencil,Trash2} from 'lucide-react';

const blank={surname:'',leader:'',adultSeats:1,childSeats:0,password:''};
function totals(families) {
  return families.reduce((acc,f)=>({adults:acc.adults+f.adultSeats,children:acc.children+f.childSeats,confirmedAdults:acc.confirmedAdults+(f.rsvp.adults?.length||0),confirmedChildren:acc.confirmedChildren+(f.rsvp.children?.length||0),pending:acc.pending+(f.rsvp.status==='pending'?1:0)}),{adults:0,children:0,confirmedAdults:0,confirmedChildren:0,pending:0});
}
async function downloadPdf(families) {
  const {jsPDF}=await import('jspdf');
  const doc=new jsPDF({format:'a4',unit:'mm'}), t=totals(families);
  let y=0,page=0;
  function newPage(){if(page++)doc.addPage();doc.setFillColor(23,75,123);doc.rect(0,0,210,31,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(19);doc.text('Nico cumple 2 | Invitados confirmados',12,15);doc.setFont('helvetica','normal');doc.setFontSize(11);doc.text('23 de enero de 2027, 10:00 AM',12,23);doc.setTextColor(25,45,70);y=41;doc.setFontSize(11);doc.text('Adultos: '+t.confirmedAdults+'  |  Niños: '+t.confirmedChildren+'  |  Total: '+(t.confirmedAdults+t.confirmedChildren),12,y);y+=10;}
  function line(text,indent=0,bold=false){doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(11);for(const part of doc.splitTextToSize(text,186-indent)){if(y>280){newPage();doc.setFont('helvetica',bold?'bold':'normal');}doc.text(part,12+indent,y);y+=6;}}
  newPage();
  for(const f of families.filter(f=>f.rsvp.status==='yes')){
    if(y>258)newPage();
    line('Familia '+f.surname+' — '+f.leader,0,true);
    f.rsvp.adults.forEach(name=>line('Adulto: '+name,4));f.rsvp.children.forEach(name=>line('Niño: '+name,4));y+=4;
  }
  if(!t.confirmedAdults&&!t.confirmedChildren)line('Aún no hay confirmaciones.');
  const count=doc.getNumberOfPages();
  for(let i=1;i<=count;i++){doc.setPage(i);doc.setFontSize(9);doc.setTextColor(90);doc.text('Página '+i+' de '+count,198,289,{align:'right'});}
  doc.save('invitados-confirmados-nico.pdf');
}

export default function Admin() {
  const [data,setData]=useState(null),[checking,setChecking]=useState(true),[form,setForm]=useState(blank),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[search,setSearch]=useState(''),[filter,setFilter]=useState('all'),[confirm,setConfirm]=useState('');
  async function load(){try{setData(await portal('adminList'));}catch(err){if(err.status===401)setData(null);else setMessage(err.message);}finally{setChecking(false);}}
  useEffect(()=>{load();},[]);
  async function action(fn){setBusy(true);setMessage('');try{await fn();await load();}catch(err){setMessage(err.message);if(err.status===401)setData(null);}finally{setBusy(false);}}
  const submit=e=>{e.preventDefault();action(async()=>{
    const editing=!!form.id;
    const saved=await portal('saveFamily',form);
    setForm({...blank});
    setMessage(saved.loginChanged?'Familia actualizada. Comparte el nuevo apellido; la familia deberá iniciar sesión nuevamente.':editing?'Familia actualizada correctamente.':'Familia guardada. Comparte el apellido y la contraseña en privado.');
  });};
  function removeFamily(f){
    if(!window.confirm('¿Eliminar a la familia '+f.surname+'? Se eliminarán su acceso, sus lugares y su confirmación. Las fotos se conservarán en el álbum sin su nombre. Esta acción no se puede deshacer.'))return;
    action(async()=>{
      await portal('deleteFamily',{id:f.id,confirm:true});
      setForm(old=>old.id===f.id?{...blank}:old);
      setMessage('Familia '+f.surname+' eliminada. Sus fotos se conservaron.');
    });
  }
  function change(key,value){setForm(old=>({...old,[key]:value}));}
  async function resetAlbum(){
    await action(async()=>{
      let resetId=data.resetId;
      if(!data.resetting){const started=await portal('resetStart',{confirm});resetId=started.resetId;}
      setData(old=>({...old,resetting:true,resetId}));
      let removed=0;
      // Limit each request to eight files; user can resume if browser or network interrupts.
      for(let i=0;i<200;i++){
        const batch=await portal('resetStep',{resetId});removed+=batch.removed;
        setMessage('Reinicio en curso: '+removed+' registros retirados en esta sesión.');
        if(batch.done){setConfirm('');setMessage('Álbum reiniciado. Fotografías enviadas a papelera y cupos de fotos restablecidos.');return;}
      }
      setMessage('Continúa con Reanudar reinicio para terminar.');
    });
  }
  if(checking)return <main className="admin-page"><p>Cargando…</p></main>;
  if(!data)return <main className="admin-page login-page"><a href="/" className="back-link">← Volver a la invitación</a><h1>Acceso de anfitriones</h1><p>Fer y Toño · Administración privada</p><LoginForm role="admin" onLogin={load}/>{message&&<p role="alert" className="notice error">{message}</p>}</main>;
  const t=totals(data.families);
  const shown=data.families.filter(f=>(filter==='all'||f.rsvp.status===filter)&&((f.surname+' '+f.leader).toLowerCase().includes(search.toLowerCase())));
  const stateText={pending:'Pendiente',yes:'Confirmada',no:'No asistirán'};
  return <main className="admin-page">
    <header className="admin-header"><div><a href="/" className="back-link">← Invitación</a><h1>Panel de anfitriones</h1><p>Gestiona las familias y el álbum de Nico.</p></div><button className="secondary-btn" onClick={()=>action(async()=>{await portal('adminLogout');setData(null);})}><LogOut size={18}/> Salir</button></header>
    <div className="stats"><div><span>Familias</span><strong>{data.families.length}</strong></div><div><span>Confirmados</span><strong>{t.confirmedAdults+t.confirmedChildren} / {t.adults+t.children}</strong></div><div><span>Adultos confirmados</span><strong>{t.confirmedAdults}</strong></div><div><span>Niños confirmados</span><strong>{t.confirmedChildren}</strong></div><div><span>Familias pendientes</span><strong>{t.pending}</strong></div></div>
    {message&&<p className="notice" role="status">{message}</p>}
    <section className="dashboard-card"><h2>{form.id?'Editar familia':'Agregar familia'}</h2><form className="stack" onSubmit={submit}>
      <div className="two-cols"><label>Nombre o apellido de la familia<input value={form.surname} required minLength={2} maxLength={80} onChange={e=>change('surname',e.target.value)} placeholder="Pérez López"/></label><label>Nombre del líder<input value={form.leader} required minLength={2} maxLength={100} onChange={e=>change('leader',e.target.value)} placeholder="Nombre completo"/></label></div>
      {form.id&&<p className="muted">Si cambias el apellido de acceso, comparte el nuevo nombre con la familia. Su contraseña y confirmación se conservan si no las modificas.</p>}
      <div className="two-cols"><label>Lugares adultos<input type="number" min={0} max={50} required value={form.adultSeats} onChange={e=>change('adultSeats',e.target.valueAsNumber)}/></label><label>Lugares niños<input type="number" min={0} max={50} required value={form.childSeats} onChange={e=>change('childSeats',e.target.valueAsNumber)}/></label></div>
      <label>{form.id?'Nueva contraseña (opcional)':'Contraseña familiar'}<input type="password" autoComplete="new-password" minLength={8} maxLength={100} required={!form.id} value={form.password} onChange={e=>change('password',e.target.value)}/></label>
      <div className="action-row"><button className="primary-btn" disabled={busy}>{form.id?<Pencil size={18}/>:<Plus size={18}/>} {form.id?'Guardar cambios':'Guardar familia'}</button>{form.id&&<button type="button" className="secondary-btn" onClick={()=>setForm({...blank})}>Cancelar edición</button>}</div>
    </form></section>
    <section className="dashboard-card"><div className="admin-section-heading"><h2>Familias invitadas</h2><button className="secondary-btn" onClick={()=>action(load)} disabled={busy}><RefreshCw size={18}/> Actualizar</button></div>
      <div className="action-row"><button className="primary-btn" disabled={busy} onClick={()=>action(async()=>{const fresh=await portal('adminList');await downloadPdf(fresh.families);})}><Download size={18}/> Descargar PDF de confirmados</button></div>
      <div className="two-cols"><label>Buscar familia<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Apellido o líder"/></label><label>Estado<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos</option><option value="yes">Confirmada</option><option value="pending">Pendiente</option><option value="no">No asistirán</option></select></label></div>
      <div className="family-list">{shown.map(f=><article className="family-item" key={f.id}><div className="account-line"><strong>Familia {f.surname}</strong><span className={'state '+f.rsvp.status}>{stateText[f.rsvp.status]}</span></div><p>Líder: {f.leader}</p><p>Adultos {f.rsvp.adults.length}/{f.adultSeats} · Niños {f.rsvp.children.length}/{f.childSeats} · Fotos {f.photoCount}/20</p>
        {f.rsvp.status==='yes'&&<details><summary>Ver asistentes</summary><ul>{[...f.rsvp.adults.map(n=>'Adulto: '+n),...f.rsvp.children.map(n=>'Niño: '+n)].map((n,i)=><li key={i}>{n}</li>)}</ul></details>}
        <div className="action-row"><button className="secondary-btn" disabled={busy} onClick={()=>{setForm({id:f.id,surname:f.surname,leader:f.leader,adultSeats:f.adultSeats,childSeats:f.childSeats,password:''});window.scrollTo({top:0,behavior:'smooth'});}}><Pencil size={16}/> Editar</button><button className="family-delete-btn" disabled={busy} onClick={()=>removeFamily(f)}><Trash2 size={16}/> Eliminar</button>{f.rsvp.status!=='pending'&&<button className="secondary-btn" disabled={busy} onClick={()=>{if(window.confirm('¿Volver esta confirmación a pendiente?'))action(()=>portal('resetRsvp',{id:f.id}));}}>Reiniciar confirmación</button>}</div></article>)}
      {!shown.length&&<p className="muted">No hay familias que coincidan.</p>}</div>
    </section>
    <section className="dashboard-card"><h2>Álbum de fotografías</h2><p>Estado: <strong>{data.resetting?'Reinicio en curso':data.revealed?'Revelado':'Oculto'}</strong></p><button className="primary-btn" disabled={busy||data.resetting} onClick={()=>action(()=>portal('reveal',{revealed:!data.revealed}))}>{data.revealed?'Volver a ocultar':'Revelar todas las fotos'}</button>
      <div className="danger-zone"><h3>Reiniciar álbum</h3><p>Quita registros de fotos, envía los archivos vinculados a la papelera de Drive y restaura el límite de 20 fotos por familia. Conserva familias y asistencia.</p>
        {!data.resetting&&<label>Escribe REINICIAR<input value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="off"/></label>}
        <button className="danger-btn" disabled={busy||(!data.resetting&&confirm!=='REINICIAR')} onClick={resetAlbum}>{busy?'Procesando…':data.resetting?'Reanudar reinicio':'Reiniciar álbum'}</button>
      </div></section>
    <footer className="admin-footer">Nico · 23 de enero de 2027</footer>
  </main>;
}
