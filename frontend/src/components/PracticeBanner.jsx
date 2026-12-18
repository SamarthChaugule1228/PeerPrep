import React from 'react';

export default function PracticeBanner({ library = false, icon: Icon, children }) {
  return <div className="practice-banner relative isolate overflow-hidden rounded-[30px] border border-indigo-100 bg-gradient-to-r from-white via-indigo-50 to-violet-100 p-6 shadow-lg shadow-indigo-100/40 dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950 dark:shadow-none sm:p-9">
    <div className="relative z-10 break-words md:w-[62%]">{children}</div>
    <svg aria-hidden="true" viewBox="0 0 400 240" className="absolute bottom-0 right-0 hidden h-full w-[40%] md:block" preserveAspectRatio="xMaxYMax meet">
      <circle cx="242" cy="129" r="103" fill="#a59afa" opacity=".2"/>
      <circle cx="242" cy="129" r="89" fill="none" stroke="#a394fc" strokeDasharray="3 6"/>
      <circle cx="305" cy="74" r="35" fill="#ffc493"/>
      <path d="M0 240Q92 94 205 184T415 110V240" fill="#b7afff"/>
      <path d="M40 240Q144 200 209 133T405 209V240" fill="#8979ec"/>
      <path d="M70 240Q180 164 248 196T405 161V240" fill="#5347b8"/>
      {Icon ? <g transform="translate(236 118) rotate(-10)">
        <rect x="-65" y="-56" width="130" height="130" rx="36" fill="#4837a9"/>
        <rect x="-65" y="-65" width="130" height="130" rx="36" fill="#f7f6ff" stroke="#d8d2ff" strokeWidth="4"/>
        <Icon x="-36" y="-36" size={72} color="#6452d8" strokeWidth={1.6}/>
        <circle cx="58" cy="54" r="19" fill="#ff896d"/>
        <path d="M48 54l7 7 12-14" stroke="white" strokeWidth="4" fill="none" strokeLinecap="round"/>
      </g> : library ? <g transform="translate(116 75) rotate(-9 85 60)">
        {[0,1,2].map(i => <g key={i} transform={`translate(${i*11} ${80-i*36})`}>
          <path d="M163 0H18a18 18 0 0 0 0 36h145" stroke={['#302778','#f38e71','#6652da'][i]} strokeWidth="6" fill="#fff9eb"/>
          <path d="M36 0h-18a18 18 0 0 0 0 36h18" fill={['#302778','#f38e71','#6652da'][i]}/>
          <path d="M55 16h101" stroke="#e0d8cf" strokeWidth="3"/>
        </g>)}
        <path d="M131 15v46l10-8 10 8V15" fill="#ffb16a"/>
      </g> : <g>
        <path d="M150 240C315 179 122 184 236 115" fill="none" stroke="#fff4d8" strokeWidth="5" strokeDasharray="6 7"/>
        <path d="M236 116V38" stroke="#342b74" strokeWidth="5" strokeLinecap="round"/>
        <path d="M238 39q20-10 37 0t29-2l-10 35q-14 8-30 0t-26 0" fill="#fc775e"/>
      </g>}
      <path d="M105 43v26m-13-13h26m235 59v18m-9-9h18" stroke="#9983ee" strokeWidth="5" strokeLinecap="round"/>
    </svg>
  </div>;
}
