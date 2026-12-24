import {sampleTable} from './model.js'
import {hash,clamp} from './math.js'
import {bake,animated,population,has} from './model.js'
import {Flow,interpolate} from './fluid.js'
import {uniform,eventCount,triangles,materialBytes,forceIndices} from './gpu.js'

const {sin,cos,pow,floor,exp}=Math,TAU=2*Math.PI
const rgb=(r,g,b)=>'rgb('+[r,g,b].map(v=>Math.round(clamp(v)*255)).join(',')+')'
import {sampleResult} from './gpu.js'
import {cpuParticle} from './modules.js'
import {evaluateScene} from './pipeline.js'
export function createCPU(makeCanvas=()=>document.createElement('canvas')){
  const cache=new Map(),layers=new Map()
  function stamp(kind,r,g,b,glow,softness,material,layer){
    const m=kind===3?3:0,k=[m,material,material===4?layer.revision:0,material===4?layer.id:0,r*16|0,g*16|0,b*16|0,glow*8|0,softness*6|0].join()
    if(cache.has(k))return cache.get(k)
    const c=makeCanvas();c.width=c.height=48
    const ctx=c.getContext('2d'),gr=ctx.createRadialGradient(24,24,0,24,24,24)
    if(kind===0&&material>0){
      const im=ctx.createImageData(48,48)
      for(let j=0;j<48;j++)for(let i=0;i<48;i++){
        const x=Math.abs((i-23.5)/24),y=Math.abs((j-23.5)/24),d=x*x+y*y,p=(j*48+i)*4
        let a=glow*(.18*exp(-d*7)+.036*exp(-d*3)),R=r,G=g,B=b
        if(material===4){
          const tex=layer.tex,at=(j*192+i*2)*4,boost=1+glow*.42
          a=tex[at+3]/255;R*=tex[at]/255*boost;G*=tex[at+1]/255*boost;B*=tex[at+2]/255*boost
        }else if(material===1)a+=exp(-((Math.sqrt(d)-.46)**2)*(450-softness*355))
        else if(material===2)a+=exp(-x*y*(175-softness*100))*exp(-d*3)
        else a+=clamp((.4+softness*.33-x-y)/(.04+softness*.33))
        im.data.set([R*255,G*255,B*255,a*255],p)
      }
      ctx.putImageData(im,0,0)
      if(cache.size>1024)cache.clear();cache.set(k,c);return c
    }
    for(let i=0;i<=24;i++){
      const u=i/24,d=u*u,a=m?exp(-5.6*d)*(.7+glow*.6):exp(-d*(31-softness*18))*1.45+glow*(.18*exp(-7*d)+.036*exp(-3*d))
      gr.addColorStop(u,'rgba('+[r,g,b].map(v=>Math.round(clamp(v)*255)).join(',')+','+clamp(a)+')')
    }
    ctx.fillStyle=gr;ctx.fillRect(0,0,48,48)
    if(cache.size>1024)cache.clear()
    cache.set(k,c);return c
  }
  return {layers,inspect(id,index=0){const l=layers.get(id);if(!l||!Number.isInteger(index)||index<0||index>=l.n)throw Error('当前帧没有此粒子槽位');return sampleResult(l.e,index,l.debug.subarray(index*12,index*12+12))},dispose(){layers.clear();cache.clear()},draw(ctx,p,time,cam,w,h,dpr,dt,revision,solo){
    ;({project:p,cam}=evaluateScene(p,time,dt,cam))
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle=p.background;ctx.fillRect(0,0,w,h)
    for(const l of layers.values())l.n=0
    let count=0,capacity=0,clipped=false
    const {yaw,pitch,roll}=cam,s0=sin(yaw),s1=sin(pitch),s2=sin(roll),c0=cos(yaw),c1=cos(pitch),c2=cos(roll)
    for(const e of p.emitters){
      if(solo&&solo!==e.id)continue
      const desired=population(e,time,p.quality)
      const n=Math.max(0,Math.min(e.kind==='mesh'?Math.floor(40000/(triangles(e).length/9)):e.kind==='ribbon'?1600:13500,22000-capacity,desired))
      if(n<desired)clipped=true
      if(!n)continue
      const events=eventCount(e)
      count+=n;capacity+=n*(events+1)
      const u=uniform(e,time,w,h,dpr,cam,dt,n)
      let life=u[1];const t=u[0],kind=u[10],shape=u[4],verts=kind===1?triangles(e):null
      let l=layers.get(e.id)
      if(!l||l.revision!==revision||l.off.length<4*n){
        l={revision,id:e.id,tex:materialBytes(e),dynamic:animated(e),lut:bake(e,p,time),flow:has(e,'fluid')?new Flow():null,off:new Float32Array(n*4)}
        layers.set(e.id,l)
      }else if(l.dynamic)l.lut=bake(e,p,time)
      if(l.flow){if(l.lastTime!=null&&Math.abs(time-l.lastTime-dt)>.01)l.off.fill(0);l.lastTime=time;l.flow.step(e,time)}
      l.e=e;l.n=n;l.debug??=new Float32Array(n*12)
      const tab=l.lut
      ctx.globalCompositeOperation=e.blend==='add'?'lighter':'source-over'
      function project(x,y,z){
        const a=x*c0-z*s0,b=x*s0+z*c0,q=y*c1+b*s1
        const zoom=1/Math.max(.43,1+(b*c1-y*s1)*u[23])
        return [w*.5+u[24]+(a*c2-q*s2)*u[19]*zoom,h*.5-u[25]-(a*s2+q*c2)*u[19]*zoom,zoom]
      }
      function advect(pos,i,age,current){
        const off=l.off,k=i*4
        if(current){
          if(off[k+3]>age)off.fill(0,k,k+3)
          const ax=(pos[0]+off[k])*20/6+10,ay=(pos[1]+off[k+1])*20/6+10,az=(pos[2]+off[k+2])*20/6+10
          for(let j=0;j<3;j++)off[k+j]=off[k+j]*exp(-.39*dt)+interpolate(l.flow.data,ax,ay,az,j)*e.fluid*dt
          off[k+3]=age
        }
        for(let j=0;j<3;j++)pos[j]+=off[k+j]
      }
      function loc(id,age,t,h,current=false){
        const a=hash(id),b=hash(id+1),c=hash(id+2),d=hash(id+3),f=hash(id+4),g=hash(id+5)
        const width=sampleTable(tab,h+14,id),r=sampleTable(tab,h+15,id)
        let rad=a,angle=b*TAU,x=0,y=0,z=0
        if(shape===0){
          rad=pow(a,.78)
          angle=floor(b*e.arms)*TAU/e.arms+e.twist*rad+width*((c+d+f-1.5)*1.45+.27*sin(rad*24+b*4))+pow(g,6)*(f-.5)*4
          x=cos(angle)*rad*r;z=sin(angle)*rad*r;y=(d+g-1)*width*(.36+.8*rad)+.075*rad*sin(angle*2+rad*7)
        }else if(shape===1){
          rad=1-width*d;y=(2*a-1)*rad*r
          const v=Math.sqrt(Math.max(0,1-(2*a-1)**2))*rad*r;x=cos(angle)*v;z=sin(angle)*v
        }else if(shape===2||shape===3){
          rad=shape===2?1+width*(c-.5):a;x=cos(angle)*rad*r;z=sin(angle)*rad*r;y=shape===2?(a-.5)*width:c*width
        }else if(shape===4){x=(a*2-1)*r;y=(b*2-1)*width*2;z=(c*2-1)*r}
        else if(shape===6){x=(a*2-1)*r;y=sin((a*2-1)*e.twist)*.72+(b-.5)*width;z=cos((a*2-1)*e.twist)*.8+(d-.5)*width}
        else if(shape===7){const q=floor(f*e.data.length/3)*3;x=e.data[q]*r;y=e.data[q+1]*r;z=e.data[q+2]*r}
        const sp=sampleTable(tab,h+2,id)+(d-.5)*u[7],length=Math.hypot(x,y,z)||1,sec=age*life
        let vy=sampleTable(tab,h+9,id)+(c-.5)*u[7]+(shape===1?y/length*sp:0)
        let dx=(shape===1?x/length:cos(angle))*sp*sec,dy=vy*sec,dz=(shape===1?z/length:sin(angle))*sp*sec,travel=sec,hit=-1
        const vel=e._program?[(shape===1?x/length:cos(angle))*sp,vy,(shape===1?z/length:sin(angle))*sp]:null
        if(e.initial?.initialVelocity){
          const v=e.initial.initialVelocity
          if(vel)vel.splice(0,3,...v)
          dx=v[0]*sec;vy=v[1];dy=vy*sec;dz=v[2]*sec
        }
        const original=[x,y,z],dlen=Math.hypot(dx,dy,dz)
        if(u[63]>0&&dlen>u[63]*travel){const factor=u[63]*travel/dlen;dx*=factor;dy*=factor;dz*=factor}
        function force(op){
          if(op===1)dy+=.5*sampleTable(tab,h+10,id)*travel*travel
          if(op===2){
            const rot=sampleTable(tab,h+7,id)*t*(1+.2*(1-rad)),s=sin(rot),co=cos(rot),k=Math.max(.015,1-sampleTable(tab,h+11,id)*travel)
            const qx=(x+dx)*k,qz=(z+dz)*k
            x=qx*co-qz*s;z=qx*s+qz*co;y=(y+dy)*k;dx=dy=dz=0
          }
          if(op===3){const k=1/(1+sampleTable(tab,h+13,id)*sec);dx*=k;dy*=k;dz*=k;travel*=k}
          if(op===4){
            const w=sampleTable(tab,h+16,id),a=(x+dx)*w,b=(y+dy)*w,c=(z+dz)*w,s=t*w+6.28*g,mag=sampleTable(tab,h+8,id)
            dx+=mag*(sin(b+s)+cos(c-s*.7));dy+=mag*(sin(c+s*.8)+cos(a+s));dz+=mag*(sin(a-s*.6)+cos(b+s*.75))
          }
          if(op===6){
            const tx=u[11]-x-dx-sampleTable(tab,h+18,id),ty=u[47]-y-dy-sampleTable(tab,h+19,id),tz=u[51]-z-dz-sampleTable(tab,h+20,id),r=Math.hypot(tx,ty,tz)
            if(r>.0001&&r*100<u[60]){
              const scale=.005*u[39]*travel*travel*pow(1-r*100/u[60],u[61])/r
              dx+=tx*scale;dy+=ty*scale;dz+=tz*scale
            }
          }
          if(op===5){
            const diff=y+dy+sampleTable(tab,h+19,id)-e.floor
            if(diff<0){hit=-diff/Math.max(.18,Math.abs(vy+sampleTable(tab,h+10,id)*travel));dy-=diff*(1+e.bounce*exp(-hit*2.5))}
          }
        }
        const origin=[sampleTable(tab,h+18,id),sampleTable(tab,h+19,id),sampleTable(tab,h+20,id)]
        const readPosition=()=>[x+dx+origin[0],y+dy+origin[1],z+dz+origin[2]]
        const native=()=>{if(u[62]){for(let j=32;j<39&&u[j];j++)force(u[j])}else dx=dy=dz=0}
        if(vel){
          const trace={origin,start(pos,v){
            const speed=Math.hypot(...v)
            if(u[63]>0&&speed>u[63])v.forEach((_,j)=>v[j]*=u[63]/speed)
            x=pos[0]-origin[0];y=pos[1]-origin[1];z=pos[2]-origin[2]
            dx=v[0]*sec;dy=v[1]*sec;dz=v[2]*sec;vy=v[1]
            if(!e._program.order.particleUpdate)native()
            else if(!u[62])dx=dy=dz=0
            pos.splice(0,3,...readPosition())
          },step(key,pos,v){
            if(key==='fluid'){
              if(l.flow)advect(pos,Math.round((id-e.seed*15901)/13),age,current)
              return
            }
            if(!u[62])return
            x=pos[0]-dx-origin[0];y=pos[1]-dy-origin[1];z=pos[2]-dz-origin[2];vy=v[1]
            force(forceIndices[key])
            pos.splice(0,3,...readPosition())
          }}
          const tc=e.colorBy==='radius'?rad+.16*(g-.5):e.colorBy==='seed'?g:age,k=floor(clamp(tc)*255)*24
          const sz=sampleTable(tab,h,id)*(1+sampleTable(tab,h+17,id)*(pow(f,4)*2.45-.65))
          const fx=cpuParticle(e._program,e,id,age,life,original.map((q,j)=>q+origin[j]),vel,[sampleTable(tab,k+4,id)*sampleTable(tab,h+21,id),sampleTable(tab,k+5,id)*sampleTable(tab,h+22,id),sampleTable(tab,k+6,id)*sampleTable(tab,h+23,id),sampleTable(tab,h+1,id)*(.67+.33*g)],[sz,sz],sampleTable(tab,h+3,id),sec,trace)
          return [...fx.pos,rad,hit,fx]
        }
        native()
        return [...readPosition(),rad,hit]
      }
      for(let i=0;i<n;i++){
        l.debug[i*12+11]=-1
        const id=i*13+e.seed*15901,phase=hash(id+7)
        life=u[1]*(1-u[53]*hash(id+10))
        const raw=t*u[54]/life+(e.prewarm?phase:-phase)+u[55]
        const burst=i<u[43],actualAge=burst?(t-u[56])*u[54]/life+u[55]:raw<0?-1:u[57]?raw-floor(raw):Math.min(raw,1)
        if((burst&&t<u[56])||hash(id+8)>=u[52]||(u[58]&&(actualAge-u[55])*life<u[59]*u[54]))continue
        const death=e.event==='death'&&events,elapsedDeath=burst?(actualAge-1)*life:actualAge*life
        const ended=u[57]&&actualAge>=1
        if(actualAge<0||(ended&&(!death||elapsedDeath>e.eventLife)))continue
        const age=Math.min(1,actualAge)
        const h=floor(age*255)*24,f=hash(id+4),g=hash(id+5)
        const pos=loc(id,age,t,h,true)
        if(pos[5]?.alive===false)continue
        if(l.flow&&!e._program?.order.particleUpdate)advect(pos,i,age,true)
        const [x,y,zoom]=project(pos[0],pos[1],pos[2])
        const fx=pos[5],size=(fx?.size[1]??sampleTable(tab,h,id)*(1+sampleTable(tab,h+17,id)*(pow(f,4)*2.45-.65)))*u[22]*zoom

        const tc=e.colorBy==='radius'?pos[3]+.16*(g-.5):e.colorBy==='seed'?g:age,k=floor(clamp(tc)*255)*24
        const r=fx?.color[0]??sampleTable(tab,k+4,id)*sampleTable(tab,h+21,id),green=fx?.color[1]??sampleTable(tab,k+5,id)*sampleTable(tab,h+22,id),b=fx?.color[2]??sampleTable(tab,k+6,id)*sampleTable(tab,h+23,id)
        ctx.globalAlpha=ended?0:clamp(fx?.color[3]??sampleTable(tab,h+1,id)*(.67+.33*g))
        const a0=i*12,debug=l.debug
        debug[a0]=pos[0];debug[a0+1]=pos[1];debug[a0+2]=pos[2];debug[a0+3]=ended?0:size
        debug[a0+4]=r;debug[a0+5]=green;debug[a0+6]=b;debug[a0+7]=ctx.globalAlpha;debug[a0+8]=fx?.glow??sampleTable(tab,h+3,id);debug[a0+11]=ended?-1:age
        if((size<.13&&!events)||x< -size*3||x>w+size*3||y< -size*3||y>h+size*3)continue
        if(e.receiver){debug[a0+11]=-1;debug[a0+3]=0}
        else if(kind===1){
          const a=f*12+t+(fx?.rotation||0),ss=sin(a),cc=cos(a),s=sin(age*4),c=cos(age*4)
          for(let m=0;m<verts.length;m+=9){
            const brightness=.27+.73*((m/9*7+3)%11)/10;ctx.fillStyle=rgb(r*brightness,green*brightness,b*brightness);ctx.beginPath()
            for(let j=m;j<m+9;j+=3){
              const q=verts[j]*ss+verts[j+2]*cc,v=size/(u[19]*zoom)
              const [xx,yy]=project(pos[0]+(verts[j]*cc-verts[j+2]*ss)*v,pos[1]+(verts[j+1]*c-q*s)*v,pos[2]+(q*c+verts[j+1]*s)*v)
              ctx.lineTo(xx,yy)
            }
            ctx.closePath();ctx.fill()
          }
        }else if(kind===2){
          ctx.strokeStyle=rgb(r,green,b);let ax=x,ay=y;const alpha=ctx.globalAlpha
          for(let j=1;j<=6;j++){
            const back=Math.min(age*life,e.trail*j/6),v=age-back/life
            const q=loc(id,v,t-back,floor(Math.max(0,v)*255)*24),[xx,yy]=project(q[0],q[1],q[2])
            ctx.lineWidth=size*(7-j)/6;ctx.globalAlpha=clamp(alpha*(7-j)/6*(1+sampleTable(tab,h+3,id)));ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(xx,yy);ctx.stroke();ax=xx;ay=yy
          }
        }else{
          const a=size*(kind===3?1.65:2),d=a*sampleTable(tab,h+12,id)*(fx?fx.size[0]/Math.max(.001,fx.size[1]):1)
          const sprite=stamp(kind,r,green,b,fx?.glow??sampleTable(tab,h+3,id),e.sharpness,u[40],l),ang=u[41]+(fx?.rotation||0)+age*life*u[42]
          if(ang){ctx.save();ctx.translate(x,y);ctx.rotate(-ang);ctx.drawImage(sprite,-d,-a,2*d,2*a);ctx.restore()}
          else ctx.drawImage(sprite,x-d,y-a,2*d,2*a)
        }
        if(events){
          const elapsed=death?elapsedDeath:pos[4]
          if(elapsed>=0&&elapsed<e.eventLife&&(!death||burst||e.prewarm||raw>=1)){
            const origin=death?loc(id,1,t-elapsed,255*24):pos,frac=elapsed/e.eventLife
            const min=e.receiver?.minimum??events,count=min+Math.floor(hash(id+67)*(events+1-min))
            for(let j=1;j<=count;j++){
              const angle=hash(id+33+j)*TAU,dr=elapsed*(1+g)*e.eventSpeed
              const [ax,ay]=project(origin[0]+cos(angle)*dr,death?origin[1]+(sin(angle*5)-frac*.8)*dr:e.floor+elapsed*(1.9-frac*1.8)*e.eventSpeed,origin[2]+sin(angle)*dr)
              const scale=e.eventSize*(1-.7*frac)*u[22]
              if(e.receiver&&j===1)debug.set([origin[0]+cos(angle)*dr,death?origin[1]+(sin(angle*5)-frac*.8)*dr:e.floor+elapsed*(1.9-frac*1.8)*e.eventSpeed,origin[2]+sin(angle)*dr,e.eventSize*(1-.7*frac),...u.slice(48,51),.9*(1-frac),0,0,0,frac],a0)
              ctx.globalAlpha=.9*(1-frac);ctx.fillStyle=e.eventColor;ctx.fillRect(ax,ay,scale,scale)
            }
          }
        }
      }
    }
    for(const id of layers.keys())if(!p.emitters.some(e=>e.id===id))layers.delete(id)
    return {count,capacity,clipped}
  }}
}
