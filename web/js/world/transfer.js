// A one-way ticket for the current tab. Only presentation state crosses pages.
// Never persist the watch, readings, the simulator state or contact details here.
const key='pulsekin.metro.v1';
const maxAge=3*60*60*1000;

export function elapsedAt(ticket,now=Date.now()){
  return ticket.elapsed+(ticket.running?Math.max(0,now-ticket.savedAt):0);
}

export function parseTicket(raw,now=Date.now()){
  try{
    const t=JSON.parse(raw);
    if(t?.version!==1||t.stop!==4||!Number.isFinite(t.savedAt)||t.savedAt>now||
       now-t.savedAt>maxAge||!Number.isFinite(t.elapsed)||t.elapsed<0||t.elapsed>maxAge||
       !['timed','free'].includes(t.mode)||typeof t.running!=='boolean'||
       (t.mode==='free'&&(t.running||t.elapsed!==0)))return null;
    const {h,limit,profile,view}=t.filters;
    if(![60,120,300].includes(h)||![1,2,4].includes(limit)||![0,1,2,3].includes(profile)||
       !['intervals','roc','table'].includes(view))return null;
    return {version:1,stop:4,mode:t.mode,elapsed:t.elapsed,running:t.running,savedAt:t.savedAt,
      filters:{h,limit,profile,view},instant:t.instant===true,night:t.night===true,paused:t.paused===true};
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
