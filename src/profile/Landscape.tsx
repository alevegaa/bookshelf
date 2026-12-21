import { useId } from 'react'
import type { Profile } from '../../electron/profile'

const skies = {
  dusk: ['#443056','#bd6576','#ffcc89','#fff2bc','#9d5151','#653b53','#402842','#271c32'],
  forest: ['#205260','#69a492','#ffe1a3','#fff1bb','#638a78','#386762','#1d4847','#102d34'],
  night: ['#111c42','#3d5699','#a58ec7','#fff6d8','#555d95','#374472','#242e58','#141c36'],
}

export function Landscape({profile, banner=false}:{profile:Profile; banner?:boolean}) {
  const id = useId()
  const theme = profile.background
  if (theme==='photo') return <img alt="" className="landscape" src={profile.photo}/>
  if (theme==='plain' && !banner) return null
  const palette = skies[theme==='plain'?'night':theme]
  return <svg className="landscape" viewBox="0 0 1200 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id={id+'sky'} x2="0" y2="1">
        <stop stopColor={palette[0]}/><stop offset=".44" stopColor={palette[1]}/><stop offset=".77" stopColor={palette[2]}/>
      </linearGradient>
      <path id={id+'pine'} d="M0 0L-8 26 -4 24 -14 45 -7 43 -19 66 -10 62 -22 88 -3 83 -3 104 3 104 3 83 21 88 10 62 18 66 7 43 14 45 4 24 8 26Z"/>
    </defs>
    <rect width="1200" height="360" fill={'url(#'+id+'sky)'}/>
    {Array.from({length:100},(_,i)=><circle key={i} cx={(i*127.6)%1200} cy={i*i*11%173} r={i%4*.36+.4} fill="white" opacity={i%5*.13+.1}/>)}
    {[119,92,68,46].map(r=><circle key={r} cx="926" cy="147" r={r} opacity={r===46?1:.08} fill={palette[3]}/>)}
    <path d="M0 164L104 137 225 173 347 148 484 194 652 135 739 180 807 165 915 220 1071 134 1200 180V360H0Z" fill={palette[4]}/>
    <path d="M0 222L163 158 295 208 397 183 552 226 654 185 841 236 923 208 979 224 1127 169 1200 186V360H0Z" fill={palette[5]}/>
    <path d="M0 178Q170 174 480 258T911 257L1200 195V360H0Z" fill={palette[6]}/>
    {[0,1].map(layer=><g key={layer} fill={palette[6+layer]}>
      <path d="M0 269Q640 354 1200 266V360H0Z"/>
      {Array.from({length:86},(_,i)=>{
        const x=i*14+layer*6
        const base=layer*37+286-85*Math.pow(Math.abs(x-610)/610,3)
        const scale=(.26+((i*71+layer*22)%41)/80)*(layer+1)*(.72+Math.pow(x/1200,12))
        return <use key={i} href={'#'+id+'pine'} transform={'translate('+x+' '+(base-scale*72)+') scale('+scale+')'}/>
      })}
    </g>)}
    <path d="M755 125q12 -1 16 7q5 -10 17 -11M794 100q8 -1 12 5q3 -7 12 -8M811 135q7 0 10 4q2 -6 9 -7"
      fill="none" stroke={palette[7]} strokeWidth="2.5" strokeLinecap="round"/>
  </svg>
}
