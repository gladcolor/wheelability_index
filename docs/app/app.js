import {createMixer,DEFAULT,PARTS,RAMP,BREAKS,classOf,score,toHundred,ranks,pearson} from '../assets/mixer.js';
const $=s=>document.querySelector(s),D='data/';
const HOME={bounds:[[-81.345, 33.743], [-80.596, 34.269]],fitBoundsOptions:{padding:18}};
const TRIP={min:20,kmh:2.5};
const pct=v=>(v*100).toFixed(v<.0995?1:0)+'%';
const S={w:[...DEFAULT],level:'n',min:0,low:false,sel:null,trip:{...TRIP}};

// ---------- state in the address, so a view can be shared
const hash=new URLSearchParams(location.hash.slice(1));
if(hash.get('w')){const w=hash.get('w').split(',').map(Number);if(w.length===3&&w.every(v=>v>=0)&&w.some(v=>v>0))S.w=toHundred(w)}
if(hash.get('l')==='h')S.level='h';
if(+hash.get('min')>0)S.min=Math.min(50,+hash.get('min'));
const at=(hash.get('at')||'').split(',').map(Number);
const start=at.length===3&&at.every(Number.isFinite)?{center:[at[1],at[2]],zoom:at[0]}:HOME;
function saveHash(){const c=map.getCenter(),p=[`w=${S.w}`,`l=${S.level}`,`at=${map.getZoom().toFixed(2)},${c.lng.toFixed(4)},${c.lat.toFixed(4)}`];
  if(S.min)p.push('min='+S.min);if(S.sel?.type==='n')p.push('s=n'+S.sel.i);if(S.sel?.type==='h')p.push('s=h'+S.sel.h);if(S.sel&&S.sel.type!=='n'&&(S.trip.min!==TRIP.min||S.trip.kmh!==TRIP.kmh))p.push(`t=${S.trip.min},${S.trip.kmh}`);history.replaceState(null,'','#'+p.join('&'))}

// ---------- map
const map=new maplibregl.Map({container:'map',style:'https://tiles.openfreemap.org/styles/positron',...start,minZoom:8.5,maxZoom:18,attributionControl:false,preserveDrawingBuffer:true});
map.addControl(new maplibregl.AttributionControl({compact:true,customAttribution:'Scores derived from Google Street View imagery and Microsoft building footprints'}));
map.addControl(new maplibregl.NavigationControl({showCompass:false}),'bottom-left');
map.addControl(new maplibregl.ScaleControl({unit:'metric'}),'bottom-left');
const loaded=new Promise(r=>map.on('load',r));
map.once('idle',()=>document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));

function poly(s){const o=[];let i=0,y=0,x=0;while(i<s.length){for(const k of [0,1]){let b,h=0,r=0;do{b=s.charCodeAt(i++)-63;r|=(b&31)<<h;h+=5}while(b>=32);const d=r&1?~(r>>1):r>>1;if(k)x+=d;else y+=d}o.push([x/1e5,y/1e5])}return o}
const fc=f=>({type:'FeatureCollection',features:f});
const get=async(f,t='json')=>{const r=await fetch(D+f);if(!r.ok)throw new Error(f);return r[t]()};

let nb,NS=[],H,streets,mixer;
const nName=g=>{const t=g.slice(5,11),n=+t.slice(0,4),d=t.slice(4);return `Tract ${n}${d==='00'?'':'.'+d}, block group ${g[11]}`};

// WMI as a MapLibre expression, so weights recolor every feature without touching the data
const wmiX=()=>['+',['*',['get','a'],S.w[0]],['*',['get','b'],S.w[1]],['*',['get','c'],S.w[2]]];
const colorX=()=>['step',wmiX(),RAMP[0],...BREAKS.flatMap((b,i)=>[b,RAMP[i+1]])];
const filt=()=>S.min?['>=',wmiX(),S.min]:null;

async function init(){
  let ctl,sws;
  try{
    const [n,hb,st,sw,ct]=await Promise.all([get('neighborhoods.geojson'),get('houses.bin','arrayBuffer'),get('streets.json'),get('sidewalks.json'),get('control.json')]);
    nb=n;streets=st;sws=sw;ctl=ct;H=readHouses(hb);
  }catch(e){$('#load').textContent='The map data did not load. Check your connection and reload the page.';return}
  nb.features.forEach((f,i)=>{const p=f.properties;f.id=i;p.a=p.sidewalk_score;p.b=p.buffer_score;p.c=p.stop_sign_score;p.i=i;NS.push([p.a,p.b,p.c])});
  mixer=createMixer($('#mixer'),{weights:S.w,scores:NS,onChange:w=>{S.w=w;schedule()}});
  prepareStreets();
  await loaded;
  const label=map.getStyle().layers.find(l=>l.type==='symbol')?.id;
  const vis=l=>({visibility:S.level===l?'visible':'none'});
  map.addSource('nb',{type:'geojson',data:nb});
  map.addLayer({id:'nb',type:'fill',source:'nb',layout:vis('n'),paint:{'fill-color':colorX(),'fill-opacity':['interpolate',['linear'],['zoom'],12,.86,14.5,.45],'fill-color-transition':{duration:0}}},label);
  map.addLayer({id:'nb-line',type:'line',source:'nb',layout:{},paint:{'line-color':'#fff','line-width':['interpolate',['linear'],['zoom'],9,.5,14,2]}},label);
  map.addSource('reach',{type:'geojson',data:fc([])});
  const px=m=>['interpolate',['exponential',2],['zoom'],8,m*256/64889,18,m*262144/64889]; // line width in ground meters
  for(const [id,m,c] of [['reach-case',60,'#D79E00'],['reach',52,'#FCE08A']])map.addLayer({id,type:'line',source:'reach',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':c,'line-width':px(m)}},label);
  map.addSource('sw',{type:'geojson',data:fc(sws.g.map((g,i)=>({type:'Feature',properties:{w:sws.w[i],m:sws.m[i],s:sws.s[i],k:sws.a[i],b:sws.b[i]},geometry:{type:'LineString',coordinates:poly(g)}})))});
  const lw=['interpolate',['linear'],['zoom'],13,1.2,17,5];
  map.addLayer({id:'sw-ok',type:'line',source:'sw',minzoom:13,filter:['>=',['get','k'],50],layout:{'line-cap':'round'},paint:{'line-color':'#22303A','line-width':lw}},label);
  map.addLayer({id:'sw-bad',type:'line',source:'sw',minzoom:13,filter:['<',['get','k'],50],paint:{'line-color':'#D99000','line-width':lw,'line-dasharray':[2,1]}},label);
  map.addSource('ho',{type:'geojson',data:houseFC(),buffer:0,tolerance:0,maxzoom:13});
  map.addLayer({id:'ho',type:'circle',source:'ho',layout:vis('h'),paint:{'circle-color':colorX(),'circle-radius':['interpolate',['linear'],['zoom'],9,1,11.5,1.6,13,2.4,15,4.2,17,8],'circle-stroke-color':'#22303A','circle-stroke-width':['interpolate',['linear'],['zoom'],13,0,14.5,.7],'circle-opacity':.95}},label);
  const pts=[];for(let i=0;i<ctl.t.length;i++)if(ctl.t[i]===2)pts.push({type:'Feature',properties:{t:2},geometry:{type:'Point',coordinates:[ctl.xy[2*i]/1e5,ctl.xy[2*i+1]/1e5]}});
  for(let i=0;i<ctl.stops.length;i+=2)pts.push({type:'Feature',properties:{t:1},geometry:{type:'Point',coordinates:[ctl.stops[i]/1e5,ctl.stops[i+1]/1e5]}});
  icon('stop',22,(c,s)=>{c.beginPath();for(let k=0;k<8;k++){const a=Math.PI/8+k*Math.PI/4;c.lineTo(s/2+Math.cos(a)*s*.44,s/2+Math.sin(a)*s*.44)}c.closePath();c.fillStyle='#A3262A';c.fill();c.lineWidth=s*.08;c.strokeStyle='#fff';c.stroke()});
  icon('signal',26,(c,s)=>{c.beginPath();c.arc(s/2,s/2,s*.34,0,7);c.fillStyle='#22303A';c.fill();c.lineWidth=s*.16;c.strokeStyle='#F2B500';c.stroke()});
  map.addSource('ct',{type:'geojson',data:fc(pts)});
  map.addLayer({id:'ct',type:'symbol',source:'ct',minzoom:14,layout:{'icon-image':['match',['get','t'],2,'signal','stop'],'icon-size':['interpolate',['linear'],['zoom'],14,.42,17,.95],'icon-allow-overlap':true}});
  map.addSource('sel',{type:'geojson',data:fc([])});
  map.addLayer({id:'sel-line',type:'line',source:'sel',filter:['==',['geometry-type'],'Polygon'],paint:{'line-color':'#F2B500','line-width':4}});
  map.addLayer({id:'sel-pt',type:'circle',source:'sel',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':8,'circle-color':'#1F5FA8','circle-stroke-color':'#fff','circle-stroke-width':3}});
  bind();apply();setLevel(S.level);restore();$('#load').remove();
}
function icon(n,s,draw){const c=document.createElement('canvas');c.width=c.height=s*2;const x=c.getContext('2d');draw(x,s*2);map.addImage(n,x.getImageData(0,0,s*2,s*2),{pixelRatio:2})}

function readHouses(b){const n=new DataView(b).getUint32(0,true);let o=4;const a=(T,k)=>{const r=new T(b.slice(o,o+k*T.BYTES_PER_ELEMENT));o+=k*T.BYTES_PER_ELEMENT;return r};
  const h={n,x:a(Int32Array,n),y:a(Int32Array,n),a:a(Uint16Array,n),b:a(Uint16Array,n),c:a(Uint16Array,n),g:a(Uint16Array,n)};if(n%2)o+=2;h.id=a(Uint32Array,n);return h}
function houseFC(){const f=new Array(H.n);for(let i=0;i<H.n;i++)f[i]={type:'Feature',properties:{i,a:H.a[i]/1e4,b:H.b[i]/1e4,c:H.c[i]/1e4},geometry:{type:'Point',coordinates:[H.x[i]/1e6,H.y[i]/1e6]}};return fc(f)}

// ---------- repaint on weight change
let tick=0,late=0;
function schedule(){cancelAnimationFrame(tick);tick=requestAnimationFrame(()=>{panel();paint('nb');clearTimeout(late);late=setTimeout(()=>{paint('ho');saveHash()},S.level==='h'?90:350)})}
function paint(id){if(!map.getLayer(id))return;map.setPaintProperty(id,id==='nb'?'fill-color':'circle-color',colorX());map.setFilter(id,filt())}
function apply(){panel();paint('nb');paint('ho')}
let base;
function panel(){
  const v=NS.map(s=>score(s,S.w)),r=ranks(v),n=v.length;base??=ranks(NS.map(s=>score(s,DEFAULT)));
  const rho=pearson(r,base),same=S.w.every((x,i)=>x===DEFAULT[i]);
  $('#agree').textContent=same?'You are using the study default. Larger domes mark mixes that rank neighborhoods much like it does.':`This mix ranks neighborhoods ${rho>.97?'almost exactly as':rho>.9?'much as':rho>.8?'broadly as':'quite differently from how'} the study default does (rank correlation ${rho.toFixed(2)}).`;
  document.querySelectorAll('.presets button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.w===String(S.w))));
  hist();
  const o=v.map((_,i)=>i).sort((a,b)=>S.low?v[a]-v[b]:v[b]-v[a]).slice(0,7);
  $('#rank').innerHTML=o.map(i=>{const k=classOf(v[i]),pos=n-Math.round(r[i]),d=Math.round(r[i]-base[i]);
    return `<li><button data-i="${i}"><span>${pos}</span><span>${nName(nb.features[i].properties.geoid)}</span><span class="sc" style="background:${RAMP[k]};color:${k>3?'#fff':'#22303A'}">${v[i].toFixed(0)}</span><span class="mv" title="Change in rank against the study default">${d>0?'up '+d:d<0?'down '+-d:'same'}</span></button></li>`}).join('');
  if(S.sel)card();
}
function hist(){
  const c=new Array(8).fill(0);let n;
  if(S.level==='n'){n=NS.length;for(const s of NS)c[classOf(score(s,S.w))]++}
  else{n=H.n;const [p,q,r]=S.w;for(let i=0;i<n;i++)c[classOf((H.a[i]*p+H.b[i]*q+H.c[i]*r)/1e4)]++}
  const W=330,B=84,bw=W/8,m=Math.max(...c);
  $('#hist').innerHTML=`<svg viewBox="0 0 ${W} 112" role="img" aria-label="${S.level==='n'?'Neighborhoods':'Houses'} by score. ${c.map((x,i)=>`${i?BREAKS[i-1]:0} to ${BREAKS[i]??100}: ${x}`).join('; ')}">`+
    c.map((x,i)=>{const h=Math.max(x?2:0,(B-20)*x/m),lo=i?BREAKS[i-1]:0;const off=S.min&&(BREAKS[i]??101)<=S.min;
      return `<rect x="${i*bw+1}" y="${B-h}" width="${bw-2}" height="${h}" fill="${RAMP[i]}" stroke="#22303A" stroke-opacity=".28" stroke-width=".6" opacity="${off?.25:1}"/><text class="cnt" x="${i*bw+bw/2}" y="${B-h-4}" text-anchor="middle">${x>=1e4?(x/1e3).toFixed(0)+'k':x>=1e3?(x/1e3).toFixed(1)+'k':x}</text><text x="${i*bw}" y="98" text-anchor="${i?'middle':'start'}">${lo}</text>`}).join('')+
    `<text x="${W}" y="98" text-anchor="end">100</text><text x="0" y="111">${S.level==='n'?'Number of neighborhoods':'Number of houses'} by index score</text></svg>`;
}

// ---------- travel area on the street network
let G;
function prepareStreets(){const s=streets,m=s.u.length;G={adj:Array.from({length:s.n},()=>[]),xy:s.g.map(poly)};
  for(let k=0;k<m;k++){G.adj[s.u[k]].push(k);G.adj[s.v[k]].push(k)}
  const used=new Set(s.name.filter(Boolean));$('#streets').innerHTML=s.names.map((n,i)=>used.has(i)?`<option value="${n.replace(/"/g,'&quot;')}">`:'').join('')}
const KX=Math.cos(34.05*Math.PI/180)*111320,KY=110950;
function nearestStreet(p){let best=1e18,r;for(let k=0;k<G.xy.length;k++){const c=G.xy[k];if(Math.abs(c[0][0]-p[0])>.06&&Math.abs(c.at(-1)[0]-p[0])>.06)continue;let run=0;
  for(let i=1;i<c.length;i++){const ax=(c[i-1][0]-p[0])*KX,ay=(c[i-1][1]-p[1])*KY,dx=(c[i][0]-c[i-1][0])*KX,dy=(c[i][1]-c[i-1][1])*KY,L=dx*dx+dy*dy,t=L?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/L)):0,x=ax+t*dx,y=ay+t*dy,d=x*x+y*y,l=Math.sqrt(L);
    if(d<best){best=d;r={k,m:run+t*l,d:0}}run+=l}if(r?.k===k)r.tot=run}
  if(r){r.d=Math.sqrt(best);r.f=r.tot?r.m/r.tot:0}return r}
function travel(p,budget){
  const s=streets,o=nearestStreet(p);if(!o)return null;const dist=new Map(),q=[];
  const push=(d,n)=>{q.push([d,n]);let i=q.length-1;while(i){const j=(i-1)>>1;if(q[j][0]<=q[i][0])break;[q[i],q[j]]=[q[j],q[i]];i=j}};
  const pop=()=>{const t=q[0],e=q.pop();if(q.length){q[0]=e;let i=0;for(;;){let j=2*i+1;if(j>=q.length)break;if(j+1<q.length&&q[j+1][0]<q[j][0])j++;if(q[i][0]<=q[j][0])break;[q[i],q[j]]=[q[j],q[i]];i=j}}return t};
  const L0=s.len[o.k]||1;push(o.f*L0,s.u[o.k]);push((1-o.f)*L0,s.v[o.k]);
  while(q.length){const [d,n]=pop();if(d>budget||dist.has(n))continue;dist.set(n,d);for(const k of G.adj[n]){const y=s.u[k]===n?s.v[k]:s.u[k],e=d+s.len[k];if(!dist.has(y)&&e<=budget)push(e,y)}}
  const E=new Set([o.k]);for(const n of dist.keys())for(const k of G.adj[n])E.add(k);
  let R=0,A=0,B=0;const lines=[];
  for(const k of E){const L=s.len[k]||1,cu=Math.max(0,budget-(dist.get(s.u[k])??1e9)),cv=Math.max(0,budget-(dist.get(s.v[k])??1e9));let c=cu+cv;
    if(k===o.k)c=Math.max(c,Math.min(L,budget));const f=Math.min(1,c/L);R+=L*f;A+=s.ada[k]*f;B+=s.buf[k]*f;
    if(f>=1)lines.push(G.xy[k]);else{if(cu>0)lines.push(cut(G.xy[k],cu/L));if(cv>0)lines.push(cut([...G.xy[k]].reverse(),cv/L))}}
  let I=0,g=0,t=0;for(const n of dist.keys()){I+=s.ic[n];g+=s.sg[n];t+=s.sc[n]}
  const den=4*(I-g);return {lines,off:o.d,R,A,B,I,g,t,s:[Math.min(1,A/(2*R)),Math.min(1,B/(2*R)),den>0?Math.min(1,t/den):null],street:s.names[s.name[o.k]]}}
function cut(c,f){const l=[0];for(let i=1;i<c.length;i++)l.push(l[i-1]+Math.hypot((c[i][0]-c[i-1][0])*KX,(c[i][1]-c[i-1][1])*KY));const m=l.at(-1)*f,o=[c[0]];
  for(let i=1;i<c.length;i++){if(l[i]<=m)o.push(c[i]);else{const t=(m-l[i-1])/(l[i]-l[i-1]||1);o.push([c[i-1][0]+t*(c[i][0]-c[i-1][0]),c[i-1][1]+t*(c[i][1]-c[i-1][1])]);break}}return o}

// ---------- selected place
function select(sel,trip,stay){S.sel=sel;S.trip={...TRIP,...trip};if(sel?.type==='n'){map.getSource('sel').setData(fc([nb.features[sel.i]]));map.getSource('reach').setData(fc([]))}
  else if(sel)map.getSource('sel').setData(fc([{type:'Feature',properties:{},geometry:{type:'Point',coordinates:sel.p}}]));
  else{map.getSource('sel').setData(fc([]));map.getSource('reach').setData(fc([]))}
  if(map.getLayer('ho'))map.setPaintProperty('ho','circle-opacity',sel&&sel.type!=='n'?.45:.95);
  if(sel&&sel.type!=='n'&&!stay){const wide=innerWidth>820;map.easeTo({center:sel.p,zoom:Math.max(map.getZoom(),13.6),padding:wide?{right:370,left:0,top:0,bottom:0}:{bottom:0,top:0,left:0,right:0},duration:matchMedia('(prefers-reduced-motion:reduce)').matches?0:600})}
  build();saveHash()}
function build(){const c=$('#card');if(!S.sel){c.hidden=true;return}c.hidden=false;
  c.innerHTML=`<button class="x" aria-label="Close">&times;</button><h2></h2><div class="big"><b></b><span></span></div><div class="stack"></div><table><thead><tr><th>Component</th><th>Score</th><th>Weight</th><th>Points</th></tr></thead><tbody></tbody></table><p class="facts"></p>`+
   (S.sel.type==='n'?'':`<div class="trip"><label><span>Travel time, one way</span><output id="tm"></output><input type="range" id="tmr" min="5" max="45" step="5"></label><label><span>Wheelchair speed</span><output id="ts"></output><input type="range" id="tsr" min="1.5" max="7" step="0.5"></label></div><p class="note"></p>`);
  c.querySelector('.x').onclick=()=>select(null);
  if(S.sel.type!=='n'){const a=$('#tmr'),b=$('#tsr');a.value=S.trip.min;b.value=S.trip.kmh;a.oninput=()=>{S.trip.min=+a.value;reach();card();saveHash()};b.oninput=()=>{S.trip.kmh=+b.value;reach();card();saveHash()};reach()}
  card()}
function reach(){const t=S.sel.t=travel(S.sel.p,S.trip.min/60*S.trip.kmh*1000);map.getSource('reach').setData(fc(t?[{type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:t.lines.filter(l=>l.length>1)}}]:[]))}
function card(){const c=$('#card'),z=S.sel;let s,facts,head,sub;
  if(z.type==='n'){const p=nb.features[z.i].properties;s=NS[z.i];const v=NS.map(q=>score(q,S.w)),r=v.filter(x=>x>v[z.i]).length+1;head=nName(p.geoid);sub=`of 100<br>Ranked ${r} of ${v.length}`;
    facts=`${p.street_km.toFixed(1)} km of streets, ${p.ada_sidewalk_km.toFixed(1)} km of sidewalk that meets the width and slope limits, ${p.buffered_ada_sidewalk_km.toFixed(1)} km of it buffered. ${p.stop_signs} stop signs and ${p.signalized_intersections} signals at ${p.intersections} intersections.`}
  else{const t=z.t,def=S.trip.min===TRIP.min&&S.trip.kmh===TRIP.kmh,pub=def&&z.h!=null;s=pub?[H.a[z.h]/1e4,H.b[z.h]/1e4,H.c[z.h]/1e4]:t?.s;
    head=(z.h!=null?'House':'Point')+(t?.street?` near ${t.street}`:'');sub='of 100<br>'+(pub?'Score for this house in the study':'Live estimate');
    $('#tm').textContent=S.trip.min+' min';$('#ts').textContent=S.trip.kmh.toFixed(1)+' km/h';
    facts=t?`${(t.R/1000).toFixed(1)} km of streets within reach, up to ${(S.trip.min/60*S.trip.kmh).toFixed(2)} km from the door, with ${t.t} stop signs and ${t.g} signals at ${t.I} intersections.`:'No street was found nearby.';
    c.querySelector('.note').textContent=pub?'The yellow streets are what a wheelchair user could reach. Change time or speed to see a live estimate.':'Live estimates add up facilities along reachable streets. At the default trip they differ from the study scores by less than 1 point on average.'}
  c.querySelector('h2').textContent=head;c.querySelector('.big span').innerHTML=sub;c.querySelector('.facts').textContent=facts;
  if(!s){c.querySelector('.big b').textContent='n/a';return}
  const q=s.map(v=>v??0),pts=q.map((v,i)=>v*S.w[i]);c.querySelector('.big b').textContent=(pts[0]+pts[1]+pts[2]).toFixed(0);
  c.querySelector('.stack').innerHTML=pts.map((v,i)=>`<i style="width:${v}%;background:${PARTS[i].color}"></i>`).join('');
  c.querySelector('tbody').innerHTML=PARTS.map((p,i)=>`<tr><td><i style="background:${p.color}"></i>${p.label}</td><td>${s[i]==null?'none':pct(s[i])}</td><td>${S.w[i]}%</td><td>${pts[i].toFixed(1)}</td></tr>`).join('')}

// ---------- controls
function setLevel(l){S.level=l;document.querySelectorAll('.seg button').forEach(b=>{const on=b.dataset.level===l;b.setAttribute('aria-checked',on);b.tabIndex=on?0:-1});
  map.setLayoutProperty('nb','visibility',l==='n'?'visible':'none');map.setLayoutProperty('ho','visibility',l==='h'?'visible':'none');
  map.setPaintProperty('nb-line','line-color',l==='n'?'#fff':'#9AA7AF');
  hist();if(S.sel&&((S.sel.type==='n')!==(l==='n')))select(null);saveHash()}
function bind(){
  document.querySelectorAll('.presets button').forEach(b=>b.onclick=()=>mixer.set(b.dataset.w.split(',').map(Number)));
  const seg=[...document.querySelectorAll('.seg button')];seg.forEach((b,i)=>{b.onclick=()=>setLevel(b.dataset.level);b.onkeydown=e=>{if(/^Arrow/.test(e.key)){e.preventDefault();const o=seg[1-i];o.focus();setLevel(o.dataset.level)}}});
  const m=$('#min');m.value=S.min;$('#minv').textContent=S.min;m.oninput=()=>{S.min=+m.value;$('#minv').textContent=S.min;schedule()};
  $('#flip').onclick=()=>{S.low=!S.low;$('#flip').textContent=S.low?'Show highest':'Show lowest';panel()};
  $('#rank').onclick=e=>{const b=e.target.closest('button');if(b)goNb(+b.dataset.i)};
  $('#t-sw').onchange=e=>{for(const l of ['sw-ok','sw-bad','ct'])map.setLayoutProperty(l,'visibility',e.target.checked?'visible':'none')};
  $('#csv').onclick=()=>{const rows=['geoid,name,wmi_custom,wmi_study_default,sidewalk_score,buffer_score,stop_sign_score,weight_sidewalk,weight_buffer,weight_stop_sign'];nb.features.forEach((f,i)=>rows.push([f.properties.geoid,`"${nName(f.properties.geoid)}"`,score(NS[i],S.w).toFixed(2),f.properties.wmi,...NS[i],...S.w].join(',')));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));a.download=`wmi_weights_${S.w.join('-')}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e3)};
  $('#share').onclick=async()=>{saveHash();try{await navigator.clipboard.writeText(location.href);$('#share').textContent='Link copied'}catch{$('#share').textContent='Copy the address bar'}setTimeout(()=>$('#share').textContent='Copy link to this view',2200)};
  $('#street').onchange=e=>{const v=e.target.value.trim().toLowerCase(),i=streets.names.findIndex(n=>n&&n.toLowerCase()===v);if(i<0){$('#streetmsg').textContent=v?'No street with that exact name. Pick one from the list.':'';return}
    $('#streetmsg').textContent='';const b=new maplibregl.LngLatBounds();streets.name.forEach((n,k)=>{if(n===i)G.xy[k].forEach(p=>b.extend(p))});map.fitBounds(b,{padding:80,maxZoom:16})};
  const tip=new maplibregl.Popup({closeButton:false,closeOnClick:false,offset:10});
  for(const id of ['nb','ho']){map.on('mousemove',id,e=>{if(matchMedia('(hover:none)').matches)return;map.getCanvas().style.cursor='pointer';const p=e.features[0].properties;tip.setLngLat(e.lngLat).setHTML(`Score ${score([p.a,p.b,p.c],S.w).toFixed(0)}<small>${id==='nb'?nName(p.geoid):'Click for its travel area'}</small>`).addTo(map)});
    map.on('mouseleave',id,()=>{map.getCanvas().style.cursor='';tip.remove()})}
  map.on('click',e=>{const r=5,box=[[e.point.x-r,e.point.y-r],[e.point.x+r,e.point.y+r]];
    if(S.level==='n'){const f=map.queryRenderedFeatures(e.point,{layers:['nb']})[0];select(f?{type:'n',i:f.properties.i}:null)}
    else{const f=map.queryRenderedFeatures(box,{layers:['ho']})[0];if(f){const i=f.properties.i;goHouse(i)}else if(map.getZoom()>12.5)select({type:'p',p:[e.lngLat.lng,e.lngLat.lat]})}});
  map.on('moveend',saveHash);
}
function restore(){const m=/^([nh])(\d+)$/.exec(hash.get('s')||'');if(!m||m[1]!==S.level||+m[2]>=(m[1]==='n'?NS.length:H.n))return;const i=+m[2];
  if(m[1]==='n'){select({type:'n',i});return}
  const t=(hash.get('t')||'').split(',').map(Number),ok=t[0]>=5&&t[0]<=45&&t[1]>=1.5&&t[1]<=7;select({type:'h',h:i,p:[H.x[i]/1e6,H.y[i]/1e6]},ok?{min:t[0],kmh:t[1]}:null,start!==HOME)}
function goNb(i){if(S.level!=='n')setLevel('n');const b=new maplibregl.LngLatBounds(),w=c=>typeof c[0]==='number'?b.extend(c):c.forEach(w);w(nb.features[i].geometry.coordinates);map.fitBounds(b,{padding:90,maxZoom:14.5});select({type:'n',i})}
function goHouse(i){select({type:'h',h:i,p:[H.x[i]/1e6,H.y[i]/1e6]})}
window.explorer={map,S,goHouse,goNb,get H(){return H},travel,setLevel,mixer:()=>mixer}; // used by the test script and figures
init();
