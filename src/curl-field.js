// Analytic 3-D simplex derivatives, in the coordinate convention used by
// NiagaraSimplexNoise and NiagaraDataInterfaceCurlNoise. Each vector potential
// uses a different gradient. Accumulate the antisymmetric part directly.
function cellKey(x,y,z){
 const m=Math.imul,a=[x,y,z].map(i=>(m(i,1664525)+1013904223)|0)
 for(let j=0;j<6;j++){
  const k=j%3
  a[k]=(a[k]+m(a[(k+1)%3],a[(k+2)%3]))|0
 }
 return a.map(n=>n>>>16)
}
const sum=a=>a[0]+a[1]+a[2]
export function curlNoise(x,y,z,seed=0){
 const offset=cellKey(seed,seed,seed)
 const p=[x,y,z].map((n,i)=>Math.fround(Math.fround(n)+Math.fround(offset[i]*Math.fround(.01))))
 const skew=sum(p)/3,cell=p.map(a=>Math.floor(a+skew)),base=cell.map(c=>c-sum(cell)/6)
 const f=p.map((v,k)=>v-base[k]),cmp=f.map((v,k)=>+(v>=f[(k+1)%3]))
 const rank=cmp.map((a,k)=>a+1-cmp[(k+2)%3])
 const v=[0,0,0]
 for(let i=0;i<4;i++){
  const q=base.map((n,k)=>n+Number(rank[k]>=3-i)-i/6)
  const [a,b,c]=p.map((n,k)=>n-q[k]),w=1-2*(a*a+b*b+c*c)
  if(w<=0)continue
  const key=cellKey(...q.map(t=>Math.round(6*t))),amp=(1024/375)*w*w
  for(let j=0;j<3;j++){
   const h=key[j],gx=h&32768?1:-1,gy=h&16384?1:-1,gz=h&8192?1:-1
   const slope=12*(gx*a+gy*b+gz*c)
   const u=(j+1)%3,t=(j+2)%3,g=[gx,gy,gz],r=[a,b,c]
   v[u]-=amp*(w*g[t]-slope*r[t])
   v[t]+=amp*(w*g[u]-slope*r[u])
  }
 }
 return v
}

export const curlWGSL=`
fn sfCellKey(cell:vec3i)->vec3u{
 var key=bitcast<vec3u>(cell)*1664525u+vec3u(1013904223u);
 for(var i=0;i<2;i++){
  key.x+=key.y*key.z; key.y+=key.z*key.x; key.z+=key.x*key.y;
 }
 return key>>vec3u(16);
}
fn sfCurlGradient(bits:u32,r:vec3f,w:f32)->vec3f{
 let g=select(vec3f(-1),vec3f(1),(vec3u(bits)&vec3u(32768,16384,8192))!=vec3u(0));
 return g*w-r*(12.*dot(g,r));
}
fn sfCurlCorner(corner:vec3f,p:vec3f)->vec3f{
 let d=p-corner;
 let w=max(0.,1.-2.*dot(d,d));
 let key=sfCellKey(vec3i(round(corner*6.)));
 let a=sfCurlGradient(key.x,d,w);
 let b=sfCurlGradient(key.y,d,w);
 let c=sfCurlGradient(key.z,d,w);
 return vec3f(b.z-c.y,c.x-a.z,a.y-b.x)*(w*w*(1024./375.));
}
fn sfCurl(pos:vec3f,seed:f32)->vec3f{
 let p=pos+vec3f(sfCellKey(vec3i(i32(seed))))*.01;
 let tile=floor(p+vec3f(dot(p,vec3f(1./3.))));
 let b=tile-vec3f(dot(tile,vec3f(1./6.)));
 let t=p-b;
 let order=step(t.yzx,t);
 let rank=order+vec3f(1.)-order.zxy;
 let c1=b+step(vec3f(2.),rank)-vec3f(1./6.);
 let c2=b+step(vec3f(1.),rank)-vec3f(1./3.);
 return sfCurlCorner(b,p)+sfCurlCorner(c1,p)+sfCurlCorner(c2,p)+sfCurlCorner(b+vec3f(.5),p);
}
`
