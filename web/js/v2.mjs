/** One profile C session. Input is a complete ordered feature vector every 10 s. */
export function session(m) {
  function linear(p, x) {
    return p.w.reduce((s,w,i) => s+w*(x[i] == null ? 0 :
      Math.max(-3,Math.min(3,(x[i]-p.mean[i])/p.scale[i]))),p.b);
  }
  function ewma(halfLife) {
    let sum=0, weight=0;
    const decay=2**(-10/halfLife);
    return x => {
      sum=sum*decay+x;
      weight=weight*decay+1;
      return sum/weight;
    };
  }
  const history=[], baseline=ewma(100), smooth=ewma(20);
  let previous=-Infinity, quiet=0;
  return x => {
    if(x.length!==m.names.length || !x.every(v=>v===null||Number.isFinite(v))) throw Error("Invalid profile C vector");
    const score=linear(m.primary,x), estimate=linear(m.support,m.ix.map(i=>x[i]));
    history.push(score);
    const delta=history.length>3 ? score-baseline(history.shift()) : 0;
    const average=smooth(delta);
    const active=Math.min(previous,delta)>=m.cut && average>=.8*m.cut && estimate>0;
    const onset=active && !quiet;
    previous=delta;
    quiet=active ? 9 : Math.max(0,quiet-1);
    return {score,estimate,delta,average,active,onset};
  };
}

export function scenario(m,kind) {
  const step=session(m);
  return Array.from({length:31},(_,i)=>{
    const alpha=kind==="stable" ? 0 : kind==="brief" ? +(i===10) : Math.max(0,Math.min(1,(i-7)/6,(25-i)/4));
    return step(m.rest.map((v,j)=>v+alpha*(m.rise[j]-v)));
  });
}
