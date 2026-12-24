import {toHex} from './detail-model.js'
import {esc} from './ui.js'
export const gradeVector=f=>f.scope==='PostProcessSettings'&&f.kind==='vector'&&/^Color(Saturation|Contrast|Gamma|Gain|Offset)/.test(f.key)
import {asHSV} from './grade-math.js'
export const swatch=(v,min)=>toHex(v.slice(0,3).map(n=>min<0?.5+n*.5:n))
export function gradeWidget(f,value,enabled,mode){
 const lo=f.UIMin??0,hi=f.UIMax??2,hsv=asHSV(value,lo),rgb=mode==='RGB',v=rgb?value:hsv
 const names=rgb?'RGBY':'HSVY',angle=hsv[0]*Math.PI/180,dist=50*hsv[1]
 let html='<div class="ddGrade"><div class="ddColorModes">'
 for(const m of ['RGB','HSV'])html+='<button type="button" data-dd-mode="'+m+'" aria-pressed="'+(m===mode)+'">'+m+'</button>'
 html+='</div><div class="ddWheel" data-dd-wheel title="色相和饱和度" aria-label="'+esc(f.category+' '+f.label)+' 色轮" style="--px:'+(50+dist*Math.cos(angle))+'%;--py:'+(50-dist*Math.sin(angle))+'%"><i></i></div>'
 for(let i=0;i<4;i++){
  const k=names[i],label=esc(f.category+' '+f.label+' '+k)
  const attrs='data-dd-vector="'+i+'" data-dd-mode-name="'+mode+'" aria-label="'+label+'" '+(enabled?'':'disabled')
  const min=!rgb&&i<2?0:lo,max=!rgb&&i===0?360:!rgb&&i===1?1:hi
  html+='<div class="ddComponent"><b>'+k+'</b><input type="range" '+attrs+' min="'+min+'" max="'+max+'" step="any" value="'+v[i]+'"><input type="number" '+attrs+' step="any" value="'+(+v[i].toFixed(5))+'"></div>'
 }
 return html+'</div>'
}
