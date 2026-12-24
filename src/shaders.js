export const shared=`
struct Params { v:array<vec4f,16> }
struct Particle { pos:vec4f, col:vec4f, attr:vec4f, fluidOffset:vec4f }
@group(0) @binding(0) var<uniform> U:Params;
fn hash(n:u32)->f32{
 var x=n;
 x=(x^(x>>16u))*0x7feb352du;
 x=(x^(x>>15u))*0x846ca68bu;
 return f32(x^(x>>16u))/4294967296.;
}
`
export const compute=shared+`
@group(0) @binding(1) var<storage,read> table:array<f32>;
@group(0) @binding(2) var<storage,read_write> state:array<Particle>;
@group(0) @binding(3) var<storage,read> flow:array<vec4f>;
@group(0) @binding(4) var<storage,read> points:array<f32>;
@group(0) @binding(5) var<storage,read_write> trail:array<vec4f>;
fn lattice(p:vec3f)->vec3f{
 let c=clamp(p*(20./6.)+vec3f(10.),vec3f(.01),vec3f(18.99));
 let id=vec3u(c);let i=id.x+20u*id.y+400u*id.z;
 let f=fract(c);
 let a=mix(mix(flow[i],flow[i+1u],f.x),mix(flow[i+20u],flow[i+21u],f.x),f.y);
 let b=mix(mix(flow[i+400u],flow[i+401u],f.x),mix(flow[i+420u],flow[i+421u],f.x),f.y);
 return mix(a,b,f.z).xyz;
}
struct Sample { loc:vec3f, radial:f32, impact:f32, color:vec4f, appearance:vec4f, alive:f32 }
fn paramValue(ix:u32,id:u32)->f32{
 let d=table[6144u+ix];
 if(d==0.){return table[ix];}
 let seed=table[12288u+ix%24u];
 if(seed<0.){return table[ix]+d*clamp(f32((id-u32(table[12310u])*15901u)/13u)/table[12311u],0.,1.);}
 return table[ix]+d*hash(id+u32(seed));
}
fn trajectory(age:f32,id:u32,t:f32,h:u32)->Sample{
 let a=hash(id);let b=hash(id+1u);let c=hash(id+2u);let d=hash(id+3u);let f=hash(id+4u);let g=hash(id+5u);
 let life=U.v[0].y*(1.-U.v[13].y*hash(id+10u));let seconds=life*age;
 let shape=u32(U.v[1].x);let arms=U.v[1].y;let twist=U.v[1].z;let spread=U.v[1].w;
 let width=paramValue(h+14u,id);let radius=paramValue(h+15u,id);
 var rad=a;var angle=b*6.2831853;var altitude=0.;
 var loc=vec3f(0.);
 switch shape{
  case 0u:{
    rad=pow(a,.78);
    let fuzz=(c+d+f-1.5);
    angle=floor(b*arms)*6.2831853/arms+twist*rad+width*(fuzz*1.45+.27*sin(rad*24.+b*4.))+pow(g,6.)*(f-.5)*4.;
    altitude=(d+g-1.)*width*(.36+.8*rad)+.075*rad*sin(angle*2.+rad*7.);
    loc=vec3f(cos(angle)*rad*radius,altitude,sin(angle)*rad*radius);
  }
  case 1u:{
    rad=1.-width*d;
    altitude=2.*a-1.;let v=sqrt(max(0.,1.-altitude*altitude));
    loc=vec3f(cos(angle)*v,altitude,sin(angle)*v)*rad*radius;
  }
  case 2u:{
    rad=1.+width*(c-.5);loc=vec3f(cos(angle)*rad*radius,(a-.5)*width,sin(angle)*rad*radius);
  }
  case 3u:{ loc=vec3f(cos(angle)*a*radius,c*width,sin(angle)*a*radius); }
  case 4u:{ loc=vec3f((a*2.-1.)*radius,(b*2.-1.)*width*2.,(c*2.-1.)*radius); }
  case 6u:{
    let q=(a*2.-1.);loc=vec3f(q*radius,sin(q*twist)*.72+(b-.5)*width,cos(q*twist)*.8+(d-.5)*width);
  }
  case 7u:{
    let n=(u32(f*U.v[7].w)%max(1u,u32(U.v[7].w)))*3u;
    loc=radius*vec3f(points[n],points[n+1u],points[n+2u]);
  }
  default:{}
 }
 let origin=vec3f(paramValue(h+18u,id),paramValue(h+19u,id),paramValue(h+20u,id));
 let sp=paramValue(h+2u,id)+(d-.5)*spread;
 var dir=vec3f(cos(angle),0.,sin(angle));
 if(shape==1u){dir=loc/max(.0001,length(loc));}
 var velocity=dir*sp+vec3f(0.,paramValue(h+9u,id)+(c-.5)*spread,0.);
 var size=paramValue(h,id)*(1.+paramValue(h+17u,id)*(pow(f,4.)*2.45-.65));
 var alpha=paramValue(h+1u,id)*(.67+.33*g);
 var tc=age;
 if(U.v[7].y==1.){tc=rad+.16*(g-.5);}
 if(U.v[7].y==2.){tc=g;}
 let k=u32(clamp(tc,0.,1.)*255.)*24u;
 var col=vec3f(paramValue(k+4u,id),paramValue(k+5u,id),paramValue(k+6u,id))*vec3f(paramValue(h+21u,id),paramValue(h+22u,id),paramValue(h+23u,id));
 var fxColor=vec4f(col,alpha);var fxSize=vec2f(size);var fxScale=vec3f(1.);
 var fxCustom0=vec4f(0.);var fxCustom1=vec4f(0.);var fxCustom2=vec4f(0.);var fxCustom3=vec4f(0.);
 var fxAlive=1.;var fxMass=1.;var fxGlow=paramValue(h+3u,id);var fxRotation=0.;
 var fxMaterial=vec4f(1.);var fxDrag=0.;var fxAccel=vec3f(0.);
 var fxAge=0.;var fxNorm=0.;let fxIndex=f32((id-u32(U.v[0].w)*15901u)/13u);
 loc+=origin;
 // FX_SPAWN
 loc-=origin;
 var baseVel=velocity;
 let originalLoc=loc;
 var hit=-1.;
 var travel=seconds;
 let speed=length(velocity);
 if(U.v[15].w>0.&&speed>U.v[15].w){velocity*=U.v[15].w/speed;}
 baseVel=velocity;
 var deltaPos=velocity*travel;
 for(var j=0u;j<8u;j++){
    let op=u32(U.v[8u+j/4u][j%4u]);
    if(op==0u){break;}
    switch op{
      case 1u:{deltaPos.y+=.5*paramValue(h+10u,id)*travel*travel;}
      case 2u:{
        let rot=paramValue(h+7u,id)*t*(1.+.2*(1.-rad));let sc=cos(rot);let sn=sin(rot);
        let q=(loc+deltaPos)*max(.015,1.-paramValue(h+11u,id)*travel);
        loc=vec3f(q.x*sc-q.z*sn,q.y,q.x*sn+q.z*sc);
        deltaPos=vec3f(0.);
      }
      case 3u:{let damp=1./(1.+paramValue(h+13u,id)*seconds);deltaPos*=damp;travel*=damp;}
      case 4u:{
        let w=paramValue(h+16u,id);let q=(loc+deltaPos)*w;let s=t*w+6.28*g;
        deltaPos+=paramValue(h+8u,id)*vec3f(sin(q.y+s)+cos(q.z-s*.7),sin(q.z+s*.8)+cos(q.x+s),sin(q.x-s*.6)+cos(q.y+s*.75));
      }
      case 6u:{
        let toward=vec3f(U.v[2].w,U.v[11].w,U.v[12].w)-origin-loc-deltaPos;
        let range=length(toward);
        if(range>.0001&&range*100.<U.v[15].x){
          deltaPos+=toward/range*(.005*U.v[9].w*travel*travel*pow(1.-range*100./U.v[15].x,U.v[15].y));
        }
      }
      case 5u:{
        let dy=loc.y+deltaPos.y+origin.y-U.v[3].y;
        if(dy<0.){
          let v=max(.18,abs(velocity.y+paramValue(h+10u,id)*travel));
          hit=abs(dy)/v;
          deltaPos.y+=-dy+abs(dy)*U.v[3].z*exp(-hit*2.5);
        }
      }
      default:{}
    }
 }
 loc=select(originalLoc,loc+deltaPos,U.v[15].z>.5)+origin;
 fxAge=seconds;fxNorm=age;
 // FX_UPDATE
 if(U.v[15].z>.5){loc+=(velocity/(1.+max(0.,fxDrag)*seconds)-baseVel)*seconds+.5*fxAccel*seconds*seconds/max(.001,fxMass);}
 return Sample(loc,rad,hit,fxColor*fxMaterial,vec4f(fxSize*fxScale.xy*select(0.,1.,fxAlive>.5),fxGlow,fxRotation),fxAlive);
}
@compute @workgroup_size(128)
fn simulate(@builtin(global_invocation_id) index:vec3u){
 let idx=index.x;let t=U.v[0].x;let count=u32(U.v[0].z);
 if(idx>=count){return;}
 let childCount=u32(U.v[7].z);
 let parent=idx/(childCount+1u);let child=idx%(childCount+1u);
 let id=(parent*13u+u32(U.v[0].w)*15901u);
 let life=U.v[0].y*(1.-U.v[13].y*hash(id+10u));
 let phase=hash(id+7u);let burst=parent<u32(U.v[10].w);
 let birth=t-U.v[14].x;
 let raw=t*U.v[13].z/life+select(-phase,phase,U.v[2].y>0.)+U.v[13].w;
 var age=select(select(min(1.,raw),fract(raw),U.v[14].y>0.),birth*U.v[13].z/life+U.v[13].w,burst);
 let receiver=U.v[3].w<0.;
 let eventCode=abs(U.v[3].w);
 let death=child>0u&&floor(eventCode)==2.;
 if(receiver){
   let minimum=u32(fract(eventCode)*16.);
   let number=minimum+u32(hash(id+67u)*f32(childCount+1u-minimum));
   if(child==0u||child>number){state[idx]=Particle(vec4f(0.),vec4f(0.),vec4f(0.,0.,0.,-1.),vec4f(0.));return;}
 }
 let elapsedDeath=select(age*life,(age-1.)*life,burst);
 var hidden=select((raw < 0.),(age >= 1.&&U.v[14].y>0.),burst);
 if(death){
    hidden=(elapsedDeath < 0. || elapsedDeath>min(life,U.v[11].x) || (!burst && U.v[2].y==0. && raw<1.));
    age=1.;
 }
 if((burst && birth<0.)||hash(id+8u)>=U.v[13].x||(U.v[14].z>0. && (age-U.v[13].w)*life<U.v[14].w*U.v[13].z)){hidden=true;}
 if(hidden||age<0.){
   state[idx]=Particle(vec4f(0.),vec4f(0.),vec4f(0.,0.,0.,-1.),vec4f(0.));return;
 }
 let h=u32(min(age*255.,255.))*24u;
 let s=trajectory(age,id,select(t,t-elapsedDeath,death),h);
 if(s.alive<=.5){state[idx]=Particle(vec4f(0.),vec4f(0.),vec4f(0.,0.,0.,-1.),vec4f(0.));return;}
 var loc=s.loc;
 var offset=vec3f(0.);
 if(U.v[3].x>0.){
   let old=state[idx].fluidOffset;
   if(old.w<=age&&U.v[7].x>=0.){offset=old.xyz;}
   let dt=max(0.,U.v[7].x);
   offset=offset*exp(-.39*dt)+lattice(loc+offset)*U.v[3].x*dt;
   loc+=offset;
 }
 let f=hash(id+4u);let g=hash(id+5u);
 var size=s.appearance.y;var col=s.color.rgb;var alpha=s.color.a;
 if(child>0u){
   let elapsed=select(s.impact,elapsedDeath,death);
   let duration=U.v[11].x;
   let theta=hash(id+33u+child)*6.283185;
   if(elapsed<0.||elapsed>duration){size=0.;alpha=0.;if(receiver){age=-1.;}}
   else{
     let frac=elapsed/duration;
     if(receiver){age=frac;}
     let v=U.v[11].y;
     loc+=vec3f(cos(theta),sin(theta*5.)-frac*.8,sin(theta))*elapsed*(1.+g)*v;
     if(!death){loc.y=U.v[3].y+elapsed*(1.9-frac*1.8)*v;}
     alpha=(1.-frac)*.9;size=U.v[11].z*(1.-.7*frac);col=U.v[12].xyz;
   }
 }
 state[idx]=Particle(vec4f(loc,size),vec4f(col,alpha),vec4f(s.appearance.z,paramValue(h+12u,id)*s.appearance.x/max(.0001,s.appearance.y),select(s.appearance.w,f+s.appearance.w/12.,U.v[2].z==1.),age),vec4f(offset,age));
 if(U.v[2].z==2.){
   for(var j=0u;j<7u;j++){
     let dt=min(age*life,U.v[6].z*f32(j)/6.);
     let u=max(0.,age-dt/life);let prev=trajectory(u,id,t-dt,u32(u*255.)*24u);
     let back=select(prev.loc+offset,loc-vec3f(.03,dt*.8,.03),child>0u);
     trail[idx*7u+j]=vec4f(select(back,loc,j==0u),1.);
   }
 }
}
`
import {curlWGSL} from './curl-field.js'
export function computeFor(program){
 if(!program)return compute
 const {particleSpawn,particleUpdate}=program.parts
 const fields=(particleSpawn+particleUpdate).includes('sfCurl(')?curlWGSL:''
 return (fields+compute).replace('fn lattice',`
 @group(0) @binding(6) var<storage,read> fxData:array<f32>;
 fn fxDiv(a:f32,b:f32)->f32{if(abs(b)<1e-7){return 0.;}return a/b;}
 fn fxNum(a:f32)->f32{return a;}
 fn lattice`).replace('// FX_SPAWN','fxAge=fxData[0]*0.;\n'+particleSpawn).replace('// FX_UPDATE',particleUpdate)
}
export const render=shared+`
@group(0) @binding(1) var<storage,read> state:array<Particle>;
@group(0) @binding(2) var<storage,read> trail:array<vec4f>;
@group(0) @binding(3) var<storage,read> mesh:array<vec4f>;
@group(0) @binding(4) var<storage,read> pixels:array<u32>;
struct Vary {
 @builtin(position) position:vec4f,
 @location(0) uv:vec2f,
 @location(1) color:vec4f,
 @location(2) glow:f32
}
fn project(p:vec3f)->vec3f{
 let yaw=U.v[4].x;let pitch=U.v[4].y;let roll=U.v[4].z;
 let x=p.x*cos(yaw)-p.z*sin(yaw);let z=p.x*sin(yaw)+p.z*cos(yaw);
 let y=p.y*cos(pitch)+z*sin(pitch);let depth=z*cos(pitch)-p.y*sin(pitch);
 let zoom=1./max(.43,1.+depth*U.v[5].w);
 return vec3f(vec2f(x*cos(roll)-y*sin(roll),x*sin(roll)+y*cos(roll))*U.v[4].w*zoom,zoom);
}
@vertex fn vertex(@builtin(vertex_index) vi:u32,@builtin(instance_index) idx:u32)->Vary{
 let p=state[idx];let kind=u32(U.v[2].z);
 if(p.pos.w<=.001){return Vary(vec4f(-5.,-5.,0.,1.),vec2f(0.),vec4f(0.),0.);}
 let c=project(p.pos.xyz);let sz=p.pos.w*U.v[5].z*c.z;
 let corners=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(-1.,1.),vec2f(-1.,1.),vec2f(1.,-1.),vec2f(1.,1.));
 let corner=corners[vi%6u];var color=p.col;var xy=c.xy;var uv=corner;
 if(kind==1u){
    let m=mesh[vi];
    let a=p.attr.z*12.+U.v[0].x;let b=p.attr.w*4.;
    let q=vec3f(cos(a)*m.x-sin(a)*m.z,m.y,sin(a)*m.x+cos(a)*m.z);
    let r=vec3f(q.x,q.y*cos(b)-q.z*sin(b),q.z*cos(b)+q.y*sin(b));
    xy=project(p.pos.xyz+r*p.pos.w*U.v[5].z/max(1.,U.v[4].w)).xy;
    color=vec4f(color.rgb*m.w,color.a*.74);
 }else if(kind==2u){
    let seg=vi/6u;let a=project(trail[idx*7u+seg].xyz).xy;let b=project(trail[idx*7u+seg+1u].xyz).xy;
    let v=b-a;let normal=vec2f(-v.y,v.x)/max(.001,length(v));let r=corner.x*.5+.5;
    let f=1.-(f32(seg)+r)/6.;xy=mix(a,b,r)+normal*corner.y*sz*f*.68;
    color.a*=f;
 }else{
   let rot=p.attr.z+U.v[10].y+p.attr.w*U.v[0].y*U.v[10].z;
   let vertexOffset=corner*sz*vec2f(p.attr.y,1.)*select(2.,1.65,kind==3u);
   xy+=vec2f(vertexOffset.x*cos(rot)-vertexOffset.y*sin(rot),vertexOffset.y*cos(rot)+vertexOffset.x*sin(rot));
 }
 let pos=(xy+U.v[6].xy)*2./U.v[5].xy;
 return Vary(vec4f(pos,0.,1.),uv,color,p.attr.x);
}
@fragment fn fragment(v:Vary)->@location(0) vec4f{
 let kind=u32(U.v[2].z);let d=dot(v.uv,v.uv);let softness=U.v[6].w;
 var intensity=1.;
 if(kind==0u){
   let material=u32(U.v[10].x);let uv=abs(v.uv);
   let glow=v.glow*(.18*exp(-d*7.)+.036*exp(-d*3.));
   if(material==4u){
     let side=u32(round(sqrt(f32(arrayLength(&pixels)))));
     let st=clamp((v.uv*vec2f(.5,-.5)+.5)*f32(side)-.5,vec2f(0.),vec2f(f32(side-1u)));
     let lo=vec2u(st);let hi=min(lo+vec2u(1u),vec2u(side-1u));let f=fract(st);
     let a=mix(unpack4x8unorm(pixels[lo.x+side*lo.y]),unpack4x8unorm(pixels[hi.x+side*lo.y]),f.x);
     let b=mix(unpack4x8unorm(pixels[lo.x+side*hi.y]),unpack4x8unorm(pixels[hi.x+side*hi.y]),f.x);
     let texel=mix(a,b,f.y);
     return vec4f(texel.rgb*v.color.rgb*(1.+v.glow*.42),texel.a*v.color.a);
   }
   if(material==1u){intensity=exp(-pow(abs(sqrt(d)-.46),2.)*(450.-softness*355.))+glow;}
   else if(material==2u){intensity=exp(-abs(uv.x*uv.y)*(175.-softness*100.))*exp(-d*3.)+glow;}
   else if(material==3u){intensity=1.-smoothstep(.36,.4+.33*softness,uv.x+uv.y)+glow;}
   else{intensity=exp(-d*(31.-softness*18.))*1.45+glow;}
 }else if(kind==3u){
   intensity=exp(-d*5.6)*(.7+v.glow*.6);
 }else if(kind==2u){intensity=exp(-v.uv.y*v.uv.y*3.)*(1.+v.glow*.7);}
 return vec4f(v.color.rgb,clamp(v.color.a*intensity,0.,1.));
}
`

