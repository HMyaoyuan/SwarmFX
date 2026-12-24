import {clamp} from './math.js'
// Stagger-free Cartesian grid. Zero-velocity outer cells, trilinear backtracing,
// incompressibility by iterative pressure projection; W transports density.
export const N=20
const Z=N*N,L=N*Z,index=(x,y,z)=>x+y*N+z*Z
export function interpolate(a,x,y,z,c){
  x=clamp(x,.001,N-1.001);y=clamp(y,.001,N-1.001);z=clamp(z,.001,N-1.001)
  const i=x|0,j=y|0,k=z|0,id=4*index(i,j,k)+c,fx=x-i,fy=y-j,fz=z-k
  const row=m=>a[m]*(1-fx)+a[m+4]*fx
  const plane=m=>row(m)*(1-fy)+row(m+N*4)*fy
  return plane(id)*(1-fz)+plane(id+Z*4)*fz
}
export class Flow {
  data=new Float32Array(L*4);swap=new Float32Array(L*4);p=new Float32Array(L);q=new Float32Array(L);d=new Float32Array(L)
  time=-1
  step(e,t){
    if(this.time===t)return
    if(this.time<0||t<this.time||t-this.time>.22){
      this.data.fill(0);this.swap.fill(0);this.p.fill(0);this.q.fill(0)
      this.time=t-1/3
    }
    const dt=1/30
    for(let sub=0;sub<12&&this.time+dt<=t+.00001;sub++){
      this.time+=dt
      const a=this.data,b=this.swap,d=this.d,h=dt*N/6,decay=1-e.viscosity*dt*3
      for(let z=1;z<N-1;z++)for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){
        const i=4*index(x,y,z),u=x-h*a[i],v=y-h*a[i+1],w=z-h*a[i+2]
        const dx=x-N/2,dz=z-N/2,dy=y-3.7
        const injection=Math.exp(-.23*(dx*dx+dy*dy+dz*dz)),s=Math.sin(y*.73+this.time*1.8+dz*.39),r=Math.cos(y*.48-this.time*2+dx*.38)
        const density=clamp(interpolate(a,u,v,w,3)*.992+injection*.31)
        const swirl=e.turbulence*(density+.12)*dt*3.4
        b[i]=interpolate(a,u,v,w,0)*decay+(s-dz*.17)*swirl
        b[i+1]=interpolate(a,u,v,w,1)*decay+e.lift*dt*(density+injection*2.3)
        b[i+2]=interpolate(a,u,v,w,2)*decay+(r+dx*.17)*swirl
        b[i+3]=density
      }
      for(let i=Z+N+1;i<L-Z-N-1;i++){
        const j=i*4
        d[i]=.5*(b[j+4]-b[j-4]+b[j+4*N+1]-b[j-4*N+1]+b[j+4*Z+2]-b[j-4*Z+2])
      }
      let p=this.p,q=this.q
      for(let pass=0;pass<10;pass++){
        for(let z=1;z<N-1;z++)for(let y=1;y<N-1;y++){
          const end=(z*Z+y*N)+N-1
          for(let i=end-N+2;i<end;i++)q[i]=(p[i-1]+p[i+1]+p[i-N]+p[i+N]+p[i-Z]+p[i+Z]-d[i])/6
        }
        ;[p,q]=[q,p]
      }
      for(let z=1;z<N-1;z++)for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){
        const i=index(x,y,z),j=4*i
        b[j]-=(p[i+1]-p[i-1])*.5;b[j+1]-=(p[i+N]-p[i-N])*.5;b[j+2]-=(p[i+Z]-p[i-Z])*.5
      }
      this.swap=a;this.data=b
    }
  }
}

