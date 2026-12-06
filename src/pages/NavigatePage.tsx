import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { restaurants } from '../data';
export default function NavigatePage() {
 const [params] = useSearchParams();
 const watch = useRef<number | null>(null);
 const [active,setActive] = useState(false);
 const [fix,setFix] = useState<GeolocationPosition | null>(null);
 const [error,setError] = useState('');
 const [denied,setDenied] = useState(false);
 const [now,setNow] = useState(Date.now());
 const [destination,setDestination] = useState(params.get('destination') || 'nearest-restaurant');
 const [black,setBlack] = useState(true);
 const [red,setRed] = useState(false);
 const [manual,setManual] = useState('');
 useEffect(() => { const timer = window.setInterval(()=>setNow(Date.now()),1000); return () => { window.clearInterval(timer); if(watch.current!==null) navigator.geolocation.clearWatch(watch.current); }; },[]);
 function stop(){ if(watch.current!==null) navigator.geolocation.clearWatch(watch.current); watch.current=null; setActive(false); setFix(null); }
 function start(){
  if(!navigator.geolocation){setError('Location services unavailable.');return;}
  if(watch.current!==null)return;
  setError('');setDenied(false);setActive(true);setFix(null);
  watch.current=navigator.geolocation.watchPosition(p=>{setFix(p);setNow(Date.now());setError('');},e=>{setFix(null);if(e.code===1){setDenied(true);setError('Location permission was denied. You can try again.');stop();}else setError(e.message);},{enableHighAccuracy:true,maximumAge:0,timeout:15000});
 }
 const [voice,setVoice]=useState(true);
 const [language,setLanguage]=useState('en-GB');
 const [voiceStatus,setVoiceStatus]=useState('');
 function testVoice(){
  if(!('speechSynthesis' in window)){setVoiceStatus('Speech unavailable on this browser.');return;}
  window.speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(language==='fr-FR'?'Navigation Pepper and Ski. Ceci est un test audio.':'Pepper and Ski navigation. This is an audio test.');
  utterance.lang=language;utterance.onend=()=>setVoiceStatus('Audio test finished.');utterance.onerror=()=>setVoiceStatus('Audio test failed or was interrupted.');
  setVoiceStatus('Playing audio test…');window.speechSynthesis.speak(utterance);
 }
 const age=fix?Math.max(0,Math.floor((now-fix.timestamp)/1000)):null;
 return <section><h1>PNS Navigate</h1><p>Stop skiing before using navigation. Location stays on this device. Foreground tracking only.</p>
 <button style={{minHeight:44}} onClick={active?stop:start}>{active?'Stop GPS':denied?'Ask for location again':'Use my current location'}</button>
 {active&&!fix&&!error&&<p>Waiting for location…</p>}{error&&<p role="alert">{error}</p>}{denied&&<p>If your browser does not show another permission prompt, allow location for this website in browser settings, then press Ask for location again. In Safari on Mac: Safari → Settings → Websites → Location. On iPhone, check Safari website settings and Location Services. You can also enter a manual start.</p>}
 {fix&&<div><p>Latitude {fix.coords.latitude.toFixed(6)} · Longitude {fix.coords.longitude.toFixed(6)}</p><p>Reported accuracy ±{Math.round(fix.coords.accuracy)} m · Fix age {age} seconds</p>{(fix.coords.accuracy>30||(age??0)>15)&&<p role="alert">Location uncertain or stale. Do not use for routing.</p>}</div>}
 <label>Manual start (optional) <input value={manual} onChange={e=>setManual(e.target.value)} placeholder="Known lift or junction"/></label>
 <h2>Find nearest</h2><div style={{display:'flex',flexWrap:'wrap',gap:8}}>{[['nearest-restaurant','Restaurant'],['nearest-toilet','Toilet'],['nearest-first-aid','First aid'],['nearest-information','Information']].map(([id,label])=><button key={id} style={{minHeight:44}} aria-pressed={destination===id} onClick={()=>setDestination(id)}>{label}</button>)}</div>
 <p><label>Destination <select value={destination} onChange={e=>setDestination(e.target.value)}><option value="nearest-restaurant">Nearest restaurant</option><option value="nearest-toilet">Nearest toilet</option><option value="nearest-first-aid">Nearest first aid</option><option value="nearest-information">Nearest information</option>{restaurants.map(r=><option key={r.id} value={r.id}>{r.nickname||r.name}</option>)}<option value="hotel">Return to hotel</option><option value="la-croisette">La Croisette</option></select></label></p>
 <h2>Piste preferences</h2><p><label><input type="checkbox" checked={black} onChange={e=>setBlack(e.target.checked)}/> Exclude black runs</label></p><p><label><input type="checkbox" checked={red} onChange={e=>setRed(e.target.checked)}/> Exclude red runs</label></p>
 <h2>Voice guidance</h2><label><input type="checkbox" checked={voice} onChange={e=>{setVoice(e.target.checked);if(!e.target.checked&&'speechSynthesis' in window)window.speechSynthesis.cancel();}}/> Spoken directions</label><p><label>Voice language <select value={language} onChange={e=>setLanguage(e.target.value)}><option value="en-GB">British English</option><option value="fr-FR">French</option></select></label> <button disabled={!voice} onClick={testVoice}>Test voice</button></p><p role="status">{voiceStatus}</p><p>Browser audio test only. Music interruption and locked-screen guidance are not guaranteed. Actual directions require verified named pistes and lifts.</p><button disabled>Calculate route</button><p role="status">Routing unavailable until the ski network, facilities and current opening status are verified. No route has been calculated.</p><p>Emergency: <a href="tel:112">Call 112</a>. Do not rely on this app for rescue.</p></section>;
}
