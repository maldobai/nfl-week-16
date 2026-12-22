'use strict';
// Original helmet illustrations. Colors are paired with type, not team logos.
const teams={
 HOU:['Houston Texans','#172946','#eb3544','#f9fbff'], PHI:['Philadelphia Eagles','#037177','#c5d5d7','#fff'],
 GB:['Green Bay Packers','#ffbe16','#194839','#17412e'],CHI:['Chicago Bears','#1c2744','#fa661b','#fff'],
 BUF:['Buffalo Bills','#2154bc','#ff4051','#fff'], DEN:['Denver Broncos','#173a63','#ff6c24','#fff'],
 LAR:['Los Angeles Rams','#1458c0','#ffd62f','#ffde29'],SEA:['Seattle Seahawks','#193957','#77d835','#e2e9fb'],
 CIN:['Cincinnati Bengals','#ff6b20','#171c25','#151e27'], IND:['Indianapolis Colts','#e4eafd','#15529a','#133273'],
 WAS:['Washington Commanders','#83203f','#ffca26','#ffe68a'],MIN:['Minnesota Vikings','#563998','#fbc853','#fff'],
 ARI:['Arizona Cardinals','#b41942','#ffbc2e','#fff'],NO:['New Orleans Saints','#cebd96','#15191f','#1a1d22'],
 CAR:['Carolina Panthers','#1686c7','#151c31','#fff'],PIT:['Pittsburgh Steelers','#252836','#ffbc19','#fff'],
 CLE:['Cleveland Browns','#ff5915','#3a231d','#fff'],BAL:['Baltimore Ravens','#58369c','#efc55b','#fff'],
 LAC:['Los Angeles Chargers','#2b9de3','#ffdc2e','#fff'],MIA:['Miami Dolphins','#019b9a','#ff7c28','#fff'],
 NE:['New England Patriots','#ccd5e7','#d53252','#1c3260'],NYJ:['New York Jets','#057654','#f2f8f6','#fff'],
 TB:['Tampa Bay Buccaneers','#aa1f30','#b7aaa3','#fff'],ATL:['Atlanta Falcons','#242633','#ee3349','#fff'],
 TEN:['Tennessee Titans','#274d82','#72c5ff','#fff'],LV:['Las Vegas Raiders','#bfc6cf','#1c202a','#141620'],
 SF:['San Francisco 49ers','#cbb884','#c1202f','#6b1525'],KC:['Kansas City Chiefs','#d82a3c','#ffd033','#fff'],
 JAX:['Jacksonville Jaguars','#0a6a7b','#ecc370','#fff'],DAL:['Dallas Cowboys','#b6c5d6','#153e75','#163667'],
 NYG:['New York Giants','#1855aa','#dc354b','#fff'],DET:['Detroit Lions','#1c8ccd','#cad1d8','#fff']
};
const nick=code=>teams[code][0].split(' ').slice(-1)[0];
function symbol(code){
 const [,base,stripe]=teams[code];
 return `<span class="team" title="${teams[code][0]}"><span class="token" aria-hidden="true" style="--bg:${base};--fg:${stripe}"></span><b>${code}</b></span>`;
}
function helmet(code,right){
 const [,base,stripe,ink]=teams[code];
 const id=right?'b':'a';
 const face=`M130 87 192 93Q201 96 200 109L195 135Q192 146 181 149L152 152Q142 151 132 142L113 122M164 91 161 150M200 109 151 110 123 101M197 132 161 135 135 123M109 115Q141 130 152 108L148 88`;
 const shape='M13 108Q4 94 7 70C9 28 39 6 82 6Q146 5 167 58L163 68 128 71Q119 74 123 85L132 112Q133 120 122 128L102 142Q96 147 84 141L58 121 24 118Q16 118 13 108Z';
 return `<g transform="translate(${right?476:64} 45) scale(${right?-.89:.89} .89)">
 <defs><linearGradient id="shell${id}" x1=".25" x2=".6" y1="0" y2="1"><stop stop-color="#fff" stop-opacity=".52"/><stop offset=".19" stop-color="#fff" stop-opacity=".075"/><stop offset=".53" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#00091e" stop-opacity=".66"/></linearGradient>
 <linearGradient id="steel${id}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#f0f6ff"/><stop offset=".26" stop-color="#8c9aaf"/><stop offset=".68" stop-color="#abbad2"/><stop offset="1" stop-color="#5a6882"/></linearGradient>
 <clipPath id="shellclip${id}"><path d="${shape}"/></clipPath></defs>
 <g transform="rotate(${right?-6:1} 94 90)">
 <path d="M112 32Q169 47 156 73L143 85 135 127 103 141 71 112Z" fill="#070f20" stroke="#485a74" stroke-width="3"/>
 <path d="M126 79 164 71 156 86 142 95 139 115 127 121 114 89Z" fill="#0c1831"/>
 <path d="${face}" fill="none" stroke="#0f1832" stroke-width="8.5" stroke-linecap="round"/>
 <path d="${shape}" fill="${base}" stroke="#c7d6ec" stroke-opacity=".6" stroke-width="1.9"/>
 <g clip-path="url(#shellclip${id})">
 <path d="M77 1Q135 10 153 71" stroke="${stripe}" stroke-width="12" fill="none"/>
 <path d="M88 1Q144 9 162 69" stroke="#fff" stroke-width="2.5" fill="none"/>
 <path d="M62 1Q121 8 145 70" stroke="#f5f7fc" stroke-opacity=".75" stroke-width="2.2" fill="none"/>
 <path d="${shape}" fill="url(#shell${id})"/>
 <path d="M17 47Q71 42 91 18Q52 9 17 47Z" fill="#fff" opacity=".18"/>
 <path d="M13 97Q56 110 81 105L106 132 85 159 3 118Z" fill="#081630" opacity=".24"/>
 <path d="M38 23Q19 37 13 70" fill="none" stroke="#fff" stroke-width="2.4" opacity=".55"/>
 <path d="M10 94Q28 118 58 116" stroke="#fff" stroke-width="1.5" opacity=".3" fill="none"/>
 <g fill="#0a142b" opacity=".68"><rect x="84" y="22" width="13" height="4" rx="2" transform="rotate(12 84 22)"/><rect x="102" y="29" width="12" height="4" rx="2" transform="rotate(24 102 29)"/></g>
 <text x="0" y="0" text-anchor="middle" fill="${ink}" font-family="Barlow,sans-serif" font-size="37" font-weight="700" font-style="italic" transform="translate(65 84) rotate(-9) scale(${right?-1:1} 1)" letter-spacing="-.6">${code}</text>
 <path d="M23 102 42 98" stroke="${stripe}" stroke-width="3.4" stroke-linecap="round"/>
 </g>
 <ellipse cx="101" cy="110" rx="13" ry="14" fill="#09162c" stroke="#e5edff" stroke-opacity=".55" stroke-width="2"/><ellipse cx="101" cy="110" rx="8" ry="9" stroke="#52637f" stroke-width="2" fill="none"/>
 <g fill="#ffffffbb"><circle cx="72" cy="106" r="2"/><circle cx="78" cy="105" r="2"/><circle cx="109" cy="91" r="2"/><circle cx="112" cy="131" r="2"/></g>
 <path d="M80 122Q118 153 169 145" stroke="#afbbcd" stroke-width="6" fill="none"/>
 <path d="M80 122Q118 153 169 145" stroke="#f2f8ff" stroke-width="1.2" fill="none"/>
 <path d="M137 142Q145 135 162 140L172 145 161 153Q149 159 134 148Z" fill="url(#steel${id})"/>
 <path d="${face}" fill="none" stroke="url(#steel${id})" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M130 86 189 92M126 100 152 109 198 108M163 136 195 133" stroke="#fff" stroke-width="1.2" fill="none" opacity=".84"/>
 <rect x="126" y="58" width="44" height="11" rx="4" fill="#e1e8ee" transform="rotate(-5 126 58)"/>
 <path d="M134 64 161 61" stroke="${base}" stroke-width="2.8"/>
 <g fill="#ced6e6" stroke="#536077" stroke-width="1"><circle cx="126" cy="87" r="5"/><circle cx="111" cy="118" r="5"/><circle cx="77" cy="119" r="4"/></g>
 </g></g>`;
}
function matchupSVG(a,b){
 const light=(x,k)=>`<g transform="translate(${x} 56) scale(${k} 1) rotate(10)"><ellipse cx="0" cy="8" rx="85" ry="52" fill="url(#halo)"/><path d="M-22 0 34 0 176 149H-70Z" fill="url(#glow)" opacity=".3"/><rect x="-25" y="-2" width="55" height="14" fill="url(#bulbs)"/></g>`;
 let field='';
 for(let i=-5;i<=5;i++)field+=`<path d="M${270+i*28} 157L${270+i*66} 305" stroke="#afcaff" opacity=".11"/>`;
 return `<svg viewBox="0 0 540 340" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
 <defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#0b1a35"/><stop offset=".45" stop-color="#1a437d"/><stop offset=".69" stop-color="#11254b"/><stop offset="1" stop-color="#0b1831"/></linearGradient>
 <linearGradient id="glow" x2="0.1" y2="1"><stop stop-color="#c3e1ff" stop-opacity=".91"/><stop offset="1" stop-color="#90bff3" stop-opacity="0"/></linearGradient>
 <linearGradient id="fade" x2="0" y2="1"><stop stop-color="#102247" stop-opacity="0"/><stop offset=".84" stop-color="#0e203ffd"/></linearGradient>
 <radialGradient id="halo"><stop stop-color="#e6f5ff" stop-opacity=".92"/><stop offset=".4" stop-color="#c9efff" stop-opacity=".36"/><stop offset="1" stop-color="#88bdff" stop-opacity="0"/></radialGradient>
 <pattern id="bulbs" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="2.35" fill="#f1f8ff"/></pattern>
 <pattern id="crowd" width="31" height="9" patternUnits="userSpaceOnUse"><path d="M0 3H6M15 6H18M24 1H26M23 7H30M11 8H13" stroke="#9bb8e2" stroke-opacity=".6" stroke-width="1.7"/></pattern>
 <radialGradient id="shadow"><stop stop-color="#02132b"/><stop offset="1" stop-color="#030c21" stop-opacity="0"/></radialGradient>
 </defs>
 <rect width="540" height="340" fill="url(#sky)"/>
 <path d="M0 67Q270 159 540 67V181H0Z" fill="#0c2145"/>
 <path d="M0 70Q270 165 540 70V173H0Z" fill="url(#crowd)" opacity=".62"/>
 <path d="M0 66Q270 159 540 66M0 115Q270 172 540 115" fill="none" stroke="#9bc7f7" opacity=".48" stroke-width="2"/>
 <path d="M244 90V125H296V90M270 125V162" fill="none" stroke="#ffcd68" stroke-width="2.5" opacity=".6"/>
 <path d="M0 177Q270 138 540 177V340H0Z" fill="#315b77"/>
 <path d="M0 178Q270 140 540 178" stroke="#d8eaff" stroke-width="3" fill="none" opacity=".38"/>
 ${field}
 <rect y="163" width="540" height="177" fill="url(#fade)"/>
 ${light(31,1)}${light(509,-1)}
 <ellipse cx="147" cy="189" rx="100" ry="15" fill="url(#shadow)" opacity=".84"/>
 <ellipse cx="396" cy="189" rx="100" ry="15" fill="url(#shadow)" opacity=".84"/>
 ${helmet(a,false)}${helmet(b,true)}
 </svg>`;
}
