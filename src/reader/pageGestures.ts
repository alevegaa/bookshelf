// The paper and the space to either side are interactive. A text drag,
// link, input or other native interaction must never turn a page.
type GestureOptions = {
  surface:()=>HTMLElement|null
  paper:()=>DOMRect|null
  activity:()=>void
  turn:(direction:-1|1)=>void
  frame?:()=>Element|null
}
function pageSide(x:number, surface:DOMRect, paper:DOMRect|null):-1|0|1 {
  const edge=Math.min(64,surface.width*.13)
  const inner=paper?Math.min(42,paper.width*.08):0
  const left=Math.min(surface.left+surface.width*.36,Math.max(surface.left+edge,paper?paper.left+inner:surface.left))
  const right=Math.max(surface.right-surface.width*.36,Math.min(surface.right-edge,paper?paper.right-inner:surface.right))
  return x<=left?-1:x>=right?1:0
}

export function attachPageGestures(target:HTMLElement|Document,options:GestureOptions) {
  let start:{x:number;y:number}|null=null
  let dragged=false
  const doc=target.nodeType===9?target as Document:(target as HTMLElement).ownerDocument
  const position=(event:MouseEvent)=>{
    const frame=options.frame?.()?.getBoundingClientRect()
    return {x:event.clientX+(frame?.left||0),y:event.clientY+(frame?.top||0)}
  }
  const pointerDown=(event:Event)=>{
    const e=event as PointerEvent
    if(e.button!==0||!e.isPrimary){start=null;return}
    start=position(e);dragged=false
    if(e.pointerType==='touch')options.activity()
  }
  const pointerMove=(event:Event)=>{
    const e=event as PointerEvent
    options.activity()
    if(start){
      const p=position(e)
      if(Math.hypot(p.x-start.x,p.y-start.y)>6)dragged=true
    }
  }
  const pointerCancel=()=>{start=null;dragged=true}
  const click=(event:Event)=>{
    const e=event as MouseEvent
    const p=position(e)
    const valid=start&&!dragged&&Math.hypot(p.x-start.x,p.y-start.y)<=6
    start=null
    if(!valid||e.defaultPrevented||e.button!==0||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return
    const element=e.target as Element|null
    if(element?.closest?.('a,button,input,textarea,select,label,[contenteditable="true"],[role="button"],.reader-setting-popover,.reader-settings-rail,.reader-message'))return
    const selection=doc.defaultView?.getSelection()
    if(selection&&!selection.isCollapsed)return
    const bounds=options.surface()?.getBoundingClientRect()
    if(!bounds||p.x<bounds.left||p.x>bounds.right||p.y<bounds.top||p.y>bounds.bottom)return
    const side=pageSide(p.x,bounds,options.paper())
    if(side)options.turn(side)
  }
  target.addEventListener('pointerdown',pointerDown)
  target.addEventListener('pointermove',pointerMove,{passive:true})
  target.addEventListener('pointercancel',pointerCancel)
  target.addEventListener('click',click)
  return()=>{
    target.removeEventListener('pointerdown',pointerDown)
    target.removeEventListener('pointermove',pointerMove)
    target.removeEventListener('pointercancel',pointerCancel)
    target.removeEventListener('click',click)
  }
}
