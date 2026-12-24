export function asHSV(rgb,lo=0){
 const [r,g,b]=rgb.map(n=>n-lo),v=Math.max(r,g,b),d=v-Math.min(r,g,b)
 let h=0
 if(d>0)h=v===r?(g-b)/d:v===g?2+(b-r)/d:4+(r-g)/d
 return [(h*60+360)%360,v>0?d/v:0,v+lo,rgb[3]]
}
export function fromHSV([h,s,v,w],lo=0){
 const c=(v-lo)*s,k=((h%360)+360)%360/60,x=c*(1-Math.abs(k%2-1))
 const channels=[[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]][Math.floor(k)]
 return [...channels.map(n=>n+v-c),w]
}
