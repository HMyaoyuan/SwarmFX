// Read the engine locally at build time. Only the extracted editor settings ship.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const root=process.env.UE59_ENGINE||'E:/UEWork/UnrealEngine-5.9.0-release/Engine'
const read=p=>fs.readFileSync(root+'/'+p,'utf8').replaceAll('\r','')
const editor=p=>read('Source/Editor/'+p).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'')
const ini=read('Config/BaseEditorPerProjectUserSettings.ini')
const section=k=>ini.split('['+k+']')[1].split('\n[')[0]
const asNumbers=re=>[...ini.matchAll(re)].map(m=>+m[1])
function layout(path,needle){
 const s=editor(path),i=s.indexOf(needle)
 assert.ok(i>0,needle)
 const t=s.slice(i,s.indexOf(';',i))
 return {id:t.match(/^[\w.]+/)[0],coefficients:[...t.matchAll(/SetSizeCoefficient\(\s*([\d.]+)/g)].map(m=>+m[1]),tabs:[...t.matchAll(/->AddTab\(\s*(?:\w+::)*(\w+)\s*,\s*ETabState::(\w+)/g)].map(m=>[m[1],m[2]])}
}
const layouts={
 material:layout('MaterialEditor/Private/MaterialEditorModes.cpp','Standalone_MaterialEditor_Layout_v'),
 animation:layout('AnimationEditor/Private/AnimationEditorMode.cpp','Standalone_AnimationEditor_Layout_v'),
 mesh:layout('SkeletalMeshEditor/Private/SkeletalMeshEditorMode.cpp','Standalone_SkeletalMeshEditor_Layout_v')
}
const [id,raw]=read('Config/Layouts/DefaultLayout.ini').split('\n').find(l=>l.startsWith('LevelEditor_Layout_v')).split(/=(.*)/)
const [main,,side]=JSON.parse(raw.replaceAll('(','{').replaceAll(')','}')).Areas[0].Nodes
const sizes=n=>[n,...n.Nodes].map(v=>v.SizeCoefficient)
layouts.level={id,main:sizes(main),side:sizes(side)}
const shortcuts={}
for(const [,cls,key,shift,ctrl,alt] of section('MaterialEditorSpawnNodes').matchAll(/^\+Node=\(Class=\/Script\/Engine.MaterialExpression(\w+) Key=(\w+) Shift=(\w+) Ctrl=(\w+) Alt=(\w+)\)/gm)){
 shortcuts[(ctrl==='true'?'Ctrl+':'')+(shift==='true'?'Shift+':'')+(alt==='true'?'Alt+':'')+({One:1,Two:2,Three:3,Four:4}[key]||key)]=cls
}
const expressions={}
for(const n of new Set([...Object.values(shortcuts),'Fresnel','Subtract'])){
 const p='Source/Runtime/Engine/Public/Materials/MaterialExpression'+n+'.h'
 if(!fs.existsSync(root+'/'+p))continue
 const t=read(p).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'')
 expressions[n]={inputs:[...t.matchAll(/\bFExpressionInput\s+(\w+)\s*;/g)].map(m=>m[1]),defaults:Object.fromEntries([...t.matchAll(/\bfloat\s+(\w+)\s*=\s*([-\d.]+)f?\s*;/g)].map(m=>[m[1],+m[2]]))}
}
const seq=section('LevelSequenceEditor SequencerSettings')
const seqKeys=Object.fromEntries([...editor('Sequencer/Private/SequencerCommands.cpp').matchAll(/UI_COMMAND\(\s*(\w+),.*?FInputChord\(([^)]*?EKeys::\w+)\)/g)].map(([,name,c])=>[name,c.replaceAll(/(?:EModifierKey|EKeys)::|\s/g,'').replaceAll(/[,|]/g,'+')]))
const sequencer={width:+editor('Sequencer/Private/SSequencer.h').match(/DefaultOutlinerWidth\s*=\s*(\d+)/)[1],pad:+seq.match(/ZeroPadFrames=(\d+)/)[1],jump:+editor('Sequencer/Private/SequencerSettings.cpp').match(/JumpFrameIncrement\s*=\s*FFrameNumber\((\d+)/)[1],keys:seqKeys}
const thumbnail=editor('MovieSceneTools/Private/MovieSceneToolsUserSettings.cpp')
sequencer.thumbnailSize=thumbnail.match(/ThumbnailSize\s*=\s*FIntPoint\((\d+),\s*(\d+)\)/).slice(1).map(Number)
sequencer.thumbnailsEnabled=/bDrawThumbnails\s*=\s*true/.test(thumbnail)
const speeds=[...editor('Persona/Private/AnimViewportPlaybackCommands.cpp').matchAll(/"PlaybackSpeed_x([\d.]+)"/g)].map(m=>+m[1])
const snap={move:asNumbers(/^\.DecimalGridSizes=([\d.]+)/gm),rotate:asNumbers(/^\.CommonRotGridSizes=([\d.]+)/gm),scale:asNumbers(/^\.ScalingGridSizes=([\d.]+)/gm)}
assert.equal(Object.keys(shortcuts).length,21)
assert.ok(speeds.length&&Object.keys(seqKeys).length>10&&Object.values(layouts).slice(0,3).every(l=>l.coefficients.length>=4))
fs.writeFileSync('src/workspace-profile.json',JSON.stringify({layouts,shortcuts,expressions,sequencer,speeds,snap},null,2)+'\n')
console.log('UE workspace settings:',Object.values(layouts).map(l=>l.id).join(', '))
