// House scores under a person's own slope and width limits, computed off the page in a worker.
// Each worker takes a share of the houses. It finds the street next to each house once, then for any
// limits adds up the sidewalk within the 20-minute area (833 m, every street, shortest way, as in the study).
// A house's new score is its study score times (new length / length under the study limits), so the
// study limits give back the study scores exactly.
import {createNet} from './net.js?v=2643b28c';
const BUDGET=20/60*2.5*1000,LIM={slope:2.86,width:.9};
let st,sw,tab,net,from,to,hx,hy,ha,hb,gk,gf,gof,gid,base,off,adjE,len,su,sv,nn;

function readHouses(b){const n=new DataView(b).getUint32(0,true);let o=4;const a=(T,k)=>{const r=new T(b.slice(o,o+k*T.BYTES_PER_ELEMENT));o+=k*T.BYTES_PER_ELEMENT;return r};
  return {n,x:a(Int32Array,n),y:a(Int32Array,n),a:a(Uint16Array,n),b:a(Uint16Array,n)}}

// sums over the area of every group: street length R, sidewalk within limits A, buffered B
function sums(){const G=gk.length,R=new Float64Array(G),A=new Float64Array(G),B=new Float64Array(G),ada=net.ada,buf=net.buf;
  const seen=new Int32Array(nn),D=new Float64Array(nn),eseen=new Int32Array(len.length),hd=[],hn=[];
  const push=(d,n)=>{hd.push(d);hn.push(n);let i=hd.length-1;while(i){const j=(i-1)>>1;if(hd[j]<=hd[i])break;[hd[i],hd[j]]=[hd[j],hd[i]];[hn[i],hn[j]]=[hn[j],hn[i]];i=j}};
  const pop=()=>{const d=hd[0],n=hn[0],ld=hd.pop(),ln=hn.pop();if(hd.length){hd[0]=ld;hn[0]=ln;let i=0;for(;;){let j=2*i+1;if(j>=hd.length)break;if(j+1<hd.length&&hd[j+1]<hd[j])j++;if(hd[i]<=hd[j])break;[hd[i],hd[j]]=[hd[j],hd[i]];[hn[i],hn[j]]=[hn[j],hn[i]];i=j}}return [d,n]};
  for(let g=0;g<G;g++){const run=g+1,k=gk[g],f=gf[g],L0=len[k]||1;hd.length=hn.length=0;push(f*L0,su[k]);push((1-f)*L0,sv[k]);const vis=[];
    while(hd.length){const [d,n]=pop();if(d>BUDGET||seen[n]===run)continue;seen[n]=run;D[n]=d;vis.push(n);
      for(let p=off[n];p<off[n+1];p++){const e=adjE[p],y=su[e]===n?sv[e]:su[e],Y=d+len[e];if(seen[y]!==run&&Y<=BUDGET)push(Y,y)}}
    let r=0,a=0,b=0;const edge=e=>{if(eseen[e]===run)return;eseen[e]=run;const L=len[e]||1,cu=seen[su[e]]===run?Math.max(0,BUDGET-D[su[e]]):0,cv=seen[sv[e]]===run?Math.max(0,BUDGET-D[sv[e]]):0;
      let c=cu+cv;if(e===k)c=Math.max(c,Math.min(L,BUDGET));const q=Math.min(1,c/L);r+=L*q;a+=ada[e]*q;b+=buf[e]*q};
    edge(k);for(const n of vis)for(let p=off[n];p<off[n+1];p++)edge(adjE[p]);R[g]=r;A[g]=a;B[g]=b}
  return {R,A,B}}

self.onmessage=async({data:m})=>{
  if(m.type==='init'){const get=f=>fetch(m.base+f).then(r=>{if(!r.ok)throw new Error(f);return f.endsWith('.bin')?r.arrayBuffer():r.json()});
    let hs;[st,sw,tab,hs]=await Promise.all([get('streets.json'),get('sidewalks.json'),get('limits.json'),get('houses.bin')]);
    net=createNet(st,sw);({from,to}=m);const H=readHouses(hs);ha=H.a;hb=H.b;
    len=st.len;su=st.u;sv=st.v;nn=st.n;off=new Int32Array(nn+1);for(let k=0;k<su.length;k++){off[su[k]+1]++;off[sv[k]+1]++}for(let i=0;i<nn;i++)off[i+1]+=off[i];
    adjE=new Int32Array(off[nn]);const fill=off.slice(0,nn);for(let k=0;k<su.length;k++){adjE[fill[su[k]]++]=k;adjE[fill[sv[k]]++]=k}
    // houses next to the same street at about the same spot share one area: 5 spots along each street
    const key=new Map(),hg=new Int32Array(to-from).fill(-1),K=[],F=[];
    for(let i=from;i<to;i++){const o=net.nearest([H.x[i]/1e6,H.y[i]/1e6]);if(!o)continue;const s=Math.round(o.f*4),c=o.k*5+s;let g=key.get(c);if(g==null){g=K.length;key.set(c,g);K.push(o.k);F.push(s/4)}hg[i-from]=g}
    gk=Int32Array.from(K);gf=Float64Array.from(F);gid=hg;net.setLimits(LIM,tab);base=sums();
    postMessage({type:'ready',groups:K.length});return}
  if(m.type==='score'){net.setLimits(m.limits,tab);const s=sums(),n=to-from,a=new Float32Array(n),b=new Float32Array(n);
    for(let i=0;i<n;i++){const g=gid[i],A0=ha[from+i]/1e4,B0=hb[from+i]/1e4;if(g<0){a[i]=A0;b[i]=B0;continue}
      a[i]=Math.min(1,base.A[g]>0?A0*s.A[g]/base.A[g]:s.A[g]/(2*s.R[g]||1));b[i]=Math.min(1,base.B[g]>0?B0*s.B[g]/base.B[g]:s.B[g]/(2*s.R[g]||1))}
    postMessage({type:'score',id:m.id,from,a,b},[a.buffer,b.buffer])}};
