import { parentPort, workerData } from 'node:worker_threads'
import { createHash } from 'node:crypto'
import { readFile,writeFile } from 'node:fs/promises'
import { Parser } from 'htmlparser2'
import { strToU8,zipSync } from 'fflate'
import { initKf8File,initMobiFile } from '@lingo-reader/mobi-parser'
import { comicImageMime } from './comic'

const {path,format,output,temp}=workerData
const clean=(s:string)=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').trim()
const xml=(s:string)=>clean(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
const chapters:{name:string;body:string}[]=[]
const files:Record<string,Uint8Array>={mimetype:strToU8('application/epub+zip')}
const resources=new Map<string,string>()
let title='',author='',label='',body='',line='',bytes=0,cover=''
function endSection(){
  if(body) {
    if(chapters.length>=3000) throw Error()
    chapters.push({name:label||'Sección '+(chapters.length+1),body})
  }
  body=label=''
}
function flush(heading=false) {
  const text=clean(line)
  line=''
  if(!text)return
  if(body.length>80000) endSection()
  if(heading&&!label)label=text.slice(0,170)
  const tag=heading?'h2':'p'
  body+='<'+tag+'>'+xml(text)+'</'+tag+'>'
}
function addImage(key:string,source:()=>Uint8Array|undefined) {
  if(resources.has(key))return resources.get(key)
  const data=source()
  if(!data||data.length>10*1024*1024)return
  const mime=comicImageMime(data)
  if(!mime)return
  bytes+=data.length
  if(bytes>64*1024*1024||resources.size>=2000)throw Error()
  const file='pic'+resources.size+'.'+mime.slice(6)
  files[file]=data
  resources.set(key,file)
  return file
}
// Never pass source HTML, CSS, scripts or file URLs to the reader.
function markup(source:string,image:(attrs:Record<string,string>)=>string|undefined,fb=false){
  const block=/^(?:p|h[1-6]|div|li|blockquote|section|br|tr|pre|v|subtitle|title|empty-line|text-author)$/
  let skip=0,heading=0,inside=!fb,depth=0
  new Parser({
    onopentag(name,attrs){
      if(++depth>300)throw Error()
      if(skip||['script','style','head','iframe','binary','description'].includes(name)){skip++;return}
      if(name==='body')inside=true
      if(!inside)return
      if(block.test(name))flush(heading>0)
      if(name==='section'||(/^h[12]$/.test(name)&&body.length>2000))endSection()
      if(/^(?:h[1-6]|title|subtitle)$/.test(name))heading++
      if(name==='img'||name==='image'){
        const file=image(attrs)
        if(file){flush();body+='<p><img alt="" src="'+file+'" /></p>'}
      }
    },
    ontext(s){if(inside&&!skip)line+=s},
    onclosetag(name){
      depth--
      if(skip){skip--;return}
      if(!inside)return
      if(block.test(name))flush(heading>0)
      if(/^(?:h[1-6]|title|subtitle)$/.test(name))heading--
      if(name==='body'){flush();inside=false}
    }
  },{xmlMode:fb,recognizeSelfClosing:true}).end(source)
  flush()
  endSection()
}
function decode(data:Buffer){
  if(data[0]===255&&data[1]===254)return new TextDecoder('utf-16le').decode(data)
  if(data[0]===254&&data[1]===255)return new TextDecoder('utf-16be').decode(data)
  const decl=format==='fb2'&&data.subarray(0,200).toString().match(/<\?xml[^>]+encoding=["']([^"']+)/i)
  if(decl)return new TextDecoder(decl[1]).decode(data)
  try{return new TextDecoder('utf8',{fatal:true}).decode(data)}catch{return new TextDecoder('windows-1252').decode(data)}
}
function fictionBook(s:string){
  const binaries=new Map<string,string>()
  const tags:string[]=[]
  let binary='',imageId='',coverId='',valid=false
  new Parser({
    onopentag(tag,attrs){
      if(!tags.length&&tag==='FictionBook')valid=true
      if(tags.length>300)throw Error()
      if(tag==='binary'){binary='';imageId=attrs.id}
      if(tag==='image'&&tags.includes('coverpage'))coverId=(attrs['l:href']||attrs['xlink:href']||'').slice(1)
      tags.push(tag)
    },
    ontext(t){
      if(tags.at(-1)==='binary')binary+=t
      if(tags.includes('title-info')){
        if(tags.at(-1)==='book-title')title+=t
        if(tags.includes('author')&&t.trim())author+=t.trim()+' '
      }
    },
    onclosetag(tag){if(tag==='binary'&&imageId)binaries.set(imageId,binary);tags.pop()}
  },{xmlMode:true}).end(s)
  if(!valid)throw Error()
  const get=(id:string)=>addImage(id,()=>Buffer.from(binaries.get(id)||'','base64'))
  if(coverId)cover=get(coverId)||''
  markup(s,a=>get((a['l:href']||a['xlink:href']||a.href||'').slice(1)),true)
}
class ProtectedBook extends Error {}
async function kindle(data:Buffer) {
  if(data.toString('ascii',60,68)!=='BOOKMOBI')throw Error()
  const count=data.readUInt16BE(76)
  const offsets=Array.from({length:count},(_,i)=>data.readUInt32BE(78+i*8))
  offsets.push(data.length)
  if(count<2||offsets[0]<78+count*8)throw Error()
  const start=offsets[0]
  let kf8=false
  for(let i=0;i<count;i++){
    const p=offsets[i]
    if(p>=offsets[i+1])throw Error()
    if(i===0||data.toString('ascii',offsets[i-1],offsets[i-1]+8)==='BOUNDARY'){
      if(data.toString('ascii',p+16,p+20)!=='MOBI')throw Error()
      if(data.readUInt16BE(p+12)!==0)throw new ProtectedBook()
      if(data.readUInt32BE(p+4)>40*1024*1024)throw Error()
      kf8 ||= data.readUInt32BE(p+36)>=8
    }
  }
  const first=data.readUInt32BE(start+108)
  const image=(a:Record<string,string>)=>{
    const ref=(a.src||a['xlink:href']||'').match(/^kindle:embed:([0-9a-v]+)/i)
    const index=first+(ref?parseInt(ref[1],32):Number(a.recindex))-1
    if(!Number.isInteger(index)||index<1||index>=count)return
    return addImage(String(index),()=>data.subarray(offsets[index],offsets[index+1]))
  }
  // The pinned KF8 parser's loadChapter also resolves external styles and
  // writes files. Take only the assembled chapter text, then rebuild safe XHTML.
  if(kf8){
    const doc=await initKf8File(data,temp)
    for(const chapter of doc.getSpine())markup(doc['loadText'](chapter),image)
    const meta=doc.getMetadata()
    title=meta.title;author=meta.author.join(', ')
  }else{
    const doc=await initMobiFile(data,temp)
    for(const chapter of doc.getSpine())markup(chapter.text,image)
    const meta=doc.getMetadata()
    title=meta.title;author=meta.author.join(', ')
  }
}
async function convert(){
  const data=await readFile(path)
  if(!data.length||data.length>100*1024*1024)throw Error()
  if(format==='txt'){
    const text=decode(data)
    if(text.includes('\0'))throw Error()
    for(const part of text.split(/\r\n?|\n/)){
      const heading=/^(cap[ií]tulo|chapter|parte|libro)\s+\S+/i.test(part.trim())&&part.length<150
      if(heading)endSection()
      line=part;flush(heading)
    }
    endSection()
  }else if(format==='fb2')fictionBook(decode(data))
  else await kindle(data)
  if(!chapters.length)throw Error()
  const id=createHash('sha256').update(data).digest('hex')
  const put=(name:string,text:string)=>{files[name]=strToU8('<?xml version="1.0" encoding="UTF-8"?>'+text)}
  put('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
  const html=(name:string,text:string)=>'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>'+xml(name)+'</title></head><body>'+text+'</body></html>'
  let manifest='',spine='',nav=''
  chapters.forEach((c,i)=>{
    const key='c'+i
    put(key+'.xhtml',html(c.name,c.body))
    manifest+='<item id="'+key+'" href="'+key+'.xhtml" media-type="application/xhtml+xml"/>'
    spine+='<itemref idref="'+key+'"/>'
    nav+='<li><a href="'+key+'.xhtml">'+xml(c.name)+'</a></li>'
  })
  for(const file of resources.values()) manifest+='<item id="'+file+'" href="'+file+'" media-type="image/'+file.split('.')[1]+'"'+(file===cover?' properties="cover-image"':'')+'/>'
  put('nav.xhtml',html('Índice','<nav epub:type="toc"><ol>'+nav+'</ol></nav>'))
  put('book.opf','<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:sha256:'+id+'</dc:identifier><dc:title>'+xml(title||'')+'</dc:title><dc:creator>'+xml(author||'')+'</dc:creator><dc:language>und</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>'+manifest+'</manifest><spine>'+spine+'</spine></package>')
  // Stable output allows the existing duplicate detector to match renamed files.
  const bytes=zipSync(files,{level:0,mtime:new Date(2000,0,1)})
  if(bytes.length>100*1024*1024)throw Error()
  await writeFile(output,bytes,{flag:'wx'})
}
convert().then(()=>parentPort!.postMessage({ok:true}),e=>parentPort!.postMessage({
  error:e instanceof ProtectedBook?'El libro está protegido con DRM.':'No se pudo convertir el libro. Revisa el formato y el contenido.'
}))
