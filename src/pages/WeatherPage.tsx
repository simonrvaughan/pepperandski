import { useEffect, useState } from 'react';
import { weatherLocations } from '../data';
type Forecast = { retrievedAt:string; elevation?:number; hourly?: Record<string,(number|string|null)[]> };
const fields = [['temperature_2m','Temp °C'],['apparent_temperature','Feels °C'],['wind_speed_10m','Wind km/h'],['wind_gusts_10m','Gust km/h'],['snowfall','Snow cm/h'],['cloud_cover','Cloud %'],['visibility','Visibility m'],['sunshine_duration','Sun min/h'],['freezing_level_height','Freezing level m']] as const;
export default function WeatherPage(){
 const [id,setId]=useState('les-menuires');
 const [data,setData]=useState<Forecast|null>(null);
 const [error,setError]=useState('');
 const [day,setDay]=useState('');
 const [refresh,setRefresh]=useState(0);
 const loc=weatherLocations.find(x=>x.id===id);
 useEffect(()=>{
 const controller=new AbortController();setData(null);setError('');setDay('');
 if(!loc?.location)return ()=>controller.abort();
 const params=new URLSearchParams({lat:String(loc.location.lat),lon:String(loc.location.lon),elevation:String(loc.altitudeM??'')});
 fetch('/api/weather?'+params,{signal:controller.signal}).then(async r=>{if(!r.ok)throw new Error('Forecast unavailable');return await r.json() as Forecast;}).then(d=>{if(!controller.signal.aborted){if(!d.hourly?.time?.length)throw new Error('No forecast');setData(d);setDay(String(d.hourly.time[0]).slice(0,10));}}).catch(()=>{if(!controller.signal.aborted)setError('Forecast unavailable. Try again or check official weather.');});
 return ()=>controller.abort();
 },[id,loc,refresh]);
 const days=[...new Set(data?.hourly?.time.map(t=>String(t).slice(0,10))??[])];
 return <section><h1>Mountain weather</h1><p className="notice">Seven-day model forecasts, not observations. French local time. Mountain wind and visibility can differ substantially from forecasts. Check official warnings and lift status.</p>
 <label>Mountain sector <select value={id} onChange={e=>setId(e.target.value)}>{weatherLocations.map(w=><option key={w.id} value={w.id}>{w.label} · {w.altitudeM} m</option>)}</select></label>
 <button onClick={()=>setRefresh(n=>n+1)}>Refresh forecast</button>
 {!loc?.location?<p>Forecast coordinates not yet available.</p>:!data&&!error?<p>Loading forecast…</p>:null}
 {error&&<p role="alert">{error}</p>}
 {data?.hourly&&<><p>Requested elevation: {loc?.altitudeM} m · Provider elevation: {data.elevation??'Unknown'} m. Retrieved {new Date(data.retrievedAt).toLocaleString('en-GB',{timeZone:'Europe/Paris'})}. Model issue time unavailable.</p>
 {Date.now()-Date.parse(data.retrievedAt)>3600000&&<p role="alert">Forecast retrieval is over one hour old.</p>}
 <label>Forecast date <select value={day} onChange={e=>setDay(e.target.value)}>{days.map(d=><option key={d}>{d}</option>)}</select></label>
 <div style={{overflowX:'auto'}}><table><thead><tr><th>Time</th>{fields.map(([k,label])=><th key={k}>{label}</th>)}</tr></thead><tbody>{data.hourly.time.map((t,i)=>String(t).startsWith(day)?<tr key={i}><td>{String(t).slice(11,16)}</td>{fields.map(([k])=>{const v=data.hourly?.[k]?.[i];return <td key={k}>{typeof v==='number'?Math.round(k==='sunshine_duration'?v/60:v*10)/(k==='sunshine_duration'?1:10):'—'}</td>;})}</tr>:null)}</tbody></table></div></>}
 <p>Weather data by <a href="https://open-meteo.com/">Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · rounded and reformatted.</p><p><a href="https://meteofrance.com/">Météo-France</a> · <a href="https://www.les3vallees.com/">Official resort conditions</a></p></section>;
}
