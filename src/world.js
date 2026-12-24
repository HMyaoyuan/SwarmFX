import {hexRGB,rgbHex} from './math.js'
// Project the stage with the same basis, perspective and pixel scale as the sprites.
export function paintWorld(g,w,h,scene,project,emitters,background,backdrop=false){
 if(!backdrop)g.clearRect(0,0,w,h)
 const shade=(hex,f)=>rgbHex(hexRGB(hex).map(x=>x*f*scene.brightness))
 const polygon=(vertices,fill,line)=>{
   g.beginPath();for(const [i,p] of vertices.entries())i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])
   g.closePath()
   if(fill){g.fillStyle=fill;g.fill()}
   if(line){g.strokeStyle=line;g.stroke()}
 }
 const env=scene.environment
 if(!backdrop&&env!=='space'){
    const sky=g.createLinearGradient(0,0,0,h)
    const palette=env==='studio'?['#151a22','#586373','#28303c']:['#446a9c','#adcae5','#8195a0']
    palette.forEach((c,i)=>sky.addColorStop(i*.5,shade(c,1)))
    g.fillStyle=sky;g.fillRect(0,0,w,h)
    const ground=scene.ground
    for(let z=14;z>=-14;z--)for(let x=-14;x<=14;x++){
      polygon([[x,z],[x+1,z],[x+1,z+1],[x,z+1]].map(([a,b])=>project(a,ground,b)),shade(env==='studio'?'#394151':'#747e83',(.93+((x+z)&1)*.06)*(1+.2*Math.exp(-(x*x+z*z)/20))),'#00000014')
    }
 }else if(!backdrop){g.fillStyle=shade(background,1);g.fillRect(0,0,w,h)}
 function box(cx,cy,cz,r,sy,angle,color){
   const pts=Array.from({length:8},(_,i)=>{
     const x=i&1?r:-r,y=i&2?sy:-sy,z=i&4?r:-r
     return project(cx+x*Math.cos(angle)-z*Math.sin(angle),cy+y,cz+z*Math.cos(angle)+x*Math.sin(angle))
   })
   const faces=[[0,1,3,2],[4,5,7,6],[0,2,6,4],[1,3,7,5],[0,1,5,4],[2,3,7,6]]
   const sorted=faces.map((ids,i)=>({i,v:ids.map(k=>pts[k]),depth:ids.reduce((d,k)=>d+pts[k][2],0)})).sort((a,b)=>b.depth-a.depth)
   for(const {v,i} of sorted)polygon(v,color?shade(color,[.83,.57,.74,.96,.38,1.17][i]):null,color?'#ffffff1b':'#f2a437aa')
 }
 const actors=scene.objects.filter(o=>o.enabled).map(o=>({o,p:project(o.x,o.y,o.z)})).sort((a,b)=>b.p[2]-a.p[2])
 for(const {o,p:[x,y,,s]} of actors){
   const r=s*o.scale
   if(o.kind==='sphere'){
     const grad=g.createRadialGradient(x-r*.33,y-r*.44,0,x,y,r)
     for(const [u,f] of [[0,1.55],[.5,1],[.9,.43],[1,.6]])grad.addColorStop(u,shade(o.color,f))
     g.beginPath();g.arc(x,y,Math.max(.01,r),0,2*Math.PI);g.fillStyle=grad;g.fill()
   }else box(o.x,o.y,o.z,o.scale,o.scale*(o.kind==='platform'?.075:1),o.rotation,o.color)
 }
 if(scene.bounds)for(const e of emitters)if(e.enabled)box(e.x,e.y,e.z,Math.max(.15,e.radius),Math.max(.15,e.width),0,null)
}
