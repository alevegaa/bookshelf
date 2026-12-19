const fs=require('node:fs')
const path=require('node:path')
const sizes=[16,32,48,64,128,256]
function render(n) {
 const stride=Math.ceil(n/32)*4
 const b=Buffer.alloc(40+n*n*4+stride*n)
 b.writeUInt32LE(40,0);b.writeInt32LE(n,4);b.writeInt32LE(n*2,8);b.writeUInt16LE(1,12);b.writeUInt16LE(32,14)
 const segments=[[32,45,56,42],[56,42,80,53],[80,53,104,42],[104,42,128,45],[128,45,128,110],[128,110,104,106],[104,106,80,119],[80,119,56,106],[56,106,32,110],[32,110,32,45],[80,53,80,119]]
 const dist=(x,y,[a,b,c,d])=>{const t=Math.max(0,Math.min(1,((x-a)*(c-a)+(y-b)*(d-b))/((c-a)**2+(d-b)**2)));return Math.hypot(x-a-t*(c-a),y-b-t*(d-b))}
 function pixel(x,y){
  if(Math.hypot(Math.max(0,Math.abs(x-80)-43),Math.max(0,Math.abs(y-80)-43))>33)return [0,0,0,0]
  if(x>=101&&x<=119&&y>=42&&y<=91-Math.max(0,7-Math.abs(x-110)))return [115,151,208,255]
  if(segments.some(s=>dist(x,y,s)<3.5))return [248,250,252,255]
  if([[44,62,68,65],[44,77,68,80],[44,92,68,95],[92,65,116,62],[92,80,116,77]].some(s=>dist(x,y,s)<1.6))return [137,155,179,255]
  return [23,30,43,255]
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const sums=[0,0,0,0];for(let j=0;j<4;j++)for(let i=0;i<4;i++){const p=pixel((x+(i+.5)/4)*160/n,(y+(j+.5)/4)*160/n);p.forEach((v,k)=>sums[k]+=v)}
  const [r,g,bl,a]=sums.map(v=>Math.round(v/16));const o=40+((n-1-y)*n+x)*4;b[o]=bl;b[o+1]=g;b[o+2]=r;b[o+3]=a
 }
 return b
}
if (process.platform === 'darwin') {
  require('./mac-icon.cjs')(render, path.join(__dirname, '../resources/icon.icns'))
  return
}
const images = sizes.map(render)
const header=Buffer.alloc(6+16*sizes.length);header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4)
let offset=header.length
sizes.forEach((n,i)=>{const o=6+i*16;header[o]=n===256?0:n;header[o+1]=header[o];header.writeUInt16LE(1,o+4);header.writeUInt16LE(32,o+6);header.writeUInt32LE(images[i].length,o+8);header.writeUInt32LE(offset,o+12);offset+=images[i].length})
fs.mkdirSync(path.join(__dirname,'../resources'),{recursive:true})
fs.writeFileSync(path.join(__dirname,'../resources/icon.ico'),Buffer.concat([header,...images]))
