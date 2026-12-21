// Weight mixer: one puck sets three weights that always total 100.
const NS='http://www.w3.org/2000/svg';
const el=(t,a={},p)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);p?.appendChild(e);return e};
export const DEFAULT=[50,20,30];
export const PARTS=[
  {key:'sidewalk',label:'Sidewalks',color:'var(--c-sidewalk)'},
  {key:'buffer',label:'Buffers',color:'var(--c-buffer)'},
  {key:'stop',label:'Stop signs',color:'var(--c-stop)'}];
// Green means easier to get through, orange means a limit is not met. Classes follow the original maps of the study.
export const RAMP=['#E5F5E0','#BAE4B3','#74C476','#31A354','#006D2C'];
export const BREAKS=[10,20,30,40];
export const EASY=['#A3E19D','#52B46B','#266A3E'],HARD='#F59A00',NO='#B5179E';
export const classOf=v=>{let i=0;while(i<BREAKS.length&&v>=BREAKS[i])i++;return i};
export const score=(s,w)=>s[0]*w[0]+s[1]*w[1]+s[2]*w[2]; // component scores 0-1, weights in percent, result 0-100

export function toHundred(w){ // integers that total 100 (largest remainder)
  const t=w[0]+w[1]+w[2]||1,x=w.map(v=>Math.max(0,v)*100/t),f=x.map(Math.floor);let r=100-f[0]-f[1]-f[2];
  [0,1,2].sort((a,b)=>(x[b]-f[b])-(x[a]-f[a])).forEach(i=>{if(r-->0)f[i]++});return f}

export function ranks(v){const o=v.map((x,i)=>i).sort((a,b)=>v[a]-v[b]),r=new Array(v.length);
  for(let i=0;i<o.length;){let j=i;while(j+1<o.length&&v[o[j+1]]===v[o[i]])j++;for(let k=i;k<=j;k++)r[o[k]]=(i+j)/2;i=j+1}return r}
export function pearson(a,b){const n=a.length,m=x=>x.reduce((s,v)=>s+v,0)/n,p=m(a),q=m(b);let c=0,d=0,e=0;
  for(let i=0;i<n;i++){c+=(a[i]-p)*(b[i]-q);d+=(a[i]-p)**2;e+=(b[i]-q)**2}return c/Math.sqrt(d*e)}

export function createMixer(root,{weights=DEFAULT,scores=null,onChange=()=>{}}={}){
  let w=[...weights];
  const W=320,H=268,A=[160,30],B=[40,236],C=[280,236]; // sidewalk, buffer, stop
  root.classList.add('mixer');
  const svg=el('svg',{viewBox:`0 0 ${W} ${H}`,'aria-hidden':'true'},root);
  const grow=(p,k)=>[160+(p[0]-160)*k,167+(p[1]-167)*k];
  el('path',{class:'plate',d:'M'+[A,B,C].map(p=>grow(p,1.13).join(' ')).join('L')+'Z'},svg);
  const domes=el('g',{class:'domes'},svg);
  const at=x=>[(x[0]*A[0]+x[1]*B[0]+x[2]*C[0])/100,(x[0]*A[1]+x[1]*B[1]+x[2]*C[1])/100];
  function rescore(sc){const base=sc&&ranks(sc.map(s=>score(s,DEFAULT)));domes.textContent='';
  for(let a=0;a<=100;a+=10)for(let b=0;a+b<=100;b+=10){const x=[a,b,100-a-b],[cx,cy]=at(x);
    let r=3.4;if(sc){const rho=pearson(ranks(sc.map(s=>score(s,x))),base);r=1.4+4.6*Math.max(0,(rho-.6)/.4)}
    el('circle',{cx,cy,r:r.toFixed(2)},domes)}}
  rescore(scores);
  const [hx,hy]=at(DEFAULT);el('circle',{class:'home',cx:hx,cy:hy,r:9},svg);
  const txt=(s,x,y,an)=>{const t=el('text',{class:'corner',x,y,'text-anchor':an},svg);t.textContent=s};
  txt('Sidewalks',160,10,'middle');txt('Buffers',12,266,'start');txt('Stop signs',308,266,'end');
  const halo=el('circle',{class:'halo',r:19},svg),puck=el('circle',{class:'puck',r:12},svg);

  const fs=document.createElement('fieldset');fs.className='weights';fs.innerHTML='<legend class="vh">Weights, total 100 percent</legend>'+PARTS.map((p,i)=>
    `<label style="--k:${p.color}"><span>${p.label}</span><input type="range" min="0" max="100" step="1" data-i="${i}" aria-label="${p.label} weight"><span class="num"><input type="number" min="0" max="100" data-i="${i}" aria-label="${p.label} weight in percent">%</span></label>`).join('');
  root.appendChild(fs);
  const rg=[...fs.querySelectorAll('[type=range]')],nb=[...fs.querySelectorAll('[type=number]')];

  function paint(){const [x,y]=at(w);for(const c of [halo,puck]){c.setAttribute('cx',x);c.setAttribute('cy',y)}
    w.forEach((v,i)=>{rg[i].value=v;if(document.activeElement!==nb[i])nb[i].value=v})}
  function set(n,quiet){n=toHundred(n);if(n.every((v,i)=>v===w[i])){paint();return}w=n;paint();if(!quiet)onChange([...w])}
  function one(i,v){v=Math.min(100,Math.max(0,+v||0));const o=[0,1,2].filter(k=>k!==i),s=w[o[0]]+w[o[1]],n=[0,0,0];n[i]=v;
    const rest=100-v;n[o[0]]=s?rest*w[o[0]]/s:rest/2;n[o[1]]=rest-n[o[0]];
    const f=n.map(Math.round);f[o[1]]=100-f[i]-f[o[0]];set(f)}
  rg.forEach((r,i)=>r.addEventListener('input',()=>one(i,r.value)));
  nb.forEach((r,i)=>{r.addEventListener('change',()=>{one(i,r.value);r.value=w[i]})});
  const fromPointer=e=>{const m=svg.getScreenCTM().inverse(),p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m);
    const d=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1]);
    let a=((B[1]-C[1])*(p.x-C[0])+(C[0]-B[0])*(p.y-C[1]))/d,b=((C[1]-A[1])*(p.x-C[0])+(A[0]-C[0])*(p.y-C[1]))/d,c=1-a-b;
    [a,b,c]=[a,b,c].map(v=>Math.max(0,v));set([a,b,c])};
  svg.addEventListener('pointerdown',e=>{svg.setPointerCapture(e.pointerId);svg.classList.add('drag');fromPointer(e)});
  svg.addEventListener('pointermove',e=>{if(svg.classList.contains('drag'))fromPointer(e)});
  for(const t of ['pointerup','pointercancel'])svg.addEventListener(t,()=>svg.classList.remove('drag'));
  paint();
  return {get:()=>[...w],set,rescore}
}
