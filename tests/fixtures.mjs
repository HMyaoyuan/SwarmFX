// Small original model and cache fixtures. Coordinates are intentionally asymmetric.
const text=s=>new TextEncoder().encode(s)
function gltf(binary){
 const a=new Float32Array([0,0,0,1,0,0,0,2,0,0,1,0,0,0,0,0,2]),bin=Buffer.from(a.buffer)
 const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'Triangle',mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:bin.length,...(!binary?{uri:'data:application/octet-stream;base64,'+bin.toString('base64')}:{})}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:8},{buffer:0,byteOffset:44,byteLength:24}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,2,0]},{bufferView:1,componentType:5126,count:2,type:'SCALAR',min:[0],max:[1]},{bufferView:2,componentType:5126,count:2,type:'VEC3'}],animations:[{name:'Slide',samplers:[{input:1,output:2,interpolation:'LINEAR'}],channels:[{sampler:0,target:{node:0,path:'translation'}}]}]}
 let json=JSON.stringify(doc)
 if(!binary)return text(json)
 const payload=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4,' '))
 const words=(...v)=>Buffer.from(new Uint32Array(v).buffer)
 return Buffer.concat([words(0x46546c67,2,28+payload.length+bin.length,payload.length,0x4e4f534a),payload,words(bin.length,0x004e4942),bin])
}
export const models={
 glb:gltf(true),gltf:gltf(false),
 obj:text('o Test\nv 0 0 0\nv 1 0 0\nv 0 2 0\nf 1 2 3\n'),
 ply:text('ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n0 0 0\n1 0 0\n0 2 0\n3 0 1 2\n'),
 stl:text('solid Test\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 2 0\nendloop\nendfacet\nendsolid Test\n'),
 fbx:text(`; FBX 7.4.0 project file
FBXHeaderExtension:  {
\tFBXHeaderVersion: 1003
\tFBXVersion: 7400
}
Objects:  {
\tGeometry: 100, "Geometry::Triangle", "Mesh" {
\t\tVertices: *9 {
\t\t\ta: 0,0,0,1,0,0,0,2,0
\t\t}
\t\tPolygonVertexIndex: *3 {
\t\t\ta: 0,1,-3
\t\t}
\t}
\tModel: 200, "Model::Triangle", "Mesh" {
\t\tVersion: 232
\t}
}
Connections:  {
\tC: "OO",100,200
\tC: "OO",200,0
}
`)
}
export const hjson={header:{version:'1.0',num_frames:3,num_points:2,num_samples:6,num_attrib:3,attrib_name:['P','Cd','id'],attrib_size:[3,3,1]},cache_data:{frames:[{time:0,frame_data:[[0,0,0,1,0,0,1],[1,0,0,0,1,0,2]]},{time:1,frame_data:[[1,2,0,1,0,0,2],[0,4,0,0,0,1,1]]},{time:2,frame_data:[[0,0,0,1,0,0,1],[1,0,0,0,1,0,2]]}]}}
export const geo=['pointcount',2,'attributes',['pointattributes',[[['name','P'],['size',3,'values',['tuples',[[0,1,2],[2,3,4]]]]]]]]

