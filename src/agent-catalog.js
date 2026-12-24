// Public, small discovery sections. Keep examples executable on --preset basic.
export const limits={
 render:{pngSamples:[1,12],sidePixels:[64,1920],sheetPixels:16777216,mp4Fps:[1,240],mp4EvenSize:true,inspectSamplesPerEmitter:[0,8]},
 emitters:24,actionsPerBatch:100,durationSeconds:[1,60],projectMiB:128,assets:200,materials:96,materialNodes:128,levels:32,
 actorsPerLevel:300,tracksPerLevel:512,keysPerLevelTrack:2000,particleTracks:96,keysPerParticleTrack:256,sequenceFps:[24,25,30,48,50,60,120,240],
 assetFormats:{model:['glb','obj','fbx','stl','ply'],texture:['png','jpg','jpeg','webp'],cache:['geo','hjson']}
}
export const workflow={
 target:'SwarmFX .swarmfx.json · Node.js 22+ · local CLI or bound stdio MCP. Browser interaction is optional for human review.',
 guide:'https://vfx.swarming.cn/llms.txt',
 newProject:'init shot.swarmfx.json --preset basic',
 initPresets:['basic','layered','stack','impact','production','galaxy','orb','fire','smoke','shards','ribbons'],
 stackDemo:'init shot.swarmfx.json --preset stack starts with built-ins and scripts interleaved. Read stack --emitter em1, then move one row with stackMove. See /stack for the schema.',
 layeredDemo:'init shot.swarmfx.json --preset layered. One emitter, two moving curl fields, lifetime weighting, shared User.Energy.Curve and delayed expansion. Review light at 108, size at 112, motion at 118.',
 refinement:['Read --summary and stack before adding emitters. Name the visual job of each emitter. Check sharedCurveUsers and preserve manual work.','Use op:layer inside one emitter for separate motion scales, lifetime weighting and shading. Use a new emitter for a distinct source, renderer or event. Explain its role.','Judge silhouette first. Key changes in timing, inspect neighboring frames and compare one contribution at a time. Remove unhelpful complexity.','render shot.swarmfx.json --around 108 --compare em1/grain --width 480 --height 270 --out review.png. Left is full, right bypasses one instance. Pixel differences do not rate quality.','Use op:layerKey for one private key. Set frame for Engine.Time and at for normalized age. Use curveKey explicitly when changing a shared channel. Report why, where and which controls remain editable.'],
 impactDemo:'init scene.swarmfx.json --preset impact creates a six-second two-camera example. Try inspect at 2.7 s and render --range 0:6 --fps 60. The actor impact uses material M_impact.',
 existingProject:'read shot.swarmfx.json --summary',
 discovery:['/limits','/stack','/layers','/fields','/pipeline','/production/actions','/production/actors','/production/actorRanges','/vfx','/workflow/sequenceExample'],
 write:'Write an array to edits.json. Use apply with --revision from read, --actions edits.json and --dry-run, then repeat without --dry-run. Re-read after a conflict.',
 verify:'check validates the file. Use render shot.swarmfx.json --time 0.5,1,1.5 --out review.png to inspect frames, then return the absolute project path.',
 coordinates:'Level uses centimeters, Z up. The particle simulation has local units, Y up. Level maps local (x,y,z) to (100x,-100z,100y) cm before actor transforms. Imported meshes are centered and scaled to 2.4 scene units on the longest axis.',
 sequence:'Use levelTrack for Level actors, cameraCut for camera changes and track for Niagara properties. Times are seconds. Use --frame with the project FPS. The first camera cut applies at its time.',
 preview:'render defaults to the active Level and camera cuts. Before the first cut it uses the editor camera. --camera ID locks one camera. --view particles isolates the particle pass. Each additional time adds a tile in the same PNG.',
 video:'render shot.swarmfx.json --range 0:6 --fps 60 --output demo.mp4. Start inclusive and end exclusive, seconds. CLI only, needs FFmpeg with libx264. --out and --output are equivalent.',
 inspect:'inspect shot.swarmfx.json --time 2.6 --particles --performance. Limit the readback with --emitter em1 --samples 1. Counts and bounds come from GPU storage, not an estimate from the configured spawn rate. swarmfx_inspect exposes the same operation over stdio.',
 refraction:'Translucent materials can use ue.Material.RefractionMethod with RM_INDEX_OF_REFRACTION (IOR 1 = no shift), RM_INDEX_OF_REFRACTION_FROM_F0, RM_PIXEL_NORMAL_OFFSET (needs a normal map) or RM_2D_OFFSET (RG). Use Output.refraction. RM_NONE is the default. Scene color and depth are sampled in the Level, not the isolated particle pass.',
 shockwave:'One action adds a sphere, M_<id> material and 3 size tracks to the active Level. Use a new id. x/y/z and radius in cm, time and duration in seconds, strength from -2 to 2, gain from 0 to 1000. Adjust strength, gain and tint with materialValue.',
 shockwaveExample:[{op:'shockwave',id:'impact',x:0,y:0,z:160,time:1,duration:.8,radius:300,strength:.32,tint:'#66dbff',gain:4}],
 sequenceExample:[
  {op:'set',id:'em1',values:{rate:1000,size:4,glow:1.25}},
  {op:'actor',id:'cine',values:{x:725,y:-670,z:455,rz:137,ry:-14,fov:36}},
  {op:'cameraCut',id:'cine',time:0},
  {op:'levelTrack',id:'fx',prop:'x',mode:'linear',keys:[[0,-180],[1,0],[1.5,120]]},
  {op:'levelTrack',id:'grade',prop:'bloom',mode:'smooth',keys:[[0,.15],[1,.8],[1.5,.15]]}
 ]
}
