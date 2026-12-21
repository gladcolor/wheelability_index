// Plan a trip: where a wheelchair user can go from a point, the route, and a simulated ride.
import {SIGN} from '../assets/symbols.js?v=38b86a5a';
import {meters} from './net.js?v=38b86a5a';
import {gdir,glinks} from './links.js?v=38b86a5a';
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
export const dist=m=>m<995?Math.max(10,Math.round(m/10)*10)+' m':(m/1000).toFixed(1)+' km';
const mins=(m,kmh)=>Math.max(1,Math.round(m/(kmh*1000/60)));

// places come from the basemap tiles (OpenStreetMap)
const CATS=[
  ['food','Food',p=>/^(restaurant|cafe|fast_food|ice_cream|bakery)$/.test(p.class)],
  ['shop','Shops',p=>/^(grocery|supermarket|shop|clothing_store|mall)$/.test(p.class)&&p.subclass!=='kiosk'],
  ['health','Health',p=>/^(hospital|pharmacy|doctors|dentist|clinic)$/.test(p.class)],
  ['bus','Bus stops',p=>p.class==='bus'],
  ['learn','Schools, libraries',p=>/^(school|library|college)$/.test(p.class)],
  ['park','Parks',p=>/^(park|playground|garden|sports_centre)$/.test(p.class)],
  ['serve','Services',p=>/^(bank|post|town_hall|place_of_worship|museum|theatre)$/.test(p.class)]];
const ROUTE=['#266A3E','#E08600','#B5179E','#51616C'];
const MODE=[['walk','Good sidewalks only','Within your limits the whole way'],['best','Avoid what I can','Prefers good sidewalks, never too steep'],['any','Shortest way','Ignores slope, width and missing sidewalks']];

export function createTrip({map,net,S,REACH,bandFC,onChange}){
  const T={from:null,to:null,toName:'',mode:'best',cat:'all',pick:'from'};let R=null,route=null,alt=null,places=[],raf=0,pos=0,rider=null,shown=0;
  const src=(id,f)=>map.getSource(id).setData({type:'FeatureCollection',features:f});
  $('#modes').innerHTML=MODE.map(([k,a,b])=>`<label><input type="radio" name="mode" value="${k}"><span>${a}<small>${b}</small></span></label>`).join('');
  $('#cats').innerHTML=['all',...CATS.map(c=>c[0])].map((k,i)=>`<button data-c="${k}">${i?CATS[i-1][1]:'All'}</button>`).join('');
  const mode=()=>document.querySelectorAll('#modes input').forEach(i=>i.checked=i.value===T.mode);
  const pt=(p,k)=>({type:'Feature',properties:{icon:k},geometry:{type:'Point',coordinates:p}});

  function reach(fit){stop();if(!T.from){draw();return}
    R=net.travel(T.from,S.trip.min/60*S.trip.kmh*1000,T.mode);
    if(fit){const r=S.trip.min/60*S.trip.kmh*1000*.8,dx=r/92000,dy=r/111000,pad=innerWidth>820?{top:30,bottom:30,left:300,right:30}:30;
      map.fitBounds([[T.from[0]-dx,T.from[1]-dy],[T.from[0]+dx,T.from[1]+dy]],{padding:pad,maxZoom:15.4,duration:reduced()?0:600})}
    if(T.to)plan();else route=alt=null;draw();find()}
  // move only when the route would run off screen; a click on the map already shows where it goes
  const inView=b=>{const c=map.getCanvas(),w=c.clientWidth,h=c.clientHeight,m=24;
    return [b.getSouthWest(),b.getNorthEast(),b.getNorthWest(),b.getSouthEast()].every(l=>{const p=map.project(l);return p.x>=m&&p.x<=w-m&&p.y>=m&&p.y<=h-m})};
  const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;

  function plan(){const far=net.travel(T.from,1e6,T.mode);route=far&&net.route(far,T.to);const s=T.mode==='any'?null:net.travel(T.from,1e6,'any');alt=s&&net.route(s,T.to);pos=0}

  // ---------- places in the tiles on screen that lie within reach
  function find(){if(!R||S.tab!=='trip')return;const seen=new Set(),lim=S.trip.min/60*S.trip.kmh*1000,o=[];
    for(const f of map.querySourceFeatures('openmaptiles',{sourceLayer:'poi'})){const p=f.properties,n=p['name:en']||p.name;if(!n||f.geometry.type!=='Point')continue;
      const cat=CATS.find(c=>c[2](p));if(!cat)continue;const c=f.geometry.coordinates;if(meters(c,T.from)>lim)continue;
      const key=n+'|'+(cat[0]==='bus'?'':c.map(v=>v.toFixed(3)).join());if(seen.has(key))continue;seen.add(key);
      o.push({n,c,cat:cat[0]})}
    places=o.map(q=>{const r=net.route(R,q.c);return r&&r.off<120&&r.m<=lim?{...q,r}:{...q,r:null}});list()}
  function list(){const all=places.filter(p=>T.cat==='all'||p.cat===T.cat),ok=all.filter(p=>p.r).sort((a,b)=>a.r.m-b.r.m);
    document.querySelectorAll('#cats button').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.c===T.cat));const n=places.filter(p=>p.r&&(b.dataset.c==='all'||p.cat===b.dataset.c)).length;b.disabled=!n&&b.dataset.c!=='all';b.title=n+' within reach'});
    const z=map.getZoom()<13.9;$('#found').textContent=!T.from?'':z?'Zoom in to list places. The map loads them close up.':`${ok.length} of the ${all.length} places nearby can be reached in ${S.trip.min} minutes this way.`;
    $('#places').innerHTML=ok.slice(0,8).map(p=>`<li><button data-i="${places.indexOf(p)}"><span>${esc(p.n)}</span><b>${mins(p.r.m,S.trip.kmh)} min</b>${bar(p.r.km)}</button></li>`).join('');
    src('places',T.to?[]:ok.map(p=>({type:'Feature',properties:{n:p.n},geometry:{type:'Point',coordinates:p.c}})))}
  const bar=km=>{const t=km.reduce((a,b)=>a+b,0)||1;return `<i class="mini">${km.map((v,i)=>v?`<i style="width:${100*v/t}%;background:${ROUTE[i]}"></i>`:'').join('')}</i>`};

  // ---------- drawing
  function draw(){const on=S.tab==='trip';
    src('sel',on?[...(T.from?[pt(T.from,'house')]:[]),...(T.to?[pt(T.to,'dest')]:[])]:[]);
    if(on){map.getSource('reach').setData(R&&T.from&&!T.to?bandFC(R.lines):{type:'FeatureCollection',features:[]});
      if(T.to)src('places',[])}
    const line=(x,k)=>x?x.segs.filter(s=>s.c.length>1).map(s=>({type:'Feature',properties:{k,r:s.state<2?0:s.state-1},geometry:{type:'LineString',coordinates:s.c}})):[];
    src('route',on&&T.to?[...line(alt,1),...line(route,0)]:[]);
    $('#start').textContent=T.from?(R?.street?'Near '+R.street:'Point on the map'):'Click the map';$('#goal').textContent=T.to?(T.toName||'Point on the map'):T.from?'Click the map or pick a place below':'';
    $('#swap').hidden=!T.from;$('#clear').hidden=!T.to;$('#where').hidden=!T.from||!!T.to;$('#ride').hidden=!T.to;$('#modes').hidden=!T.from;
    $('#tripsteps').hidden=!T.from;if(T.to)sheet();mode();onChange()}

  const signOf=(s,L)=>s.state===4?'road':s.state===3?'no':s.state===0?'easy':s.state===1?'ok':S.sw.s[s.ref]>Math.round(L.slope*100)?'sweat':'narrow';
  const WORD={road:'no sidewalk along most of it',no:'too steep, not suitable',sweat:'steep, takes effort',narrow:'too narrow',ok:'passable sidewalk',easy:'easy sidewalk'};
  const bearing=(a,b)=>Math.atan2((b[0]-a[0])*.829,b[1]-a[1])*180/Math.PI;
  function steps(){const o=[];for(const s of route.segs){const k=signOf(s,S.limits),p=o.at(-1);if(p&&p.name===s.name&&p.k===k){p.m+=s.m;p.last=s;p.steep=Math.max(p.steep,slope(s));continue}
      let t='';if(p){const a=p.last.c,b=s.c,d=((bearing(b[0],b[1])-bearing(a.at(-2),a.at(-1))+540)%360)-180;t=Math.abs(d)<35?'Continue':d>0?'Turn right':'Turn left'}
      const x=p?.last.cross;o.push({name:s.name,k,m:s.m,last:s,turn:t,cross:x,steep:slope(s)})}return o}
  const slope=s=>s.ref>=0&&s.state<4?S.sw.s[s.ref]/100:0;
  function sheet(){const c=$('#trip-out');if(!route){c.innerHTML=`<p class="warn">${SIGN.no}<span>There is no way to this place that keeps to your choice above. Try another option or raise your limits.</span></p>`;$('#sim').hidden=true;if(alt)c.innerHTML+=cmp(alt);return}
    $('#sim').hidden=false;const bad=[];
    if(route.km[2]>5)bad.push(`${dist(route.km[2])} too steep to be suitable`);if(route.km[3]>5)bad.push(`${dist(route.km[3])} without a sidewalk`);if(route.km[1]>5)bad.push(`${dist(route.km[1])} steep or narrow`);
    c.innerHTML=`<div class="big"><b>${mins(route.m,S.trip.kmh)}</b><span>minutes<br>${dist(route.m)} at ${S.trip.kmh.toFixed(1)} km/h</span></div>${bar(route.km)}<p class="facts">${bad.length?'Includes '+bad.join(', ')+'.':'Sidewalks within your limits the whole way.'} ${route.slope?`Steepest measured stretch ${route.slope.toFixed(1)}°. `:''}Crossings with a signal: ${route.signals}. With a stop sign: ${route.stops}. With neither: ${route.open}.</p>${T.mode==='any'?'':cmp(alt)}<p class="glinks"><a href="${gdir(T.from,T.to)}" target="_blank" rel="noopener noreferrer">Open this trip in Google Maps</a></p>${glinks(T.to,'Destination in Google Maps')}`;
    $('#steps').innerHTML=steps().map(s=>`<li>${SIGN[s.k]}<span>${s.turn?s.turn+(s.turn==='Continue'?' on ':' onto '):'Start on '}${esc(s.name||'an unnamed street')}${s.cross==='signal'?' at the signal':s.cross==='stop'?' at the stop sign':''}<small>${dist(s.m)}, ${WORD[s.k]}${s.k==='sweat'||s.k==='no'?` (${s.steep.toFixed(1)}°)`:''}</small></span></li>`).join('');place(pos)}
  const cmp=a=>!a||route&&Math.abs(a.m-route.m)<15?'':`<p class="facts alt"><i></i><span>The shortest way is ${dist(a.m)}${a.km[2]>5?`, with ${dist(a.km[2])} too steep`:''}${a.km[3]>5?`${a.km[2]>5?' and':', with'} ${dist(a.km[3])} without a sidewalk`:''}.</span></p>`;

  // ---------- simulated ride
  function place(m){if(!route)return;pos=Math.max(0,Math.min(route.m,m));const s=route.segs.findLast(q=>q.from<=pos+1e-6)||route.segs[0],k=signOf(s,S.limits);let r=(pos-s.from)/(s.m||1),c=s.c,l=0,L=0,p=c.at(-1);
    for(let i=1;i<c.length;i++)L+=meters(c[i-1],c[i]);for(let i=1;i<c.length;i++){const d=meters(c[i-1],c[i]);if(l+d>=r*L){const t=(r*L-l)/(d||1);p=[c[i-1][0]+t*(c[i][0]-c[i-1][0]),c[i-1][1]+t*(c[i][1]-c[i-1][1])];break}l+=d}
    if(!rider){const e=document.createElement('div');e.className='rider';rider=new maplibregl.Marker({element:e})}rider.setLngLat(p);if(shown!==route){rider.addTo(map);shown=route}
    const e=rider.getElement();if(e.dataset.k!==k){e.dataset.k=k;e.innerHTML=SIGN[k]}
    $('#simr').max=Math.round(route.m);$('#simr').value=pos;$('#now').innerHTML=pos>=route.m-1?`<b>Arrived</b> after ${mins(route.m,S.trip.kmh)} min`:`<b>${Math.floor(pos/(S.trip.kmh*1000/60))} min</b> ${esc(s.name||'Unnamed street')}, ${WORD[k]}${slope(s)?`, ${slope(s).toFixed(1)}°`:''}`}
  function stop(){cancelAnimationFrame(raf);raf=0;$('#play').textContent='Simulate the ride'}
  function play(){if(raf){stop();return}if(!route)return;if(pos>=route.m-1)pos=0;$('#play').textContent='Pause';let t0=0;const v=route.m/Math.min(40,Math.max(10,route.m/45));
    const f=t=>{if(!t0)t0=t;const d=(t-t0)/1000;t0=t;place(pos+Math.min(d,.1)*v);if(pos>=route.m-.5){stop();return}raf=requestAnimationFrame(f)};raf=requestAnimationFrame(f)}

  function hide(){rider?.remove();shown=0}
  function setTo(p,name=''){hide();T.to=p;T.toName=name;stop();if(p&&T.from){plan();const b=new maplibregl.LngLatBounds(T.from,T.from);b.extend(p);for(const x of [route,alt])x?.segs.forEach(s=>s.c.forEach(q=>b.extend(q)));const pad=innerWidth>820?{top:60,bottom:60,left:320,right:60}:40;if(!inView(b))map.fitBounds(b,{padding:pad,maxZoom:16,duration:reduced()?0:600})}else route=alt=null;draw();if(!p)find()}
  function setFrom(p){hide();T.from=p;T.to=null;T.toName='';route=alt=null;if(!p){R=null;places=[]}reach(false)} // the view stays put
  $('#modes').onchange=e=>{T.mode=e.target.value;hide();reach(false)};
  $('#cats').onclick=e=>{const b=e.target.closest('button');if(b){T.cat=b.dataset.c;list()}};
  $('#places').onclick=e=>{const b=e.target.closest('button');if(b){const p=places[+b.dataset.i];setTo(p.c,p.n)}};
  $('#swap').onclick=()=>setFrom(null);$('#clear').onclick=()=>setTo(null);$('#play').onclick=play;$('#simr').oninput=e=>{stop();place(+e.target.value)};
  map.on('idle',()=>{if(S.tab==='trip'&&T.from&&!T.to)find()});
  return {T,reach,draw,setFrom,setTo,hide:()=>{stop();hide()},click:(p,name)=>{if(!T.from)setFrom(p);else setTo(p,name)},get route(){return route},get alt(){return alt},get R(){return R},get places(){return places},place,play}}
