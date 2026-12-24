import {slopeAt,weightedAt} from './rich-curve.js'
import {createNoise3D} from 'simplex-noise'

export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t
export const num=(x,lo,hi,f=0)=>Number.isFinite(+x)?clamp(+x,lo,hi):f
export const clone=x=>structuredClone(x)
export function hash(x){
  x=Math.imul(x^(x>>>16),0x7feb352d); x=Math.imul(x^(x>>>15),0x846ca68b)
  return ((x^(x>>>16))>>>0)/4294967296
}
let seed=0
const simplex=createNoise3D(()=>hash(++seed))
export function curve(points,type='smooth'){return {points,type,wrap:'clamp',cycles:1,source:'age'}}
export function curveAt(c,x){
  x*=c.cycles||1
  if(c.wrap==='mirror')x=1-Math.abs(((x%2)+2)%2-1)
  else if(c.wrap==='repeat')x=x-Math.floor(x)
  if(c.reverse)x=1-x
  const p=c.points,n=p.length-1
  if(n<0)return 0
  if(x<=p[0][0])return p[0][1]
  if(x>=p[n][0])return p[n][1]
  let i=0
  while(i<n-1 && x>=p[i+1][0])i++
  const a=p[i],b=p[i+1],d=b[0]-a[0],u=(x-a[0])/d
  const mode=a[4]||c.type
  if(mode==='step')return a[1]
  if(mode==='linear')return lerp(a[1],b[1],u)
  const m=slopeAt(p,i,1),v=slopeAt(p,i+1,-1)
  if(a[6]!=null||b[5]!=null)return weightedAt(a,b,u,m,v)
  const s=m*d,t=v*d
  return lerp(a[1],b[1],u*u*(3-2*u))+u*(1-u)*((1-u)*s-u*t)
}
export const hexRGB=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)
export const rgbHex=arr=>'#'+arr.map(v=>Math.round(clamp(v)*255).toString(16).padStart(2,'0')).join('')
export function gradient(stops,t){
  let j=1;while(j<stops.length-1&&t>stops[j][0])j++
  const a=stops[j-1],b=stops[j],v=clamp((t-a[0])/Math.max(.00001,b[0]-a[0])),end=hexRGB(b[1])
  return hexRGB(a[1]).map((x,i)=>lerp(x,end[i],v))
}
const component=(a,i)=>Array.isArray(a)?a[i%a.length]:a
function mapOp(fn,...a){
  const v=a.find(Array.isArray)
  return v?v.map((_,i)=>fn(...a.map(x=>component(x,i)))):fn(...a)
}
function perlin(x,y,z){
  const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z)
  const fade=u=>u*u*u*(u*(u*6-15)+10)
  let v=0
  for(let i=0;i<8;i++){
    const a=i&1,b=i>>1&1,c=i>>2,h=hash((X+a)*1511+(Y+b)*379+(Z+c)*67)*16|0
    const dx=x-X-a,dy=y-Y-b,dz=z-Z-c
    const u=h<8?dx:dy,w=h<4?dy:h===12||h===14?dx:dz
    v+=((h&1?-u:u)+(h&2?-w:w))*(1-fade(Math.abs(dx)))*(1-fade(Math.abs(dy)))*(1-fade(Math.abs(dz)))
  }
  return v
}
const sc={
  add:(a,b)=>a+b,sub:(a,b)=>a-b,mul:(a,b)=>a*b,div:(a,b)=>b?a/b:0,mod:(a,b)=>b?a%b:0,
  min:(a,b)=>Math.min(a,b),max:(a,b)=>Math.max(a,b),pow:Math.pow,sin:Math.sin,cos:Math.cos,tan:Math.tan,
  abs:Math.abs,exp:Math.exp,log:Math.log,sqrt:Math.sqrt,sign:Math.sign,floor:Math.floor,ceil:Math.ceil,round:Math.round,
  fract:a=>a-Math.floor(a),sat:a=>clamp(a),mix:lerp,lerp,clamp:(x,a,b)=>clamp(x,a,b),
  smoothstep:(a,b,x)=>{let u=clamp((x-a)/(b-a||1));return u*u*(3-2*u)},
  remap:(x,a,b,c,d)=>lerp(c,d,(x-a)/(b-a||1)),step:(x,t)=>+(x>=t),
  gt:(a,b)=>+(a>b),lt:(a,b)=>+(a<b),eq:(a,b)=>+(a===b),and:(a,b)=>+(a&&b?1:0),or:(a,b)=>+(a||b?1:0),not:x=>+!x,
  select:(k,a,b)=>k?a:b,random:x=>hash(Math.floor(x*1048576)),range:(a,b,s)=>lerp(a,b,hash(Math.floor(s*1048576))),
  simplex,noise:simplex,perlin,fbm:(x,y,z)=>simplex(x,y,z)*.57+simplex(2*x,2*y,2*z)*.28+simplex(4*x,4*y,4*z)*.15
}
const dot=(a,b)=>mapOp((x,y)=>x*y,a,b).reduce((s,v)=>s+v,0)
const vf={
  vec2:(a,b)=>[a,b],vec3:(a,b,c)=>[a,b,c],vec4:(a,b,c,d)=>[a,b,c,d],
  x:a=>component(a,0),y:a=>component(a,1),z:a=>component(a,2),w:a=>component(a,3),
  length:a=>Array.isArray(a)?Math.hypot(...a):Math.abs(a),
  normalize:a=>mapOp(v=>v/(vf.length(a)||1),a),dot:(a,b)=>Array.isArray(a)||Array.isArray(b)?dot(a,b):a*b,
  cross:(a,b)=>[0,1,2].map(i=>component(a,i+1)*component(b,i+2)-component(a,i+2)*component(b,i+1)),
  reflect:(a,n)=>mapOp((x,y)=>x-2*vf.dot(a,n)*y,a,n),
  hsv:(h,s,v)=>[0,4,2].map(n=>{const k=(n+h*6)%6;return v-v*s*clamp(Math.min(k,4-k))}),
  rgb:(r,g,b)=>[r,g,b],curl:(x,y,z)=>{const d=.01,f=simplex,dx=f(x+d,y,z)-f(x-d,y,z),dy=f(x,y+d,z)-f(x,y-d,z),dz=f(x,y,z+d)-f(x,y,z-d);return [(dy-dz)*50,(dz-dx)*50,(dx-dy)*50]}
}
export const ops=Object.fromEntries(Object.entries({...sc,...vf}).map(([k,f])=>[k,f.length]))
const fn=(k,a)=>Object.hasOwn(vf,k)?vf[k](...a):mapOp(sc[k],...a)
export const sources=['age','time','life','seed','input','pi','dt','system','variable','constant']
export const initialGraph=()=>({nodes:[
  {id:1,op:'age',x:22,y:48,args:[]},{id:2,op:'mul',x:202,y:44,args:[{link:1},6.283]},
  {id:3,op:'sin',x:387,y:46,args:[{link:2}]},{id:4,op:'add',x:565,y:42,args:[{link:3},1.1]}
],out:4})
function scalar(v){if(Array.isArray(v))v=v[0];return Number.isFinite(v)?clamp(v,-1e6,1e6):0}
export function graphFn(g){
  if(!Array.isArray(g?.nodes)||!g.nodes.length||g.nodes.length>64)throw Error('节点数量须为 1 到 64')
  const index=new Map(g.nodes.map(n=>[n.id,n])),seen=new Set(),stack=new Set(),order=[]
  if(index.size!==g.nodes.length)throw Error('节点 ID 重复')
  function visit(id){
    if(seen.has(id))return
    if(stack.has(id))throw Error('连线形成了循环')
    const n=index.get(id);if(!n||!Number.isSafeInteger(id))throw Error('找不到节点 '+id)
    if(!Object.hasOwn(ops,n.op)&&!sources.includes(n.op))throw Error('不支持的节点 '+n.op)
    if(!Number.isFinite(n.x)||!Number.isFinite(n.y)||!Array.isArray(n.args)||n.args.length!==(ops[n.op]??0))throw Error('节点参数不正确')
    stack.add(id)
    for(const a of n.args)if(!Number.isFinite(a))visit(a?.link)
    stack.delete(id);seen.add(id);order.push(n)
  }
  visit(g.out);const len=order.length
  for(let n of g.nodes)visit(n.id)
  const vals=new Map()
  return ctx=>{
    for(let i=0;i<len;i++){
      const n=order[i],v=Object.hasOwn(ops,n.op)?fn(n.op,n.args.map(a=>typeof a==='number'?a:vals.get(a.link))):n.op==='constant'?Number(n.value)||0:ctx[n.op]??0
      vals.set(n.id,v)
    }
    return scalar(vals.get(g.out))
  }
}
// Deliberately small expression language. No eval, host access or mutable globals.
export function expression(src){
  if(typeof src!=='string'||src.length>512)throw Error('表达式过长')
  const tokens=src.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[a-zA-Z_]\w*|[^\s]/g)||[]
  if(tokens.length>192)throw Error('表达式过于复杂')
  let i=0
  function parse(priority=0){
    let t=tokens[i++],a
    if(t==='-'){const val=parse(4);a=c=>fn('mul',[val(c),-1])}
    else if(t==='('){a=parse();if(tokens[i++]!==')')throw Error('缺少 )')}
    else if(Number.isFinite(+t))a=()=>+t
    else if(sources.includes(t))a=c=>c[t]??0
    else if(Object.hasOwn(ops,t)&&tokens[i++]==='('){
      const args=[]
      do {args.push(parse())}while(tokens[i]===','&&++i)
      if(tokens[i++]!==')'||args.length!==ops[t])throw Error(t+' 需要 '+ops[t]+' 个参数')
      a=c=>fn(t,args.map(f=>f(c)))
    }else throw Error('无法识别 '+(t||'空表达式'))
    while(i<tokens.length){
      const k=tokens[i],p={'+':1,'-':1,'*':2,'/':2,'%':2,'^':3}[k]
      if(!p||p<=priority)break
      i++;const left=a,right=parse(p-(k==='^'?1:0)),op={'+':'add','-':'sub','*':'mul','/':'div','%':'mod','^':'pow'}[k]
      a=c=>fn(op,[left(c),right(c)])
    }
    return a
  }
  const result=parse()
  if(i!==tokens.length)throw Error('请检查 '+tokens[i]+' 附近的语法')
  return ctx=>scalar(result(ctx))
}

