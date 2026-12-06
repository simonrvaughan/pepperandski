import { useEffect, useRef, useState } from 'react';
import { restaurants } from '../data';
export default function NavigatePage() {
 const watch = useRef<number | null>(null);
 const [active,setActive] = useState(false);
 const [fix,setFix] = useState<GeolocationPosition | null>(null);
 const [error,setError] = useState('');
 const [now,setNow] = useState(Date.now());
 const [destination,setDestination] = useState('nearest-restaurant');
 const [black,setBlack] = useState(true);
 const [red,setRed] = useState(false);
 const [manual,setManual] = useState('');
 useEffect(() => { const timer = window.setInterval(()=>setNow(Date.now()),1000); return () => { window.clearInterval(timer); if(watch.current!==null) navigator.geolocation.clearWatch(watch.current); }; },[]);
 function stop(){ if(watch.current!==null) navigator.geolocation.clearWatch(watch.current); watch.current=null; setActive(false); setFix(null); }
 function start(){
  if(!navigator.geolocation){setError('Location services unavailable.');return;}
  if(watch.current!==null)return;
  setError('');setActive(true);setFix(null);
  watch.current=navigator.geolocation.watchPosition(p=>{setFix(p);setNow(Date.now());setError('');},e=>{setError(e.message);setFix(null);if(e.code===1)stop();},{enableHighAccuracy:true,maximumAge:0,timeout:15000});
 }
 const age=fix?Math.max(0,Math.floor((now-fix.timestamp)/1000)):null;
 return <section><h1>PNS Navigate</h1><p>Stop skiing before using navigation. Location stays on this device. Foreground tracking only.</p>
 <button style={{minHeight:44}} onClick={active?stop:start}>{active?'Stop GPS':'Use my current location'}</button>
 {active&&!fix&&!error&&<p>Waiting for location…</p>}{error&&<p role="alert">{error}</p>}
 {fix&&<div><p>Latitude {fix.coords.latitude.toFixed(6)} · Longitude {fix.coords.longitude.toFixed(6)}</p><p>Reported accuracy ±{Math.round(fix.coords.accuracy)} m · Fix age {age} seconds</p>{(fix.coords.accuracy>30||(age??0)>15)&&<p role="alert">Location uncertain or stale. Do not use for routing.</p>}</div>}
 <label>Manual start (optional) <input value={manual} onChange={e=>setManual(e.target.value)} placeholder="Known lift or junction"/></label>
 <h2>Find nearest</h2><div style={{display:'flex',flexWrap:'wrap',gap:8}}>{[['nearest-restaurant','Restaurant'],['nearest-toilet','Toilet'],['nearest-first-aid','First aid'],['nearest-information','Information']].map(([id,label])=><button key={id} style={{minHeight:44}} aria-pressed={destination===id} onClick={()=>setDestination(id)}>{label}</button>)}</div>
 <p><label>Destination <select value={destination} onChange={e=>setDestination(e.target.value)}><option value="nearest-restaurant">Nearest restaurant</option><option value="nearest-toilet">Nearest toilet</option><option value="nearest-first-aid">Nearest first aid</option><option value="nearest-information">Nearest information</option>{restaurants.map(r=><option key={r.id} value={r.id}>{r.nickname||r.name}</option>)}<option value="hotel">Return to hotel</option><option value="la-croisette">La Croisette</option></select></label></p>
 <h2>Piste preferences</h2><p><label><input type="checkbox" checked={black} onChange={e=>setBlack(e.target.checked)}/> Exclude black runs</label></p><p><label><input type="checkbox" checked={red} onChange={e=>setRed(e.target.checked)}/> Exclude red runs</label></p>
 <button disabled>Calculate route</button><p role="status">Routing unavailable until the ski network, facilities and current opening status are verified. No route has been calculated.</p><p>Emergency: <a href="tel:112">Call 112</a>. Do not rely on this app for rescue.</p></section>;
}
