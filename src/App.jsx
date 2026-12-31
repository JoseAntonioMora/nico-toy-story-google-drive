import React,{useEffect,useState,useRef,lazy,Suspense} from 'react';
import {motion,useReducedMotion} from 'framer-motion';
import {MapPin,Music2,Pause,Play} from 'lucide-react';
import {portal} from './client.js';
import {LoginForm,Rsvp,Gallery} from './Family.jsx';
const Admin=lazy(()=>import('./Admin.jsx'));
const EVENT_ID='nico-2-2027';
const MAP_URL='https://maps.app.goo.gl/yH26kLneKEMfUSfh6';
function Reveal({children,className=''}) {
  const reduced=useReducedMotion();
  return <motion.div className={className} initial={reduced?false:{opacity:0,y:24}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.05}} transition={{duration:.65,ease:'easeOut'}}>{children}</motion.div>;
}
function Art({file,alt,className='',loading='lazy'}) {
  const [missing,setMissing]=useState(false);
  return missing?null:<img className={className} src={'/assets/'+file} alt={alt} loading={loading} onError={()=>setMissing(true)}/>;
}
function Fiesta({className=''}) {
  const [format,setFormat]=useState('jpg');
  return format==='none'?<h1 className={'fiesta-fallback '+className}>NICO<br/>CUMPLE 2</h1>:<img className={'fiesta-art '+className} src={'/assets/fiesta.'+format} alt="Nico cumple 2 años" onError={()=>setFormat(format==='jpg'?'png':'none')}/>;
}
function Clouds(){return <div className="continuous-sky" aria-hidden="true">{Array.from({length:9},(_,i)=><i className={'floating-cloud c'+i} key={i}/>)}</div>;}
function Ball(){const [img,setImg]=useState(true);return <div className="ball-stage" aria-hidden="true"><div className="bouncing-ball">{img?<img src="/assets/pelota.png" alt="" onError={()=>setImg(false)}/>:<span className="original-ball"/>}</div></div>;}
function Invitation(){
  const [family,setFamily]=useState(null),[checking,setChecking]=useState(true),[signal,setSignal]=useState({}),[signalReady,setSignalReady]=useState(false),[musicOn,setMusicOn]=useState(false),[sessionError,setSessionError]=useState(''),[albumVisible,setAlbumVisible]=useState(false);
  const audio=useRef(null);
  useEffect(()=>{let active=true;portal('familyMe').then(d=>active&&setFamily(d.family)).catch(e=>{if(active&&e.status!==401)setSessionError(e.message);}).finally(()=>active&&setChecking(false));return()=>{active=false;};},[]);
  useEffect(()=>{
    const element=document.getElementById('album');
    if(!element||!('IntersectionObserver' in window)){setAlbumVisible(true);return;}
    let near=false;
    const update=()=>setAlbumVisible(near&&!document.hidden);
    const observer=new IntersectionObserver(entries=>{near=entries[0].isIntersecting;update();},{rootMargin:'200px'});
    observer.observe(element);document.addEventListener('visibilitychange',update);
    return()=>{observer.disconnect();document.removeEventListener('visibilitychange',update);};
  },[]);
  useEffect(()=>{
    setSignalReady(false);
    if(!family?.id||!albumVisible)return;
    let disposed=false,unsubscribe;
    import('./firebase.js').then(({listenAlbum})=>{
      if(!disposed) unsubscribe=listenAlbum(EVENT_ID,s=>{setSignal(s);setSignalReady(true);},()=>setSignalReady(false));
    }).catch(()=>{if(!disposed)setSignalReady(false);});
    return()=>{disposed=true;unsubscribe?.();};
  },[family?.id,albumVisible]);
  async function toggleMusic(){try{if(audio.current.paused){await audio.current.play();setMusicOn(true);}else{audio.current.pause();setMusicOn(false);}}catch{setMusicOn(false);}}
  async function logout(){try{await portal('familyLogout');setFamily(null);setSessionError('');}catch(err){setSessionError(err.message);}}
  return <div className="invitation-page">
    <Clouds/><audio ref={audio} src="/assets/musica.mp3" loop preload="none"/>
    <button className="music-bubble" onClick={toggleMusic} aria-label={musicOn?'Pausar música':'Reproducir música'}><Music2 size={20}/>{musicOn?<Pause size={18}/>:<Play size={18}/>}</button>
    <header className="hero" id="inicio">
      <motion.div className="hero-content" initial={{opacity:0,scale:.97}} animate={{opacity:1,scale:1}} transition={{duration:.65}}>
        <p className="eyebrow">¡ATENCIÓN, JUGUETES!</p>
        <div className="hero-art-row">
          <Art file="buzz.png" alt="Buzz Lightyear" className="hero-side-character hero-buzz" loading="eager"/>
          <Fiesta className="hero-fiesta"/>
          <Art file="woody.png" alt="Woody" className="hero-side-character hero-woody" loading="eager"/>
        </div>
        <p className="hero-subtitle">Una aventura de otro planeta te espera</p>
        <a className="scroll-cue" href="#invitacion">¡Despega conmigo! ↓</a>
      </motion.div>
    </header>
    <main>
      <section className="section invitation" id="invitacion">
        <Art file="alien.png" alt="" className="toy-float toy-alien"/>
        <Reveal className="section-heading"><h2>¡Estás invitado!</h2><p>Prepara tu traje espacial y tu sombrero de vaquero.</p></Reveal>
        <Reveal className="ticket-wrap"><article className="ticket">
          <div className="ticket-top"><span>INVITACIÓN OFICIAL</span></div>
          <div className="ticket-main"><Fiesta className="ticket-fiesta"/>
            <div className="date-text"><span>23 de enero de 2027</span><span>10:00 AM</span></div>
            <a className="location-link" href={MAP_URL} target="_blank" rel="noreferrer"><MapPin size={21}/> Ver ubicación</a>
          </div><div className="ticket-bottom">¡NO FALTES, VAQUERO! 🚀</div>
        </article></Reveal>
      </section>
      <section className="section jump-section">
        <Art file="rex.png" alt="" className="toy-float toy-rex"/><Art file="jessie.png" alt="" className="toy-float toy-jessie"/>
        <Reveal><div className="buzz-callout"><div className="buzz-copy"><h2>¡A BRINCAR HASTA EL INFINITO!</h2><p>Te invito a brincar para festejar mi cumpleaños</p><strong className="space-phrase">“Two infinity and beyond”</strong></div><Art file="buzz.png" alt="Buzz Lightyear"/></div></Reveal>
      </section>
      <section className="section hosts-section">
        <Art file="slinky.png" alt="" className="toy-float toy-slinky"/><Art file="hamm.png" alt="" className="toy-float toy-hamm"/>
        <Reveal><div className="woody-card"><Art file="woody.png" alt="Woody"/><div><p className="section-kicker">TUS ANFITRIONES</p><h2>Fer y Toño</h2><p>¡Te esperamos para compartir una mañana de juegos, risas y mucha diversión!</p></div></div></Reveal>
      </section>
      <section className="section rsvp-section" id="registro">
        <Art file="mr-potato-head.png" alt="" className="toy-float toy-potato"/>
        <Reveal className="section-heading"><h2>¿Vienes a la misión?</h2><p>Ingresa con el apellido y la contraseña que te compartieron los anfitriones.</p></Reveal>
        <Reveal>{checking?<p className="notice">Comprobando sesión…</p>:family?<Rsvp key={family.id} family={family} onChange={setFamily} onLogout={logout}/>:<LoginForm role="family" onLogin={d=>{setFamily(d.family);setSessionError('');}}/>}{sessionError&&<p className="notice error" role="alert">{sessionError}</p>}</Reveal>
      </section>
      <section className="section album-section" id="album">
        <Art file="bo-peep.png" alt="" className="toy-float toy-bopeep"/><Art file="forky.png" alt="" className="toy-float toy-forky"/>
        <Reveal className="section-heading"><h2>El álbum de la aventura</h2><p>Comparte tus mejores recuerdos de la fiesta.</p></Reveal>
        <Reveal><Gallery key={family?.id||'guest'} family={family} onFamilyChange={setFamily} signal={signal} signalReady={signalReady} active={albumVisible}/></Reveal>
      </section>
    </main>
    <footer className="invitation-footer"><div className="footer-characters"><Art file="buzz.png" alt="Buzz Lightyear"/><Art file="woody.png" alt="Woody"/></div><p>“Hasta el infinito… ¡y más allá!”</p><strong>NICO · 2 AÑOS · 2027</strong><p className="footer-love">Con cariño, Fer y Toño</p><Ball/><a href="/?admin=1" className="admin-link">Acceso de anfitriones</a></footer>
  </div>;
}
export default function App(){return new URLSearchParams(location.search).get('admin')==='1'?<Suspense fallback={<p>Cargando panel…</p>}><Admin/></Suspense>:<Invitation/>;}
