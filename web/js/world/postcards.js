// Original vector scenery, drawn in the same palette as the island.
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const svg=(body,desc)=>`<svg class="postcard" role="img" aria-label="${desc}" viewBox="0 0 520 440" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const cloud=(x,y,k)=>`<path transform="translate(${x} ${y}) scale(${k})" fill="#ffffec" d="M0 0a16 16 0 0 1 17-17A27 27 0 0 1 68-22Q96-24 96 0Z"/>`;
const city=repeat(15,i=>`<g transform="translate(${i*40-30} ${175-14*(i*7%5)})">
 <path fill="${['#80c9ba','#61acab','#4797a4'][i%3]}" d="M0 0h46v160H0zM9-9h22V1H9z"/>
 ${repeat(10,n=>`<rect x="${8+13*(n%2)}" y="${12+17*Math.floor(n/2)}" width="7" height="9" fill="#fff5c3" opacity=".54"/>`)}</g>`);
const heart=`<path fill="#fa4d51" d="M0 25C-65-17-16-44 0-19C17-44 65-17 0 25Z"/><path fill="none" stroke="#fff9ee" stroke-width="4" stroke-linejoin="round" d="M-23-4h13l5-11L3 6l6-14 3 4h11"/>`;

function person(x,y,red){
 const tee=red?'#f55a49':'#176e80',skin=red?'#eb9d6a':'#ffc493', hair=red?'#3a2232':'#17263d';
 return `<g transform="translate(${x} ${y}) scale(${red?1:-.94} ${red?1:.94})">
 <g class="${red?'lucia':'andrea'}">
 <rect x="-68" y="-20" width="127" height="123" rx="40" fill="${hair}"/>
 ${red?'<circle cx="-52" cy="-72" r="36" fill="#372438"/><path d="M-73-48q26-18 36-8" stroke="#ffca55" stroke-width="10" fill="none"/>':''}
 <path d="M-94 240l7-99Q-84 74-23 71h39q64 1 72 65l15 120" fill="${tee}"/>
 <path d="M-58 81Q-73 83-76 104l30 144h19Z" fill="#17243d"/>
 <path d="M-20 36h41v45q-20 32-41 0Z" fill="${skin}"/>
 <path d="M-20 41h41v24l-41 8Z" fill="#b85d45" opacity=".52"/>
 <rect x="-53" y="-66" width="115" height="125" rx="48" fill="${skin}"/>
 <path d="M-62 6q-21-85 45-95Q58-97 67-28 33-27 4-55-3-18-43-13v32Z" fill="${hair}"/>
 <circle cx="-43" cy="12" r="14" fill="${skin}"/><circle cx="-46" cy="25" r="5" fill="#ffdf73"/>
 <g fill="#17243d">
 <ellipse cx="1" cy="4" rx="4" ry="7"/><ellipse cx="43" cy="4" rx="4" ry="7"/>
 <path fill="none" stroke="#382536" stroke-width="4" stroke-linecap="round" d="M-6-12q8-5 15 0M36-11q7-4 13 0M14 30q12 9 21-1"/>
 <ellipse cx="-8" cy="20" rx="12" ry="6" fill="#ec7465" opacity=".66"/>
 ${red?'':'<g fill="none" stroke="#17243d" stroke-width="4"><circle cx="1" cy="4" r="18"/><circle cx="43" cy="4" r="18"/><path d="M19 4h6M-17 4l-20-4"/></g>'}
 </g>
 <path d="M-53 169l14 46 107-57" stroke="${skin}" stroke-width="38" stroke-linecap="round" fill="none"/>
 <path d="M-81 144l7 42 48-10-9-40" fill="${tee}"/>
 <g transform="translate(39 173) rotate(-23)">
 <rect x="-10" y="-22" width="21" height="44" rx="4" fill="#192337"/>
 <rect x="-15" y="-16" width="30" height="33" rx="9" fill="#17243d" stroke="#ecddc7" stroke-width="2"/>
 <g transform="scale(.34)">${heart}</g></g>
 </g></g>`;
}

export function plazaArt(){
 return svg(`<rect width="520" height="440" fill="#72dcd9"/>
 <circle cx="383" cy="99" r="57" fill="#ffe080"/>
 <g class="clouds">${cloud(35,90,1.22)}${cloud(282,105,.65)}${cloud(414,66,.72)}</g>
 ${city}<rect y="245" width="520" height="195" fill="#ffd47a"/>
 <path d="M0 266H520M0 306H520M0 374H520" stroke="#ffefbc" stroke-width="6"/>
 <path d="M0 246V206Q100 154 188 208Q425 146 520 205V246Z" fill="#59a95e"/>
 ${repeat(5,i=>`<path transform="translate(${6+i*140} ${195-(i%3)*17})" fill="#247a66" d="M-28 45L0-66 26 45Z"/>`)}
 <g transform="translate(260 102)"><g class="beating"><path fill="#fff9e9" stroke="#17243d" stroke-width="4" d="M-54-16q0-24 24-24h60q24 0 24 24v29q0 24-24 24h-16L1 54l-14-17h-17q-24 0-24-24Z"/>${heart}</g></g>
 ${person(155,241,true)}${person(365,225,false)}`,'Lucía, de coral, y Andrea, de azul, se encuentran en la plaza.');
}

export function metroArt(){
 return svg(`<rect width="520" height="440" fill="#193453"/>
 ${repeat(8,i=>`<path d="M${i*72} 0v282" stroke="#274969" stroke-width="18"/>`)}
 <path d="M0 128H520M0 137H520" stroke="#9cd8dc" stroke-width="3"/>
 <g transform="translate(152 4) scale(.8)">
 <path d="M186 -5v55m148-55v55" stroke="#101c33" stroke-width="7"/>
 <rect x="128" y="33" width="264" height="64" rx="9" fill="#fff7df"/><rect x="137" y="41" width="51" height="48" rx="7" fill="#ec5044"/>
 <text x="146" y="77" font-weight="900" font-size="35" fill="white">M</text>
 <text x="205" y="74" font-weight="800" font-size="24" fill="#193453">PulseKin</text>
 <path d="M333 65h37m-13-13 13 13-13 13" fill="none" stroke="#193453" stroke-width="5"/></g>
 <rect y="285" width="520" height="155" fill="#0c2338"/>
 <g class="train"><rect x="-40" y="155" width="510" height="166" fill="#f3dfb3" rx="28"/>
 <path d="M-40 175H429q46 0 52 62v41H-40Z" fill="#356088"/>
 <rect x="-40" y="274" width="520" height="45" fill="#f25843"/>
 ${repeat(4,i=>`<rect x="${i*74-23}" y="191" rx="8" width="62" height="64" fill="#8fe0dc"/>`)}
 <path d="M384 189h43q24 0 34 61h-77Z" fill="#9adbd8"/>
 <rect x="275" y="175" width="92" height="144" rx="5" fill="#f39746"/>
 ${repeat(2,i=>`<rect x="${283+i*42}" y="191" width="34" height="64" rx="5" fill="#204463"/>`)}
 <path d="M321 175v144" stroke="#17243d" stroke-width="3"/>
 <circle cx="451" cy="296" r="11" fill="#fff4af"/><circle cx="395" cy="296" r="11" fill="#fff4af"/>
 </g>
 <path d="M0 333H520V440H0Z" fill="#73a9ab"/><path d="M0 341H520" stroke="#ffc450" stroke-width="15"/>
 <path stroke="#bce0ce" stroke-width="4" d="M0 389H520M93 355l-42 85M410 355l42 85M253 355v85"/>
 <g transform="translate(170 145) scale(.78)"><path d="M-39 210l-8 119M24 208l32 121" fill="none" stroke="#17243d" stroke-width="47" stroke-linecap="round"/>${person(0,0,true)}</g>`,'Lucía espera de pie en el andén. Llega el tren.');
}

export function faroArt(){
 return svg(`<defs><linearGradient id="twilight" x2="0" y2="1"><stop stop-color="#172647"/><stop offset="1" stop-color="#7071a3"/></linearGradient>
 <linearGradient id="light"><stop stop-color="#ffea9c" stop-opacity=".85"/><stop offset="1" stop-color="#ffcc66" stop-opacity="0"/></linearGradient></defs>
 <rect width="520" height="440" fill="url(#twilight)"/>
 <circle cx="382" cy="105" r="44" fill="#ffe097"/>
 ${repeat(38,i=>`<circle cx="${i*157%520}" cy="${(193*i)%240}" r="${i%3+1}" fill="#fef4d4" opacity=".72"/>`)}
 <rect y="268" width="520" height="182" fill="#194e70"/>
 ${repeat(29,i=>`<rect x="${(i*143)%520}" y="${275+7*(i%20)}" width="${12+10*(i%7)}" height="3" rx="1" fill="#8be7df" opacity=".46"/>`)}
 ${repeat(10,i=>`<path stroke="#ffcd69" stroke-width="4" d="M${360+14*Math.sin(i)} ${275+i*8}h${48-i*1.6}"/>`)}
 <path fill="#132841" d="M0 373l120-47 107-12 79 32 91 45 123 26v23H0Z"/>
 <path fill="#277666" d="M0 373l120-47 107-12 79 32 91 45-170-45-161 34Z"/>
 <path d="M130 333l28-163h54l27 163Z" fill="#ffe8be"/>
 <path d="M152 206h66l7 40h-80ZM139 285h92l6 36H132Z" fill="#ed5349"/>
 <rect x="169" y="281" width="27" height="52" rx="9" fill="#182c46"/><rect x="177" y="217" width="14" height="20" rx="5" fill="#ffe3a1"/>
 <rect x="156" y="116" width="57" height="51" fill="#ffe47b"/>
 <path class="beam" d="M185 142L553 50v191Z" fill="url(#light)"/>
 <path fill="#15243c" d="M137 165h95v12h-95zM143 106h85v12h-85Z"/>
 <path stroke="#15243c" stroke-width="5" d="M185 52v46m-29 17v50m57-50v50"/>
 <path d="M146 106l39-38 39 38Z" fill="#fa6044"/>
 <path d="M187 49l42 8-42 12Z" fill="#ffc650"/>
 <g class="boat"><path fill="#fff4d1" d="M404 292l33-56v56ZM442 291v-40l28 40Z"/><path fill="#ff755b" d="M399 297h76l-14 13h-48Z"/></g>`,'El haz del Faro recorre el mar al anochecer.');
}
