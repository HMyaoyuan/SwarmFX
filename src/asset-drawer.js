import {esc,icon,cmd} from './ui.js'
const size=192
const colors={level:'#ee903c',fx:'#28c7ec',mat:'#70bd45',rig:'#d681ed',texture:'#cb6666',cache:'#6099db',model:'#70affc'}
function tile(action,kind,id,name,type){
 return `<button class="wdTile" data-act="${esc(action)}" title="${esc(name)} · ${type}"><span style="--tint:${colors[kind]}"><canvas data-thumb="${kind}" data-key="${esc(id)}" width="${size}" height="${size}" aria-label="${esc(name)} 缩略图"></canvas></span><b>${esc(name)}</b><small>${type}</small></button>`
}
export function assetDrawer(p){
 const w=p.production
 return `<div class="wdBar">${cmd('wdMenu:create','plus','添加','添加','blue')+cmd('wdImport','file-up','导入','导入')+cmd('vfxShelf','library','浏览特效贴图、母材质和实例','特效资源')+cmd('wdPack','package','打包工程','打包工程')}<i class="sep"></i>${icon('folder-open',14)} 内容　/　SwarmFX<div class="grow"></div><label class="searchline">${icon('search',14)}<input type="search" placeholder="搜索资产" aria-label="搜索资产" data-asset-search></label>${cmd('wdDrawer:none','x','关闭内容侧滑菜单')}</div><div class="wdAssets scroll">${w.levels.map(l=>tile('wdLevel:'+l.id,'level',l.id,l.name,'关卡')).join('')}${tile('workspace:niagara','fx','system','NS_'+p.name,'Niagara 系统')}${w.materials.map(m=>tile('wdMat:'+m.id,'mat',m.id,m.name,m.parent?'材质实例':'材质')).join('')}${tile('wdRig','rig','rig','SK_机械翼','骨骼网格体')}${w.assets.map(a=>tile('wdAsset:'+a.id,a.kind,a.id,a.name,({texture:'纹理',model:'网格体',cache:'点缓存'})[a.kind])).join('')}</div>`
}
