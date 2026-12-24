// IDs are stable across versions. Binary data is loaded per folder, not with the editor.
export const folders={fire:'火焰与烟雾',impact:'火花与冲击',energy:'能量与法阵',trail:'刀光与拖尾',glow:'光晕与星芒',lens:'镜头与光束',field:'噪声与流场',mask:'渐变与遮罩'}
const sets=[
 ['smoke',10,'fire','烟雾 烟尘 雾气 smoke dust fog','normal'],['flame',6,'fire','火苗 火焰 烈焰 flame fire'],['fire',2,'fire','燃烧 火焰 fire'],
 ['spark',7,'impact','火花 火星 飞溅 spark hit'],['muzzle',5,'impact','枪口焰 枪火 冲击 muzzle flash'],
 ['dirt',3,'impact','泥土 碎屑 尘土 dirt debris','normal'],['scorch',3,'impact','灼痕 弹痕 爆炸 scorch','normal'],['scratch',1,'impact','划痕 破碎 scratch','normal'],
 ['circle',5,'energy','圆环 冲击波 光圈 circle shockwave ring'],['magic',5,'energy','魔法 法术 法阵 magic spell'],['twirl',3,'energy','旋涡 漩涡 旋风 twirl vortex'],['symbol',2,'energy','符文 符号 法阵 symbol rune'],
 ['slash',4,'trail','刀光 斩击 剑气 slash arc'],['trace',7,'trail','拖尾 尾迹 速度线 trace trail streak'],
 ['star',9,'glow','星芒 闪烁 星光 star sparkle'],['light',3,'glow','光晕 光斑 light glow'],['flare',1,'glow','耀斑 光晕 flare'],
 ['window',4,'glow','窗影 遮光片 window cookie'],['effect',4,'lens','镜头耀斑 光效 lens flare'],['spotlight',8,'lens','聚光灯 光束 灯光遮罩 spotlight beam cookie']
]
export const textures=sets.flatMap(([stem,count,folder,tags,blend='add'])=>Array.from({length:count},(_,i)=>{
 const hd=folder==='lens',key=stem+'_'+(hd?i+1:String(i+1).padStart(2,'0'))
 return {key,folder,tags,title:tags.split(' ')[0]+' '+(i+1),name:'T_FX_'+stem[0].toUpperCase()+key.slice(1),channel:'A',size:hd?1024:512,source:hd?'RPicster':'Kenney',blend}
}))
for(const [key,title,channel,tags] of [
 ['Clouds','云噪声','R','烟云 溶解 云雾 fbm noise clouds'],['Turbulence','湍流','R','翻滚 扰动 火焰 turbulence noise'],['Cells','细胞','R','晶格 泰森多边形 细胞 voronoi cells'],['Cracks','裂纹','R','裂缝 雷电 闪电 lightning cracks'],['Streaks','纵向流纹','R','光柱 速度线 条纹 streaks'],['Flow','卷曲流场','RG','流向 扭曲 扰动 噪声 curl noise distortion flow'],
 ['SoftDisc','柔光圆斑','A','渐变 柔光 soft disc gradient'],['SoftRing','冲击圆环','A','圆形 圆环 冲击波 shockwave ring'],['BeamMask','光束截面','A','光束 激光 beam laser'],['TrailMask','拖尾衰减','A','丝带 拖尾 trail ribbon'],['Ramp','线性渐变','R','渐变 横向 ramp gradient'],['Radial','径向渐变','R','渐变 圆形 radial gradient']
]){
 const folder=['SoftDisc','SoftRing','BeamMask','TrailMask','Ramp','Radial'].includes(key)?'mask':'field'
 textures.push({key,folder,tags,title,name:'T_FX_'+key,channel,size:512,source:'SwarmFX',blend:'add'})
}
textures.push({key:'ShockAtlas',name:'T_FX_ShockAtlas',title:'爆破序列 4×4',folder:'mask',tags:'冲击波 爆炸 序列帧 图集 flipbook explosion shockwave atlas',channel:'A',size:1024,source:'SwarmFX',blend:'add',columns:4,rows:4})
export const textureByKey=new Map(textures.map(t=>[t.key,t]))
export const assetKey=k=>'sfx_'+k
export const textureAsset=t=>({id:assetKey(t.key),library:t.key,name:t.name,kind:'texture',file:t.key+'.png',...(t.channel!=='A'?{linear:true}:{})})
export const masters=[
 ['Master','通用特效 · 叠加','主贴图、独立遮罩、RG 流场和溶解噪声。支持 A / R 选通、分层平移、亮边和粒子颜色。','magic_05'],
 ['MasterAlpha','通用特效 · 半透明','烟尘与半透明网格。可选主图通道、遮罩权重、流场、动态溶解和边缘色。','smoke_06'],
 ['Flipbook','序列帧动画','按行从左上角播放。可设置列数、行数、帧率和起始帧。','ShockAtlas'],
 ['Sprite','通用粒子','透明通道、粒子颜色、发光和透明度。适合火花、光斑与能量弹。','spark_03'],
 ['Smoke','柔烟','低频噪声滚动，软化烟尘的轮廓。使用半透明混合。','smoke_07'],
 ['Fire','火焰','双层滚动湍流，控制火焰的内焰与外焰颜色。','flame_05'],
 ['Dissolve','边缘溶解','以噪声侵蚀网格表面。可调阈值、亮边宽度、边缘发光。','Clouds'],
 ['Distortion','折射与 UV 扭曲','用 RG 流场扭曲主纹理，并在关卡中按遮罩偏移场景颜色。可调强度和方向。','magic_03'],
 ['Shield','能量护盾','菲涅耳边缘叠加滚动细胞纹理。适合护盾和全息外壳。','Cracks'],
 ['Trail','能量拖尾','沿 U 方向滚动的拉丝纹理和尾部遮罩。适合条带网格。','TrailMask'],
 ['Beam','激光束','中心白热，外沿染色。用噪声和脉冲驱动亮度。','BeamMask'],
 ['Ring','冲击波','可调半径、宽度和软度的程序化圆环。用噪声打破边界。','Turbulence'],
 ['Fresnel','菲涅耳辉光','可调边缘范围和强度，适合网格高亮、法器与能量球。','SoftDisc']
].map(([key,title,description,cover])=>({key,title,description,cover,name:'M_FX_'+key}))
export const variants=[
 ['Void','虚空漩涡','Master','twirl_03',{tint:'#934aff',edge:'#73e4ff',cut:.36,width:.09,strength:.16,gain:3.4}],
 ['Disintegrate','熔蚀碎片','MasterAlpha','dirt_02',{tint:'#532d20',edge:'#ff6718',cut:.42,width:.13,gain:1.6,edgeGain:5}],
 ['Aurora','极光流纱','Master','Streaks',{tint:'#44ffd3',red:1,maskAmount:1,strength:.32,speedU:.1,speedV:.19,gain:2.8}],
 ['Detonation','爆破光环','Flipbook','ShockAtlas',{tint:'#ff812a',fps:20,gain:4}],
 ['Embers','余烬火星','Sprite','spark_04',{tint:'#ff6a15',gain:5}],
 ['IceStar','冰晶星芒','Sprite','star_06',{tint:'#73dfff',gain:4}],
 ['Arc','月牙斩击','Sprite','slash_03',{tint:'#5fbfff',gain:3}],
 ['Muzzle','枪口闪光','Sprite','muzzle_02',{tint:'#ffa321',gain:6}],
 ['Dust','扬尘','Smoke','smoke_04',{tint:'#c59868',gain:1.1,opacity:.7}],
 ['Mist','冷雾','Smoke','smoke_10',{tint:'#8fb9d6',gain:1.25,opacity:.55}],
 ['BlueFire','蓝焰','Fire','flame_02',{tint:'#1464ff',hot:'#8bffff',gain:4}],
 ['Portal','奥术传送门','Distortion','twirl_02',{tint:'#b151ff',strength:.11}],
 ['Burn','燃烧消散','Dissolve','Turbulence',{edge:'#ff4c04',width:.08,gain:7}],
 ['Frost','冰裂溶解','Dissolve','Cells',{edge:'#5ceaff',width:.045,cut:.42}],
 ['Plasma','等离子护盾','Shield','Cracks',{tint:'#9458ff',gain:3}],
 ['Blade','剑刃残影','Trail','TrailMask',{tint:'#2cdbff',gain:3.2}],
 ['Laser','赤红激光','Beam','BeamMask',{tint:'#ff1828',gain:4}],
 ['Pulse','青色冲击波','Ring','Turbulence',{tint:'#57f8ff',radius:.74,width:.06}],
 ['Hologram','全息轮廓','Fresnel','SoftDisc',{tint:'#5ceaff',power:3,gain:2.4}]
].map(([key,title,parent,cover,values])=>({key,title,parent,cover,values,name:'MI_FX_'+key,description:masters.find(m=>m.key===parent).description}))
export const materialByKey=new Map([...masters,...variants].map(m=>[m.key,m]))
export const materialId=k=>'sfx_mat_'+k
export const vfxCatalog={folders,textures,masters,variants,
 targets:{sprite:'key + emitter，应用原图到指定的精灵渲染器',texture:'key，将 PNG 加入本机工程',sample:'key + material，新建采样节点，可选 x、y。指定 node 则替换现有采样或实例参数',material:'key，可选 actor，创建或复用 sfx_mat_<key> 和全部贴图依赖'},
 examples:[
 {op:'vfx',key:'smoke_07',target:'sprite',emitter:'em1'},
 {op:'vfx',key:'Dissolve',target:'material',actor:'inner'},
 {op:'vfx',key:'BlueFire',target:'material'},
 {op:'vfx',key:'flame_04',target:'sample',material:'sfx_mat_BlueFire',node:'mainTex'},
 {op:'materialOverride',id:'sfx_mat_BlueFire',node:'gain',value:5},
 {op:'vfx',key:'Flow',target:'sample',material:'rim',x:-1024,y:480},
 {op:'vfx',key:'Clouds',target:'texture'}
]}
