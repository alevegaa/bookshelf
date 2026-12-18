// Original synthetic images and RAR archives; no commercial manga assets.
const { deflateSync }=require('node:zlib')
const crc32=buffer=>{
  let crc=-1
  for(const byte of buffer){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  return (crc^-1)>>>0
}
const le=(value,n=4)=>{const b=Buffer.alloc(n);b.writeUIntLE(value,0,n);return b}
const be=value=>{const b=Buffer.alloc(4);b.writeUInt32BE(value);return b}
function png(color,width=480,height=720){
  const chunk=(type,data)=>{const content=Buffer.concat([Buffer.from(type),data]);return Buffer.concat([be(data.length),content,be(crc32(content))])}
  const ihdr=Buffer.concat([be(width),be(height),Buffer.from([8,2,0,0,0])])
  const pixels=Buffer.alloc((width*3+1)*height)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const offset=y*(width*3+1)+1+x*3
    for(let i=0;i<3;i++)pixels[offset+i]=((x>width*.12&&x<width*.88&&y>height*.1&&y<height*.9)?color[i]:(245-i*3))
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
}
function rar4(files){
  const header=(type,flags,body)=>{const bytes=Buffer.concat([Buffer.from([type]),le(flags,2),le(body.length+7,2),body]);return Buffer.concat([le(crc32(bytes)&0xffff,2),bytes])}
  return Buffer.concat([
    Buffer.from([82,97,114,33,26,7,0]),header(0x73,0,Buffer.alloc(6)),
    ...files.flatMap(([name,data])=>{
      const filename=Buffer.from(name)
      const body=Buffer.concat([le(data.length),le(data.length),Buffer.from([3]),le(crc32(data)),le(0),Buffer.from([20,0x30]),le(filename.length,2),le(0x20),filename])
      return [header(0x74,0x8000,body),data]
    }),
    header(0x7b,0,Buffer.alloc(0))
  ])
}
function rar5(files){
  const vint=value=>{const bytes=[];do{bytes.push((value&127)|(value>=128?128:0));value=Math.floor(value/128)}while(value);return Buffer.from(bytes)}
  const block=(...parts)=>{const body=Buffer.concat(parts),data=Buffer.concat([vint(body.length),body]);return Buffer.concat([le(crc32(data)),data])}
  return Buffer.concat([
    Buffer.from([82,97,114,33,26,7,1,0]),block(vint(1),vint(0),vint(0)),
    ...files.flatMap(([name,data])=>{
      const filename=Buffer.from(name)
      return [block(vint(2),vint(2),vint(data.length),vint(4),vint(data.length),vint(0x20),le(crc32(data)),vint(0),vint(0),vint(filename.length),filename),data]
    }),
    block(vint(5),vint(0),vint(0))
  ])
}
function sampleComic(builder=rar4){
  const pages=[png([205,70,70]),png([75,155,100]),png([75,110,205]),png([150,95,170]),png([210,145,70])]
  return {pages,archive:builder([['pages/10.png',pages[4]],['pages/2.png',pages[1]],['pages/1.png',pages[0]],['pages/4.png',pages[3]],['pages/3.png',pages[2]],['readme.txt',Buffer.from('ignored')],['../ignored.png',pages[0]]])}
}
module.exports={png,rar4,rar5,sampleComic}

async function cbz(files, compression='DEFLATE') {
  const Zip = require('jszip')
  const archive = new Zip()
  for (const [name,data] of files) archive.file(name,data,{createFolders:false})
  return archive.generateAsync({type:'nodebuffer',compression})
}
module.exports.cbz = cbz
