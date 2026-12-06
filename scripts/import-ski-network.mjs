// Run manually: node scripts/import-ski-network.mjs
// OSM data © OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright
// Raw candidates only: never infer opening status, direction or connectivity.
import {writeFile,mkdir} from 'node:fs/promises';
const bbox='45.22,6.46,45.49,6.80';
const query='[out:json][timeout:120];(way["piste:type"="downhill"]('+bbox+');way["aerialway"]('+bbox+');nwr["amenity"~"^(restaurant|toilets|clinic|first_aid)$"]('+bbox+');nwr["tourism"="information"]('+bbox+'););out geom;';
const response=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:query}),signal:AbortSignal.timeout(150000)});
if(!response.ok)throw Error('Overpass HTTP '+response.status);
const raw=await response.json();
if(!Array.isArray(raw.elements)||raw.remark)throw Error('Incomplete source response');
const features=raw.elements.flatMap(e=>{
 const t=e.tags??{};
 const points=e.geometry?.map(p=>[p.lon,p.lat]);
 const geometry=points?.length>1?{type:'LineString',coordinates:points}:Number.isFinite(e.lat)&&Number.isFinite(e.lon)?{type:'Point',coordinates:[e.lon,e.lat]}:null;
 if(!geometry)return [];
 return [{type:'Feature',id:e.type+'/'+e.id,geometry,properties:{name:t.name??null,tags:t,verified:false,status:'unknown',source:'https://www.openstreetmap.org/'+e.type+'/'+e.id}}];
});
if(!features.length)throw Error('No features returned');
await mkdir('data-review',{recursive:true});
await writeFile('data-review/three-valleys-candidates.geojson',JSON.stringify({type:'FeatureCollection',attribution:'© OpenStreetMap contributors, ODbL',retrievedAt:new Date().toISOString(),sourceTimestamp:raw.osm3s?.timestamp_osm_base??null,features}));
console.log('Imported '+features.length+' unverified candidates for review; not a navigable graph.');
