import { useEffect, useRef, useState } from 'react'

export type Scene='rain'|'fire'|'cafe'|'woods'
export type Effect='none'|'paper'|'slide'
type Options={scene?:Scene; volume:number; effect:Effect; rustle:boolean}
const key='bookshelf.reading.ambience'
function load():Options {
  let stored:Partial<Options>={}
  try{stored=JSON.parse(localStorage.getItem(key)??'{}')??{}}catch{/* optional */}
  return {volume:typeof stored.volume==='number'?Math.max(0,Math.min(100,stored.volume)):35,
    effect:stored.effect==='none'||stored.effect==='slide'?stored.effect:'paper',rustle:stored.rustle===true}
}

// A continuous, filtered noise bed with independently timed transients.
// No recording is downloaded or repeated at a fixed scene boundary.
function soundEngine() {
  const ctx=new AudioContext()
  const master=ctx.createGain()
  master.gain.value=0
  master.connect(ctx.destination)
  const noise=ctx.createBuffer(2,ctx.sampleRate*4,ctx.sampleRate)
  for(let i=0;i<2;i++){
    const channel=noise.getChannelData(i)
    for(let n=0;n<channel.length;n++) channel[n]=Math.random()*2-1
  }
  const between=(a:number,b:number)=>a+Math.random()*(b-a)
  const pan=(node:AudioNode,out:AudioNode)=>{
    const p=ctx.createStereoPanner()
    p.pan.value=between(-.75,.75)
    node.connect(p).connect(out)
  }
  function layer(out:AudioNode,type:BiquadFilterType,hz:number,level:number,seconds?:number,at=ctx.currentTime){
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
    src.buffer=noise;src.loop=true
    filter.type=type;filter.frequency.value=hz
    filter.Q.value=type==='bandpass'?1.5:.6
    gain.gain.value=level
    src.connect(filter).connect(gain)
    if(seconds){
      pan(gain,out)
      gain.gain.setValueAtTime(0,at)
      gain.gain.linearRampToValueAtTime(level,at+Math.min(.016,seconds*.1))
      gain.gain.exponentialRampToValueAtTime(.0001,at+seconds)
    }else gain.connect(out)
    src.start(at,between(0,3))
    if(seconds)src.stop(at+seconds+.01)
    return {src,filter,gain}
  }
  const tone=(out:AudioNode,at:number,hz:number,end:number,amp:number,seconds:number)=>{
    const src=ctx.createOscillator(),gain=ctx.createGain()
    src.frequency.setValueAtTime(hz,at)
    src.frequency.exponentialRampToValueAtTime(end,at+seconds*.7)
    gain.gain.setValueAtTime(0,at)
    gain.gain.linearRampToValueAtTime(amp,at+.009)
    gain.gain.exponentialRampToValueAtTime(.0001,at+seconds)
    src.connect(gain);pan(gain,out)
    src.start(at);src.stop(at+seconds+.01)
  }
  function play(scene:Scene){
    const bus=ctx.createGain(),now=ctx.currentTime
    bus.connect(master)
    bus.gain.setValueAtTime(0,now);bus.gain.linearRampToValueAtTime(1,now+.35)
    const beds:AudioBufferSourceNode[]=[]
    const wind=(hz:number,amp:number)=>beds.push(layer(bus,'lowpass',hz,amp).src)
    if(scene==='rain'){
      wind(1600,.48)
      beds.push(layer(bus,'highpass',4200,.068).src)
    }else if(scene==='fire'){wind(250,.92);wind(820,.22)}
    else if(scene==='woods'){wind(420,.62);wind(2600,.095)}
    else {wind(540,.58);wind(1700,.12)}
    let due=now
    const tick=()=>{
      // Schedule ahead in audio time. Skip missed events after suspend.
      due=Math.max(due,ctx.currentTime)
      while(due<ctx.currentTime+1.6){
        const t=due
        if(scene==='rain'){
          layer(bus,'bandpass',between(650,5700),between(.03,.24),between(.02,.115),t)
          if(Math.random()<.05)tone(bus,t,between(340,750),1100,.018,.054)
          due+=between(.014,.073)
        }else if(scene==='fire'){
          layer(bus,'highpass',between(500,3800),between(.023,.16),between(.015,.09),t)
          if(Math.random()<.25)layer(bus,'lowpass',between(160,620),.69,between(.055,.24),t)
          due+=between(.025,Math.random()<.2 ? .85 : .19)
        }else if(scene==='woods'){
          layer(bus,'lowpass',between(900,2000),.12,2.4,t)
          if(Math.random()<.55){
            const hz=between(1700,3100)
            for(let i=0;i<3;i++)tone(bus,t+i*.17,hz*between(.95,1.08),hz*(i===2?.79:1.26),.023,.15)
          }
          due+=between(1.2,3.8)
        }else{
          // Distant conversation shaped with short overlapping vowel formants.
          const hz=between(215,580)
          for(let i=0;i<4;i++){
            const start=t+i*.17
            layer(bus,'bandpass',hz*between(.9,1.2),.23,.37,start)
            layer(bus,'bandpass',between(820,1500),.044,.32,start)
          }
          if(Math.random()<.07)for(const freq of [1050,2380,3120])tone(bus,t,freq,freq,.019,.24)
          due+=between(.13,.36)
        }
      }
    }
    tick()
    const timer=setInterval(tick,700)
    return ()=>{
      clearInterval(timer)
      bus.gain.cancelAndHoldAtTime(ctx.currentTime)
      bus.gain.linearRampToValueAtTime(0,ctx.currentTime+.14)
      beds.forEach(b=>b.stop(ctx.currentTime+.2))
      setTimeout(()=>bus.disconnect(),250)
    }
  }
  return {ctx,play,volume:(value:number)=>master.gain.setTargetAtTime(value/100,ctx.currentTime,.045),
    paper:()=>{
      const now=ctx.currentTime
      layer(master,'bandpass',1700,.25,.19,now)
      layer(master,'bandpass',680,.43,.21,now+.054)
      layer(master,'highpass',3200,.08,.105,now+.12)
    }}
}

export function useAmbience(rest:boolean){
  const [options,setOptions]=useState(load)
  const [error,setError]=useState(false)
  const engine=useRef<ReturnType<typeof soundEngine>>()
  const enable=()=>{
    try{
      const current=engine.current??=soundEngine()
      current.volume(options.volume)
      if(current.ctx.state==='suspended') void current.ctx.resume().catch(()=>setError(true))
      return current
    }catch{setError(true)}
  }
  const change=(patch:Partial<Options>)=>{
    if(patch.scene||patch.rustle){setError(false);enable()}
    setOptions(old=>({...old,...patch}))
  }
  useEffect(()=>{
    try{localStorage.setItem(key,JSON.stringify({...options,scene:undefined}))}catch{/* optional */}
    engine.current?.volume(options.volume)
  },[options])
  useEffect(()=>{
    if(options.scene&&!rest)return engine.current?.play(options.scene)
  },[options.scene,rest])
  useEffect(()=>()=>{void engine.current?.ctx.close().catch(()=>{});engine.current=undefined},[])
  return {options,change,error,paper:()=>{if(options.rustle&&!rest)enable()?.paper()}}
}

export function animateTurn(host:HTMLElement, effect:Effect, right:boolean){
  if(effect==='none'||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const paper=host.querySelector<HTMLElement>('.epub-page,.pdf-spread,.comic-spread')
  if(!paper)return
  const side=right?1:-1
  for(const old of paper.getAnimations()) if(old.id==='bookshelf-turn')old.cancel()
  const slide=effect==='slide'
  const first=slide?'translateX('+side*36+'px)':'perspective(1200px) rotateY('+side* -7+'deg) translateX('+side*9+'px)'
  paper.animate([{transformOrigin:right?'left center':'right center',transform:first,opacity:slide ? .38 : .78,filter:'brightness(.86)'},
    {transformOrigin:right?'left center':'right center',transform:'none',opacity:1,filter:'none'}],
    {id:'bookshelf-turn',duration:slide?185:290,easing:'cubic-bezier(.15,.64,.26,1)'})
  if(slide)return
  const fold=host.querySelector<HTMLElement>('.paper-fold')
  if(!fold)return
  for(const old of fold.getAnimations())old.cancel()
  const rect=paper.getBoundingClientRect()
  Object.assign(fold.style,{top:rect.top+'px',height:rect.height+'px',left:rect.left+'px',width:rect.width+'px'})
  fold.animate([{transform:'scaleX('+side+')',clipPath:'inset(0 0 0 82%)',backgroundPosition:'110% center',opacity:.25},
    {transform:'scaleX('+side+')',clipPath:'inset(0 72% 0 0)',backgroundPosition:'-10% center',opacity:0}],
    {duration:320,easing:'ease-out'})
}
