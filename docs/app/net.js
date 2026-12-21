// Street network: how each street can be traveled, what lies within reach, and routes.
const KX=Math.cos(34.05*Math.PI/180)*111320,KY=110950,C=.004; // meters per degree, grid cell in degrees
export function poly(s){const o=[];let i=0,y=0,x=0;while(i<s.length){for(const k of [0,1]){let b,h=0,r=0;do{b=s.charCodeAt(i++)-63;r|=(b&31)<<h;h+=5}while(b>=32);const d=r&1?~(r>>1):r>>1;if(k)x+=d;else y+=d}o.push([x/1e5,y/1e5])}return o}
export const meters=(a,b)=>Math.hypot((a[0]-b[0])*KX,(a[1]-b[1])*KY);
export function part(c,a,b){ // stretch of a line between two fractions of its length, reversed when b < a
  if(b<a)return part([...c].reverse(),1-a,1-b);
  const l=[0];for(let i=1;i<c.length;i++)l.push(l[i-1]+meters(c[i-1],c[i]));const T=l.at(-1)||1,p=a*T,q=b*T,o=[];
  const at=m=>{let i=1;while(i<l.length-1&&l[i]<m)i++;const t=(m-l[i-1])/(l[i]-l[i-1]||1);return [c[i-1][0]+t*(c[i][0]-c[i-1][0]),c[i-1][1]+t*(c[i][1]-c[i-1][1])]};
  o.push(at(p));for(let i=0;i<c.length;i++)if(l[i]>p&&l[i]<q)o.push(c[i]);o.push(at(q));return o}
// 0 easy, 1 passable, 2 hard, 3 not suitable. s: slope in 0.01 degree, rounded up. w: width in cm, rounded down.
export const STEEP=477;
export function limitsOf(L){const s=Math.round(L.slope*100);return {s,w:Math.round(L.width*100),hi:Math.max(STEEP,s+1)}}
export const easeOf=(s,w,l)=>s>=l.hi?3:s>l.s||w<l.w?2:s<100&&w>=150?0:1;
// cost of a meter by state: easy, passable, hard, not suitable, no sidewalk
export const MODES={walk:[1,1.1,1/0,1/0,1/0],best:[1,1.1,2,1/0,3],any:[1,1,1,1,1],flat:[1,1,1,1/0,1]};

export function createNet(st,sw){
  const m=st.u.length,xy=st.g.map(poly),adj=Array.from({length:st.n},()=>[]),node=new Array(st.n),block=new Uint8Array(m);
  for(const k of st.mw)block[k]=1;
  for(let k=0;k<m;k++){adj[st.u[k]].push(k);adj[st.v[k]].push(k);node[st.u[k]]=xy[k][0];node[st.v[k]]=xy[k].at(-1)}
  const nr=st.rid.reduce((a,b)=>Math.max(a,b),0)+1,tot=new Float64Array(nr),sides=new Array(nr);
  st.rid.forEach((r,k)=>tot[r]+=st.len[k]);sw.r.forEach((r,i)=>{if(r>=0)(sides[r]??=[]).push(i)});
  const net={xy,node,state:new Uint8Array(m),ref:new Int32Array(m),ada:st.ada,buf:st.buf};

  // state of each street by the better of its sidewalks, if they run along at least half of it
  net.setLimits=(L,tab)=>{const l=limitsOf(L),S=new Uint8Array(nr).fill(4),R=new Int32Array(nr).fill(-1);
    for(let r=0;r<nr;r++){if(!sides[r])continue;let best=9,steep=0,si=-1;
      for(const i of sides[r]){const e=easeOf(sw.s[i],sw.w[i],l),f=sw.l[i]/tot[r];if(e===3){steep+=f;if(si<0)si=i}if(f>=.5&&(e<best||e===best&&sw.s[i]<sw.s[R[r]])){best=e;R[r]=i}}
      if(best<9)S[r]=best;else if(steep>=.25){S[r]=3;R[r]=si}}
    for(let k=0;k<m;k++){net.state[k]=S[st.rid[k]];net.ref[k]=R[st.rid[k]]}
    if(!tab){net.ada=st.ada;net.buf=st.buf;return}
    const a=new Float64Array(nr),b=new Float64Array(nr),I=tab.sl.indexOf(L.slope),J=tab.wd.indexOf(L.width)+1;
    tab.pc.forEach((p,r)=>{for(let i=0;i<p.length;i+=2){const c=p[i];if(Math.floor(c/18)<=I&&((c%18)>>1)>=J){a[r]+=p[i+1];if(c&1)b[r]+=p[i+1]}}});
    net.ada=st.rid.map((r,k)=>a[r]*st.len[k]/(tot[r]||1));net.buf=st.rid.map((r,k)=>b[r]*st.len[k]/(tot[r]||1))};

  // nearest street, through a grid
  const grid=new Map();xy.forEach((c,k)=>{let a=1e9,b=1e9,p=-1e9,q=-1e9;for(const [x,y] of c){a=Math.min(a,x);p=Math.max(p,x);b=Math.min(b,y);q=Math.max(q,y)}
    for(let i=Math.floor(a/C);i<=Math.floor(p/C);i++)for(let j=Math.floor(b/C);j<=Math.floor(q/C);j++){const g=i+','+j;grid.has(g)?grid.get(g).push(k):grid.set(g,[k])}});
  net.nearest=(p,usable)=>{const I=Math.floor(p[0]/C),J=Math.floor(p[1]/C);let best=1e18,r=null;const seen=new Set();
    for(let z=0;z<=8&&Math.sqrt(best)>(z-1)*C*KX*.95;z++)for(let i=I-z;i<=I+z;i++)for(let j=J-z;j<=J+z;j++){if(Math.max(Math.abs(i-I),Math.abs(j-J))!==z)continue;
      for(const k of grid.get(i+','+j)||[]){if(seen.has(k)||usable&&block[k])continue;seen.add(k);const c=xy[k];let run=0;
        for(let n=1;n<c.length;n++){const ax=(c[n-1][0]-p[0])*KX,ay=(c[n-1][1]-p[1])*KY,dx=(c[n][0]-c[n-1][0])*KX,dy=(c[n][1]-c[n-1][1])*KY,L=dx*dx+dy*dy,t=L?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/L)):0,x=ax+t*dx,y=ay+t*dy,d=x*x+y*y,l=Math.sqrt(L);
          if(d<best){best=d;r={k,m:run+t*l}}run+=l}if(r?.k===k)r.tot=run}}
    if(r){r.d=Math.sqrt(best);r.f=r.tot?r.m/r.tot:0;r.p=part(xy[r.k],r.f,r.f)[0]}return r};

  // everything within reach. Without a mode this is the rule of the study: every street, shortest way.
  net.travel=(p,budget,mode)=>{const F=mode?MODES[mode]:null,o=net.nearest(p,!!mode&&mode!=='flat');if(!o)return null;
    const fac=k=>!F?1:block[k]&&mode!=='flat'?1/0:F[net.state[k]],T=new Map(),q=[];
    const push=(c,d,n,k,from)=>{q.push([c,d,n,k,from]);let i=q.length-1;while(i){const j=(i-1)>>1;if(q[j][0]<=q[i][0])break;[q[i],q[j]]=[q[j],q[i]];i=j}};
    const pop=()=>{const t=q[0],e=q.pop();if(q.length){q[0]=e;let i=0;for(;;){let j=2*i+1;if(j>=q.length)break;if(j+1<q.length&&q[j+1][0]<q[j][0])j++;if(q[i][0]<=q[j][0])break;[q[i],q[j]]=[q[j],q[i]];i=j}}return t};
    const L0=st.len[o.k]||1,w0=Math.min(4,fac(o.k));push(o.f*L0*w0,o.f*L0,st.u[o.k],o.k,-1);push((1-o.f)*L0*w0,(1-o.f)*L0,st.v[o.k],o.k,-1);
    while(q.length){const [c,d,n,k,from]=pop();if(d>budget||T.has(n))continue;T.set(n,{c,d,k,from});for(const e of adj[n]){const w=fac(e);if(w===1/0)continue;const y=st.u[e]===n?st.v[e]:st.u[e],D=d+st.len[e];if(!T.has(y)&&D<=budget)push(c+st.len[e]*w,D,y,e,n)}}
    const E=new Set([o.k]);for(const n of T.keys())for(const k of adj[n])if(fac(k)<1/0)E.add(k);
    let R=0,A=0,B=0;const lines=[[],[],[],[]],km=[0,0,0,0],full=[];
    for(const k of E){const L=st.len[k]||1,cu=Math.max(0,budget-(T.get(st.u[k])?.d??1e9)),cv=Math.max(0,budget-(T.get(st.v[k])?.d??1e9));let c=cu+cv;
      if(k===o.k)c=Math.max(c,Math.min(L,budget));const f=Math.min(1,c/L),b=net.state[k]<2?0:net.state[k]-1;km[b]+=L*f;R+=L*f;A+=net.ada[k]*f;B+=net.buf[k]*f;if(f>=.5)full.push(k);
      if(f>=1)lines[b].push(xy[k]);else{if(cu>0)lines[b].push(part(xy[k],0,Math.min(1,cu/L)));if(cv>0)lines[b].push(part(xy[k],1,1-Math.min(1,cv/L)))}}
    let I=0,g=0,t=0;for(const n of T.keys()){I+=st.ic[n];g+=st.sg[n];t+=st.sc[n]}const den=4*(I-g);
    return {o,T,fac,lines,km,full,off:o.d,R,A,B,I,g,t,s:[Math.min(1,A/(2*R)),Math.min(1,B/(2*R)),den>0?Math.min(1,t/den):null,I?g/I:0],street:st.names[st.name[o.k]]}};

  // route from the start of a travel result to a point: list of stretches in travel order
  net.route=(t,p)=>{const d=net.nearest(p,true);if(!d||!t)return null;const L=st.len[d.k]||1,w=t.fac(d.k),x=Math.min(4,w),o=t.o;let best=null;
    const seg=(k,a,b)=>({k,a,b,m:Math.abs(b-a)*(st.len[k]||1),state:net.state[k],ref:net.ref[k],name:st.names[st.name[k]]});
    if(d.k===o.k)best={c:Math.abs(d.f-o.f)*L*x,s:[seg(d.k,o.f,d.f)]};
    for(const [n,a] of [[st.u[d.k],0],[st.v[d.k],1]]){const q=t.T.get(n);if(!q)continue;const c=q.c+Math.abs(d.f-a)*L*x;if(best&&best.c<=c)continue;
      const s=[seg(d.k,a,d.f)];let v=n,e=q;while(e.from>=0){s.unshift(seg(e.k,st.u[e.k]===e.from?0:1,st.u[e.k]===e.from?1:0));v=e.from;e=t.T.get(v)}
      s.unshift(seg(o.k,o.f,st.u[o.k]===v?0:1));best={c,s,nodes:n}}
    if(!best)return null;const s=best.s.filter(q=>q.m>.5);s.forEach(q=>q.c=part(xy[q.k],q.a,q.b));
    const km=[0,0,0,0];let D=0,slope=0,sg=0,sc=0,ic=0;for(const [i,q] of s.entries()){q.from=D;D+=q.m;km[q.state<2?0:q.state-1]+=q.m;if(q.ref>=0&&q.state<4)slope=Math.max(slope,sw.s[q.ref]/100);
      if(i<s.length-1){const n=q.b===1?st.v[q.k]:q.b===0?st.u[q.k]:-1;if(n>=0){if(st.sg[n]){sg++;q.cross='signal'}else if(st.sc[n]){sc++;q.cross='stop'}else if(st.ic[n]){ic++;q.cross='none'}}}}
    return {segs:s,m:D,km,slope,signals:sg,stops:sc,open:ic,off:d.d,end:d.p,start:o.p}};
  return net}
