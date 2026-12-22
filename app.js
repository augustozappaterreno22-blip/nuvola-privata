"use strict";
/* Il sito non contiene dati: li chiede al PC, che risponde solo dopo la password. */
const $ = s => document.querySelector(s);
const app = $("#app");
const LOCALE = location.hostname === "127.0.0.1";
const S = { base: LOCALE ? location.origin : localStorage.base || "", token: localStorage.token || "",
  media: [], spazio: null, filtro: "tutti", q: "", qv: "", qf: "", ff: "file", scelti: null, fuori: null, lontano: true, attesa: "", errore: "", bloccato: false, finoA: 0, chiesto: false, ricordo: false, nuova: "", file: [], voci: [], giro: 0 };
const NOME = "Cloud Tiago";
/* La pagina aperta: cosa si può selezionare, come si ridisegna e si ricarica, cosa c'è nei 3 puntini. */
let PG = null;

/* ---------- piccoli attrezzi ---------- */
function el(tag, attr = {}, ...figli) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k in e && k !== "list" && typeof v !== "string") e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...figli.flat().filter(f => f != null && f !== false));
  return e;
}
const DISEGNI = {
  piu: "M12 5v14M5 12h14", cerca: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4", indietro: "M15 5l-7 7 7 7",
  avanti: "M9 5l7 7-7 7", chiudi: "M6 6l12 12M18 6L6 18", copia: "M9 9h11v11H9zM5 15H4V4h11v1",
  occhio: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  cestino: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13", scarica: "M12 4v11M7 11l5 5 5-5M5 20h14",
  spunta: "M5 13l4 4L19 7", esci: "M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10", dado: "M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5",
  punti: "M5 12h.01M12 12h.01M19 12h.01", condividi: "M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1", occhioNo: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M4 4l16 16",
  recupera: "M9 7L4 12l5 5M4 12h10a5 5 0 0 1 5 5v2"
};
function icona(n) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", DISEGNI[n]); s.append(p); return s;
}
const tondo = (ic, nome, onclick, cl = "") => el("button", { class: "tondo " + cl, "aria-label": nome, title: nome, onclick }, icona(ic));
let tAvviso;
function avviso(t) {
  const a = $("#avviso"); a.textContent = t; a.hidden = false;
  clearTimeout(tAvviso); tAvviso = setTimeout(() => a.hidden = true, 2800);
}
const quando = t => new Date(t * 1000).toLocaleString("it", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
const attendi = ms => new Promise(r => setTimeout(r, ms));
function byte(n) {
  const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0;
  while (n >= 1000 && i < 4) { n /= 1000; i++; }
  return n.toLocaleString("it", { maximumFractionDigits: n < 10 && i > 2 ? 2 : 0 }) + " " + u[i];
}
const durata = s => s == null ? "" : Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
async function copia(t) {
  try { await navigator.clipboard.writeText(t); avviso("Copiato"); } catch { avviso("Non riesco a copiare: tieni premuto sul testo"); }
}

/* Un codice a caso, così il PC riconosce questo telefono anche dopo un nuovo accesso. */
function dispositivo() {
  if (!/^[0-9a-f]{32}$/.test(localStorage.dispositivo || ""))
    localStorage.dispositivo = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, "0")).join("");
  return localStorage.dispositivo;
}
async function modello() {
  try { return (await navigator.userAgentData.getHighEntropyValues(["model"])).model || ""; } catch { return ""; }
}

/* ---------- trovare il PC ---------- */
const byteDa64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function segnale() {
  /* Ultimo messaggio con firma valida del PC; gli altri si ignorano. */
  const r = await fetch(`https://ntfy.sh/${NUVOLA.canale}/json?poll=1&since=12h`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error("segnale");
  const chiave = await crypto.subtle.importKey("spki", byteDa64(NUVOLA.chiave), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  let ultimo = null;
  for (const riga of (await r.text()).split("\n")) {
    try {
      const m = JSON.parse(JSON.parse(riga).message);
      const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, chiave, byteDa64(m.f), new TextEncoder().encode(m.p));
      const d = JSON.parse(m.p);
      if (ok && (!ultimo || d.t > ultimo.t)) ultimo = d;
    } catch { }
  }
  return ultimo;
}
async function prova(base) {
  if (!base) return null;
  try {
    const r = await fetch(base + "/api/stato", { cache: "no-store", signal: AbortSignal.timeout(7000) });
    const d = await r.json();
    return d.nuvola ? d : null;
  } catch { return null; }
}
/* null = tutto a posto, altrimenti il motivo per cui il sito è staccato */
async function collega() {
  let st = await prova(S.base);
  if (!st && !LOCALE) {
    let s;
    try { s = await segnale(); } catch { return navigator.onLine ? "pc" : "rete"; }
    if (!s) return "pc";
    if (s.s === "avvio") return "avvio";
    if (s.s !== "on") return "spento";
    if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(s.u)) return "pc";
    S.base = localStorage.base = s.u;
    st = await prova(S.base);
  }
  if (!st) return "pc";
  if (!st.acceso) return "spento";
  return st.disco ? null : "disco";
}
/* Solo due casi chiudono il sito: Off dal PC e disco staccato. Se il PC non risponde ancora, il sito resta
   aperto e usabile: le richieste aspettano qui e partono da sole appena torna. */
const MOTIVI = {
  spento: ["Sito off", "Appena torna acceso, la pagina si apre da sola."],
  disco: ["Disco non collegato", "Attacca il disco Toshiba al PC: la pagina si apre da sola."]
};
let controllo = null, attese = [];
function verifica() {
  return controllo ||= (async () => {
    const base = S.base, motivo = await collega(), chiuso = MOTIVI[motivo] ? motivo : null, prima = S.fuori;
    S.fuori = chiuso;
    S.lontano = !!motivo;
    if (chiuso !== prima) mostra();
    else if (!motivo && base !== S.base && S.token && !document.querySelector("form, .visore") && !S.scelti) mostra();
    if (!motivo) attese.splice(0).forEach(f => f());
  })().finally(() => controllo = null);
}
const connesso = () => S.lontano ? new Promise(f => attese.push(f)) : null;
let battito = 0;
setInterval(() => { battito++; if (!document.hidden && (S.lontano || S.fuori || (!coda.attivo && battito % 3 === 0))) verifica(); }, 5000);
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (!coda.attivo) via(); } else verifica().then(battiti); });

/* Con il PC lontano si entra subito e la password si controlla appena risponde: fino ad allora non si vede nessun dato. */
let accesso = null;
function accedi() {
  return accesso ||= (async () => {
    try {
      S.token = (await api("/api/entra", { metodo: "POST", corpo: { password: S.attesa, dispositivo: dispositivo(), modello: await modello() } })).token;
      localStorage.token = S.token; S.attesa = "";
    } catch (x) {
      if (!x.rete) {
        S.attesa = "";
        if (x.dati?.attesa) S.finoA = Date.now() + x.dati.attesa * 1000;
        else if (x.dati?.codice !== "bloccato") S.errore = x.message;
        mostra();
      }
      throw x;
    }
  })().finally(() => accesso = null);
}
/* Fa sapere al PC che questo dispositivo è sul sito, e quando se ne va. */
let batte = false;
async function battiti() {
  if (batte || !S.token || S.lontano || S.fuori || S.bloccato || document.hidden) return;
  batte = true;
  try { await api("/api/io"); } catch { } finally { batte = false; }
}
setInterval(battiti, 3000);
/* Sulla pagina d'ingresso (o se bloccato) chiede al PC: sono sbloccato? mi hanno dato l'accesso? c'è una password per me? */
let chiede = false;
async function controllaAccesso() {
  if (chiede || S.lontano || S.fuori || S.attesa || document.hidden || !(S.bloccato || !S.token)) return;
  chiede = true;
  try {
    const f = await fetch(S.base + "/api/accesso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dispositivo: dispositivo(), modello: await modello() }) });
    if (!f.ok) return;
    const d = await f.json(), prima = [S.bloccato, S.chiesto, S.nuova].join();
    if (d.token) { S.token = localStorage.token = d.token; S.bloccato = S.chiesto = false; S.finoA = 0; S.errore = ""; return mostra(); }
    S.bloccato = !!d.bloccato; S.chiesto = !!d.richiesta; S.nuova = d.password || "";
    S.finoA = d.attesa ? Date.now() + d.attesa * 1000 : 0; conto();
    if (prima !== [S.bloccato, S.chiesto, S.nuova].join()) mostra();
  } catch { } finally { chiede = false; }
}
setInterval(controllaAccesso, 3000);
function conto() {
  const c = $("#conto"); if (!c) return;
  const s = Math.max(0, Math.ceil((S.finoA - Date.now()) / 1000)), o = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  c.hidden = !s; $("#entra").disabled = !!s || !!S.attesa;
  if (s) c.textContent = `Troppi tentativi sbagliati. Riprova tra ${o ? o + ":" + String(m).padStart(2, "0") : m}:${String(s % 60).padStart(2, "0")}`;
}
setInterval(conto, 1000);
function via() {
  if (S.token && !S.lontano) fetch(S.base + "/api/io/via", { method: "POST", keepalive: true, headers: { Authorization: "Bearer " + S.token } }).catch(() => { });
}
addEventListener("pagehide", via);

async function api(via, { metodo = "GET", corpo, grezzo } = {}) {
  let r;
  for (;;) {
    await connesso();
    if (!S.token && S.attesa && via !== "/api/entra") await accedi();
    const h = {};
    if (S.token) h.Authorization = "Bearer " + S.token;
    if (corpo) h["Content-Type"] = "application/json";
    try { r = await fetch(S.base + via, { method: metodo, headers: h, body: grezzo || (corpo && JSON.stringify(corpo)) }); break; }
    catch {
      S.lontano = true; verifica();
      if (metodo !== "GET") throw Object.assign(new Error("Connessione persa, riprova"), { rete: true });
      await attendi(300);
    }
  }
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d;
  if (d.codice === "accesso") { S.token = ""; delete localStorage.token; mostra(); }
  if (d.codice === "bloccato") { S.bloccato = true; S.attesa = ""; coda.file = []; mostra(); }
  if (d.codice === "spento" || d.codice === "disco") { S.fuori = d.codice; S.lontano = true; mostra(); }
  throw Object.assign(new Error(d.errore || "Qualcosa non ha funzionato"), { stato: r.status, dati: d });
}

/* ---------- pagine ---------- */
function mostra() {
  S.giro++;
  document.querySelectorAll(".visore, .sotto, .velo").forEach(e => e.remove());
  S.scelti = null; PG = null; document.body.classList.remove("scegli");
  if (S.fuori) return pStaccato(S.fuori);
  if (S.bloccato) return app.replaceChildren(el("div", { class: "centro off" }, el("div", { class: "divieto" }), el("h1", {}, "Bloccato"), el("p", { class: "quieto" }, "Questo dispositivo non può entrare. Solo Tiago può sbloccarlo.")));
  if (!S.token && !S.attesa) return S.nuova ? pNuova() : S.chiesto && !S.ricordo ? pChiesto() : pEntra();
  const [sez, id] = location.hash.slice(1).split("/");
  if (sez === "foto") return pFoto(id);
  if (sez === "file") return pFile();
  if (sez === "password") return id === "nuova" ? pModifica() : id ? pVoce(id) : pPassword();
  pHome();
}
let vecchia = location.hash;
addEventListener("hashchange", () => {
  const [a, b] = [vecchia, location.hash]; vecchia = b;
  if (a.startsWith("#foto") && b.startsWith("#foto") && !S.fuori && !S.bloccato && S.token) {   /* il visore non ridisegna la griglia */
    document.querySelectorAll(".visore").forEach(e => e.remove());
    const id = b.split("/")[1]; if (id) visore(id);
    return;
  }
  S.scelti = null; mostra(); scrollTo(0, 0);
});
const vai = h => { location.hash = h; };

function pStaccato(m) {
  const [t, s] = MOTIVI[m];
  return app.replaceChildren(el("div", { class: "centro off" }, el("div", { class: "giro" }), el("h1", {}, t), el("p", { class: "quieto" }, s)));
}
function pEntra() {
  const err = el("p", { class: "errore", role: "alert" });
  const inp = el("input", { type: "password", autocomplete: "current-password", autocapitalize: "off", spellcheck: "false", "aria-label": "Password", placeholder: "Password" });
  const btn = el("button", { class: "pieno", type: "submit", id: "entra" }, "Entra");
  const occhio = tondo("occhio", "Mostra o nascondi la password", () => {
    const su = inp.type === "password"; inp.type = su ? "text" : "password"; occhio.replaceChildren(icona(su ? "occhioNo" : "occhio")); inp.focus();
  }); occhio.type = "button";
  app.replaceChildren(el("form", { class: "centro", onsubmit: async e => {
    e.preventDefault(); if (!inp.value) return; btn.disabled = true; err.textContent = "";
    S.attesa = inp.value;
    if (S.lontano) { accedi().catch(() => { }); return mostra(); }
    /* PC vicino: la risposta arriva in un attimo. Se tarda, si entra lo stesso. */
    const esito = accedi().then(() => "ok", x => x);
    const x = await Promise.race([esito, attendi(1500)]);
    if (x === "ok" || x === undefined || x.rete) { if (S.attesa || S.token) mostra(); }
  } }, el("div", { class: "spina on" }), el("h1", {}, NOME), el("p", { class: "quieto" }, "Scrivi la password per entrare."), el("div", { class: "pw" }, inp, occhio),
    err, el("p", { class: "errore", id: "conto", hidden: true, role: "status" }), btn, el("button", { class: "testo-verde", type: "button", onclick: pDimenticata }, "Password dimenticata?")));
  err.textContent = S.errore; S.errore = ""; conto(); controllaAccesso();
  inp.focus();
}
function pDimenticata() {
  const err = el("p", { class: "errore", role: "alert" }), inp = el("input", { autocomplete: "name", maxlength: "40", "aria-label": "Il tuo nome", placeholder: "Il tuo nome" }), btn = el("button", { class: "pieno", type: "submit" }, "Chiedi a Tiago");
  app.replaceChildren(el("form", { class: "centro", onsubmit: async e => {
    e.preventDefault(); if (!inp.value.trim()) return inp.focus();
    btn.disabled = true; err.textContent = "";
    try { await api("/api/dimenticata", { metodo: "POST", corpo: { dispositivo: dispositivo(), modello: await modello(), nome: inp.value } }); S.chiesto = true; S.ricordo = false; mostra(); }
    catch (x) { err.textContent = x.message; btn.disabled = false; }
  } }, el("h1", {}, "Password dimenticata"), el("p", { class: "quieto" }, "Scrivi chi sei: Tiago riceve la richiesta sul suo PC."), inp, err, btn, el("button", { class: "testo-verde", type: "button", onclick: () => pEntra() }, "Indietro")));
  inp.focus();
}
function pChiesto() {
  app.replaceChildren(el("div", { class: "centro off" }, el("div", { class: "giro" }), el("h1", {}, "Richiesta inviata"), el("p", { class: "quieto" }, "Tieni aperta questa pagina. Appena Tiago risponde, entri o vedi la tua password nuova."),
    el("button", { class: "testo-verde", onclick: () => { S.ricordo = true; mostra(); } }, "Mi sono ricordato la password")));
}
function pNuova() {
  app.replaceChildren(el("div", { class: "centro" }, el("h1", {}, "La tua password"), el("p", { class: "quieto" }, "È solo tua. Segnala prima di entrare: poi non si vede più."), el("div", { class: "nuova segreto" }, S.nuova),
    el("button", { class: "lieve", onclick: () => copia(S.nuova) }, "Copia"), el("button", { class: "pieno", onclick: () => { S.attesa = S.nuova; S.nuova = ""; S.chiesto = false; mostra(); accedi().catch(() => { }); } }, "Entra")));
}
async function pHome() {
  const giro = S.giro;
  const sFoto = el("div", { class: "striscia" }, [0, 1, 2, 3].map(() => el("span")));
  const sPass = el("div", { class: "striscia" }, [0, 1, 2, 3].map(() => el("span")));
  const nFoto = el("span", { class: "quieto" }, "\u00a0"), nPass = el("span", { class: "quieto" }, "\u00a0"), nFile = el("span", { class: "quieto" }, "\u00a0"), sFile = el("div", { class: "striscia" }, [0, 1, 2, 3].map(() => el("span"))), io = el("div", { class: "io" }), disco = el("div", { class: "disco" });
  app.replaceChildren(
    el("div", { class: "testa" }, el("h1", {}, NOME), tondo("esci", "Esci", async () => {
      if (!confirm("Vuoi uscire su questo dispositivo?")) return;
      if (!S.lontano) await api("/api/esci", { metodo: "POST" }).catch(() => { }); S.token = S.attesa = ""; delete localStorage.token; mostra();
    })),
    el("div", { class: "sezioni" },
      el("button", { class: "sezione", onclick: () => vai("foto") }, sFoto, el("div", {}, el("strong", {}, "Foto e video"), nFoto)),
      el("button", { class: "sezione", onclick: () => vai("password") }, sPass, el("div", {}, el("strong", {}, "Password"), nPass)),
      el("button", { class: "sezione", onclick: () => vai("file") }, sFile, el("div", {}, el("strong", {}, "File"), nFile))), disco, io);
  try {
    const [m, v, f3, me] = await Promise.all([api("/api/media"), api("/api/voci"), api("/api/media?filtro=file"), api("/api/io")]);
    if (giro !== S.giro) return;
    const f = m.media.filter(x => x.tipo === "foto").length, w = m.media.length - f;
    nFoto.textContent = m.media.length ? [f && `${f} foto`, w && `${w} video`].filter(Boolean).join(", ") : "Ancora niente";
    nPass.textContent = v.voci.length ? (v.voci.length === 1 ? "1 voce" : v.voci.length + " voci") : "Ancora niente";
    if (m.media.length) sFoto.replaceChildren(...[0, 1, 2, 3].map(i => m.media[i]?.mini ? el("img", { src: S.base + m.media[i].mini, alt: "" }) : el("span")));
    if (v.voci.length) sPass.replaceChildren(...[0, 1, 2, 3].map(i => v.voci[i] ? volto(v.voci[i]) : el("span")));
    const nf = f3.media.length;
    nFile.textContent = nf ? nf + " file" : "Ancora niente";
    if (nf) sFile.replaceChildren(...[0, 1, 2, 3].map(i => el("span", { style: "font-size:13px;font-weight:700" }, f3.media[i] ? estensione(f3.media[i].nome) : "")));
    io.replaceChildren(el("div", {}, el("h2", {}, me.nome), el("p", { class: "quieto" }, "Il nome che si vede su quello che carichi da qui")),
      el("button", { class: "lieve", onclick: async () => {
        const n = prompt("Come si chiama questo dispositivo?", me.nome);
        if (!n?.trim()) return;
        try { await api("/api/io", { metodo: "POST", corpo: { nome: n } }); mostra(); } catch (x) { avviso(x.message); }
      } }, "Cambia"));
    if (m.spazio) {
      const u = m.spazio.totale - m.spazio.libero;
      disco.replaceChildren(el("h2", {}, "Disco Toshiba"), el("div", { class: "barra" }, el("i", { style: `width:${Math.max(1, u / m.spazio.totale * 100)}%` })),
        el("p", { class: "quieto" }, `${byte(m.spazio.libero)} liberi su ${byte(m.spazio.totale)}`));
    }
  } catch (x) { if (giro === S.giro) avviso(x.message); }
}

/* barra in basso con ricerca e + */
function barra(segnaposto, valore, cambia, piu, nomePiu) {
  let t;
  const inp = el("input", { type: "search", placeholder: segnaposto, "aria-label": segnaposto, enterkeyhint: "search", autocomplete: "off",
    oninput: () => { x.hidden = !inp.value; clearTimeout(t); t = setTimeout(() => cambia(inp.value), 250); },
    onkeydown: e => { if (e.key === "Enter") inp.blur(); } });
  inp.value = valore;
  const x = el("button", { class: "tondo", type: "button", "aria-label": "Cancella ricerca", style: "margin-right:-14px", onclick: () => { inp.value = ""; x.hidden = true; cambia(""); } }, icona("chiudi"));
  x.hidden = !valore;
  const b = el("div", { class: "sotto", id: "barra" }, el("div", {}, el("div", { class: "cerca" }, icona("cerca"), inp, x), el("button", { class: "piu", "aria-label": nomePiu, onclick: piu }, icona("piu"))));
  document.body.append(b); return b;
}

/* ---------- selezione, 3 puntini, condivisione ---------- */
function tastiScelta() {
  return [el("button", { class: "testo-verde", id: "tutto", hidden: true, onclick: () => { const t = PG.ids(); S.scelti = new Set(t.every(i => S.scelti.has(i)) ? [] : t); PG.disegna(); } }, "Tutto"),
    el("button", { class: "testo-verde", id: "seleziona", onclick: () => { S.scelti = S.scelti ? null : new Set(); PG.disegna(); } }, "Seleziona")];
}
function tocca(c, id) {
  S.scelti.has(id) ? S.scelti.delete(id) : S.scelti.add(id);
  c.setAttribute("aria-pressed", String(S.scelti.has(id))); barraScelte();
}
function barraScelte() {
  const b = $("#seleziona"), tutto = $("#tutto"); if (!b || !PG) return;
  const tutti = PG.ids(), ids = S.scelti ? tutti.filter(i => S.scelti.has(i)) : [], n = ids.length;
  document.body.classList.toggle("scegli", !!S.scelti);
  b.textContent = S.scelti ? "Annulla" : "Seleziona"; b.hidden = !tutti.length && !S.scelti;
  tutto.hidden = !S.scelti || !tutti.length; tutto.textContent = n && n === tutti.length ? "Nessuno" : "Tutto";
  $("#scelte")?.remove(); const barra = $("#barra"); if (barra) barra.hidden = !!S.scelti;
  if (!S.scelti) return;
  const punti = tondo("punti", "Cosa vuoi fare", () => menu(PG.azioni(ids)), "punti"); punti.disabled = !n;
  document.body.append(el("div", { class: "sotto", id: "scelte" }, el("div", { class: "scelte" },
    el("span", {}, n ? (n === 1 ? "1 selezionato" : n + " selezionati") : "Tocca quello che vuoi"), punti)));
}
function menu(voci) {
  const v = el("div", { class: "velo", onclick: () => v.remove() }, el("div", { class: "menu", role: "menu" }, voci.map(([nome, ic, fai, rosso]) =>
    el("button", { role: "menuitem", class: rosso ? "rosso" : "", onclick: fai }, nome, icona(ic)))));
  document.body.append(v); v.querySelector("button").focus({ preventScroll: true });
}
const azioniMedia = lista => ids => lista().find(m => m.id === ids[0])?.eliminato
  ? [["Recupera", "recupera", () => azione("recupera", ids)], ["Elimina per sempre", "cestino", () => azione("per_sempre", ids), true]]
  : [["Condividi", "condividi", () => condividi(lista().filter(m => ids.includes(m.id)))],
    ids.length === 1 && ["Scarica", "scarica", () => { const m = lista().find(m => m.id === ids[0]); location.href = S.base + m.file + "&scarica"; }],
    ["Elimina", "cestino", () => azione("elimina", ids), true]].filter(Boolean);
const GENERI = { pdf: "application/pdf", txt: "text/plain", csv: "text/csv", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", mp4: "video/mp4" };
/* Prende i file dal PC e apre la finestra di condivisione del telefono, con le app installate. */
async function condividi(lista) {
  if (!navigator.canShare) return avviso("Questo browser non sa condividere. Usa Scarica.");
  if (lista.reduce((s, m) => s + m.peso, 0) > 400e6) return avviso("Sono più di 400 MB: scegline di meno.");
  const ferma = new AbortController(), testo = el("p", { class: "quieto" }), via = el("button", { class: "pieno", hidden: true }, "Condividi adesso");
  const chiudi = () => { ferma.abort(); v.remove(); }, v = el("div", { class: "velo" }, el("div", { class: "pannello", role: "dialog", "aria-label": "Condividi" }, el("h2", {}, "Condividi"), testo, via, el("button", { class: "lieve", onclick: chiudi }, "Annulla")));
  document.body.append(v);
  try {
    const files = [];
    for (const m of lista) {
      testo.textContent = lista.length === 1 ? "Preparo…" : `Preparo ${files.length + 1} di ${lista.length}`;
      const f = await fetch(S.base + m.file + "&condividi", { signal: ferma.signal }); if (!f.ok) throw new Error("Non riesco a prendere " + m.nome);
      const b = await f.blob(), tipo = m.tipo === "file" ? GENERI[estensione(m.nome).toLowerCase()] || "application/octet-stream" : b.type;
      files.push(new File([b], m.nome, { type: tipo }));
    }
    if (!navigator.canShare({ files })) { testo.textContent = "Il telefono non sa condividere questo tipo di file. Scaricalo e mandalo da lì."; return; }
    const manda = async () => {
      try { await navigator.share({ files }); chiudi(); S.scelti = null; PG?.disegna(); }
      catch (x) {
        if (x.name === "AbortError") return chiudi();
        testo.textContent = files.length === 1 ? "Pronto." : `${files.length} elementi pronti.`; via.hidden = false;   /* il telefono vuole un tocco fresco */
      }
    };
    via.onclick = manda; await manda();
  } catch (x) { if (x.name !== "AbortError") { v.remove(); avviso(x instanceof TypeError ? "Connessione persa, riprova" : x.message); } }
}

/* ---------- foto e video ---------- */
let gFoto;
async function pFoto(id) {
  gFoto = el("div");
  const filtri = el("div", { class: "filtri" }, [["tutti", "Tutti"], ["foto", "Foto"], ["video", "Video"], ["eliminati", "Eliminati"]].map(([k, n]) =>
    el("button", { "aria-pressed": String(S.filtro === k), onclick: e => {
      S.filtro = k; S.scelti = null; filtri.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget))); caricaFoto();
    } }, n)));
  app.replaceChildren(el("div", { class: "testa" }, tondo("indietro", "Indietro", () => vai(""), "indietro"), el("h1", {}, "Foto e video"),
    tastiScelta()), filtri, gFoto);
  barra("Cerca: cane, mare, luglio…", S.q, q => { S.q = q; caricaFoto(); }, () => $("#scegli").click(), "Carica foto o video");
  PG = { ids: () => S.media.map(m => m.id), disegna: griglia, ricarica: caricaFoto, azioni: azioniMedia(() => S.media) };
  await caricaFoto();
  if (id && !document.querySelector(".visore")) visore(id);
}
let nFetch = 0;
async function caricaFoto() {
  const mio = ++nFetch;
  try {
    const d = await api(`/api/media?filtro=${S.filtro}&q=${encodeURIComponent(S.q)}`);
    if (mio !== nFetch) return;
    S.media = d.media; griglia();
  } catch (x) { if (mio === nFetch && S.token && !S.fuori) avviso(x.message); }
}
function griglia() {
  if (!gFoto?.isConnected) return;
  barraScelte();
  if (!S.media.length) {
    const [t, s] = S.q ? ["Nessun risultato", `Non ho trovato niente per «${S.q}».`] : S.filtro === "eliminati" ? ["Nessun elemento eliminato", "Quello che elimini finisce qui, così puoi recuperarlo."] : ["Ancora niente", "Tocca + in basso per caricare dalla galleria."];
    return gFoto.replaceChildren(el("div", { class: "vuoto" }, el("h2", {}, t), el("p", { class: "quieto" }, s)));
  }
  const fuori = []; let mese = "", g;
  for (const m of S.media) {
    const k = new Date(m.data * 1000).toLocaleDateString("it", { month: "long", year: "numeric" });
    if (k !== mese) { mese = k; g = el("div", { class: "griglia" }); fuori.push(el("h2", { class: "mese" }, k), g); }
    const c = el("button", { class: "casella", "aria-label": m.nome, onclick: () => {
      if (!S.scelti) return vai("foto/" + m.id);
      tocca(c, m.id);
    } });
    if (S.scelti) c.setAttribute("aria-pressed", String(S.scelti.has(m.id)));
    if (m.mini) c.append(el("img", { src: S.base + m.mini, alt: "", loading: "lazy", decoding: "async" })); else c.append(el("span", { class: "nome" }, m.nome));
    if (m.tipo === "video") c.append(el("span", { class: "durata" }, durata(m.durata) || "Video"));
    if (S.scelti) c.append(el("span", { class: "spunta" }, icona("spunta")));
    g.append(c);
  }
  gFoto.replaceChildren(...fuori);
}
async function azione(a, ids) {
  if (a === "per_sempre" && !confirm(`Eliminare per sempre ${ids.length === 1 ? "questo elemento" : ids.length + " elementi"}? Non si può annullare.`)) return false;
  try {
    await api("/api/media/azione", { metodo: "POST", corpo: { azione: a, ids } });
    avviso({ elimina: "Spostato in Eliminati", recupera: "Recuperato", per_sempre: "Eliminato per sempre" }[a]);
    S.scelti = null; await (PG?.ricarica || caricaFoto)(); return true;
  } catch (x) { avviso(x.message); return false; }
}
function visore(id) {
  const i = S.media.findIndex(m => m.id === id), m = S.media[i];
  if (!m) return vai("foto");
  const url = S.base + m.file, passo = d => { const n = S.media[i + d]; if (n) location.replace("#foto/" + n.id); };
  const chiudi = () => { v.remove(); vai("foto"); };
  const scena = el("div", { class: "scena" });
  const rotto = () => scena.replaceChildren(el("p", {}, "Questo formato non si vede nel browser. Puoi scaricarlo con il pulsante qui sotto."));
  scena.append(m.tipo === "video" ? el("video", { src: url, controls: true, playsinline: "", preload: "metadata", poster: m.mini && S.base + m.mini, onerror: rotto })
    : el("img", { src: url, alt: m.nome, onerror: rotto }));
  const tag = [...new Set(m.tag)].slice(0, 5).join(", ");
  const scorri = el("div", { class: "scorri" }, scena, el("dl", {}, [["Caricata da", m.chi], ["Dispositivo", m.chi_modello], ["Caricata il", quando(m.aggiunto)],
    ["Scattata il", quando(m.data)], ["Contenuto", tag], ["File", `${m.nome}, ${byte(m.peso)}`]].filter(r => r[1]).flatMap(([k, x]) => [el("dt", {}, k), el("dd", {}, x)])));
  let x0 = null, y0 = 0;
  scena.addEventListener("touchstart", e => { x0 = e.touches.length === 1 && (visualViewport?.scale || 1) < 1.05 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  scena.addEventListener("touchend", e => { if (x0 == null) return; const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 60 && Math.abs(d) > 1.5 * Math.abs(e.changedTouches[0].clientY - y0)) passo(d < 0 ? 1 : -1); x0 = null; }, { passive: true });
  const fatto = async a => { if (await azione(a, [m.id])) chiudi(); };
  const v = el("div", { class: "visore", role: "dialog", "aria-label": m.nome },
    el("header", {}, tondo("indietro", "Chiudi", chiudi),
      el("div", {}, el("strong", {}, quando(m.data)),
        el("button", { class: "da", onclick: () => { const giu = scorri.scrollTop > 40; scorri.scrollTo({ top: giu ? 0 : scorri.scrollHeight, behavior: "smooth" }); } }, "Da " + m.chi)), el("span", { class: "tondo" })),
    scorri,
    el("footer", {}, el("button", { onclick: () => passo(-1), disabled: !i, style: i ? null : "opacity:.35" }, icona("indietro"), "Prima"),
      m.eliminato ? el("button", { onclick: () => fatto("recupera") }, icona("recupera"), "Recupera") : el("a", { href: url + "&scarica", rel: "noopener" }, icona("scarica"), "Scarica"),
      !m.eliminato && el("button", { onclick: () => condividi([m]) }, icona("condividi"), "Condividi"),
      el("button", { onclick: () => fatto(m.eliminato ? "per_sempre" : "elimina") }, icona("cestino"), "Elimina"),
      el("button", { onclick: () => passo(1), disabled: i + 1 >= S.media.length, style: i + 1 < S.media.length ? null : "opacity:.35" }, icona("avanti"), "Dopo")));
  document.body.append(v);
}
addEventListener("keydown", e => {
  const b = { ArrowLeft: "footer button:first-child", ArrowRight: "footer button:last-child", Escape: "header button" }[e.key];
  if (b) document.querySelector(".visore " + b)?.click();
});

/* ---------- file ---------- */
const estensione = n => (/\.([a-z0-9]{1,5})$/i.exec(n)?.[1] || "file").toUpperCase();
let gFile, nFile2 = 0;
async function pFile() {
  gFile = el("div");
  const filtri = el("div", { class: "filtri" }, [["file", "File"], ["file_eliminati", "Eliminati"]].map(([k, n]) =>
    el("button", { "aria-pressed": String(S.ff === k), onclick: e => { S.ff = k; S.scelti = null; filtri.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget))); caricaFile(); } }, n)));
  app.replaceChildren(el("div", { class: "testa" }, tondo("indietro", "Indietro", () => vai(""), "indietro"), el("h1", {}, "File"), tastiScelta()), filtri, gFile);
  S.file = []; PG = { ids: () => S.file.map(m => m.id), disegna: listaFile, ricarica: caricaFile, azioni: azioniMedia(() => S.file) };
  barra("Cerca un file", S.qf, q => { S.qf = q; caricaFile(); }, () => $("#scegli-file").click(), "Carica file");
  await caricaFile();
}
async function caricaFile() {
  if (!gFile?.isConnected) return;
  const mio = ++nFile2;
  try {
    const d = await api(`/api/media?filtro=${S.ff}&q=${encodeURIComponent(S.qf)}`);
    if (mio !== nFile2) return;
    S.file = d.media; listaFile();
  } catch (x) { if (mio === nFile2 && S.token && !S.fuori) avviso(x.message); }
}
function listaFile() {
  if (!gFile?.isConnected) return;
  barraScelte();
  if (!S.file.length) return gFile.replaceChildren(el("div", { class: "vuoto" }, el("h2", {}, S.qf ? "Nessun risultato" : S.ff === "file" ? "Ancora niente" : "Nessun file eliminato"),
      el("p", { class: "quieto" }, S.qf ? `Non ho trovato niente per «${S.qf}».` : S.ff === "file" ? "Tocca + in basso per caricare un file." : "Quello che elimini finisce qui, così puoi recuperarlo.")));
  gFile.replaceChildren(el("div", { class: "elenco" }, S.file.map(m => {
    const dati = [el("span", { class: "tipo" }, estensione(m.nome)), el("div", {}, el("strong", {}, m.nome), el("span", { class: "quieto" }, `Da ${m.chi}, ${byte(m.peso)}`),
      el("span", { class: "quieto" }, new Date(m.aggiunto * 1000).toLocaleString("it", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })))];
    if (S.scelti) { const c = el("button", { class: "voce", "aria-pressed": String(S.scelti.has(m.id)), onclick: () => tocca(c, m.id) }, dati, el("span", { class: "cerchio" }, icona("spunta"))); return c; }
    return el("div", { class: "voce" }, dati, m.eliminato ? tondo("recupera", "Recupera " + m.nome, () => azione("recupera", [m.id])) : el("a", { class: "tondo", href: S.base + m.file, "aria-label": "Scarica " + m.nome }, icona("scarica")),
      tondo("punti", "Altro per " + m.nome, () => menu(PG.azioni([m.id]))));
  })));
}

/* ---------- caricamento ---------- */
const coda = { file: [], fatti: 0, tot: 0, attivo: false, falliti: [], doppi: 0 };
for (const [id, sezione] of [["#scegli", "foto"], ["#scegli-file", "file"]]) $(id).addEventListener("change", e => {
  coda.file.push(...[...e.target.files].map(file => ({ file, sezione }))); coda.tot += e.target.files.length; e.target.value = "";
  if (!coda.attivo && coda.file.length) svuota();
});
function progresso(nome, quota) {
  const c = $("#caricamenti"); c.hidden = false;
  c.replaceChildren(el("strong", {}, coda.tot === 1 ? "Carico 1 elemento" : `Carico ${Math.min(coda.fatti + 1, coda.tot)} di ${coda.tot}`), el("div", { class: "quieto" }, S.lontano ? "In attesa. Tieni aperta la pagina." : nome),
    el("div", { class: "barra" }, el("i", { style: `width:${Math.round(quota * 100)}%` })));
}
async function riprova(f) {
  /* La rete del telefono va e viene: insiste per circa due minuti. */
  for (let n = 0; ; n++) {
    try { return await f(); }
    catch (x) { if (!x.rete || n >= 12) throw x; await attendi(Math.min(1000 * 2 ** n, 12000)); await verifica(); }
  }
}
async function svuota() {
  coda.attivo = true;
  let schermo; try { schermo = await navigator.wakeLock?.request("screen"); } catch { }
  while (coda.file.length) {
    const { file: f, sezione } = coda.file.shift();
    try { await manda(f, sezione); } catch (x) { coda.falliti.push(f.name + ": " + x.message); }
    coda.fatti++;
    if (sezione === "file") await caricaFile();
    else if (gFoto?.isConnected && !S.scelti && !document.querySelector(".visore")) await caricaFoto();
    if (S.bloccato || (!S.token && !S.attesa)) { coda.file = []; break; }
  }
  schermo?.release?.();
  const ok = coda.fatti - coda.falliti.length - coda.doppi, c = $("#caricamenti");
  if (coda.falliti.length) c.replaceChildren(el("strong", {}, coda.falliti.length === 1 ? "1 elemento non caricato" : coda.falliti.length + " elementi non caricati"),
    ...coda.falliti.slice(0, 4).map(t => el("div", { class: "quieto" }, t)), el("button", { class: "testo-verde", onclick: () => c.hidden = true }, "Ho capito"));
  else { c.hidden = true; avviso([ok && (ok === 1 ? "1 elemento salvato sul Toshiba" : ok + " elementi salvati sul Toshiba"), coda.doppi && `${coda.doppi} già presenti`].filter(Boolean).join(", ")); }
  Object.assign(coda, { fatti: 0, tot: 0, attivo: false, falliti: [], doppi: 0 });
}
async function manda(f, sezione) {
  progresso(f.name, 0);
  if (S.lontano) { await connesso(); progresso(f.name, 0); }
  const { id, pezzo } = await riprova(() => api("/api/carica", { metodo: "POST", corpo: { nome: f.name, peso: f.size, data: f.lastModified, sezione } }));
  let da = 0;
  while (da < f.size) {
    try { da = (await riprova(() => api(`/api/carica/${id}?da=${da}`, { metodo: "PUT", grezzo: f.slice(da, da + pezzo) }))).ricevuti; }
    catch (x) { if (x.stato === 409 && x.dati.ricevuti != null && x.dati.ricevuti !== da) da = x.dati.ricevuti; else throw x; }
    progresso(f.name, da / f.size);
  }
  const r = await riprova(() => api(`/api/carica/${id}/fine`, { metodo: "POST" }));
  if (r.doppione) coda.doppi++;
  if (sezione !== "file" && !r.miniatura && f.type.startsWith("image/")) {   /* es. HEIC: il telefono lo sa leggere, il PC no */
    try { const b = await riduci(f, 480); await api(`/api/media/${r.id}/miniatura`, { metodo: "POST", grezzo: b }); } catch { }
  }
}
async function riduci(file, lato, quadrato) {
  const u = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = u; await im.decode();
    const w = im.naturalWidth, h = im.naturalHeight, c = document.createElement("canvas"), x = c.getContext("2d");
    if (quadrato) { const m = Math.min(w, h); c.width = c.height = lato; x.fillStyle = "#fff"; x.fillRect(0, 0, lato, lato); x.drawImage(im, (w - m) / 2, (h - m) / 2, m, m, 0, 0, lato, lato); }
    else { const s = Math.min(1, lato / Math.max(w, h)); c.width = w * s; c.height = h * s; x.drawImage(im, 0, 0, c.width, c.height); }
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(), "image/jpeg", .85));
  } finally { URL.revokeObjectURL(u); }
}
addEventListener("beforeunload", e => { if (coda.attivo) e.preventDefault(); });

/* ---------- password ---------- */
const TINTE = ["#12724A", "#8A4B12", "#2C5F8A", "#8A2C4F", "#5B4B9A", "#4F6B1A", "#1B6B70", "#9A3D2A"];
function volto(v, cl = "") {
  if (/^data:image\/(jpeg|png|webp);base64,/.test(v.foto || "")) return el("img", { class: "volto " + cl, src: v.foto, alt: "" });
  const t = v.titolo || "?"; let n = 0; for (const c of t) n = (n * 31 + c.codePointAt(0)) >>> 0;
  return el("span", { class: "volto " + cl, style: `background:${TINTE[n % 8]};color:#fff`, "aria-hidden": "true" }, [...t][0].toUpperCase());
}
async function pPassword() {
  const giro = S.giro, lista = el("div"); let nv = 0;
  app.replaceChildren(el("div", { class: "testa" }, tondo("indietro", "Indietro", () => vai(""), "indietro"), el("h1", {}, "Password"), tastiScelta()), lista);
  S.voci = [];
  const carica = async () => {
    const mio = ++nv;
    try {
      const { voci } = await api("/api/voci?q=" + encodeURIComponent(S.qv));
      if (giro !== S.giro || mio !== nv) return;
      S.voci = voci; disegna();
    } catch (x) { if (giro === S.giro) avviso(x.message); }
  };
  const disegna = () => {
    barraScelte();
    if (!S.voci.length) return lista.replaceChildren(el("div", { class: "vuoto" }, el("h2", {}, S.qv ? "Nessun risultato" : "Ancora niente"), el("p", { class: "quieto" }, S.qv ? `Non ho trovato niente per «${S.qv}».` : "Tocca + in basso per aggiungere la prima voce.")));
    const fuori = []; let l = "", g;
    for (const v of S.voci) {
      const k = [...v.titolo][0].toUpperCase();
      if (k !== l) { l = k; g = el("div", { class: "elenco" }); fuori.push(el("p", { class: "lettera" }, k), g); }
      const c = el("button", { class: "voce", onclick: () => S.scelti ? tocca(c, v.id) : vai("password/" + v.id) }, volto(v), el("div", {}, el("strong", {}, v.titolo), el("span", { class: "quieto" }, v.utente || v.sito || "")), S.scelti ? el("span", { class: "cerchio" }, icona("spunta")) : icona("avanti"));
      if (S.scelti) c.setAttribute("aria-pressed", String(S.scelti.has(v.id)));
      g.append(c);
    }
    lista.replaceChildren(...fuori);
  };
  PG = { ids: () => S.voci.map(v => v.id), disegna, ricarica: carica, azioni: ids => [["Elimina", "cestino", async () => {
    if (!confirm(`Eliminare per sempre ${ids.length === 1 ? "questa voce" : ids.length + " voci"}? Non si può annullare.`)) return;
    try { for (const i of ids) await api("/api/voci/" + i, { metodo: "DELETE" }); avviso("Eliminate"); } catch (x) { avviso(x.message); }
    S.scelti = null; carica();
  }, true]] };
  barra("Cerca nelle password", S.qv, q => { S.qv = q; carica(); }, () => vai("password/nuova"), "Aggiungi una voce");
  await carica();
}
async function pVoce(id) {
  const giro = S.giro; let v;
  app.replaceChildren(el("div", { class: "testa" }, tondo("indietro", "Indietro", () => vai("password"), "indietro")));
  try { v = await api("/api/voci/" + id); } catch (x) { avviso(x.message); if (x.stato === 404) vai("password"); return; }
  if (giro !== S.giro) return;
  const pallini = "••••••••••", seg = el("div", { class: "segreto" }, pallini);
  const campo = (nome, val, ...altro) => val && el("div", { class: "campo" }, el("div", {}, el("small", {}, nome), typeof val === "string" ? el("div", {}, val) : val), ...altro);
  let link = null; try { const u = new URL(/^https?:/i.test(v.sito) ? v.sito : "https://" + v.sito); if (v.sito) link = el("a", { href: u.href, target: "_blank", rel: "noopener noreferrer", style: "color:var(--verde)" }, v.sito); } catch { }
  app.replaceChildren(el("div", { class: "testa" }, tondo("indietro", "Indietro", () => vai("password"), "indietro"), el("span", { style: "flex:1" }), el("button", { class: "testo-verde", onclick: () => pModifica(v) }, "Modifica")),
    el("div", { class: "scheda" }, el("div", { class: "capo" }, volto(v, "grande"), el("h1", {}, v.titolo), el("p", { class: "quieto" }, "Modificata il " + new Date(v.modificata * 1000).toLocaleDateString("it", { day: "numeric", month: "long", year: "numeric" }))),
      el("div", { class: "elenco" }, campo("Nome utente", v.utente, tondo("copia", "Copia nome utente", () => copia(v.utente))),
        v.password && campo("Password", seg, tondo("occhio", "Mostra o nascondi", () => { seg.textContent = seg.textContent === pallini ? v.password : pallini; }), tondo("copia", "Copia password", () => copia(v.password))),
        campo("Sito", link || v.sito), v.note && campo("Note", el("div", { class: "note" }, v.note)), campo("Aggiunta da", v.chi)),
      el("button", { class: "lieve rosso", onclick: async () => {
        if (!confirm(`Eliminare «${v.titolo}»? Non si può annullare.`)) return;
        try { await api("/api/voci/" + id, { metodo: "DELETE" }); avviso("Eliminata"); vai("password"); } catch (x) { avviso(x.message); }
      } }, "Elimina")));
}
function genera() {
  const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789", casuale = n => { let x; const m = 256 - 256 % n, b = new Uint8Array(1); do crypto.getRandomValues(b); while ((x = b[0]) >= m); return x % n; };
  for (;;) { const p = [0, 1, 2].map(() => Array.from({ length: 6 }, () => a[casuale(a.length)]).join("")).join("-"); if (/\d/.test(p) && /[A-Z]/.test(p) && /[a-z]/.test(p)) return p; }
}
function pModifica(v = { titolo: "", utente: "", password: "", sito: "", note: "", foto: "" }) {
  S.giro++; document.querySelectorAll(".sotto").forEach(e => e.remove());
  let foto = v.foto; const err = el("p", { class: "errore", role: "alert" });
  const testo = (k, segnaposto, altro = {}) => { const i = el("input", { placeholder: segnaposto, autocomplete: "off", autocapitalize: "off", spellcheck: "false", ...altro }); i.value = v[k] || ""; return i; };
  const C = { titolo: testo("titolo", "Es. Instagram, Wi-Fi di casa", { autocapitalize: "sentences" }), utente: testo("utente", "Nome, email, numero…"), password: testo("password", "Password, PIN, codice…", { class: "segreto" }), sito: testo("sito", "instagram.com", { inputmode: "url" }) };
  const note = el("textarea", { rows: "3", placeholder: "Quello che vuoi" }); note.value = v.note || "";
  const dove = el("div"), ridisegna = () => dove.replaceChildren(volto({ titolo: C.titolo.value || "?", foto }, "grande"));
  C.titolo.addEventListener("input", ridisegna); ridisegna();
  const sel = $("#scegli-foto"); sel.onchange = async () => {
    const f = sel.files[0]; sel.value = ""; if (!f) return;
    try { const b = await riduci(f, 256, true); foto = await new Promise(r => { const l = new FileReader(); l.onload = () => r(l.result); l.readAsDataURL(b); }); ridisegna(); } catch { avviso("Non riesco a leggere questa foto"); }
  };
  const riga = (n, i, ...a) => el("div", { class: "campo" }, el("label", {}, el("small", {}, n), i), ...a);
  const salva = el("button", { class: "testo-verde", type: "submit" }, "Salva");
  app.replaceChildren(el("form", { onsubmit: async e => {
    e.preventDefault(); salva.disabled = true; err.textContent = "";
    const corpo = { note: note.value, foto }; for (const k in C) corpo[k] = C[k].value;
    try { const r = await api("/api/voci" + (v.id ? "/" + v.id : ""), { metodo: v.id ? "PUT" : "POST", corpo }); avviso("Salvata"); v.id ? mostra() : location.replace("#password/" + r.id); }
    catch (x) { err.textContent = x.message; } finally { salva.disabled = false; }
  } }, el("div", { class: "testa" }, el("button", { class: "testo-verde", type: "button", onclick: () => v.id ? mostra() : vai("password") }, "Annulla"), el("span", { style: "flex:1" }), salva),
    el("div", { class: "scheda" }, el("div", { class: "capo" }, dove, el("div", {}, el("button", { class: "lieve", type: "button", onclick: () => sel.click() }, "Scegli foto"), " ", el("button", { class: "lieve", type: "button", onclick: () => { foto = ""; ridisegna(); } }, "Togli"))), err,
      el("div", { class: "elenco" }, riga("Nome", C.titolo), riga("Nome utente", C.utente), riga("Password", C.password, tondo("dado", "Crea una password sicura", () => { C.password.value = genera(); })), riga("Sito", C.sito), riga("Note", note)))));
  if (!v.id) C.titolo.focus();
}

/* ---------- via ---------- */
mostra();
verifica();
