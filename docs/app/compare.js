// Compare maps: sidewalks of the study against OpenStreetMap.
import {poly,part} from './net.js?v=3da6d53e';
const $=s=>document.querySelector(s),km=v=>Math.round(v).toLocaleString('en-US');
export const CMP=[['Both maps','#31A354'],['Only this study','#1F5FA8'],['Only OpenStreetMap','#FFAA00']];
const LOOK=[['Downtown Columbia',[-81.033,34.004],14.6],['Mapped only here',[-80.905,34.12],13.6],['University campus',[-81.027,33.993],15.4]];
export function createCompare({map,S,get,onChange,setBase}){
  let D,F,on=[true,true,true];
  // a state and the fractions of the line where it changes
  const split=(g,r,yes,no,p)=>{const e=Array.isArray(r)?r:[r],b=[0,...e.slice(1),1];let s=e[0];const o=[];for(let i=1;i<b.length;i++,s=1-s)o.push({type:'Feature',properties:{c:s?yes:no,...p},geometry:{type:'LineString',coordinates:b.length===2?g:part(g,b[i-1],b[i])}});return o};
  const draw=()=>map.getSource('cmp').setData({type:'FeatureCollection',features:F.filter(f=>on[f.properties.c])});
  async function open(){if(!D){$('#cmp').innerHTML='<p class="hint">Loading the comparison</p>';try{D=await get('compare.json')}catch(e){D=null;$('#cmp').innerHTML='<p class="hint">The comparison did not load. Check your connection and open this tab again.</p>';return}
      const w=S.sw;F=[...w.g.flatMap((g,i)=>split(poly(g),D.a[i],0,1,{w:w.w[i],s:w.s[i],b:w.b[i]})),...D.g.flatMap((g,i)=>split(poly(g),D.b[i],0,2,{o:1})).filter(f=>f.properties.c===2)];panel()}
    draw();onChange()}
  function panel(){const [a,b]=D.ours,[c,d]=D.osm,T=a+b,O=c+d,W=330,x=v=>v/T*W,row=(y,n,t,v)=>{let p=0;return `<text class="n" x="0" y="${y}">${n}</text><text x="${W}" y="${y}" text-anchor="end">${km(t)} km</text>`+v.map(([l,k])=>{const r=`<rect x="${p}" y="${y+7}" width="${Math.max(1,x(l)-2)}" height="20" fill="${CMP[k][1]}"/>`;p+=x(l);return r}).join('')};
    $('#cmp').innerHTML=`<div class="kpis">
        <div><b>${(T/O).toFixed(1)}×</b><span>more sidewalk<small>${km(T)} vs ${km(O)} km</small></span></div>
        <div><b>84%</b><span>of OpenStreetMap sidewalks found too</span></div>
        <div><b>100%</b><span>have width and slope<small>OpenStreetMap: under 1%</small></span></div></div>
      <svg viewBox="0 0 ${W} 88" role="img" aria-label="This study ${km(T)} km, of which ${km(b)} km are also in OpenStreetMap. OpenStreetMap ${km(O)} km, of which ${km(d)} km are also in this study." style="display:block;width:100%;margin-top:1rem">${row(12,'This study',T,[[b,0],[a,1]])}${row(58,'OpenStreetMap',O,[[d,0],[c,2]])}</svg>
      <div class="pick">${CMP.map(([n,k],i)=>`<label><input type="checkbox" data-i="${i}" checked><i style="background:${k}"></i>${n}<b>${km([b,a,c][i])} km</b></label>`).join('')}</div>
      <h2>Take a look</h2><div class="looks">${LOOK.map((l,i)=>`<button data-l="${i}">${l[0]}</button>`).join('')}<button data-l="sat">Aerial photo</button></div>
      <p class="hint">Click a line to check it in Google Maps or Street View.</p>
      <details class="more"><summary>How the maps were compared</summary><ul>
        <li>${D.none} of 245 neighborhoods have no sidewalk in OpenStreetMap.</li>
        <li>Signals: 418 of the 498 in OpenStreetMap (84%) match one the study found.</li>
        <li>OpenStreetMap was downloaded on 16 May 2025. Most street view images date from 2022–2024.</li>
        <li>On this map, lines more than ${D.dist} m apart count as different, so the shared part is ${Math.round(100*d/O)}% rather than 84%.</li>
        <li>OpenStreetMap records surface type on ${Math.round(D.tags.surface)}% of its length; the study does not.${D.street?` It also notes a sidewalk along ${km(D.street)} km of streets without drawing it, which is not counted.`:''}</li>
        <li>Neither map is the truth. A line in only one map can be new, hidden from the camera, or a mistake.</li></ul></details>`;
    $('#cmp .pick').onchange=e=>{on[+e.target.dataset.i]=e.target.checked;draw()};
    $('#cmp .looks').onclick=e=>{const l=e.target.dataset.l;if(!l)return;if(l==='sat'){setBase(S.base==='sat'?'light':'sat');return}const [,c,z]=LOOK[+l];map.flyTo({center:c,zoom:z,duration:matchMedia('(prefers-reduced-motion:reduce)').matches?0:900})}}
  return {open,note:p=>p.c===0?'In both maps':p.c===1?'Only in this study':'Only in OpenStreetMap',get D(){return D},get F(){return F}}}
