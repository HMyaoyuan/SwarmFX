import profile from './editor-profile.json' with {type:'json'}
const w=profile.weights
const words=s=>s.trim().toLowerCase().split(/\s+/).filter(Boolean)
// FNiagaraEditorUtilities::DoesItemMatchFilterText / GetWeightForItem.
// SItemSelector keeps the earlier item when suggestions have equal weight.
export function scoreAction(query,name,keywords='',categories=[],alternate=''){
 const terms=words(query),display=words(name),key=words(keywords),cat=categories.map(c=>c.toLowerCase()),text=terms.join(' ')
 if(!terms.length)return 0
 const hits=terms.filter(t=>name.toLowerCase().includes(t)).length
 if(hits<terms.length/2&&!display.join('').includes(text)&&!key.some(k=>terms.some(t=>k.includes(t)))&&!cat.some(k=>k.includes(text))&&!alternate.toLowerCase().includes(text))return null
 const list=(items,weight,first=1)=>{
   let score=0,count=0,consecutive=0,previous=-1
   terms.forEach((t,i)=>{
     const bonus=items.includes(t)?w.EqualsBonusWeightMultiplier:items.some(k=>k.startsWith(t))?w.StartsWithBonusWeightMultiplier:0
     if(!bonus)return
     score+=bonus*weight*(i===0?first:1)
     count++
     if(i===previous+1)consecutive++
     previous=i
   })
   if(!count)return 0
   return Math.max(0,score-items.join('').length*terms.length*w.ShorterWeight)+(count*weight)**2+(consecutive*weight)**w.ConsecutiveMatchExponent+(text===items.join(' ')?weight**w.WholeMatchExponent:0)
 }
 return list(display,w.DisplayNameWeight,w.DisplayNameArrayFirst)+list(words(alternate),w.DisplayNameWeight,w.AlternameNameArrayFirst)+list(key,w.KeywordWeight)+list([...cat,...display],w.CategoryWeight,w.CategoryDisplayNameArrayFirst)
}
