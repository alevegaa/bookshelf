import { createHash, randomUUID } from 'node:crypto'
import { lstat, readFile, readdir, realpath, rename, writeFile } from 'node:fs/promises'
import { extname, isAbsolute, join, relative, sep } from 'node:path'
import { importFormats, type FolderCommand, type Scan, type ImportResult } from './types'
import type { Library } from './library'

interface Folder { id:string; path:string; seen:string[] }
const native=(path:string)=>process.platform==='win32'?path.toLowerCase():path
// Folder permissions belong to this device, never to a restored catalog.
// The renderer can only select opaque IDs from a fresh scan.
export class FolderInbox {
  private pending:Promise<unknown>=Promise.resolve()
  constructor(private home:string,private library:Library){}
  run(command:FolderCommand, chosen?:string){
    const task=this.pending.then(()=>this.perform(command,chosen))
    this.pending=task.catch(()=>{})
    return task
  }
  private async perform(command:FolderCommand,chosen?:string){
    const file=join(this.home,'folders.json')
    let folders:Folder[]=[]
    try{folders=JSON.parse(await readFile(file,'utf8'))}catch(e){
      if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e
    }
    const root=await realpath(join(this.home,'library'))
    function allowed(path:string){
      const rel=relative(root,path)
      return isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep)
    }
    if(command.type==='choose'&&chosen){
      const path=await realpath(chosen)
      if(!allowed(path))throw new Error('Selecciona una carpeta fuera de la biblioteca interna.')
      if(!folders.some(f=>native(f.path)===native(path)))folders.push({id:randomUUID(),path,seen:[]})
    }
    if(command.type==='remove')folders=folders.filter(f=>f.id!==command.id)
    const scan:Scan & {result?:ImportResult}={folders:[],found:[]}
    const selected=new Set(command.type==='import'||command.type==='ignore'?command.ids:[])
    const importing:{id:string;folder:Folder;path:string}[]=[]
    for(const f of folders){
      const item={id:f.id,path:f.path,offline:false}
      scan.folders.push(item)
      try{
        if(!allowed(f.path)||native(await realpath(f.path))!==native(f.path))throw Error()
        const seen=new Set(f.seen)
        const current:string[]=[]
        for(const entry of await readdir(f.path,{withFileTypes:true})){
          const name=entry.name
          if(!entry.isFile()||name.startsWith('.')||!importFormats.some(ext=>'.'+ext===extname(name).toLowerCase()))continue
          const path=join(f.path,name)
          const stat=await lstat(path).catch(()=>null)
          if(!stat?.isFile()||!stat.size)continue
          const id=createHash('sha256').update(JSON.stringify([f.id,name,stat.size,stat.mtimeMs])).digest('hex')
          if(seen.has(id)||command.type==='ignore'&&selected.has(id)){current.push(id);continue}
          if(command.type==='import'&&selected.has(id))importing.push({id,folder:f,path})
          scan.found.push({name,id,folder:f.id})
        }
        f.seen=current
      }catch{item.offline=true}
    }
    if(command.type==='import'){
      const errors:string[]=[],duplicates:ImportResult['duplicates']=[]
      for(const entry of importing){
        if(!await lstat(entry.path).then(s=>s.isFile()).catch(()=>false)||
          native(await realpath(entry.path))!==native(entry.path))continue
        const result=await this.library.import([entry.path])
        if(!result.errors.length){
          entry.folder.seen.push(entry.id)
          scan.found=scan.found.filter(item=>item.id!==entry.id)
        }
        errors.push(...result.errors)
        duplicates.push(...result.duplicates)
      }
      scan.result={books:this.library.list(),collections:this.library.listCollections(),duplicates,errors}
    }
    if(command.type!=='scan'){
      const temp=file+'.'+randomUUID()
      await writeFile(temp,JSON.stringify(folders),{mode:0o600,flag:'wx'})
      await rename(temp,file)
    }
    return scan
  }
}
