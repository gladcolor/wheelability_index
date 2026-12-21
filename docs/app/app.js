import {createMixer,DEFAULT,PARTS,RAMP,BREAKS,EASY,HARD,NO,classOf,score,toHundred,ranks,pearson} from '../assets/mixer.js';
import {SIGN,PICT} from '../assets/symbols.js';
import {createNet,poly,part,meters,limitsOf,easeOf,STEEP} from './net.js';
import {createTrip,dist} from './trip.js';
import {createCompare,CMP} from './compare.js';
import {glinks} from './links.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],D='data/';
const HOME={bounds:[[-81.345,33.743],[-80.596,34.269]],fitBoundsOptions:{padding:18}};
const TRIP={min:20,kmh:2.5},LIM={slope:2.86,width:.9};
const SLOPES=[1,1.5,2,2.5,2.86,3.5,4,4.76,6,8],WIDTHS=[.7,.8,.9,1,1.2,1.5,1.8,2];
const pct=v=>(v*100).toFixed(v<.0995?1:0)+'%',grade=d=>'1:'+Math.round(1/Math.tan(d*Math.PI/180));

// ---------- one symbology for the map, the legend and the charts
// 2.86 degrees is a 1:20 grade, the limit in the study. 4.76 degrees is 1:12, the steepest a ramp may be.
const EASE=[EASY[2],EASY[0],HARD,NO];
const THEMES={
  e:{labels:['Easy','Passable','Hard','Not suitable'],colors:EASE,head:'Sidewalks, slope and width combined',title:'ease of travel',pict:['easy','ok','sweat','no'].map(k=>SIGN[k]),signs:[[],[],['sweat','narrow'],['no']]},
  s:{key:'s',breaks:[100,287,STEEP],labels:['Under 1°','1° to 2.86°','2.86° to 4.76°','Over 4.76°'],colors:EASE,notes:['Easy','Passable','Hard, takes effort','Not suitable, steeper than a ramp may be'],head:'Sidewalk slope',title:'mean slope',pict:PICT.s,signs:[[],[],['sweat'],['no']]},
  w:{key:'w',breaks:[90,150,200],labels:['Under 0.9 m','0.9 to 1.5 m','1.5 to 2 m','Over 2 m'],colors:[HARD,...EASY],notes:['Too narrow','Room for one wheelchair','Two wheelchairs can just pass','Two wheelchairs pass with room'],head:'Sidewalk width',title:'width',pict:PICT.w,signs:[['narrow'],[],[],[]],thick:[2.4,3.6,5.4,7.6]},
  b:{key:'b',breaks:[1],labels:['No buffer','Buffer'],colors:[HARD,EASY[1]],notes:['Right beside traffic','Grass or trees along the street'],head:'Planted buffer',title:'planted buffer',pict:PICT.b,signs:[[],['tree']]}};
const REACH=[['#9BD8A0','Easy or passable',[]],['#FFC56B','Hard',['sweat','narrow']],['#EE8BDD','Too steep, not suitable',['no']],['#D3D9DD','No sidewalk along most of it',[]]];
const LAYERS=[['score','Scores'],['border','Neighborhood borders'],['sw','Sidewalks'],['hz','Steep, narrow and buffer signs'],['stop','Stop signs'],['signal','Traffic signals'],['label','Street and place names']];
const BASES=[['light','Light'],['sat','Aerial photo'],['topo','Terrain']];

const S={tab:'score',w:[...DEFAULT],sig:0,limits:{...LIM},level:'n',theme:'e',min:0,low:false,sel:null,trip:{...TRIP},avoid:false,base:'light',show:Object.fromEntries(LAYERS.map(l=>[l[0],true])),sw:null};
const custom=()=>S.limits.slope!==LIM.slope||S.limits.width!==LIM.width;
const total=s=>(1-S.sig/100)*score(s,S.w)+S.sig*(s[3]||0);

// ---------- state in the address, so a view can be shared
const hash=new URLSearchParams(location.hash.slice(1)),nums=k=>(hash.get(k)||'').split(',').map(Number);
{const w=nums('w');if(hash.get('w')&&w.length===3&&w.every(v=>v>=0)&&w.some(v=>v>0))S.w=toHundred(w);
 if(['h','s'].includes(hash.get('l')))S.level=hash.get('l');if(THEMES[hash.get('by')])S.theme=hash.get('by');if(['trip','data'].includes(hash.get('m')))S.tab=hash.get('m');
 S.avoid=hash.get('flat')==='1';if(+hash.get('min')>0)S.min=Math.min(50,+hash.get('min'));if(+hash.get('sig')>0)S.sig=Math.min(50,+hash.get('sig'));
 const l=nums('lim');if(SLOPES.includes(l[0])&&WIDTHS.includes(l[1]))S.limits={slope:l[0],width:l[1]};
 if(BASES.some(b=>b[0]===hash.get('bm')))S.base=hash.get('bm');for(const k of (hash.get('off')||'').split(','))if(k in S.show)S.show[k]=false;
 const t=nums('t');if(t[0]>=5&&t[0]<=60&&t[1]>=1.5&&t[1]<=7)S.trip={min:t[0],kmh:t[1]}}
const at=nums('at'),start=at.length===3&&at.every(Number.isFinite)?{center:[at[1],at[2]],zoom:at[0]}:HOME;
let ready=false;
function saveHash(){if(!ready)return;const c=map.getCenter(),p=[],ll=q=>q.map(v=>v.toFixed(5)).join(',');
  if(S.tab==='trip'){p.push('m=trip');if(trip.T.from)p.push('from='+ll(trip.T.from));if(trip.T.to)p.push('to='+ll(trip.T.to));p.push('go='+trip.T.mode)}else if(S.tab==='data')p.push('m=data');else p.push('w='+S.w,'l='+S.level);
  p.push(`at=${map.getZoom().toFixed(2)},${c.lng.toFixed(4)},${c.lat.toFixed(4)}`);
  if(S.tab==='score'){if(S.level==='s')p.push('by='+S.theme);if(S.min)p.push('min='+S.min);if(S.sel?.type==='n')p.push('s=n'+S.sel.i);if(S.sel?.type==='h')p.push('s=h'+S.sel.h);if(S.avoid&&S.sel)p.push('flat=1')}
  if(S.sig)p.push('sig='+S.sig);if(custom())p.push(`lim=${S.limits.slope},${S.limits.width}`);if(S.trip.min!==TRIP.min||S.trip.kmh!==TRIP.kmh)p.push(`t=${S.trip.min},${S.trip.kmh}`);
  if(S.base!=='light')p.push('bm='+S.base);const off=LAYERS.filter(l=>!S.show[l[0]]).map(l=>l[0]);if(off.length)p.push('off='+off);
  history.replaceState(null,'','#'+p.join('&'))}

// ---------- map
const map=new maplibregl.Map({container:'map',style:'https://tiles.openfreemap.org/styles/positron',...start,minZoom:8.5,maxZoom:20,attributionControl:false,preserveDrawingBuffer:true});
map.addControl(new maplibregl.AttributionControl({compact:true,customAttribution:'Scores derived from Google Street View imagery and Microsoft building footprints'}));
map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-left');
map.addControl(new maplibregl.ScaleControl({unit:'metric'}),'bottom-right');
const loaded=new Promise(r=>map.on('load',r));
map.once('idle',()=>$('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
const fc=f=>({type:'FeatureCollection',features:f}),pt=(c,p)=>({type:'Feature',properties:p,geometry:{type:'Point',coordinates:c}});
const get=async(f,t='json')=>{const r=await fetch(D+f);if(!r.ok)throw new Error(f);return r[t]()};

let compare,nb,NS=[],STUDY,H,streets,net,mixer,trip,table,ctl,labels=[],nodeGrid;
const nName=g=>{const t=g.slice(5,11),n=+t.slice(0,4),d=t.slice(4);return `Tract ${n}${d==='00'?'':'.'+d}, block group ${g[11]}`};

// expressions, so weights and limits recolor every feature without touching the data
const wmiX=()=>{const g=1-S.sig/100;return ['+',['*',['get','a'],S.w[0]*g],['*',['get','b'],S.w[1]*g],['*',['get','c'],S.w[2]*g],['*',['get','d'],S.sig]]};
const stepX=(x,b,c)=>['step',x,c[0],...b.flatMap((v,i)=>[v,c[i+1]])];
const colorX=()=>stepX(wmiX(),BREAKS,RAMP);
const easeX=()=>{const l=limitsOf(S.limits),s=['get','s'],w=['get','w'];return ['case',['>=',s,l.hi],3,['any',['>',s,l.s],['<',w,l.w]],2,['all',['<',s,100],['>=',w,150]],0,1]};
const themeX=k=>k==='e'?stepX(easeX(),[1,2,3],EASE):stepX(['get',THEMES[k].key],THEMES[k].breaks,THEMES[k].colors);
const wideX=k=>{const f=k==='w'?stepX(['get','w'],[90,150,200],[.6,1,1.45,2]):1;return ['interpolate',['linear'],['zoom'],...[[9,.9],[12,1.9],[15,4],[17,7]].flatMap(([z,v])=>[z,['*',v,f]])]};
const filt=()=>S.min?['>=',wmiX(),S.min]:null;
const theme=()=>S.tab==='score'&&S.level==='s'?S.theme:'e';

async function init(){
  try{
    const [n,hb,st,sw,ct]=await Promise.all([get('neighborhoods.geojson'),get('houses.bin','arrayBuffer'),get('streets.json'),get('sidewalks.json'),get('control.json')]);
    nb=n;streets=st;S.sw=sw;ctl=ct;H=readHouses(hb);if(custom())table=await get('limits.json');
  }catch(e){$('#load').textContent='The map data did not load. Check your connection and reload the page.';return}
  nb.features.forEach((f,i)=>{const p=f.properties;f.id=i;p.a=p.sidewalk_score;p.b=p.buffer_score;p.c=p.stop_sign_score;p.d=p.intersections?p.signalized_intersections/p.intersections:0;p.i=i;NS.push([p.a,p.b,p.c,p.d])});
  STUDY=NS.map(s=>[...s]);net=createNet(streets,S.sw);
  mixer=createMixer($('#mixer'),{weights:S.w,scores:NS,onChange:w=>{S.w=w;schedule()}});
  {const used=new Set(streets.name.filter(Boolean));$('#streets').innerHTML=streets.names.map((n,i)=>used.has(i)?`<option value="${n.replace(/"/g,'&quot;')}">`:'').join('')}
  await loaded;
  labels=map.getStyle().layers.filter(l=>l.type==='symbol').map(l=>l.id);const label=labels[0],add=(l,b=label)=>map.addLayer(l,b);
  for(const [k,s,z,a] of [['sat','tiles.arcgis.com/tiles/RvqSyw3diI7dTKo5/arcgis/rest/services/SC_2023_RGB',20,'Aerial photo 2023: South Carolina Revenue and Fiscal Affairs Office'],['topo','basemap.nationalmap.gov/arcgis/rest/services/USGSTopo',16,'Terrain: USGS The National Map']]){map.addSource(k,{type:'raster',tiles:[`https://${s}/MapServer/tile/{z}/{y}/{x}`],tileSize:k==='sat'&&devicePixelRatio>1.3?128:256,maxzoom:z,attribution:a});
    add({id:k,type:'raster',source:k,layout:{visibility:'none'},paint:k==='topo'?{'raster-opacity':.8}:{'raster-contrast':.06}})}
  map.addSource('nb',{type:'geojson',data:nb});
  add({id:'nb',type:'fill',source:'nb',paint:{'fill-color':colorX(),'fill-opacity':.86,'fill-color-transition':{duration:0}}});
  add({id:'nb-line',type:'line',source:'nb',paint:{'line-color':'#6E8C79','line-width':['interpolate',['linear'],['zoom'],9,.5,14,1.6]}});
  map.addSource('reach',{type:'geojson',data:fc([])});
  const px=m=>['interpolate',['exponential',2],['zoom'],8,m*256/64889,18,m*262144/64889]; // line width in ground meters
  for(const [id,m,c] of [['reach-case',62,'#51616C'],['reach',54,['match',['get','r'],0,REACH[0][0],1,REACH[1][0],2,REACH[2][0],REACH[3][0]]]])
    add({id,type:'line',source:'reach',layout:{'line-cap':'round','line-join':'round','line-sort-key':['match',['get','r'],3,0,0,1,1,2,3]},paint:{'line-color':c,'line-width':px(m)}});
  const swF=S.sw.g.map((g,i)=>({type:'Feature',properties:{w:S.sw.w[i],s:S.sw.s[i],b:S.sw.b[i]},geometry:{type:'LineString',coordinates:poly(g)}}));
  map.addSource('sw',{type:'geojson',data:fc(swF)});
  const cap={'line-cap':'round','line-join':'round'},lw=['interpolate',['linear'],['zoom'],13,1.6,17,5];
  add({id:'sw-case',type:'line',source:'sw',minzoom:13,layout:cap,paint:{'line-color':'#fff','line-width':['interpolate',['linear'],['zoom'],13,3,17,8],'line-opacity':.9}});
  add({id:'sw-lv',type:'line',source:'sw',minzoom:13,layout:cap,paint:{'line-color':themeX('e'),'line-width':lw}});
  add({id:'sw-all',type:'line',source:'sw',layout:cap,paint:{'line-color':themeX(theme()),'line-width':wideX(theme())}});
  map.addSource('ho',{type:'geojson',data:houseFC(),buffer:0,tolerance:0,maxzoom:13});
  add({id:'ho',type:'circle',source:'ho',paint:{'circle-color':colorX(),'circle-radius':['interpolate',['linear'],['zoom'],9,.7,11.5,1.1,13,1.6,15,2.7,17,5,20,12],'circle-stroke-color':'#22303A','circle-stroke-width':['interpolate',['linear'],['zoom'],14.5,0,16,.6],'circle-opacity':.95}});
  map.addSource('cmp',{type:'geojson',data:fc([])});
  add({id:'cmp-case',type:'line',source:'cmp',minzoom:13,layout:cap,paint:{'line-color':'#fff','line-width':['interpolate',['linear'],['zoom'],13,3.4,17,9],'line-opacity':.85}});
  add({id:'cmp',type:'line',source:'cmp',layout:cap,paint:{'line-color':['match',['get','c'],0,CMP[0][1],1,CMP[1][1],CMP[2][1]],'line-width':['interpolate',['linear'],['zoom'],9,1,12,1.8,15,3.6,17,6]}});
  map.addSource('route',{type:'geojson',data:fc([])});
  add({id:'route-alt',type:'line',source:'route',filter:['==',['get','k'],1],layout:cap,paint:{'line-color':'#22303A','line-width':3,'line-dasharray':[.6,2.2]}});
  add({id:'route-case',type:'line',source:'route',filter:['==',['get','k'],0],layout:cap,paint:{'line-color':'#fff','line-width':12}});
  add({id:'route',type:'line',source:'route',filter:['==',['get','k'],0],layout:cap,paint:{'line-color':['match',['get','r'],0,EASY[2],1,HARD,2,NO,'#51616C'],'line-width':7}});
  await Promise.all(Object.keys(SIGN).map(signImage));
  const top=l=>map.addLayer(l),zoom=(...v)=>['interpolate',['linear'],['zoom'],...v];
  map.addSource('places',{type:'geojson',data:fc([])});
  top({id:'places',type:'circle',source:'places',paint:{'circle-radius':5,'circle-color':'#fff','circle-stroke-color':'#1F5FA8','circle-stroke-width':2.5}});
  top({id:'places-name',type:'symbol',source:'places',layout:{'text-field':['get','n'],'text-font':['Noto Sans Regular'],'text-size':12,'text-offset':[0,.9],'text-anchor':'top','text-max-width':9,'text-optional':true},paint:{'text-color':'#123D6E','text-halo-color':'#fff','text-halo-width':1.6}});
  const cp=[];for(let i=0;i<ctl.t.length;i++)if(ctl.t[i]===2)cp.push(pt([ctl.xy[2*i]/1e5,ctl.xy[2*i+1]/1e5],{k:'signal'}));for(let i=0;i<ctl.stops.length;i+=2)cp.push(pt([ctl.stops[i]/1e5,ctl.stops[i+1]/1e5],{k:'stop'}));ctl.pts=cp;
  map.addSource('ct',{type:'geojson',data:fc(cp)});
  top({id:'stop',type:'symbol',source:'ct',minzoom:14,filter:['==',['get','k'],'stop'],layout:{'icon-image':'stop','icon-size':zoom(14,.14,15.5,.24,17.5,.5),'icon-allow-overlap':true,'icon-ignore-placement':true}});
  top({id:'signal',type:'symbol',source:'ct',minzoom:13.5,filter:['==',['get','k'],'signal'],layout:{'icon-image':'signal','icon-size':zoom(13.5,.3,17.5,.72),'icon-allow-overlap':true}});
  const mid=c=>part(c,.5,.5)[0];
  map.addSource('hz',{type:'geojson',data:fc(swF.map(f=>pt(mid(f.geometry.coordinates),f.properties)))});
  top({id:'hz',type:'symbol',source:'hz',layout:{'icon-image':'no','icon-size':zoom(9,.5,13,.6,16.5,.95),'icon-padding':5,'symbol-sort-key':['-',['get','s']]}});
  map.addSource('rz',{type:'geojson',data:fc([])});
  top({id:'rz',type:'symbol',source:'rz',layout:{'icon-image':['get','k'],'icon-size':zoom(12,['match',['get','k'],'stop',.12,'signal',.26,.5],14.5,['match',['get','k'],'stop',.2,'signal',.42,.74],17,['match',['get','k'],'stop',.42,'signal',.7,1]),'icon-padding':1,'symbol-sort-key':['match',['get','k'],'no',0,'sweat',1,'signal',2,'narrow',3,4]}});
  map.addSource('sel',{type:'geojson',data:fc([])});
  top({id:'sel-line',type:'line',source:'sel',filter:['==',['geometry-type'],'Polygon'],paint:{'line-color':'#1F5FA8','line-width':4}});
  top({id:'sel-pt',type:'symbol',source:'sel',filter:['==',['geometry-type'],'Point'],layout:{'icon-image':['get','icon'],'icon-size':1.05,'icon-allow-overlap':true,'icon-ignore-placement':true}});
  nodeGrid=new Map();net.node.forEach((c,n)=>{if(!c)return;const g=cell(c);nodeGrid.has(g)?nodeGrid.get(g).push(n):nodeGrid.set(g,[n])});
  for(const p of cp){const [x,y]=p.geometry.coordinates;let b=60;p.n=-1;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const n of nodeGrid.get(cell([x+i*.0006,y+j*.0006]))||[]){const d=meters(net.node[n],[x,y]);if(d<b){b=d;p.n=n}}}
  trip=createTrip({map,net,S,REACH,onChange:()=>{view();saveHash()}});
  compare=createCompare({map,S,get,onChange:()=>{view();saveHash()},setBase:b=>{setBase(b);view();saveHash()}});
  bind();setLimits(true);setBase(S.base);ready=true;setTab(S.tab,true);restore();$('#load').remove();
}
const cell=c=>Math.floor(c[0]/.0006)+','+Math.floor(c[1]/.0006);
function signImage(n){return new Promise(ok=>{const im=new Image(),s=102;im.onload=()=>{const c=document.createElement('canvas');c.width=c.height=s;const x=c.getContext('2d');x.drawImage(im,0,0,s,s);map.addImage(n,x.getImageData(0,0,s,s),{pixelRatio:3});ok()};im.onerror=ok;im.src='data:image/svg+xml,'+encodeURIComponent(SIGN[n])})}
function readHouses(b){const n=new DataView(b).getUint32(0,true);let o=4;const a=(T,k)=>{const r=new T(b.slice(o,o+k*T.BYTES_PER_ELEMENT));o+=k*T.BYTES_PER_ELEMENT;return r},u=()=>a(Uint16Array,n);
  const h={n,x:a(Int32Array,n),y:a(Int32Array,n),a:u(),b:u(),c:u(),d:u(),g:u()};if(n%2)o+=2;h.id=a(Uint32Array,n);h.s=i=>[h.a[i]/1e4,h.b[i]/1e4,h.c[i]/1e4,h.d[i]/1e4];return h}
function houseFC(){const f=new Array(H.n);for(let i=0;i<H.n;i++){const [a,b,c,d]=H.s(i);f[i]=pt([H.x[i]/1e6,H.y[i]/1e6],{i,a,b,c,d})}return fc(f)}

// ---------- what is visible, from the tab, the level, the selection and the layer switches
const focus=()=>S.tab==='trip'?!!trip?.T.from:S.tab==='score'&&!!S.sel&&S.sel.type!=='n';
function view(){const v=(l,x)=>map.setLayoutProperty(l,'visibility',x?'visible':'none'),D=S.tab==='data',o=D?{border:S.show.border}:S.show,t=S.tab==='trip',s=!t&&S.level==='s',F=focus(),lines=s||t,k=theme();
  v('nb',!t&&S.level==='n'&&o.score);v('nb-line',o.border&&!F);v('ho',!t&&S.level==='h'&&o.score);
  v('sw-all',lines&&!F&&o.sw);v('sw-case',!lines&&!F&&o.sw);v('sw-lv',!lines&&!F&&o.sw);
  v('hz',!F&&o.hz);v('stop',!F&&o.stop&&(!s||k==='e'));v('signal',!F&&o.signal&&(!s||k==='e'));v('rz',F);
  v('cmp',D);v('cmp-case',D);for(const l of ['reach','reach-case'])v(l,F);for(const l of ['route','route-case','route-alt','places','places-name'])v(l,t);
  map.setFilter('rz',['in',['get','k'],['literal',[...(o.hz?['no','sweat','narrow']:[]),...(o.stop?['stop']:[]),...(o.signal?['signal']:[])]]]);
  map.setPaintProperty('nb-line','line-color',S.base==='sat'?'#fff':D||t||S.level!=='n'?'#A9B7AF':'#6E8C79');
  map.setPaintProperty('nb','fill-opacity',S.base==='light'?['interpolate',['linear'],['zoom'],12,.86,14.5,.45]:['interpolate',['linear'],['zoom'],10,.72,14.5,.3]);
  map.setPaintProperty('ho','circle-opacity',F?.22:.95);map.setPaintProperty('ho','circle-stroke-opacity',F?0:1);
  map.setPaintProperty('sw-all','line-color',themeX(k));map.setPaintProperty('sw-all','line-width',wideX(k));map.setPaintProperty('sw-lv','line-color',themeX('e'));
  // signs on sidewalks: which one, and where it applies. Too-steep signs show at every scale.
  const l=limitsOf(S.limits),hi=k==='e'?l.hi:STEEP,lo=k==='e'?l.s:286,near=['>=',['zoom'],lines?13:14],S_=['get','s'],W_=['get','w'];
  map.setLayoutProperty('hz','icon-image',k==='w'?'narrow':k==='b'?'tree':['case',['>=',S_,hi],'no',['>',S_,lo],'sweat','narrow']);
  map.setFilter('hz',k==='w'?['all',['<',W_,90],near]:k==='b'?['all',['==',['get','b'],1],near]:k==='s'?['any',['>=',S_,hi],['all',['>',S_,lo],near]]:['any',['all',['>=',S_,hi],lines?true:near],['all',['>',S_,lo],near],['all',['<',W_,l.w],['>=',['zoom'],15]]]);
  signsNear();legend()}
function signsNear(){ // signs only on the streets in reach, or only along the route
  if(!focus()){map.getSource('rz').setData(fc([]));return}
  const R=S.tab==='trip'?trip.R:S.sel.t,rt=S.tab==='trip'&&trip.T.to?trip.route:null,ks=rt?rt.segs.filter(q=>q.m>15).map(q=>q.k):S.tab==='trip'&&trip.T.to?[]:R?.full||[],l=limitsOf(S.limits),f=[];
  const nodes=new Set();if(rt)for(const q of rt.segs){nodes.add(streets.u[q.k]);nodes.add(streets.v[q.k])}else if(!(S.tab==='trip'&&trip.T.to))for(const n of R?.T.keys()||[])nodes.add(n);
  for(const k of new Set(ks)){const s=net.state[k];if(s===3)f.push(pt(part(net.xy[k],.5,.5)[0],{k:'no'}));else if(s===2)f.push(pt(part(net.xy[k],.5,.5)[0],{k:S.sw.s[net.ref[k]]>l.s?'sweat':'narrow'}))}
  for(const p of ctl.pts)if(nodes.has(p.n))f.push(pt(p.geometry.coordinates,p.properties));
  map.getSource('rz').setData(fc(f))}

function legend(){const z=map.getZoom(),o=S.show,t=S.tab==='trip',s=!t&&S.level==='s',F=focus(),k=theme(),T=THEMES[k],lim=S.limits;let h='';
  const signs=a=>a.map(x=>SIGN[x]).join(''),row=(i,a,b,g=[])=>`<li>${i}<span>${a}${b?`<small>${b}</small>`:''}</span><em>${signs(g)}</em></li>`,sw=(c,y=5)=>`<i style="height:${y}px;background:${c}"></i>`,box=c=>`<i style="height:14px;background:${c};box-shadow:inset 0 0 0 1px #51616C"></i>`;
  if(S.tab==='data'){const h=`<h3>Sidewalks mapped by</h3><ul>${CMP.map(([n,c])=>row(sw(c,6),n)).join('')}</ul>`,e=$('#lg');if(e.dataset.h!==h){e.innerHTML=h;e.dataset.h=h}return}
  const lines=!F&&o.sw&&(s||t||z>=13),near=z>=(s||t?13:14),hill=Math.max(4.76,lim.slope);
  const eNotes=[`Up to 1°, at least ${Math.max(1.5,lim.width)} m wide`,`Up to ${lim.slope}°, at least ${lim.width} m wide`,lim.slope<4.76?`Steeper than ${lim.slope}° or narrower`:`Narrower than ${lim.width} m`,`Steeper than ${hill}°`];
  if(!t&&!s&&!F&&o.score)h+=`<h3>Wheelchair mobility index</h3><div class="rampkey">${RAMP.map(c=>`<i style="background:${c}"></i>`).join('')}${['0','10','20','30','40+'].map(x=>`<span>${x}</span>`).join('')}</div><div class="ends"><span>Harder</span><span>Easier</span></div>`;
  if(lines)h+=`<h3>${T.head}</h3><ul>${T.labels.map((l,i)=>row(sw(T.colors[i],T.thick?.[i]),l,(T.notes||eNotes)[i],o.hz&&(near||T.signs[i][0]==='no'&&(s||t))?T.signs[i].filter(g=>k!=='e'||g!=='narrow'||z>=15):[])).join('')}</ul>`;
  const ride=t&&trip?.T.to;
  if(F)h+=`<h3>${ride?'Your route':'Streets within reach'}</h3><ul>${REACH.map(([c,l,g],i)=>row(ride?sw([EASY[2],HARD,NO,'#51616C'][i],7):box(c),l,i===1?`Steeper than ${lim.slope}° or narrower than ${lim.width} m`:i===2?`Steeper than ${hill}°`:'',o.hz?g:[])).join('')}${ride&&trip.alt?row('<i style="height:0;border-top:3px dotted #22303A"></i>','Shortest way'):''}</ul>`;
  const pts=[];if(F)pts.push(['house',t?'Start':'Selected house']);if(ride)pts.push(['dest','Destination']);if((F||near&&(!s||k==='e'))&&o.stop)pts.push(['stop','Stop sign']);if((F||near&&(!s||k==='e'))&&o.signal)pts.push(['signal','Traffic signal']);
  if(pts.length)h+=`<ul class="pts">${pts.map(([a,b])=>`<li>${SIGN[a]}<span>${b}</span></li>`).join('')}</ul>`;
  if(!F&&z<(s||t?13:14))h+=`<p>${s||t?'Zoom in for steep and narrow signs.':z<13?'Zoom in to see sidewalks, hills and crossings.':'Zoom in for signs.'}</p>`;
  const e=$('#lg');if(e.dataset.h!==h){e.innerHTML=h;e.dataset.h=h}}

// ---------- basemap and layers
function setBase(b){S.base=b;for(const k of ['sat','topo'])map.setLayoutProperty(k,'visibility',b===k?'visible':'none');names();$$('#bases button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.b===b)))}
function names(){for(const l of labels)map.setLayoutProperty(l,'visibility',S.show.label&&S.base!=='topo'?'visible':'none')}

// ---------- personal limits
async function setLimits(quiet){const d=!custom();if(!d&&!table){table=await get('limits.json')}
  net.setLimits(S.limits,d?null:table);const I=SLOPES.indexOf(S.limits.slope),J=WIDTHS.indexOf(S.limits.width);
  nb.features.forEach((f,i)=>{const p=f.properties,m=2e3*p.street_km;p.a=NS[i][0]=d?STUDY[i][0]:Math.min(1,table.a[i][I*8+J]/m);p.b=NS[i][1]=d?STUDY[i][1]:Math.min(1,table.b[i][I*8+J]/m)});
  map.getSource('nb').setData(nb);mixer.rescore(NS);$('#lim-note').hidden=d||S.tab!=='score'||S.level!=='h';
  $('#ls').value=I;$('#lw').value=J;$('#lsv').textContent=`${S.limits.slope}° (${grade(S.limits.slope)})`;$('#lwv').textContent=S.limits.width.toFixed(1)+' m';$('#lg4').value=S.sig;$('#lgv').textContent=S.sig+'%';
  $('#lim-reset').hidden=d&&!S.sig;if(quiet)return;apply();if(S.sel&&S.sel.type!=='n'){reach();card()}if(S.tab==='trip')trip.reach();view();saveHash()}

// ---------- repaint on weight change
let tick=0,late=0;
function schedule(){cancelAnimationFrame(tick);tick=requestAnimationFrame(()=>{panel();paint('nb');clearTimeout(late);late=setTimeout(()=>{paint('ho');saveHash()},S.level==='h'?90:350)})}
function paint(id){if(!map.getLayer(id))return;map.setPaintProperty(id,id==='nb'?'fill-color':'circle-color',colorX());map.setFilter(id,filt())}
function apply(){panel();paint('nb');paint('ho')}
let base;
function panel(){
  const v=NS.map(total),r=ranks(v),n=v.length;base??=ranks(STUDY.map(s=>score(s,DEFAULT)));
  const rho=pearson(r,base),same=S.w.every((x,i)=>x===DEFAULT[i])&&!S.sig&&!custom();
  $('#agree').textContent=same?'You are using the study default. Larger domes mark mixes that rank neighborhoods much like it does.':`These settings rank neighborhoods ${rho>.97?'almost exactly as':rho>.9?'much as':rho>.8?'broadly as':'quite differently from how'} the study default does (rank correlation ${rho.toFixed(2)}).`;
  $$('.presets button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.w===String(S.w))));
  hist();
  const o=v.map((_,i)=>i).sort((a,b)=>S.low?v[a]-v[b]:v[b]-v[a]).slice(0,7);
  $('#rank').innerHTML=o.map(i=>{const k=classOf(v[i]),pos=n-Math.round(r[i]),d=Math.round(r[i]-base[i]);
    return `<li><button data-i="${i}"><span>${pos}</span><span>${nName(nb.features[i].properties.geoid)}</span><span class="sc" style="background:${RAMP[k]};color:${k>3?'#fff':'#16232B'}">${v[i].toFixed(0)}</span><span class="mv" title="Change in rank against the study default">${d>0?'up '+d:d<0?'down '+-d:'same'}</span></button></li>`}).join('');
  if(S.sel)card();
}
function hist(){
  if(S.level==='s')return histSw();
  const N=11,bin=v=>Math.min(N-1,Math.floor(v/5)),c=new Array(N).fill(0);let n; // bars of 5 points, last one open
  if(S.level==='n'){n=NS.length;for(const s of NS)c[bin(total(s))]++}
  else{n=H.n;const g=(1-S.sig/100)/1e4,[p,q,r]=S.w.map(x=>x*g),z=S.sig/1e4;for(let i=0;i<n;i++)c[bin(H.a[i]*p+H.b[i]*q+H.c[i]*r+H.d[i]*z)]++}
  const W=330,B=84,bw=W/N,m=Math.max(...c);
  $('#hist').innerHTML=`<svg viewBox="0 0 ${W} 112" role="img" aria-label="${S.level==='n'?'Neighborhoods':'Houses'} by score. ${c.map((x,i)=>`${i*5} to ${i<N-1?i*5+5:100}: ${x}`).join('; ')}">`+
    c.map((x,i)=>{const h=Math.max(x?2:0,(B-20)*x/m),lo=i*5,off=S.min&&(i<N-1?lo+5:101)<=S.min;
      return `<rect x="${i*bw+1}" y="${B-h}" width="${bw-2}" height="${h}" fill="${RAMP[classOf(lo)]}" stroke="#22303A" stroke-opacity=".28" stroke-width=".6" opacity="${off?.25:1}"/><text class="cnt" x="${i*bw+bw/2}" y="${B-h-4}" text-anchor="middle">${x>=1e4?(x/1e3).toFixed(0)+'k':x>=1e3?(x/1e3).toFixed(1)+'k':x}</text><text x="${i*bw}" y="98" text-anchor="${i?'middle':'start'}">${lo%10?'':lo===50?'50+':lo}</text>`}).join('')+
    `<text x="0" y="112">${S.level==='n'?'Number of neighborhoods':'Number of houses'} by index score</text></svg>`;
}
function histSw(){ // kilometers of sidewalk in each class
  const t=THEMES[S.theme],l=limitsOf(S.limits),w=S.sw,n=t.labels.length,c=new Array(n).fill(0),v=t.key&&w[t.key];
  for(let i=0;i<w.l.length;i++){let k=0;if(v)while(k<t.breaks.length&&v[i]>=t.breaks[k])k++;else k=easeOf(w.s[i],w.w[i],l);c[k]+=w.l[i]/1e3}
  const W=330,B=136,bw=W/n,m=Math.max(...c),tot=c.reduce((a,b)=>a+b,0),pic=(x,i)=>x.replace(' width="34" height="34"','').replace('<svg ',`<svg x="${i*bw+3}" y="0" width="${bw-6}" height="${v?56:44}" preserveAspectRatio="xMidYMax meet" `);
  $('#hist').innerHTML=`<svg viewBox="0 0 ${W} 166" role="img" aria-label="Sidewalk length by ${t.title}. ${c.map((x,i)=>`${t.labels[i]}: ${x.toFixed(0)} km`).join('; ')}">`+
    c.map((x,i)=>{const h=Math.max(2,54*x/m);return pic(t.pict[i],i)+`<rect x="${i*bw+2}" y="${B-h}" width="${bw-4}" height="${h}" fill="${t.colors[i]}"/><text class="cnt" x="${i*bw+bw/2}" y="${B-h-4}" text-anchor="middle">${x.toFixed(0)} km</text><text x="${i*bw+bw/2}" y="150" text-anchor="middle">${t.labels[i]}</text>`}).join('')+
    `<text x="0" y="165">Length by ${t.title}, ${Math.round(tot).toLocaleString('en-US')} km in all</text></svg>`;
}

// ---------- selected place
function select(sel,opt,stay){S.sel=sel;if(!sel||sel.type==='n')map.getSource('reach').setData(fc([]));
  map.getSource('sel').setData(fc(!sel?[]:sel.type==='n'?[nb.features[sel.i]]:[pt(sel.p,{icon:'house'})]));if(opt)Object.assign(S.trip,opt);
  build();
  if(sel&&sel.type!=='n'&&!stay){const wide=innerWidth>820,b=new maplibregl.LngLatBounds(sel.p,sel.p);sel.t?.lines.forEach(q=>q.forEach(l=>l.forEach(p=>b.extend(p))));map.fitBounds(b,{padding:wide?{right:Math.min(390,innerWidth*.3),left:Math.min(300,innerWidth*.23),top:40,bottom:40}:30,maxZoom:15.5,duration:matchMedia('(prefers-reduced-motion:reduce)').matches?0:600})}
  view();saveHash()}
function build(){const c=$('#card');if(!S.sel){c.hidden=true;return}c.hidden=false;const n=S.sel.type==='n';
  c.innerHTML=`<button class="x" aria-label="Close">&times;</button><h2></h2><div class="big"><b></b><span></span></div><div class="stack"></div>${n?'':'<h3>Streets within reach</h3><div class="reachbar"></div>'}<table><thead><tr><th>Component</th><th>Score</th><th>Weight</th><th>Points</th></tr></thead><tbody></tbody></table><p class="facts"></p>${S.sel.p?glinks(S.sel.p):''}`+
   (n?'':`<div class="trip"><label><span>Travel time, one way</span><output id="tm"></output><input type="range" id="tmr" min="5" max="45" step="5"></label><label><span>Wheelchair speed</span><output id="ts"></output><input type="range" id="tsr" min="1.5" max="7" step="0.5"></label><label class="chk"><input type="checkbox" id="tsa">Stay off streets that are too steep</label></div><p class="note"></p><button class="go" id="gotrip">See where you can go from here</button>`);
  c.querySelector('.x').onclick=()=>select(null);
  if(!n){const a=$('#tmr'),b=$('#tsr'),v=$('#tsa'),f=()=>{S.trip.min=+a.value;S.trip.kmh=+b.value;S.avoid=v.checked;reach();card();view();saveHash()};a.value=S.trip.min;b.value=S.trip.kmh;v.checked=S.avoid;a.oninput=b.oninput=v.onchange=f;$('#gotrip').onclick=()=>{const p=S.sel.p;setTab('trip');trip.setFrom(p)};reach()}
  card()}
// steep streets can be closed to travel; everything else follows the rule of the study
function reach(){const m=S.trip.min/60*S.trip.kmh*1000,t=S.sel.t=S.avoid?travelFlat(S.sel.p,m):net.travel(S.sel.p,m);
  map.getSource('reach').setData(fc(t?t.lines.map((q,r)=>({type:'Feature',properties:{r},geometry:{type:'MultiLineString',coordinates:q.filter(l=>l.length>1)}})).filter(f=>f.geometry.coordinates.length):[]))}
const travelFlat=(p,m)=>net.travel(p,m,'flat');
function card(){const c=$('#card'),z=S.sel;let s,facts,head,sub;
  if(z.type==='n'){const p=nb.features[z.i].properties;s=NS[z.i];const v=NS.map(total),r=v.filter(x=>x>v[z.i]).length+1;head=nName(p.geoid);sub=`of 100<br>Ranked ${r} of ${v.length}`;
    facts=`${p.street_km.toFixed(1)} km of streets, ${(2*p.street_km*s[0]).toFixed(1)} km of sidewalk within the width and slope limits, ${(2*p.street_km*s[1]).toFixed(1)} km of it buffered. ${p.stop_signs} stop signs and ${p.signalized_intersections} signals at ${p.intersections} intersections.`}
  else{const t=z.t,pub=S.trip.min===TRIP.min&&S.trip.kmh===TRIP.kmh&&!S.avoid&&!custom()&&z.h!=null;s=pub?H.s(z.h):t?.s;
    head=(z.h!=null?'House':'Point')+(t?.street?` near ${t.street}`:'');sub='of 100<br>'+(pub?'Score for this house in the study':'Live estimate');
    $('#tm').textContent=S.trip.min+' min';$('#ts').textContent=S.trip.kmh.toFixed(1)+' km/h';
    facts=t?`${(t.R/1000).toFixed(1)} km of streets within reach, up to ${(S.trip.min/60*S.trip.kmh).toFixed(2)} km from the door, with ${t.t} stop signs and ${t.g} signals at ${t.I} intersections.`:'No street was found nearby.';
    c.querySelector('.note').textContent=pub?'':'Live estimates add up facilities along reachable streets. With the study settings they differ from the study scores by less than 1 point on average.';
    c.querySelector('.reachbar').innerHTML=t?bars(t.km):''}
  c.querySelector('h2').textContent=head;c.querySelector('.big span').innerHTML=sub;c.querySelector('.facts').textContent=facts;
  if(!s){c.querySelector('.big b').textContent='n/a';return}
  const P=S.sig?[...PARTS,{label:'Signals',color:'#F2B500'}]:PARTS,W=[...S.w.map(x=>x*(1-S.sig/100)),S.sig],pts=P.map((_,i)=>(s[i]??0)*W[i]);c.querySelector('.big b').textContent=pts.reduce((a,b)=>a+b,0).toFixed(0);
  c.querySelector('.stack').innerHTML=pts.map((v,i)=>`<i style="width:${v}%;background:${P[i].color}"></i>`).join('');
  c.querySelector('tbody').innerHTML=P.map((p,i)=>`<tr><td><i style="background:${p.color}"></i>${p.label}</td><td>${s[i]==null?'none':pct(s[i])}</td><td>${+W[i].toFixed(1)}%</td><td>${pts[i].toFixed(1)}</td></tr>`).join('')}
function bars(K){const T=K.reduce((a,b)=>a+b,0)||1;return `<div>${K.map((v,i)=>v?`<i style="width:${100*v/T}%;background:${REACH[i][0]}"></i>`:'').join('')}</div><ul>${K.map((v,i)=>v>=5?`<li><i style="background:${REACH[i][0]}"></i>${REACH[i][1]}<b>${dist(v)}</b></li>`:'').join('')}</ul>`}

// ---------- controls
function setTab(t,first){S.tab=t;$$('.tabs button').forEach(b=>{b.setAttribute('aria-selected',String(b.dataset.tab===t))});for(const e of $$('[data-for]'))e.hidden=e.dataset.for!==t;
  if(t!=='score'&&S.sel){S.sel=null;build()}if(t!=='trip')trip.hide();if(t!=='score')for(const q of ['reach','route','places','sel'])map.getSource(q).setData(fc([]));$('#more').hidden=t==='data';tip?.remove();pin?.remove();
  if(t==='trip'){trip.draw();if(trip.T.from)trip.reach()}else if(t==='data')compare.open();else{for(const q of ['reach','route','places','sel'])map.getSource(q).setData(fc([]));apply();setLevel(S.level)}
  $('#panel').scrollTop=0;view();if(!first)saveHash()}
function setLevel(l){S.level=l;$$('.seg button').forEach(b=>{const on=b.dataset.level===l;b.setAttribute('aria-checked',on);b.tabIndex=on?0:-1});
  $('#themes').hidden=l!=='s';$('#minbox').hidden=l==='s';$('#lim-note').hidden=!custom()||l!=='h';hist();if(S.sel&&(l==='s'||(S.sel.type==='n')!==(l==='n')))select(null);view();saveHash()}
function setTheme(t){S.theme=t;$$('#themes button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.t===t)));if(S.level==='s'){hist();view();saveHash()}}
let tip,pin; // hover note, and the note that stays after a click
const swNote=p=>{const l=limitsOf(S.limits),k=easeOf(p.s,p.w,l);return `${THEMES.e.labels[k]}<small>${(p.w/100).toFixed(1)} m wide${p.w<l.w?', too narrow':''}<br>${(p.s/100).toFixed(1)}° slope${p.s>=l.hi?', too steep':p.s>l.s?', steep':''}<br>${p.b?'Planted buffer':'No planted buffer'}</small>`};
function bind(){
  $$('.tabs button').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));
  $$('.presets button').forEach(b=>b.onclick=()=>mixer.set(b.dataset.w.split(',').map(Number)));
  const seg=$$('.seg button');seg.forEach((b,i)=>{b.onclick=()=>setLevel(b.dataset.level);b.onkeydown=e=>{if(/^Arrow/.test(e.key)){e.preventDefault();const o=seg[(i+(/Right|Down/.test(e.key)?1:2))%3];o.focus();setLevel(o.dataset.level)}}});
  const m=$('#min');m.value=S.min;$('#minv').textContent=S.min;m.oninput=()=>{S.min=+m.value;$('#minv').textContent=S.min;schedule()};
  $('#flip').onclick=()=>{S.low=!S.low;$('#flip').textContent=S.low?'Show highest':'Show lowest';panel()};
  $('#rank').onclick=e=>{const b=e.target.closest('button');if(b)goNb(+b.dataset.i)};
  $$('#themes button').forEach(b=>b.onclick=()=>setTheme(b.dataset.t));setTheme(S.theme);
  // personal limits, traffic signals
  $('#ls').max=SLOPES.length-1;$('#lw').max=WIDTHS.length-1;
  $('#ls').oninput=e=>{S.limits.slope=SLOPES[+e.target.value];setLimits()};$('#lw').oninput=e=>{S.limits.width=WIDTHS[+e.target.value];setLimits()};
  $('#lg4').oninput=e=>{S.sig=+e.target.value;$('#lgv').textContent=S.sig+'%';$('#lim-reset').hidden=!custom()&&!S.sig;schedule()};
  $('#lim-reset').onclick=()=>{S.limits={...LIM};S.sig=0;setLimits()};if(custom()||S.sig)$('#more').open=true;
  // time and speed on the trip tab
  const a=$('#tt'),b=$('#tv'),show=()=>{a.value=S.trip.min;b.value=S.trip.kmh;$('#tto').textContent=S.trip.min+' min';$('#tvo').textContent=S.trip.kmh.toFixed(1)+' km/h'};show();
  a.oninput=b.oninput=()=>{S.trip.min=+a.value;S.trip.kmh=+b.value;show();if(trip.T.from)trip.reach();saveHash()};$('.tabs').addEventListener('click',show);
  // layers
  $('#bases').innerHTML=BASES.map(([k,n])=>`<button data-b="${k}">${n}</button>`).join('');$$('#bases button').forEach(x=>x.onclick=()=>{setBase(x.dataset.b);view();saveHash()});
  $('#lays').innerHTML=LAYERS.map(([k,n])=>`<label class="chk"><input type="checkbox" data-k="${k}"${S.show[k]?' checked':''}>${n}</label>`).join('');
  $('#lays').onchange=e=>{S.show[e.target.dataset.k]=e.target.checked;names();view();saveHash()};
  $('#csv').onclick=()=>{const rows=['geoid,name,wmi_custom,wmi_study_default,sidewalk_score,buffer_score,stop_sign_score,signal_share,weight_sidewalk,weight_buffer,weight_stop_sign,weight_signal,max_slope_deg,min_width_m'],g=1-S.sig/100;nb.features.forEach((f,i)=>rows.push([f.properties.geoid,`"${nName(f.properties.geoid)}"`,total(NS[i]).toFixed(2),f.properties.wmi,...NS[i].map(x=>+x.toFixed(4)),...S.w.map(x=>+(x*g).toFixed(1)),S.sig,S.limits.slope,S.limits.width].join(',')));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));a.download=`wmi_weights_${S.w.join('-')}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e3)};
  $('#share').onclick=async()=>{saveHash();try{await navigator.clipboard.writeText(location.href);$('#share').textContent='Link copied'}catch{$('#share').textContent='Copy the address bar'}setTimeout(()=>$('#share').textContent='Copy link to this view',2200)};
  $('#street').onchange=e=>{const v=e.target.value.trim().toLowerCase(),i=streets.names.findIndex(n=>n&&n.toLowerCase()===v);if(i<0){$('#streetmsg').textContent=v?'No street with that exact name. Pick one from the list.':'';return}
    $('#streetmsg').textContent='';const b=new maplibregl.LngLatBounds();streets.name.forEach((n,k)=>{if(n===i)net.xy[k].forEach(p=>b.extend(p))});map.fitBounds(b,{padding:80,maxZoom:16})};
  tip=new maplibregl.Popup({closeButton:false,closeOnClick:false,offset:10});pin=new maplibregl.Popup({closeButton:true,closeOnClick:true,offset:8,maxWidth:'260px'});const cur=x=>map.getCanvas().style.cursor=x;
  for(const id of ['nb','ho']){map.on('mousemove',id,e=>{if(matchMedia('(hover:none)').matches)return;cur('pointer');const p=e.features[0].properties;tip.setLngLat(e.lngLat).setHTML(`Score ${total([p.a,p.b,p.c,p.d]).toFixed(0)}<small>${id==='nb'?nName(p.geoid):'Click for its travel area'}</small>`).addTo(map)});
    map.on('mouseleave',id,()=>{cur('');tip.remove()})}
  const note=f=>f.layer.id==='cmp'?compare.note(f.properties)+(f.properties.w!=null?swNote(f.properties).replace(/^[^<]+/,''):''):swNote(f.properties);
  for(const id of ['sw-all','sw-lv','cmp']){map.on('mousemove',id,e=>{if(pin.isOpen())return;cur('pointer');tip.setLngLat(e.lngLat).setHTML(note(e.features[0])).addTo(map)});map.on('mouseleave',id,()=>{cur('');tip.remove()})}
  map.on('mouseenter','places',()=>cur('pointer'));map.on('mouseleave','places',()=>cur(''));
  map.on('click',e=>{const r=5,box=[[e.point.x-r,e.point.y-r],[e.point.x+r,e.point.y+r]];
    if(S.tab==='trip'){tip.remove();const f=map.queryRenderedFeatures(box,{layers:['places']})[0];trip.click(f?f.geometry.coordinates:[e.lngLat.lng,e.lngLat.lat],f?.properties.n);return}
    if(S.tab==='data'||S.level==='s'){tip.remove();const f=map.queryRenderedFeatures(box,{layers:['cmp','sw-all']})[0],p=[e.lngLat.lng,e.lngLat.lat];pin.setLngLat(e.lngLat).setHTML((f?note(f):S.tab==='data'?'No sidewalk in either map':'No sidewalk found here')+glinks(p)).addTo(map);return}
    if(S.level==='n'){const f=S.show.score&&map.queryRenderedFeatures(e.point,{layers:['nb']})[0];select(f?{type:'n',i:f.properties.i,p:[e.lngLat.lng,e.lngLat.lat]}:null)}
    else{const f=S.show.score&&map.queryRenderedFeatures(box,{layers:['ho']})[0];if(f)goHouse(f.properties.i);else if(map.getZoom()>12.5)select({type:'p',p:[e.lngLat.lng,e.lngLat.lat]})}});
  map.on('moveend',saveHash);map.on('zoom',legend);if(innerWidth<=820)for(const d of ['#legend','#layers'])$(d).open=false;
}
function restore(){
  if(S.tab==='trip'){const f=nums('from'),t=nums('to');if(['walk','best','any'].includes(hash.get('go')))trip.T.mode=hash.get('go');if(f.length===2&&f.every(Number.isFinite)){trip.setFrom(f);if(t.length===2&&t.every(Number.isFinite))trip.setTo(t)}return}
  const m=/^([nh])(\d+)$/.exec(hash.get('s')||'');if(!m||m[1]!==S.level||+m[2]>=(m[1]==='n'?NS.length:H.n))return;const i=+m[2];
  if(m[1]==='n')select({type:'n',i});else select({type:'h',h:i,p:[H.x[i]/1e6,H.y[i]/1e6]},null,start!==HOME)}
function goNb(i){if(S.level!=='n')setLevel('n');const b=new maplibregl.LngLatBounds(),w=c=>typeof c[0]==='number'?b.extend(c):c.forEach(w);w(nb.features[i].geometry.coordinates);map.fitBounds(b,{padding:90,maxZoom:14.5});select({type:'n',i})}
function goHouse(i){select({type:'h',h:i,p:[H.x[i]/1e6,H.y[i]/1e6]})}
window.explorer={map,S,goHouse,goNb,get H(){return H},get net(){return net},get trip(){return trip},get compare(){return compare},setLevel,setTab,setLimits,mixer:()=>mixer}; // used by the test script and figures
init();
