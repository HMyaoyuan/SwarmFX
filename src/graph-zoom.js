import profile from './editor-profile.json' with {type:'json'}
const {levels,padding}=profile.graphZoom
const home=levels.findIndex(l=>l.amount===1)
export const zoomAt=amount=>levels.reduce((p,l)=>Math.abs(l.amount-amount)<Math.abs(p.amount-amount)?l:p)
export function wheelZoom(amount,delta,control){
 const current=levels.indexOf(zoomAt(amount))
 // SNodePanel::ChangeZoomLevel permits breaking the 1:1 limit only from 1:1.
 const max=current>home||current===home&&control&&delta>0?levels.length-1:home
 return levels[Math.min(max,Math.max(0,current+delta))].amount
}
export function fitZoom(width,height,contentWidth,contentHeight){
 const firstTooLarge=levels.slice(0,home).findIndex(l=>(contentWidth+2*padding)*l.amount>width||(contentHeight+2*padding)*l.amount>height)
 return levels[firstTooLarge<0?home:Math.max(0,firstTooLarge-1)].amount
}
