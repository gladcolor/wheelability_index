import {createMixer,DEFAULT,RAMP,EASY,HARD,classOf,score} from './mixer.js?v=4ef0e33d';
const $=s=>document.querySelector(s);
const [nb,rep]=await Promise.all([fetch('app/data/neighborhoods.geojson').then(r=>r.json()),fetch('assets/report.json').then(r=>r.json())]);

// hero map: 245 neighborhoods recolored by the mixer
const K=Math.cos(34.05*Math.PI/180);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;const each=(c,f)=>typeof c[0]==='number'?f(c):c.forEach(d=>each(d,f));
nb.features.forEach(f=>each(f.geometry.coordinates,([x,y])=>{x*=K;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}));
const W=900,s=W/(x1-x0),H=(y1-y0)*s,svg=$('#map');svg.setAttribute('viewBox',`0 0 ${W} ${H.toFixed(0)}`);
const ring=r=>'M'+r.map(([x,y])=>`${((x*K-x0)*s).toFixed(1)} ${((y1-y)*s).toFixed(1)}`).join('L')+'Z';
const NS=[],P=nb.features.map(f=>{const p=f.properties,g=f.geometry,e=document.createElementNS('http://www.w3.org/2000/svg','path');
  e.setAttribute('d',(g.type==='Polygon'?[g.coordinates]:g.coordinates).map(q=>q.map(ring).join('')).join(''));svg.appendChild(e);NS.push([p.sidewalk_score,p.buffer_score,p.stop_sign_score]);
  const t=document.createElementNS('http://www.w3.org/2000/svg','title');e.appendChild(t);return [e,t]});
function paint(w){const v=NS.map(q=>score(q,w));P.forEach(([e,t],i)=>{e.setAttribute('fill',RAMP[classOf(v[i])]);t.textContent='Score '+v[i].toFixed(0)});
  if(w.some((q,i)=>q!==DEFAULT[i])){const m=[...v].sort((a,b)=>a-b)[122];$('#say').textContent=`${w[0]}% sidewalks, ${w[1]}% buffers, ${w[2]}% stop signs. Median score ${m.toFixed(0)}.`}
  document.querySelector('.hero .btn').href='app/#w='+w.join(',')}
createMixer($('#mix'),{scores:NS,onChange:paint});paint(DEFAULT);
$('#ramp').innerHTML='<div>'+RAMP.map(c=>`<i style="background:${c}"></i>`).join('')+'</div><span><b>0</b><b>Mobility index</b><b>40+</b></span>';

// charts
const fmt=n=>n.toLocaleString('en-US');
{const d=[['Both sides of every street',12808,'#C9D1D6'],['Sidewalk found',2110,EASY[0]],['Within width and slope limits',1264,EASY[1]],['Within limits and buffered',436,EASY[2]]],w=720,rh=58;
 $('#funnel').innerHTML=`<svg viewBox="0 0 ${w} ${d.length*rh}" role="img" aria-label="${d.map(r=>r[0]+': '+fmt(r[1])+' km').join('. ')}">`+d.map(([l,v,c],i)=>{const b=Math.max(3,v/12808*w);return `<text x="0" y="${i*rh+15}">${l} <tspan class="b">${fmt(v)} km</tspan><tspan class="q">${i?`  ${(v/128.08).toFixed(1)}%`:''}</tspan></text><rect x="0" y="${i*rh+23}" width="${b}" height="20" fill="${c}" rx="2"/>`}).join('')+'</svg>'}
{const d=[['Signal',562,'#F2B500'],['Stop sign',9240,'#D8736B'],['None detected',6822,'#C9D1D6']],w=720,t=16624;let x=0;
 $('#control').innerHTML=`<svg viewBox="0 0 ${w} 104" role="img" aria-label="${d.map(r=>r[0]+': '+fmt(r[1])).join('. ')}">`+d.map(([l,v,c],i)=>{const b=v/t*w,o=`<rect x="${x+(i?1:0)}" y="30" width="${b-2}" height="34" fill="${c}" ${c==='#F2B500'?'stroke="#22303A" stroke-width=".8"':''}/><text x="${x}" y="${i===0?20:84}" class="b">${l} ${fmt(v)}</text><text x="${x}" y="${i===0?84:102}" class="q">${(v/t*100).toFixed(0)}%</text>`;x+=b;return o}).join('')+'</svg>'}
{const w=520,h=380,m={l:44,b:44,t:8,r:8},X=v=>m.l+(v-.4)/(2.7-.4)*(w-m.l-m.r),Y=v=>h-m.b-v/4.4*(h-m.b-m.t),box=$('#field');
 const draw=k=>`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Scatter plot of field width against street view width at 110 sites">`+[0,1,2,3,4].map(v=>`<line x1="${m.l}" x2="${w-m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#E4E8EA"/><text x="${m.l-8}" y="${Y(v)+5}" text-anchor="end" class="q">${v}</text>`).join('')+[.5,1,1.5,2,2.5].map(v=>`<text x="${X(v)}" y="${h-m.b+20}" text-anchor="middle" class="q">${v}</text>`).join('')+
  `<line x1="${X(.4)}" y1="${Y(.4)}" x2="${X(2.7)}" y2="${Y(2.7)}" stroke="#22303A" stroke-width="1.5"/><text x="${X(2.68)}" y="${Y(2.7)-8}" text-anchor="end">Exact match</text>`+rep.field.map((v,i)=>`<circle cx="${X(v)}" cy="${Y(rep[k][i])}" r="5" fill="${rep[k][i]>=.9?EASY[1]:HARD}" fill-opacity=".85" stroke="#fff"><title>Field ${v.toFixed(2)} m, street view ${rep[k][i].toFixed(2)} m</title></circle>`).join('')+
  `<text x="${(w+m.l)/2}" y="${h-4}" text-anchor="middle">Field width (m)</text><text transform="translate(13 ${(h-m.b)/2}) rotate(-90)" text-anchor="middle">Street view width (m)</text></svg>`;
 box.innerHTML=draw('p20');document.querySelectorAll('.toggle button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.toggle button').forEach(o=>o.setAttribute('aria-pressed',String(o===b)));
  box.querySelectorAll('circle').forEach((c,i)=>{c.setAttribute('cy',Y(rep[b.dataset.k][i]));c.firstChild.textContent=`Field ${rep.field[i].toFixed(2)} m, street view ${rep[b.dataset.k][i].toFixed(2)} m`})})}
{const d=[...rep.sens].reverse(),w=560,rh=36,l=218,X=v=>l+(v-.9)/.1*(w-l-62);
 $('#sens').innerHTML=`<svg viewBox="0 0 ${w} ${d.length*rh+34}" role="img" aria-label="${d.map(r=>r[0]+': '+r[1]).join('. ')}">`+[.9,.95,1].map(v=>`<line x1="${X(v)}" x2="${X(v)}" y1="0" y2="${d.length*rh}" stroke="#E4E8EA"/><text x="${X(v)}" y="${d.length*rh+20}" text-anchor="middle" class="q">${v.toFixed(2)}</text>`).join('')+d.map(([n,v],i)=>{const y=i*rh+rh/2;return `<text x="${l-12}" y="${y+5}" text-anchor="end">${n}</text><line x1="${X(.9)}" x2="${X(v)}" y1="${y}" y2="${y}" stroke="#C9D1D6" stroke-width="3"/><circle cx="${X(v)}" cy="${y}" r="7" fill="#22303A"/><text x="${X(v)+13}" y="${y+5}" class="b">${v.toFixed(3)}</text>`}).join('')+'</svg>'}
