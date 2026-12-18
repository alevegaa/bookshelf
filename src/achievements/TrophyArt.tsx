export function TrophyArt() {
  return <svg className="ach-art" viewBox="0 0 380 200" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="cup" x1="0" x2="1" y1="0" y2=".18">
        <stop stopColor="#f4a146"/><stop offset=".18" stopColor="#ffe99a"/><stop offset=".34" stopColor="#fffcce"/>
        <stop offset=".46" stopColor="#ffcf63"/><stop offset=".8" stopColor="#e49232"/><stop offset="1" stopColor="#ffdf72"/>
      </linearGradient>
      <linearGradient id="leaf" x1="0" y1="0" x2=".3" y2="1">
        <stop stopColor="#ffe895"/><stop offset="1" stopColor="#af601f"/>
      </linearGradient>
      <linearGradient id="paper">
        <stop stopColor="#bf8d63"/><stop offset=".3" stopColor="#ffe7b6"/><stop offset="1" stopColor="#d99c67"/>
      </linearGradient>
      <linearGradient id="cover">
        <stop stopColor="#443779"/><stop offset=".5" stopColor="#8975d7"/><stop offset="1" stopColor="#493380"/>
      </linearGradient>
      <path id="glint" d="M0 -9 Q1 -1 7 0 Q1 1 0 9 Q-1 1 -7 0 Q-1 -1 0 -9Z" fill="#ffefae"/>
      <g id="laurel" fill="url(#leaf)">
        <path d="M119 162Q60 139 76 79" stroke="#dc9148" strokeWidth="1.5" fill="none"/>
        <path d="M75 91Q69 74 87 60Q88 75 75 91M73 109Q56 99 57 81Q70 89 73 109M73 111Q76 92 91 88Q88 104 73 111"/>
        <path d="M81 134Q61 130 51 109Q70 113 81 134M82 134Q79 114 96 107Q95 124 82 134"/>
        <path d="M101 154Q80 157 64 140Q82 139 101 154M101 154Q90 135 103 124Q110 135 101 154"/>
      </g>
    </defs>
    <g stroke="#e4d7ff" opacity=".15">
      <circle cx="190" cy="128" r="115"/><circle cx="190" cy="128" r="96" strokeDasharray="2 6"/>
      <circle cx="190" cy="128" r="148" strokeDasharray="1 9"/>
    </g>
    <g fill="#e0b0ff" opacity=".1">
      {Array.from({ length: 18 }, (_, i) => <path key={i} d="M190 117l-10 -160h23Z" transform={'rotate(' + i * 20 + ' 190 117)'}/>)}
    </g>
    <use href="#laurel"/><use href="#laurel" transform="translate(380 0) scale(-1 1)"/>
    <use href="#glint" x="48" y="58"/><use href="#glint" x="343" y="117"/>
    <use href="#glint" transform="translate(279 38) scale(1.35)"/><use href="#glint" transform="translate(104 94) scale(.65)"/>
    <use href="#glint" transform="translate(115 22) scale(.55)"/><use href="#glint" transform="translate(325 78) scale(.5)"/>
    <ellipse cx="190" cy="185" rx="119" ry="7" fill="#0b082a" opacity=".44"/>
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M270 183H112a10 10 0 0 1 0-20h158" stroke="#7257c4" strokeWidth="6" fill="url(#cover)"/>
      <path d="M149 166H269q-4 7 0 14H149q-6-7 0-14" fill="url(#paper)"/>
      <path d="M152 171h112m-99 5h99" stroke="#a96837" opacity=".45"/>
      <path d="M116 166v14m6-14v14" stroke="#fddc8d" strokeWidth="2"/>
      <path d="M229 166v25l-8-7-8 7v-25Z" fill="#e35572"/>
      <path d="M117 142H251a9 9 0 0 1 0 18H117" stroke="#30989f" strokeWidth="5" fill="#1e6b83"/>
      <path d="M117 144h97q6 7 0 14h-97q4-7 0-14" fill="url(#paper)"/>
      <path d="M121 148h89m-89 5h70" stroke="#a96837" opacity=".45"/>
      <path d="M231 144v14m6-14v14" stroke="#fddc8d" strokeWidth="2"/>
      <path d="M156 48h-31q3 35 43 40m56-40h31q-3 35-43 40" stroke="url(#cup)" strokeWidth="8"/>
      <path d="M181 98h18q-5 25 12 27h-42q17-2 12-27" fill="url(#cup)"/>
      <path d="M162 132q0-9 13-9h30q13 0 13 9Z" fill="url(#cup)"/>
      <path d="M159 130h62l4 10h-70Z" fill="#432950" stroke="#f9b251" strokeWidth="2"/>
      <path d="M174 135h32" stroke="#ffd679" strokeWidth="3"/>
      <path d="M179 105h22" stroke="url(#cup)" strokeWidth="6"/>
      <path d="M147 38h86c-3 46-19 65-43 65s-40-19-43-65" fill="url(#cup)"/>
      <path d="M150 43h80" stroke="#b86929" opacity=".45" strokeWidth="5"/>
      <path d="M146 36h88" stroke="url(#cup)" strokeWidth="10"/>
      <path d="M148 32h84" stroke="#fff6ca" strokeWidth="2"/>
      <circle cx="190" cy="69" r="20" fill="#ad5d27" stroke="#fff2a1" strokeWidth="2"/>
      <path d="M190 62q-6-4-12-2v16q6-2 12 2 6-4 12-2V60q-6-2-12 2Z" fill="#ffeb9e"/>
      <path d="M190 62v16" stroke="#ad5d27" strokeWidth="2"/>
    </g>
    <use href="#glint" transform="translate(155 35) scale(1.55)"/>
  </svg>
}
