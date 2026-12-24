// Public, small discovery sections. Keep examples executable on --preset basic.
export const limits={
 emitters:24,actionsPerBatch:100,durationSeconds:[1,60],projectMiB:128,assets:200,materials:96,materialNodes:128,levels:32,
 actorsPerLevel:300,tracksPerLevel:512,keysPerLevelTrack:2000,particleTracks:96,keysPerParticleTrack:256,sequenceFps:[24,25,30,48,50,60,120,240],
 assetFormats:{model:['glb','obj','fbx','stl','ply'],texture:['png','jpg','jpeg','webp'],cache:['geo','hjson']}
}
export const workflow={
 target:'SwarmFX .swarmfx.json · Node.js 22+ · local CLI or bound stdio MCP. Browser interaction is optional for human review.',
 guide:'https://vfx.swarming.cn/llms.txt',
 newProject:'init shot.swarmfx.json --preset basic',
 existingProject:'read shot.swarmfx.json --summary',
 discovery:['/limits','/fields','/pipeline','/production/actions','/production/actors','/production/actorRanges','/vfx','/workflow/sequenceExample'],
 write:'Write an array to edits.json. Use apply with --revision from read, --actions edits.json and --dry-run, then repeat without --dry-run. Re-read after a conflict.',
 verify:'check validates the file. Use render shot.swarmfx.json --time 0.5,1,1.5 --out review.png to inspect frames, then return the absolute project path.',
 coordinates:'Level uses centimeters, Z up. The particle simulation has local units, Y up. Level maps local (x,y,z) to (100x,-100z,100y) cm before actor transforms. Imported meshes are centered and scaled to 2.4 scene units on the longest axis.',
 sequence:'Use levelTrack for Level actors, cameraCut for camera changes and track for Niagara properties. Times are seconds. Use --frame with the project FPS. The first camera cut applies at its time.',
 preview:'render defaults to the active Level and camera cuts. Before the first cut it uses the editor camera. --camera ID locks one camera. --view particles isolates the particle pass. Each additional time adds a tile in the same PNG.',
 sequenceExample:[
  {op:'set',id:'em1',values:{rate:1000,size:4,glow:1.25}},
  {op:'actor',id:'cine',values:{x:725,y:-670,z:455,rz:137,ry:-14,fov:36}},
  {op:'cameraCut',id:'cine',time:0},
  {op:'levelTrack',id:'fx',prop:'x',mode:'linear',keys:[[0,-180],[1,0],[1.5,120]]},
  {op:'levelTrack',id:'grade',prop:'bloom',mode:'smooth',keys:[[0,.15],[1,.8],[1.5,.15]]}
 ]
}
