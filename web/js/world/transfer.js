// A one-way ticket for the current tab. Only presentation state crosses pages.
// Never persist the watch, readings, the simulator state or contact details here.
const key='pulsekin.metro.v1';
const maxAge=3*60*60*1000;
// The browser may reuse the HTML of an older build on history navigation.
// Keep each visit distinct. No simulation or watch data goes into this URL.
export const returnUrl=()=>`./?volver=metro&viaje=${Date.now().toString(36)}`;

export function elapsedAt(ticket,now=Date.now()){
  return ticket.elapsed+(ticket.running?Math.max(0,now-ticket.savedAt):0);
}

// Changing the talk clock in the simulator banks only the unpaused time.
export function metroAt(ticket,now=Date.now()){
  const elapsed=elapsedAt(ticket,now);
  const splits=ticket.splits?.slice()??[0,0,0,0,0,0];
  splits[4]+=elapsed-ticket.elapsed;
  return {...ticket,splits,elapsed,savedAt:now};
}

export function parseTicket(raw,now=Date.now()){
  try{
    const t=JSON.parse(raw);
    if(t?.version!==1||t.stop!==4||!Number.isFinite(t.savedAt)||t.savedAt>now||
       now-t.savedAt>maxAge||!Number.isFinite(t.elapsed)||t.elapsed<0||t.elapsed>maxAge||
       !['timed','free','review'].includes(t.mode)||typeof t.running!=='boolean'||
       (t.mode==='review'&&(t.running||!t.splits))||
       (t.mode==='free'&&(t.running||t.elapsed!==0)))return null;
    const {h,limit,profile,view}=t.filters;
    if(![60,120,300].includes(h)||![1,2,4].includes(limit)||![0,1,2,3].includes(profile)||
       !['intervals','roc','table','alerts','confirmation','scatter','intervals2','roc2','table2','map2'].includes(view))return null;
    const cloud=t.filters.cloud;
    const clouds=['scatter','map2'].includes(view);
    if(clouds&&(!['signals','tsne',...(view==='map2'?['risk']:[])].includes(cloud?.kind)||![60,120,300].includes(cloud.h)||typeof cloud.only!=='boolean'))return null;
    const {budget,repeated}=t.filters;
    if(view==='confirmation'&&(![1,2,3,4].includes(budget)||typeof repeated!=='boolean'))return null;
    if(t.splits!==undefined&&(!Array.isArray(t.splits)||t.splits.length!==6||
      !t.splits.every(n=>Number.isFinite(n)&&n>=0)||t.splits.reduce((a,b)=>a+b,0)>t.elapsed+0.001))return null;
    return {version:1,stop:4,mode:t.mode,elapsed:t.elapsed,running:t.running,savedAt:t.savedAt,
      ...(t.splits?{splits:t.splits}:{}),
      filters:{h,limit,profile,view,...(view==='confirmation'?{budget,repeated}:{}),
        ...(clouds?{cloud:{kind:cloud.kind,h:cloud.h,only:cloud.only}}:{})},
      instant:t.instant===true,night:t.night===true,paused:t.paused===true};
  }catch{return null}
}

export function saveTicket(data){
  try{
    const clean=parseTicket(JSON.stringify(data));
    if(!clean)return false;
    sessionStorage.setItem(key,JSON.stringify(clean));
    return true;
  }catch{return false}
}

export function readTicket(consume=false){
  try{
    const ticket=parseTicket(sessionStorage.getItem(key));
    if(consume||!ticket)sessionStorage.removeItem(key);
    return ticket;
  }catch{return null}
}
