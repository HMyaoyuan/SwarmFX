// One implementation of each native operator, shared by the compact legacy
// loop and unrolled stacks. Only validated row identifiers select WGSL.
const forces={
 gravity:`{deltaPos.y+=.5*paramValue(h+10u,id)*travel*travel;}`,
 vortex:`{
  let rot=paramValue(h+7u,id)*t*(1.+.2*(1.-rad));let sc=cos(rot);let sn=sin(rot);
  let q=(loc+deltaPos)*max(.015,1.-paramValue(h+11u,id)*travel);
  loc=vec3f(q.x*sc-q.z*sn,q.y,q.x*sn+q.z*sc);
  deltaPos=vec3f(0.);
}`,
 drag:`{let damp=1./(1.+paramValue(h+13u,id)*seconds);deltaPos*=damp;travel*=damp;}`,
 noise:`{
  let w=paramValue(h+16u,id);let q=(loc+deltaPos)*w;let s=t*w+6.28*g;
  deltaPos+=paramValue(h+8u,id)*vec3f(sin(q.y+s)+cos(q.z-s*.7),sin(q.z+s*.8)+cos(q.x+s),sin(q.x-s*.6)+cos(q.y+s*.75));
}`,
 collision:`{
  let dy=loc.y+deltaPos.y+origin.y-U.v[3].y;
  if(dy<0.){
    let v=max(.18,abs(velocity.y+paramValue(h+10u,id)*travel));
    hit=abs(dy)/v;
    deltaPos.y+=-dy+abs(dy)*U.v[3].z*exp(-hit*2.5);
  }
}`,
 point:`{
  let toward=vec3f(U.v[2].w,U.v[11].w,U.v[12].w)-origin-loc-deltaPos;
  let range=length(toward);
  if(range>.0001&&range*100.<U.v[15].x){
    deltaPos+=toward/range*(.005*U.v[9].w*travel*travel*pow(1.-range*100./U.v[15].x,U.v[15].y));
  }
}`
}
const solve=`if(U.v[15].z>.5){loc+=(velocity/(1.+max(0.,fxDrag)*seconds)-baseVel)*seconds+.5*fxAccel*seconds*seconds/max(.001,fxMass);}`
const flow=`if(U.v[3].x>0.){
 let previous=state[slot].fluidOffset;
 if(current){
  if(previous.w<=age&&U.v[7].x>=0.){offset=previous.xyz;}
  let dt=max(0.,U.v[7].x);
  offset=offset*exp(-.39*dt)+lattice(loc+offset)*U.v[3].x*dt;
 }else{offset=previous.xyz;}
 loc+=offset;
}`
export const defaultUpdate=`
 for(var j=0u;j<8u;j++){
    let op=u32(U.v[8u+j/4u][j%4u]);
    if(op==0u){break;}
    switch op{
     ${Object.values(forces).map((body,i)=>'case '+(i+1)+'u:'+body).join('\n')}
     default:{}
    }
 }
 loc=select(originalLoc,loc+deltaPos,U.v[15].z>.5)+origin;
 fxAge=seconds;fxNorm=age;
 // FX_UPDATE
 ${solve}
 ${flow}
`

export function orderedSpawn(order,initial,blocks,overrideVelocity){
 let text='let shapeDelta=loc-origin;let spawnVelocity=velocity;loc=origin;velocity=vec3f(0.);\n'+initial
 for(const key of order){
  if(key==='shape')text+='loc+=shapeDelta;\n'
  else if(key==='motion'){if(!overrideVelocity)text+='velocity+=spawnVelocity;\n'}
  else text+=blocks.get(key)
 }
 return text
}
// Forces in the existing analytic solver keep local position and travel
// separate. Expose the current combined position at each script boundary.
// Feed only its position change back, preserving drag and vortex behavior.
export function orderedUpdate(order,blocks){
 let text=`
 fxAge=seconds;fxNorm=age;
 let assignedColor=fxColor;let assignedSize=fxSize;
 if(U.v[15].z<=.5){deltaPos=vec3f(0.);}
 `
 for(const key of order){
  if(key==='size')text+='fxSize=assignedSize;\n'
  else if(key==='color')text+='fxColor=assignedColor;\n'
  else if(key==='solve')text+=solve+'\n'
  else if(Object.hasOwn(forces,key))text+='if(U.v[15].z>.5)'+forces[key]+'\n'
  else{
   const body=key==='fluid'?flow:blocks.get(key)
   if(!body)throw Error('Unknown particle step '+key)
   text+=`{let savedLoc=loc;let currentLoc=loc+deltaPos+origin;loc=currentLoc;
    ${body}
    loc=savedLoc+(loc-currentLoc);
   }\n`
  }
 }
 // Keep the optional flow storage binding in the automatic layout. Its
 // uniform strength is zero if the emitter has no active fluid module.
 return text+'loc=loc+deltaPos+origin;\n'+(order.includes('fluid')?'':flow)
}
