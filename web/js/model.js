// PulseKin · evaluador del modelo de ML exportado por ml/train_v0.py (web/js/model_v0.json). Sin DOM: sirve en la web
// y en Node. makeRisk(spec) devuelve una función risk(f) compatible con LevelEngine: {p, p2, why}
//   p  = P(desmayo en ≤180 s) → se compara con t1 (nivel 1)
//   p2 = P(desmayo en ≤60 s)  → se compara con t2 (nivel 2)
//   why = cuánto baja p si "neutralizamos" cada grupo de características (explicación por oclusión)

const sigmoid = z => 1 / (1 + Math.exp(-z));

function scorer(m, F) {
  if (m.type === "lr") {
    return x => {
      let z = m.b;
      for (let i = 0; i < F.length; i++) {
        const v = Number.isFinite(x[i]) ? x[i] : m.med[i];
        z += m.coef[i] * (v - m.mu[i]) / m.sd[i];
      }
      return sigmoid(z);
    };
  }
  // gradient boosting: suma de árboles pequeños (misma regla que sklearn: va a la izquierda si x ≤ umbral)
  return x => {
    let z = m.base;
    for (const tr of m.trees) {
      let n = 0;
      while (!tr.leaf[n]) {
        const v = x[tr.f[n]];
        n = Number.isFinite(v) ? (v <= tr.th[n] ? tr.l[n] : tr.r[n]) : (tr.nl[n] ? tr.l[n] : tr.r[n]);
      }
      z += tr.v[n];
    }
    return sigmoid(z);
  };
}

// grupos para el "por qué" y cómo se neutraliza cada uno (valores normales para su postura y movimiento)
const GROUPS = {
  taquicardia_quieta: (f) => {
    const exp = 12 * f.upright + 110 * f.mot30;
    return {dBase: exp, hr10: f.baseline + exp, hr30: f.baseline + exp};
  },
  caida_pulso: () => ({dropMax: 0}),
  bajada_rapida: () => ({slope30: 0, slope60: 0}),
  variabilidad: () => ({sd30: 1.5}),
};

export function makeRisk(spec) {
  const F = spec.features;
  const s1 = scorer(spec.p1, F), s2 = scorer(spec.p2, F);
  const vec = f => F.map(k => f[k]);
  return function riskML(f) {
    if (!Number.isFinite(f.hr30)) return {p: 0, p2: 0, why: {}};
    const p = s1(vec(f)), p2 = s2(vec(f));
    const why = {};
    for (const [k, neutral] of Object.entries(GROUPS)) {
      const q = s1(vec({...f, ...neutral(f)}));
      why[k] = p > 0.02 ? Math.max(0, Math.min(1, (p - q) / p)) : 0;
    }
    return {p, p2, why};
  };
}

export async function loadModel(url = new URL("./model_v0.json", import.meta.url)) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`modelo no disponible (${r.status})`);
  const spec = await r.json();
  return {spec, risk: makeRisk(spec)};
}
