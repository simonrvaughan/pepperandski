export type Facility = 'restaurant'|'toilet'|'first-aid'|'information';
export type Node = {id:string; name:string; lat:number; lon:number; facility?:Facility; verified:boolean};
export type Edge = {from:string; to:string; name:string; kind:'lift'|'piste'|'walk'; difficulty?:'green'|'blue'|'red'|'black'; minutes:number; metres:number; verified:boolean; status:'open'|'closed'|'unknown'; checkedAt:number; closesAt?:number};
export type Preferences = {excludeBlack:boolean; excludeRed:boolean};
export type Route = {destination:Node; steps:Edge[]; minutes:number; metres:number};
export const defaults:Preferences = {excludeBlack:true,excludeRed:false};
export function routeTo(nodes:Node[],edges:Edge[],start:string,target:{id:string}|{facility:Facility},prefs:Preferences=defaults,now=Date.now()):Route|null {
 const valid=new Map(nodes.filter(n=>n.verified).map(n=>[n.id,n]));
 if(!valid.has(start))return null;
 const best=new Map<string,number>([[start,0]]);
 const paths=new Map<string,Edge[]>([[start,[]]]);
 const queue=new Set<string>([start]);
 while(queue.size){
  const id=[...queue].reduce((a,b)=>best.get(a)!<=best.get(b)!?a:b);
  queue.delete(id);
  const node=valid.get(id)!;
  const elapsed=best.get(id)!;
  if(('id' in target?node.id===target.id:node.facility===target.facility)){
   const steps=paths.get(id)!;
   return {destination:node,steps,minutes:elapsed,metres:steps.reduce((s,e)=>s+e.metres,0)};
  }
  for(const e of edges){
   if(e.from!==id||!valid.has(e.to)||!e.verified||e.status!=='open')continue;
   if(!Number.isFinite(e.checkedAt)||e.checkedAt>now||now-e.checkedAt>15*60_000)continue;
   if(!Number.isFinite(e.minutes)||e.minutes<=0||!Number.isFinite(e.metres)||e.metres<0)continue;
   if(e.kind==='piste'&&(!e.difficulty||(prefs.excludeBlack&&e.difficulty==='black')||(prefs.excludeRed&&e.difficulty==='red')))continue;
   const next=elapsed+e.minutes;
   if(e.closesAt!==undefined&&(!Number.isFinite(e.closesAt)||now+next*60_000>=e.closesAt))continue;
   if(next>=(best.get(e.to)??Infinity))continue;
   best.set(e.to,next);paths.set(e.to,[...paths.get(id)!,e]);queue.add(e.to);
  }
 }
 return null;
}
