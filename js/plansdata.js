// Données par défaut de l'onglet 📐 Plans : mesures « à mesurer » et premier plan
// (le croquis éclairage + prises du 16/12/2026). Aucun import : store.js s'en sert
// pour créer ou migrer l'état, plans.js pour l'éditeur.
//
// Repère des plans, en mm :
//   X = distance à la paroi GAUCHE (côté conducteur), 0 → largeur
//   Y = hauteur depuis le plancher, 0 → hauteur
//   Z = distance à la CLOISON cabine, 0 → longueur
// Les dimensions du caisson viennent toujours de state.van (onglet Van 3D).

let _n = 0;
const pid = () => "p" + Date.now().toString(36) + (_n++).toString(36) + Math.random().toString(36).slice(2, 5);
const r10 = v => Math.round(v / 10) * 10;

// Fenêtres posées par Van Life School (devis 202611-93) : 1 latérale gauche,
// 2 sur les portes arrière. Taille connue, position à mesurer.
export const WIN_W = 457, WIN_H = 382;

// Mesures que Kélyan n'a pas encore prises : null = valeur par défaut, « à mesurer ».
export function emptyMesures() {
  return {
    doorZ: null, doorW: null, doorH: null,   // porte coulissante
    backW: null, backH: null,                // ouverture des portes arrière
    wSol: null, w1m: null, wPlaf: null,      // largeur intérieure (les parois rentrent vers le haut)
    win: [{ s: "left", c: null, y: null }, { s: "back", c: null, y: null }, { s: "back", c: null, y: null }],
  };
}

// Valeurs de remplacement tant que rien n'est mesuré. Indicatives, jamais exactes.
export function mesDefaults(van) {
  const { L, W, H } = van;
  return {
    doorZ: 75, doorW: 1250, doorH: Math.min(1500, H - 100),
    backW: Math.min(1550, W - 120), backH: Math.min(1550, H - 60),
    wSol: W, w1m: W, wPlaf: W,
    winC: (s, i) => (s === "back" ? r10(W * [0.5, 0.27, 0.73][i % 3]) : r10(L * [0.5, 0.3, 0.7][i % 3])),
    winY: Math.min(1150, H - WIN_H / 2 - 60),
  };
}

// Valeurs effectives + liste de ce qui reste « à mesurer ».
export function resolveMes(van, M) {
  const d = mesDefaults(van);
  const out = { unk: new Set() };
  ["doorZ", "doorW", "doorH", "backW", "backH", "wSol", "w1m", "wPlaf"].forEach(k => {
    const v = M[k];
    if (v === null || v === undefined || v === "" || isNaN(+v)) { out[k] = d[k]; out.unk.add(k); }
    else out[k] = +v;
  });
  out.win = (M.win || []).map((w, i) => {
    const unk = w.c === null || w.c === undefined || w.y === null || w.y === undefined;
    if (unk) out.unk.add("win" + i);
    return {
      s: w.s || "left",
      c: w.c === null || w.c === undefined ? d.winC(w.s, i) : +w.c,
      y: w.y === null || w.y === undefined ? d.winY : +w.y,
      w: WIN_W, h: WIN_H, unk,
    };
  });
  return out;
}

export const DEFAULT_GROUPS = () => [
  { id: "g-light", name: "Éclairage", color: "#c98a12", show: true },
  { id: "g-plug", name: "Prises & USB", color: "#2456a6", show: true },
  { id: "g-zone", name: "Zones techniques", color: "#6b6252", show: true },
];

// Premier plan : le croquis à main levée du 16/12/2026, repris au plus juste.
// Les positions sont lues en proportion de la feuille (le croquis n'est pas à
// l'échelle), puis arrondies à 10 mm. Les hauteurs ne figurent pas sur un croquis
// vu de dessus : valeurs d'usage, à valider (notées sur chaque objet).
export function defaultPlans(van) {
  const { L, W } = van;
  const o = (t, s, x, y, z, extra = {}) => ({
    id: pid(), t, s, x: r10(x), y: r10(y), z: r10(z), w: 100, h: 100,
    label: "", text: "", g: null, color: null, note: "", ...extra,
  });
  const HN = "Hauteur indicative, à valider.";
  const l1 = o("light", "ceiling", W / 2, 0, L * 0.78, { label: "1", g: "g-light" });
  const l2 = o("light", "ceiling", W / 2, 0, L * 0.47, { label: "2", g: "g-light" });
  const l3 = o("light", "ceiling", W * 0.11, 0, L * 0.25, { label: "3", g: "g-light" });
  const l4 = o("light", "ceiling", W * 0.64, 0, L * 0.06, { label: "4", g: "g-light" });
  const l5 = o("hold", "left", 0, 400, L - 100, { label: "5", g: "g-light", note: "Soute, coin arrière gauche. " + HN });
  const l6 = o("hold", "right", W, 400, L - 100, { label: "6", g: "g-light", note: "Soute, coin arrière droit. " + HN });
  const sw = (s, x, z, ctl, color, extra) => o("sw", s, x, 1100, z, { w: 70, h: 70, ctl, color, note: HN, ...extra });
  const plug = (t, s, x, y, z, note = HN) => o(t, s, x, y, z, { w: 80, h: 80, g: "g-plug", note });
  const objects = [
    l1, l2, l3, l4, l5, l6,
    sw("left", 0, L * 0.38, [l1.id, l2.id], "#c0392b"),
    sw("front", W * 0.81, 0, [l3.id, l4.id], "#2e7d32",
      { note: "Croquis : près de la porte coulissante, ≈ 30 cm derrière la cloison. " + HN }),
    sw("left", 0, L - 280, [l5.id, l6.id], "#8e44ad",
      { note: "* Allumage à l'ouverture des portes arrière ? " + HN }),
    plug("p230", "left", 0, 300, L * 0.45),
    plug("p230", "right", W, 300, L * 0.51),
    plug("usb", "front", W * 0.53, 300, 0, "Groupe avant USB + 12 V + 230 V. " + HN),
    plug("p12", "front", W * 0.47, 300, 0, "Groupe avant USB + 12 V + 230 V. " + HN),
    plug("p230", "front", W * 0.41, 300, 0, "Groupe avant USB + 12 V + 230 V. " + HN),
    plug("usb", "left", 0, 800, L - 480, "Près du lit. Hauteur à caler sur le matelas."),
    plug("usb", "left", 0, 800, L * 0.70, "Près du lit. Hauteur à caler sur le matelas."),
    o("zone", "floor", W * 0.86, 0, L * 0.735, { w: r10(W * 0.28), h: r10(L * 0.33), text: "Eau", color: "#4d94cc", g: "g-zone" }),
    o("zone", "floor", W * 0.16, 0, L * 0.06, { w: r10(W * 0.32), h: r10(L * 0.12), text: "Élec", color: "#e6a23c", g: "g-zone" }),
    o("text", "floor", W * 0.27, 0, L * 0.93, { w: 0, h: 0, fs: 70, text: "* allumage\nà l'ouverture ?" }),
  ];
  return {
    rev: 1,
    title: "Éclairage & prises",
    note: "Repris du croquis à main levée du 16/12/2026 : positions approximatives, hauteurs à définir avec Van Life School.",
    mesures: emptyMesures(),
    groups: DEFAULT_GROUPS(),
    objects,
  };
}

// Complète un état « plans » ancien ou partiel sans rien écraser.
export function ensurePlans(s) {
  if (!s.plans || typeof s.plans !== "object") { s.plans = defaultPlans(s.van); return; }
  const P = s.plans;
  if (!Array.isArray(P.objects)) P.objects = [];
  if (!Array.isArray(P.groups)) P.groups = [];
  if (typeof P.title !== "string") P.title = "Plan";
  if (typeof P.note !== "string") P.note = "";
  const def = emptyMesures();
  if (!P.mesures || typeof P.mesures !== "object") P.mesures = def;
  Object.keys(def).forEach(k => { if (!(k in P.mesures)) P.mesures[k] = def[k]; });
  if (!Array.isArray(P.mesures.win)) P.mesures.win = def.win;
}
