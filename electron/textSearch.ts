// Preserve offsets into the original text so accents and line breaks do not
// change either the excerpt or the EPUB location selected by the user.
export interface Snippet {before:string;match:string;after:string}
function fold(text:string,indices?:number[]) {
  let out='', i=0,space=false
  for (const point of text){
    let part=point.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    if (/\s/u.test(part)){
      part=space?'':' '
      space=true
    }else if(part)space=false
    out+=part
    if(indices)for(let k=0;k<part.length;k++)indices.push(i)
    i+=point.length
  }
  indices?.push(text.length)
  return out
}

export function makeMatcher(query:string){
  const needle=fold(query).trim()
  if(!needle)throw new Error('Escribe una palabra o frase.')
  return function matches(text:string,found:(snippet:Snippet,start:number,end:number)=>void,limit:number){
    if(!text)return 0
    // Most sections have no matches. Avoid building a per-character index
    // until the fast, native normalization pass has found a candidate.
    const simple=text.normalize('NFD').replace(/\p{M}/gu,'').replace(/\s+/gu,' ').toLowerCase()
    if(!simple.includes(needle))return 0
    const index:number[]=[]
    const normalized=fold(text,index)
    let count=0
    for(let i=normalized.indexOf(needle);i>=0;i=normalized.indexOf(needle,i+needle.length)){
      if(count++>=limit)continue
      const start=index[i],end=index[i+needle.length]
      const clean=(s:string)=>s.replace(/\s+/gu,' ')
      found({before:(start>55?'…':'')+clean(text.slice(Math.max(0,start-55),start)),
        match:clean(text.slice(start,end)),after:clean(text.slice(end,end+72))+(text.length>end+72?'…':'')},start,end)
    }
    return count
  }
}
