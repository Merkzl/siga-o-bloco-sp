// Siga o Bloco SP — aplicação principal
(function () {
"use strict";
const CFG = window.BAB_CONFIG || {};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
};

// ---------- vocabulário ----------
const ZONAS = { C: "Centro", N: "Zona Norte", S: "Zona Sul", L: "Zona Leste", O: "Zona Oeste" };
const ZORD = ["C", "O", "S", "N", "L"];
const CATS = {
  tradicional: ["Tradicional", "#E3266A"], megabloco: ["Megabloco", "#F07C1A"], tematico: ["Temático", "#0A9FBF"],
  lgbt: ["LGBTQIA+", "#8A4FFF"], infantil: ["Infantil", "#23A55A"], afro: ["Afro", "#A0522D"],
  mulheres: ["Mulheres", "#C2369E"], comunidade: ["Comunidade", "#3F63E0"]
};
const RITMOS = {
  samba: "Samba e marchinhas", axe: "Axé", pagode: "Pagode", pop: "Pop", eletronico: "Eletrônica", funk: "Funk e trap",
  rock: "Rock", forro: "Forró", frevo: "Frevo e maracatu", reggae: "Reggae", sertanejo: "Sertanejo", latino: "Latino", fanfarra: "Fanfarra"
};
const HORAS = { manha: ["Manhã", "até 12h"], tarde: ["Tarde", "12h às 18h"], noite: ["Noite", "a partir das 18h"] };
const PORTES = { pequeno: "Pequeno", medio: "Médio", grande: "Grande", mega: "Megabloco" };
const ACESSO_KM = 0.65; // ~12 min a pé
const ICON = {
  metro: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="6" fill="#0455A1"/><path d="M6 17V7h2.2L12 12l3.8-5H18v10h-2.3v-6.2L12 15.6l-3.7-4.8V17z" fill="#fff"/></svg>`,
  cptm: `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="6" fill="#CA016B"/><path d="M8 5h8a2 2 0 0 1 2 2v7a2.5 2.5 0 0 1-2.5 2.5l1.5 2.5h-1.8l-1.4-2.5h-3.6L8.8 19H7l1.5-2.5A2.5 2.5 0 0 1 6 14V7a2 2 0 0 1 2-2zm0 2v4h8V7zm1 6.2a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2zm6 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z" fill="#fff"/></svg>`
};
const horaDe = b => { const m = mins(b.hc); return m == null ? "tarde" : m < 720 ? "manha" : m < 1080 ? "tarde" : "noite"; };
const PERIODOS = { pre: ["Pré-Carnaval", "#7B2CDB"], carnaval: ["Carnaval", "#FFB70A"], pos: ["Pós-Carnaval", "#FF6A1A"] };
const WD = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const pd = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const fd = s => { const x = pd(s); return WD[x.getDay()] + " " + String(x.getDate()).padStart(2, "0") + "/" + String(x.getMonth() + 1).padStart(2, "0"); };
const mins = h => { if (!h) return null; const [a, b] = h.split(":").map(Number); return a * 60 + b; };
const hm = m => { m = Math.round(m); const d = Math.floor(m / 1440); m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + "h" + String(m % 60).padStart(2, "0") + (d > 0 ? " (dia seguinte)" : ""); };
const hh = h => h ? h.replace(":", "h") : "—";
const dur = m => { m = Math.max(1, Math.round(m)); return m < 60 ? m + " min" : Math.floor(m / 60) + "h" + (m % 60 ? String(m % 60).padStart(2, "0") : ""); };
const kmTxt = d => d < 1 ? Math.round(d * 1000 / 10) * 10 + " m" : d.toFixed(1).replace(".", ",") + " km";

// ---------- estado ----------
let B = [], byId = {};
const novoSt = sort => ({ q: "", day: "", ritmo: "", ba: "", z: new Set(), c: new Set(), h: new Set(), pt: new Set(), tp: new Set(), per: "", sort });
let st = novoSt("hora");
let route = store.get("bab-roteiro", []);
let stay = store.get("bab-stay", 120);
let mode = store.get("bab-modo", "pe");
let me = null; // posição do usuário
let selDay = "";

// ---------- tema ----------
function temaAtual() {
  const t = document.documentElement.dataset.theme;
  if (t) return t;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
$("#tema").addEventListener("click", () => {
  const t = temaAtual() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("bab-tema", t); } catch (e) { }
  setTiles();
});
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", setTiles);

// ---------- avaliações ----------
const devId = (() => { let d = store.get("bab-device", ""); if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); store.set("bab-device", d); } return d; })();
const Notas = {
  remoto: !!(CFG.supabaseUrl && CFG.supabaseAnonKey),
  resumo: {}, minhas: store.get("bab-notas", {}),
  h() { const k = CFG.supabaseAnonKey, o = { apikey: k, "Content-Type": "application/json" }; if (!k.startsWith("sb_")) o.Authorization = "Bearer " + k; return o; },
  async carregar() {
    if (!this.remoto) { this.resumoLocal(); return; }
    try {
      const r = await fetch(CFG.supabaseUrl + "/rest/v1/resumo_avaliacoes?select=bloco_id,media,total", { headers: this.h() });
      if (!r.ok) throw new Error(r.status);
      const rows = await r.json();
      this.resumo = {};
      for (const x of rows) this.resumo[x.bloco_id] = { m: +x.media, n: +x.total };
    } catch (e) { this.remoto = false; this.resumoLocal(); }
  },
  resumoLocal() { this.resumo = {}; for (const [k, v] of Object.entries(this.minhas)) this.resumo[k] = { m: v, n: 1 }; },
  async dar(id, n) {
    const antes = this.minhas[id];
    this.minhas[id] = n; store.set("bab-notas", this.minhas);
    if (!this.remoto) { this.resumoLocal(); return true; }
    try {
      const r = await fetch(CFG.supabaseUrl + "/rest/v1/avaliacoes?on_conflict=bloco_id,device_id", {
        method: "POST", headers: { ...this.h(), Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ bloco_id: id, device_id: devId, estrelas: n })
      });
      if (!r.ok) throw new Error(r.status);
      const s = this.resumo[id] || { m: 0, n: 0 };
      if (antes) s.m = (s.m * s.n - antes + n) / s.n; else { s.m = (s.m * s.n + n) / (s.n + 1); s.n++; }
      this.resumo[id] = s;
      return true;
    } catch (e) { return false; }
  }
};
// ---------- check-in: "eu vou" e "eu fui" ----------
const rpc = (fn, body) => fetch(CFG.supabaseUrl + "/rest/v1/rpc/" + fn, { method: "POST", headers: Notas.h(), body: JSON.stringify(body) });
const Check = {
  remoto: !!(CFG.supabaseUrl && CFG.supabaseAnonKey),
  resumo: {}, meus: store.get("bab-checkins", {}),
  async carregar() {
    if (!this.remoto) return this.local();
    try {
      const r = await fetch(CFG.supabaseUrl + "/rest/v1/resumo_checkins?select=bloco_id,vou,fui", { headers: Notas.h() });
      if (!r.ok) throw new Error(r.status);
      this.resumo = {};
      for (const x of await r.json()) this.resumo[x.bloco_id] = { vou: +x.vou, fui: +x.fui };
    } catch (e) { this.remoto = false; this.local(); }
  },
  local() { this.resumo = {}; for (const [k, v] of Object.entries(this.meus)) this.resumo[k] = { vou: v.vou ? 1 : 0, fui: v.fui ? 1 : 0 }; },
  tem(id, t) { return !!(this.meus[id] && this.meus[id][t]); },
  n(id, t) { return (this.resumo[id] && this.resumo[id][t]) || 0; },
  async alternar(id, t) {
    const on = !this.tem(id, t);
    const m = this.meus[id] || (this.meus[id] = {});
    m[t] = on; store.set("bab-checkins", this.meus);
    const s = this.resumo[id] || (this.resumo[id] = { vou: 0, fui: 0 });
    s[t] = Math.max(0, s[t] + (on ? 1 : -1));
    if (!this.remoto) return true;
    try { const r = await rpc("marcar_checkin", { p_bloco: id, p_device: devId, p_tipo: t, p_on: on }); if (!r.ok) throw new Error(r.status); return true; }
    catch (e) { m[t] = !on; store.set("bab-checkins", this.meus); s[t] = Math.max(0, s[t] + (on ? -1 : 1)); return false; }
  }
};
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const pessoas = n => `${n} ${n === 1 ? "pessoa" : "pessoas"}`;
const tipoCk = b => hojeISO() >= b.d ? "fui" : "vou";
function ckBtn(b, attr) {
  const t = tipoCk(b), on = Check.tem(b.id, t), n = Check.n(b.id, t);
  const txt = t === "vou" ? (on ? "✓ Eu vou" : "🙋 Eu vou") : (on ? "✓ Eu fui" : "✅ Eu fui");
  return `<button type="button" class="ck2${on ? " on" : ""}" ${attr}="${t}" data-id="${b.id}" aria-pressed="${on}" title="${t === "vou" ? "Marque que você vai a este bloco" : "Marque que você foi a este bloco"}">${txt}${n ? `<span class="n"> · ${n}</span>` : ""}</button>`;
}
function checkinHtml(b) {
  const t = tipoCk(b), n = Check.n(b.id, t);
  return `<div class="checkin" id="m-check">${ckBtn(b, "data-ck")}
    <span class="ck-n">${n ? `${pessoas(n)} ${t === "vou" ? (n === 1 ? "vai" : "vão") : (n === 1 ? "foi" : "foram")}` : t === "vou" ? "Seja a primeira pessoa a marcar" : "Foi? Marque aqui"}</span></div>`;
}
function rateCard(b) {
  const s = Notas.resumo[b.id], mine = Notas.minhas[b.id] || 0;
  return `<div class="c-rate"><span class="c-avg">${s && s.n ? `<b>★</b> ${s.m.toFixed(1).replace(".", ",")} <span>(${s.n})</span>` : "Sem notas ainda"}</span>
    <span class="c-stars" role="radiogroup" aria-label="Sua nota para ${esc(b.n)}">${[1, 2, 3, 4, 5].map(i => `<button type="button" role="radio" aria-checked="${mine === i}" aria-label="${i} ${i === 1 ? "estrela" : "estrelas"}" data-cstar="${i}" data-id="${b.id}" class="${i <= mine ? "on" : ""}">★</button>`).join("")}</span></div>`;
}
const refreshCard = id => document.querySelectorAll(`#c-${CSS.escape(id)}`).forEach(el => { el.outerHTML = card(byId[id]); });

const starsTxt = id => { const s = Notas.resumo[id]; return s && s.n ? `<span class="stars-sm" title="${s.n} avaliação(ões)"><b>★</b>${s.m.toFixed(1).replace(".", ",")} <span>(${s.n})</span></span>` : `<span class="stars-sm">sem nota</span>`; };

// ---------- mapa principal ----------
let map, cluster, tiles = [], rmap, rlayer, rtiles;
function mkTiles() {
  return L.tileLayer(CFG.tiles.url, { maxZoom: 19, attribution: CFG.tiles.attribution, className: "tiles" });
}
function setTiles() { /* o tema escuro inverte os mapas por CSS */ }
function initMap() {
  map = L.map("map", { zoomControl: true, preferCanvas: false }).setView([-23.57, -46.62], 11);
  tiles.push([map, mkTiles().addTo(map)]);
  cluster = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 40, spiderfyOnMaxZoom: true, chunkedLoading: true });
  map.addLayer(cluster);
  map.on("popupopen", e => {
    const el = e.popup.getElement();
    el.onclick = ev => {
      const a = ev.target.closest("[data-add]"); if (a) { toggleRoute(a.dataset.add); return; }
      const o = ev.target.closest("[data-open]"); if (o) openBloco(o.dataset.open);
    };
  });
}
const pinIcon = (b, sel) => L.divIcon({ className: "", html: `<div class="pin${sel ? " sel" : ""}" style="background:${CATS[b.c[0]][1]}"></div>`, iconSize: sel ? [22, 22] : [16, 16] });
const markers = {};
function drawMarkers(list) {
  cluster.clearLayers();
  const ms = list.map(b => {
    let m = markers[b.id];
    if (!m) {
      m = L.marker([b.lat, b.lng], { icon: pinIcon(b), title: b.n });
      m.bindPopup(() => popupHtml(b));
      markers[b.id] = m;
    }
    return m;
  });
  cluster.addLayers(ms);
}
function popupHtml(b) {
  const on = route.includes(b.id);
  return `<b>${esc(b.n)}</b><br>${fd(b.d)} · ${hh(b.hc)} a ${hh(b.hf)}<br><span style="color:var(--mute)">${esc(b.l)} · ${esc(b.ba)}</span><br>
  <button type="button" data-add="${b.id}">${on ? "✓ No roteiro" : "+ Roteiro"}</button> <button type="button" data-open="${b.id}" style="background:var(--ink);color:var(--bg)">Detalhes</button>`;
}

// ---------- filtros ----------
function fillFilters() {
  $("#fritmo").innerHTML = `<option value="">Todos os ritmos</option>` + Object.entries(RITMOS).map(([k, v]) => `<option value="${k}">${v} (${B.filter(b => b.r === k).length})</option>`).join("");
  $("#fz").innerHTML = ZORD.map(z => `<button type="button" class="chip" aria-pressed="false" data-z="${z}">${ZONAS[z]}</button>`).join("");
  $("#fc").innerHTML = Object.entries(CATS).map(([k, [n, c]]) => `<button type="button" class="chip" aria-pressed="false" data-c="${k}"><i style="background:${c}"></i>${n}</button>`).join("");
  $("#total").textContent = B.length;
  $("#fh").innerHTML = Object.entries(HORAS).map(([k, [n, d]]) => `<button type="button" class="chip" aria-pressed="false" data-h="${k}">${n} <small>${d}</small></button>`).join("");
  $("#fp").innerHTML = Object.entries(PORTES).map(([k, n]) => `<button type="button" class="chip" aria-pressed="false" data-pt="${k}"><span class="porte p-${k}" aria-hidden="true"></span>${n}</button>`).join("");
  $("#ft").innerHTML = `<button type="button" class="chip" aria-pressed="false" data-tp="metro">${ICON.metro}Perto do metrô</button><button type="button" class="chip" aria-pressed="false" data-tp="cptm">${ICON.cptm}Perto da CPTM</button>`;
  $("#legend-acc").innerHTML = `${ICON.metro} estação de metrô e ${ICON.cptm} estação de trem da CPTM a até ~12 min a pé da concentração. Porte é estimado.`;
  fillBairros();
}
function fillBairros() {
  const base = B.filter(b => !st.z.size || st.z.has(b.z));
  const list = [...new Set(base.map(b => b.ba))].sort((a, b) => a.localeCompare(b, "pt"));
  if (!list.includes(st.ba)) st.ba = "";
  $("#fbairro").innerHTML = `<option value="">Todos os bairros</option>` + list.map(b => `<option${b === st.ba ? " selected" : ""}>${esc(b)}</option>`).join("");
}
function filt(semDia) {
  const q = norm(st.q.trim());
  return B.filter(b => (!st.z.size || st.z.has(b.z)) && (!st.c.size || b.c.some(c => st.c.has(c)))
    && (semDia || ((!st.day || b.d === st.day) && (!st.per || b.p === st.per)))
    && (!st.ritmo || b.r === st.ritmo) && (!st.ba || b.ba === st.ba)
    && (!st.h.size || st.h.has(b._h)) && (!st.pt.size || st.pt.has(b.pt))
    && (!st.tp.size || [...st.tp].every(t => t === "metro" ? b._m : b._t))
    && (!q || b._s.includes(q)));
}
// ---------- cards de dia ----------
function renderDays() {
  const base = filt(true);
  const dias = [...new Set(B.map(b => b.d))].sort();
  const cnt = d => base.filter(b => b.d === d).length;
  let h = `<button type="button" class="dcard all" data-dday="" aria-pressed="${!st.day && !st.per}"><span class="dw">Todos</span><span class="dn">${base.length}</span><span class="dc">blocos</span></button>`;
  for (const [k, [n, cor]] of Object.entries(PERIODOS)) {
    const ds = dias.filter(d => B.find(b => b.d === d && b.p === k));
    if (!ds.length) continue;
    h += `<div class="dgroup" style="--pc:${cor}"><button type="button" class="dper" data-dper="${k}" aria-pressed="${st.per === k}">${n}</button><div class="dcards">` +
      ds.map(d => { const x = pd(d), c = cnt(d); return `<button type="button" class="dcard" data-dday="${d}" aria-pressed="${st.day === d}"${c ? "" : " disabled"}><span class="dw">${WD[x.getDay()]}</span><span class="dn">${String(x.getDate()).padStart(2, "0")}</span><span class="dm">${["jan", "fev", "mar"][x.getMonth()] || ""}</span><span class="dc">${c} ${c === 1 ? "bloco" : "blocos"}</span></button>`; }).join("") + `</div></div>`;
  }
  const strip = $("#daystrip"), sl = strip.scrollLeft;
  strip.innerHTML = h; strip.scrollLeft = sl;
}
function activeChips() {
  const a = [];
  if (st.q) a.push(["q", `“${st.q}”`]);
  if (st.per) a.push(["per", PERIODOS[st.per][0]]);
  if (st.day) a.push(["day", fd(st.day)]);
  if (st.ritmo) a.push(["ritmo", RITMOS[st.ritmo]]);
  if (st.ba) a.push(["ba", st.ba]);
  st.z.forEach(z => a.push(["z:" + z, ZONAS[z]]));
  st.c.forEach(c => a.push(["c:" + c, CATS[c][0]]));
  st.h.forEach(x => a.push(["h:" + x, HORAS[x][0]]));
  st.pt.forEach(x => a.push(["pt:" + x, "Porte " + PORTES[x].toLowerCase()]));
  st.tp.forEach(x => a.push(["tp:" + x, x === "metro" ? "Perto do metrô" : "Perto da CPTM"]));
  const nx = st.z.size + st.c.size + st.h.size + st.pt.size + st.tp.size;
  $("#more").textContent = nx ? `Mais filtros (${nx})` : "Mais filtros";
  $("#active").innerHTML = a.map(([k, t]) => `<button type="button" data-rm="${esc(k)}" aria-label="Remover filtro ${esc(t)}">${esc(t)} ×</button>`).join("") + (a.length ? `<button type="button" class="clear" data-rm="*">Limpar tudo</button>` : "");
}
function syncControls() {
  $("#q").value = st.q; $("#fritmo").value = st.ritmo; $("#sort").value = st.sort;
  for (const g of ["h", "pt", "tp"]) document.querySelectorAll(`[data-${g}]`).forEach(e => e.setAttribute("aria-pressed", st[g].has(e.dataset[g])));
  document.querySelectorAll("[data-z]").forEach(e => e.setAttribute("aria-pressed", st.z.has(e.dataset.z)));
  document.querySelectorAll("[data-c]").forEach(e => e.setAttribute("aria-pressed", st.c.has(e.dataset.c)));
  fillBairros();
}

// ---------- lista ----------
let cur = [];
const sorter = () => {
  if (st.sort === "nota") return (a, b) => ((Notas.resumo[b.id]?.m || 0) - (Notas.resumo[a.id]?.m || 0)) || (Notas.resumo[b.id]?.n || 0) - (Notas.resumo[a.id]?.n || 0) || a._k.localeCompare(b._k);
  if (st.sort === "perto" && me) return (a, b) => Transporte.km(me, [a.lat, a.lng]) - Transporte.km(me, [b.lat, b.lng]);
  return (a, b) => a._k.localeCompare(b._k);
};
function card(b) {
  const on = route.includes(b.id);
  const dist = st.sort === "perto" && me ? ` · ${kmTxt(Transporte.km(me, [b.lat, b.lng]))} de você` : "";
  return `<article class="card" id="c-${b.id}">
    <div class="tags">${b.c.map(c => `<span class="tag" style="background:${CATS[c][1]}">${CATS[c][0]}</span>`).join("")}<span class="tag ritmo">${RITMOS[b.r]}</span></div>
    <h3><button type="button" data-open="${b.id}">${esc(b.n)}</button></h3>
    <div class="when">${fd(b.d)} · ${hh(b.hc)} a ${hh(b.hf)}</div>
    <div class="meta">${esc(b.l)} · ${esc(b.ba)}${dist}${b.ap ? ` <span class="approx">· local aproximado</span>` : ""}</div>
    <div class="facts"><span class="pfact"><span class="porte p-${b.pt}" aria-hidden="true"></span>${b.pt === "mega" ? "Megabloco" : "Porte " + PORTES[b.pt].toLowerCase()}</span>${acesso(b)}</div>
    ${rateCard(b)}
    <div class="card-foot">${ckBtn(b, "data-ckc")}<button type="button" class="add" data-add="${b.id}" aria-pressed="${on}">${on ? "✓ No roteiro" : "+ Roteiro"}</button></div>
  </article>`;
}
function acesso(b, longo) {
  const x = [];
  if (b._m) x.push(`<span class="acc" title="Estação ${esc(b._m.n)} do metrô a ${dur(Transporte.andar(b._m.d))} a pé">${ICON.metro}${longo ? `Metrô ${esc(b._m.n)} · ${dur(Transporte.andar(b._m.d))} a pé` : esc(b._m.n)}</span>`);
  if (b._t) x.push(`<span class="acc" title="Estação ${esc(b._t.n)} da CPTM a ${dur(Transporte.andar(b._t.d))} a pé">${ICON.cptm}${longo ? `CPTM ${esc(b._t.n)} · ${dur(Transporte.andar(b._t.d))} a pé` : esc(b._t.n)}</span>`);
  return x.join("");
}
const LIMITE_ABERTO = 40;
function renderList() {
  cur = filt().sort(sorter());
  $("#count").textContent = cur.length === B.length ? `${cur.length} blocos` : `${cur.length} de ${B.length} blocos`;
  activeChips();
  renderDays();
  drawMarkers(cur);
  const filtrado = st.q || st.day || st.ritmo || st.ba || st.per || st.z.size || st.c.size;
  if (filtrado && cur.length && innerWidth > 900) map.fitBounds(cur.map(b => [b.lat, b.lng]), { maxZoom: 15, padding: [30, 30] });
  const out = $("#out");
  if (!cur.length) { out.innerHTML = `<p class="empty">Nenhum bloco com esses filtros. Tente tirar algum.</p>`; return; }
  if (st.sort !== "hora") { // listas ordenadas por nota ou distância ficam corridas
    out.innerHTML = `<div class="flat"><div class="grid">${cur.slice(0, 120).map(card).join("")}</div>${cur.length > 120 ? `<p class="count">Mostrando os 120 primeiros. Use os filtros para ver outros.</p>` : ""}</div>`;
    return;
  }
  const abrir = cur.length <= LIMITE_ABERTO;
  let h = "";
  for (const z of ZORD) {
    const zb = cur.filter(b => b.z === z);
    if (!zb.length) continue;
    const bairros = [...new Set(zb.map(b => b.ba))].sort((a, b) => a.localeCompare(b, "pt"));
    h += `<section class="zone"><h2>${ZONAS[z]} <small>${zb.length} blocos · ${bairros.length} bairros</small></h2>` +
      bairros.map(ba => {
        const l = zb.filter(b => b.ba === ba);
        return `<details class="bairro" data-ba="${esc(ba)}" data-z="${z}"${abrir ? " open" : ""}><summary>${esc(ba)}<span>${l.length} ${l.length === 1 ? "bloco" : "blocos"}</span></summary>${abrir ? `<div class="grid">${l.map(card).join("")}</div>` : ""}</details>`;
      }).join("") + `</section>`;
  }
  out.innerHTML = h;
}
$("#out").addEventListener("toggle", e => {
  const d = e.target;
  if (!d.matches || !d.matches("details.bairro") || !d.open || d.querySelector(".grid")) return;
  const l = cur.filter(b => b.ba === d.dataset.ba && b.z === d.dataset.z);
  d.insertAdjacentHTML("beforeend", `<div class="grid">${l.map(card).join("")}</div>`);
  const pts = l.map(b => [b.lat, b.lng]);
  if (pts.length && innerWidth > 900) map.fitBounds(pts, { maxZoom: 15, padding: [40, 40] });
}, true);

function updAdd(id) {
  const on = route.includes(id);
  document.querySelectorAll(`[data-add="${id}"]`).forEach(b => { b.setAttribute("aria-pressed", on); b.textContent = on ? "✓ No roteiro" : (b.classList.contains("add") ? "+ Roteiro" : "+ Roteiro"); });
  $("#cnt").textContent = route.length;
}
function toggleRoute(id) {
  route = route.includes(id) ? route.filter(x => x !== id) : [...route, id];
  store.set("bab-roteiro", route); updAdd(id);
  toast(route.includes(id) ? "Adicionado ao roteiro" : "Removido do roteiro");
}

// ---------- detalhes ----------
function openBloco(id) {
  const b = byId[id]; if (!b) return;
  const s = Notas.resumo[id], mine = Notas.minhas[id] || 0, on = route.includes(id);
  const gm = `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}&travelmode=transit`;
  $("#m-body").innerHTML = `
    <div class="tags">${b.c.map(c => `<span class="tag" style="background:${CATS[c][1]}">${CATS[c][0]}</span>`).join("")}<span class="tag ritmo">${RITMOS[b.r]}</span></div>
    <h2 id="m-title" style="margin-top:8px">${esc(b.n)}</h2>
    <p class="when" style="margin:6px 0 0">${fd(b.d)} · ${PERIODOS[b.p][0]}</p>
    <div class="times"><div><small>Concentração</small><b>${hh(b.hc)}</b></div><div><small>Desfile</small><b>${hh(b.hi)}</b></div><div><small>Término</small><b>${hh(b.hf)}</b></div></div>
    <dl class="kv"><dt>Concentração</dt><dd>${esc(b.l)}${b.ap ? ` <span class="approx">(local aproximado)</span>` : ""}</dd>
      <dt>Bairro</dt><dd>${esc(b.ba)}</dd><dt>Região</dt><dd>${ZONAS[b.z]} · Subprefeitura ${esc(b.sp)}</dd>
      <dt>Porte</dt><dd>${b.pt === "mega" ? "Megabloco" : PORTES[b.pt]} <span class="approx">(estimado)</span></dd>
      ${b._m || b._t ? `<dt>Transporte</dt><dd class="facts">${acesso(b, true)}</dd>` : ""}
      <dt>Trajeto</dt><dd>${esc(b.t)}</dd></dl>
    <div class="rate"><span><b>Sua nota</b></span><div class="stars" role="radiogroup" aria-label="Sua nota para ${esc(b.n)}">${[1, 2, 3, 4, 5].map(i => `<button type="button" role="radio" aria-checked="${mine === i}" aria-label="${i} ${i === 1 ? "estrela" : "estrelas"}" data-star="${i}" class="${i <= mine ? "on" : ""}">★</button>`).join("")}</div>
      <span class="avg" id="m-avg">${s && s.n ? `Média ${s.m.toFixed(1).replace(".", ",")} de ${s.n} ${s.n === 1 ? "avaliação" : "avaliações"}` : "Ainda sem avaliações"}</span></div>
    ${checkinHtml(b)}
    <div class="mactions"><button type="button" class="btn" data-add="${b.id}" aria-pressed="${on}">${on ? "✓ No roteiro" : "+ Adicionar ao roteiro"}</button>
      <button type="button" class="btn alt" data-ver="${b.id}">Ver no mapa</button>
      <a class="btn alt" href="${gm}" target="_blank" rel="noopener">Como chegar ↗</a>
      <button type="button" class="btn alt" data-share="${b.id}">Compartilhar</button></div>`;
  $("#modal").hidden = false; $("#modal").dataset.id = id;
  $("#m-body").querySelector("[data-star]")?.focus();
}
function closeModal() { $("#modal").hidden = true; if (location.hash.startsWith("#bloco-")) history.replaceState(null, "", "#blocos"); }
$("#modal").addEventListener("click", async e => {
  if (e.target.closest("[data-close]")) return closeModal();
  const s = e.target.closest("[data-star]");
  if (s) {
    const id = $("#modal").dataset.id, n = +s.dataset.star;
    $("#m-body").querySelectorAll("[data-star]").forEach(x => { x.classList.toggle("on", +x.dataset.star <= n); x.setAttribute("aria-checked", +x.dataset.star === n); });
    const ok = await Notas.dar(id, n);
    const r = Notas.resumo[id];
    $("#m-avg").textContent = r && r.n ? `Média ${r.m.toFixed(1).replace(".", ",")} de ${r.n} ${r.n === 1 ? "avaliação" : "avaliações"}` : "";
    toast(ok ? `Nota ${n} registrada. Obrigado!` : "Não deu para enviar agora. Tente de novo.");
    refreshCard(id);
    return;
  }
  const ck = e.target.closest("[data-ck]");
  if (ck) {
    const id = $("#modal").dataset.id, t = ck.dataset.ck;
    const ok = await Check.alternar(id, t);
    $("#m-check").outerHTML = checkinHtml(byId[id]);
    refreshCard(id);
    if (!ok) toast("Não deu para enviar agora. Tente de novo.");
    else if (Check.tem(id, t)) toast(t === "vou" ? "Marcado! Bom bloco 🎉" : "Que bom que você foi! Dá uma nota pro bloco ⭐");
    return;
  }
  const v = e.target.closest("[data-ver]");
  if (v) { const b = byId[v.dataset.ver]; closeModal(); location.hash = "#blocos"; showMapMobile(true); setTimeout(() => { map.invalidateSize(); map.setView([b.lat, b.lng], 16); markers[b.id] && cluster.zoomToShowLayer(markers[b.id], () => markers[b.id].openPopup()); }, 80); return; }
  const sh = e.target.closest("[data-share]");
  if (sh) abrirCompartilharBloco(sh.dataset.share);
});
addEventListener("keydown", e => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });

// ---------- cliques globais ----------
document.addEventListener("click", e => {
  const a = e.target.closest("[data-add]"); if (a) { toggleRoute(a.dataset.add); return; }
  const o = e.target.closest("[data-open]"); if (o) { openBloco(o.dataset.open); return; }
  const cs = e.target.closest("[data-cstar]");
  if (cs) {
    const id = cs.dataset.id, n = +cs.dataset.cstar;
    cs.parentElement.querySelectorAll("[data-cstar]").forEach(x => x.classList.toggle("on", +x.dataset.cstar <= n));
    Notas.dar(id, n).then(ok => { refreshCard(id); toast(ok ? `Nota ${n} registrada. Obrigado!` : "Não deu para enviar agora. Tente de novo."); });
    return;
  }
  const ck = e.target.closest("[data-ckc]");
  if (ck) {
    const id = ck.dataset.id, t = ck.dataset.ckc;
    Check.alternar(id, t).then(ok => { refreshCard(id); if (!ok) toast("Não deu para enviar agora. Tente de novo."); else if (Check.tem(id, t)) toast(t === "vou" ? "Marcado! Bom bloco 🎉" : "Que bom que você foi! 🎉"); });
    refreshCard(id);
    return;
  }
});
$("#filters").addEventListener("click", e => {
  const z = e.target.closest("[data-z]"), c = e.target.closest("[data-c]"), r = e.target.closest("[data-rm]");
  const g = ["h", "pt", "tp"].map(k => [k, e.target.closest(`[data-${k}]`)]).find(x => x[1]);
  if (g) { const [k, el] = g, v = el.dataset[k]; st[k].has(v) ? st[k].delete(v) : st[k].add(v); }
  else if (z) { st.z.has(z.dataset.z) ? st.z.delete(z.dataset.z) : st.z.add(z.dataset.z); }
  else if (c) { st.c.has(c.dataset.c) ? st.c.delete(c.dataset.c) : st.c.add(c.dataset.c); }
  else if (r) {
    const k = r.dataset.rm;
    if (k === "*") st = novoSt(st.sort);
    else if (k.includes(":")) { const [g, v] = k.split(":"); st[g].delete(v); } else st[k] = "";
  } else if (e.target.id === "more") {
    const x = $("#fx"); x.hidden = !x.hidden; e.target.setAttribute("aria-expanded", !x.hidden); return;
  } else return;
  syncControls(); renderList();
});
$("#daystrip").addEventListener("click", e => {
  const d = e.target.closest("[data-dday]"), p = e.target.closest("[data-dper]");
  if (d) { st.day = st.day === d.dataset.dday ? "" : d.dataset.dday; st.per = ""; }
  else if (p) { st.per = st.per === p.dataset.dper ? "" : p.dataset.dper; st.day = ""; }
  else return;
  syncControls(); renderList();
  if (innerWidth <= 900) $("#filters").scrollIntoView({ behavior: "smooth", block: "start" });
});
const passo = () => Math.max(240, $("#daystrip").clientWidth * 0.8);
$("#d-prev").addEventListener("click", () => $("#daystrip").scrollBy({ left: -passo(), behavior: "smooth" }));
$("#d-next").addEventListener("click", () => $("#daystrip").scrollBy({ left: passo(), behavior: "smooth" }));
$("#daystrip").addEventListener("keydown", e => {
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
  const bs = [...$("#daystrip").querySelectorAll(".dcard:not([disabled])")], i = bs.indexOf(document.activeElement);
  if (i < 0) return; e.preventDefault();
  const n = bs[Math.min(bs.length - 1, Math.max(0, i + (e.key === "ArrowRight" ? 1 : -1)))]; n.focus(); n.scrollIntoView({ block: "nearest", inline: "nearest" });
});
let qt; $("#q").addEventListener("input", e => { clearTimeout(qt); qt = setTimeout(() => { st.q = e.target.value; renderList(); }, 180); });
$("#fritmo").addEventListener("change", e => { st.ritmo = e.target.value; renderList(); });
$("#fbairro").addEventListener("change", e => { st.ba = e.target.value; renderList(); });
$("#sort").addEventListener("change", e => {
  const v = e.target.value;
  if (v === "perto" && !me) {
    if (!navigator.geolocation) { toast("Seu navegador não informa a localização."); e.target.value = st.sort; return; }
    toast("Procurando sua localização…");
    navigator.geolocation.getCurrentPosition(p => {
      me = [p.coords.latitude, p.coords.longitude]; st.sort = "perto"; renderList();
      L.circleMarker(me, { radius: 8, color: "#fff", weight: 3, fillColor: "#0A9FBF", fillOpacity: 1 }).addTo(map).bindTooltip("Você");
      map.setView(me, 14);
    }, () => { toast("Não foi possível pegar sua localização."); e.target.value = st.sort; }, { enableHighAccuracy: true, timeout: 12000 });
    return;
  }
  st.sort = v; renderList();
});
function showMapMobile(on) {
  $(".split").classList.toggle("show-map", on);
  $("#ver-lista").setAttribute("aria-pressed", !on); $("#ver-mapa").setAttribute("aria-pressed", on);
  if (on) setTimeout(() => map.invalidateSize(), 50);
}
$("#ver-lista").addEventListener("click", () => showMapMobile(false));
$("#ver-mapa").addEventListener("click", () => showMapMobile(true));

// ---------- roteiro ----------
const walkCache = store.get("bab-rotas-pe", {});
async function rotaPe(a, b) {
  const k = [a.id, b.id].join(">");
  if (walkCache[k]) return walkCache[k];
  try {
    const r = await fetch(`${CFG.rotaPe}${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`);
    const j = await r.json();
    if (j.code !== "Ok") throw 0;
    const rt = j.routes[0];
    const res = { d: rt.distance / 1000, t: rt.distance / 1000 / 4.5 * 60, g: rt.geometry.coordinates.map(c => [+c[1].toFixed(5), +c[0].toFixed(5)]) };
    walkCache[k] = res;
    const keys = Object.keys(walkCache); if (keys.length > 60) delete walkCache[keys[0]];
    store.set("bab-rotas-pe", walkCache);
    return res;
  } catch (e) {
    const d = Transporte.km([a.lat, a.lng], [b.lat, b.lng]) * 1.3;
    return { d, t: d / 4.5 * 60, g: [[a.lat, a.lng], [b.lat, b.lng]], est: true };
  }
}
function initRMap() {
  rmap = L.map("rmap").setView([-23.55, -46.64], 12);
  tiles.push([rmap, mkTiles().addTo(rmap)]);
  rlayer = L.layerGroup().addTo(rmap);
}
const gmLink = (a, b, m) => `https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lng}&destination=${b.lat},${b.lng}&travelmode=${m === "pe" ? "walking" : "transit"}`;
let renderSeq = 0;
const ICO_LIXO = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>`;
async function renderRoute() {
  const seq = ++renderSeq;
  const pts = route.map(id => byId[id]).filter(Boolean).sort((a, b) => a._k.localeCompare(b._k));
  $("#cnt").textContent = route.length;
  const days = [...new Set(pts.map(p => p.d))];
  if (!pts.length) {
    $("#days").innerHTML = "";
    $("#rlist").innerHTML = `<div class="rempty"><h2>Seu roteiro está vazio</h2><p>Escolha blocos na lista e toque em “+ Roteiro”. Eles aparecem aqui em ordem de dia e hora, com o caminho de um para o outro.</p><a class="btn" href="#blocos">Ver blocos</a><p class="meta" style="margin-top:14px">Depois, compartilhe no story e marque <b>@sigaobloco.sp</b>.</p></div>`;
    rlayer && rlayer.clearLayers(); return;
  }
  if (!days.includes(selDay)) selDay = days[0];
  $("#days").innerHTML = days.map(d => `<button type="button" role="tab" aria-selected="${d === selDay}" data-day="${d}">${fd(d)}<small>${pts.filter(p => p.d === d).length}</small></button>`).join("");
  const g = pts.filter(p => p.d === selDay);
  // ordem manual dentro do dia, se houver
  const ordem = store.get("bab-ordem", {})[selDay];
  if (ordem) g.sort((a, b) => (ordem.indexOf(a.id) + 1 || 99) - (ordem.indexOf(b.id) + 1 || 99));
  // pinta primeiro sem as rotas a pé, depois completa
  let html = "";
  const legs = [];
  for (let i = 0; i < g.length; i++) {
    const p = g[i];
    html += `<div class="stop"><span class="num">${i + 1}</span><div><h3>${esc(p.n)}</h3>
      <div class="when">${hh(p.hc)} a ${hh(p.hf)}</div><div class="meta">${esc(p.l)} · ${esc(p.ba)}</div>
      </div>
      <div class="ord"><button type="button" class="rm" data-rrm="${p.id}" aria-label="Remover ${esc(p.n)} do roteiro" title="Remover do roteiro">${ICO_LIXO}</button><button type="button" data-up="${i}" aria-label="Subir" ${i ? "" : "disabled"}>▲</button><button type="button" data-down="${i}" aria-label="Descer" ${i < g.length - 1 ? "" : "disabled"}>▼</button></div></div>`;
    if (g[i + 1]) { html += `<div class="leg" id="leg-${i}"><p class="ok">Calculando caminho…</p></div>`; legs.push([p, g[i + 1], i]); }
  }
  html += `<div class="tools"><button type="button" class="btn" id="share-r">Compartilhar roteiro</button><button type="button" class="btn alt" id="copy-r">Copiar como texto</button><button type="button" class="btn alt" id="clear-r">Limpar roteiro</button></div>`;
  $("#rlist").innerHTML = html;
  // mapa
  rlayer.clearLayers();
  const bounds = [];
  g.forEach((p, i) => {
    L.marker([p.lat, p.lng], { icon: L.divIcon({ className: "", html: `<div class="num-pin">${i + 1}</div>`, iconSize: [30, 30] }) }).bindTooltip(p.n).addTo(rlayer);
    bounds.push([p.lat, p.lng]);
  });
  if (bounds.length === 1) rmap.setView(bounds[0], 15); else rmap.fitBounds(bounds, { padding: [40, 40] });
  // trechos
  let tempo = null;
  for (const [a, b, i] of legs) {
    const [pe, tp] = await Promise.all([rotaPe(a, b), Promise.resolve(Transporte.planejar([a.lat, a.lng], [b.lat, b.lng]))]);
    if (seq !== renderSeq) return;
    const usaTp = tp && tp.total < pe.t - 5;
    const escolhido = mode === "tp" && tp ? tp.total : pe.t;
    // horários
    const ini = tempo == null ? (mins(a.hc) ?? 0) : Math.max(tempo, mins(a.hc) ?? 0);
    const fimA = mins(a.hf) ?? ini + 240;
    const sai = stay ? Math.min(fimA, ini + stay) : fimA;
    const chega = sai + escolhido;
    tempo = chega;
    let aviso;
    const iniB = mins(b.hc), fimB = mins(b.hf);
    if (fimB != null && chega > fimB) aviso = `<p class="warn">Você chega às ${hm(chega)}, depois do fim do bloco (${hh(b.hf)}). Fique menos no anterior ou tire um bloco.</p>`;
    else if (iniB != null && chega > iniB) aviso = `<p class="ok">Saindo às ${hm(sai)}, chega às ${hm(chega)}, com o bloco já na rua.</p>`;
    else aviso = `<p class="ok">Saindo às ${hm(sai)}, chega às ${hm(chega)}, antes da concentração (${hh(b.hc)}).</p>`;
    const tpHtml = tp ? `<div class="opt${mode === "tp" ? " on" : ""}"><span class="ico">M</span><div><b>${dur(tp.total)}</b> de metrô/trem${usaTp ? `<span class="best">mais rápido</span>` : ""}
      <ul class="steps"><li>Caminhe ${dur(tp.andarIni)} até a estação ${esc(tp.estIni.n)}</li>
      ${tp.trechos.map(t => t.linha ? `<li><span class="ln" style="background:${t.linha.cor};${t.linha.id === "4" ? "color:#1E2235" : ""}">${t.linha.id}</span>${esc(t.linha.nome.replace(/^Linha \d+-/, ""))}: ${esc(t.de)} → ${esc(t.ate)} (${t.paradas} ${t.paradas === 1 ? "parada" : "paradas"})</li>` : `<li>Baldeação a pé: ${esc(t.de)} → ${esc(t.ate)}</li>`).join("")}
      <li>Caminhe ${dur(tp.andarFim)} da estação ${esc(tp.estFim.n)} até o bloco</li></ul></div></div>`
      : `<div class="opt${mode === "tp" ? " on" : ""}"><span class="ico">M</span><div>Sem estação de metrô ou trem perto dos dois blocos. Veja ônibus no Google Maps.</div></div>`;
    const el = document.getElementById("leg-" + i);
    if (!el) continue;
    el.innerHTML = `<div class="opt${mode === "pe" ? " on" : ""}"><span class="ico">A</span><div><b>${dur(pe.t)}</b> a pé · ${kmTxt(pe.d)}${!usaTp ? `<span class="best">mais rápido</span>` : ""}${pe.est ? `<br><span class="ok">Estimativa em linha reta (serviço de rotas indisponível).</span>` : ""}</div></div>
      ${tpHtml}${aviso}<a href="${gmLink(a, b, mode)}" target="_blank" rel="noopener">Abrir no Google Maps ↗</a>`;
    // desenha
    if (mode === "pe" || !tp) {
      L.polyline(pe.g, { color: "#ffffff", weight: 8, opacity: .9 }).addTo(rlayer);
      L.polyline(pe.g, { color: "#E3266A", weight: 5 }).addTo(rlayer);
    } else {
      const dash = { color: "#E3266A", weight: 4, dashArray: "4 8" };
      L.polyline([[a.lat, a.lng], tp.estIni.c], dash).addTo(rlayer);
      L.polyline([tp.estFim.c, [b.lat, b.lng]], dash).addTo(rlayer);
      for (const t of tp.trechos) {
        L.polyline(t.coords, { color: "#ffffff", weight: 9, opacity: .9 }).addTo(rlayer);
        L.polyline(t.coords, t.linha ? { color: t.linha.cor, weight: 6 } : dash).addTo(rlayer);
        for (const c of t.coords) L.circleMarker(c, { radius: 4, color: "#1E2235", weight: 2, fillColor: "#fff", fillOpacity: 1 }).addTo(rlayer);
      }
      L.marker(tp.estIni.c, { icon: L.divIcon({ className: "", html: `<div class="st-pin"></div>`, iconSize: [12, 12] }) }).bindTooltip("Estação " + tp.estIni.n).addTo(rlayer);
      L.marker(tp.estFim.c, { icon: L.divIcon({ className: "", html: `<div class="st-pin"></div>`, iconSize: [12, 12] }) }).bindTooltip("Estação " + tp.estFim.n).addTo(rlayer);
    }
  }
}
$("#days").addEventListener("click", e => { const d = e.target.closest("[data-day]"); if (!d) return; selDay = d.dataset.day; renderRoute(); });
$("#rlist").addEventListener("click", e => {
  const rm = e.target.closest("[data-rrm]");
  if (rm) {
    const id = rm.dataset.rrm, pos = route.indexOf(id);
    route = route.filter(x => x !== id); store.set("bab-roteiro", route); updAdd(id); renderRoute();
    toast("Removido do roteiro", { txt: "Desfazer", fn: () => { if (!route.includes(id)) { route.splice(Math.min(pos, route.length), 0, id); store.set("bab-roteiro", route); updAdd(id); renderRoute(); } } });
    return;
  }
  const up = e.target.closest("[data-up]"), dn = e.target.closest("[data-down]");
  if (up || dn) {
    const ids = [...document.querySelectorAll("#rlist [data-rrm]")].map(x => x.dataset.rrm);
    const i = +(up ? up.dataset.up : dn.dataset.down), j = up ? i - 1 : i + 1;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const o = store.get("bab-ordem", {}); o[selDay] = ids; store.set("bab-ordem", o); renderRoute(); return;
  }
  if (e.target.id === "clear-r") { if (confirmar()) { route = []; store.set("bab-roteiro", route); renderRoute(); } return; }
  if (e.target.id === "share-r") { abrirCompartilhar(); return; }
  if (e.target.id === "copy-r") {
    const pts = route.map(id => byId[id]).filter(Boolean).sort((a, b) => a._k.localeCompare(b._k));
    copy("Meu roteiro de Carnaval 🎉 (via @sigaobloco.sp)\n" + pts.map(p => `${fd(p.d)} ${hh(p.hc)} – ${p.n} (${p.l}, ${p.ba})`).join("\n"), "Roteiro copiado");
  }
});
let clearArmed = 0;
function confirmar() { if (Date.now() - clearArmed < 4000) return true; clearArmed = Date.now(); toast("Toque de novo em “Limpar roteiro” para confirmar"); return false; }
const setMode = m => { mode = m; store.set("bab-modo", m); $("#m-pe").setAttribute("aria-pressed", m === "pe"); $("#m-tp").setAttribute("aria-pressed", m === "tp"); renderRoute(); };
$("#m-pe").addEventListener("click", () => setMode("pe"));
$("#m-tp").addEventListener("click", () => setMode("tp"));
$("#stay").value = String(stay);
$("#stay").addEventListener("change", e => { stay = +e.target.value; store.set("bab-stay", stay); renderRoute(); });


// ---------- compartilhar roteiro como imagem ----------
const S_PATH = new Path2D("M70 22H40a14 14 0 0 0 0 28h20a14 14 0 0 1 0 28H28");
function desenhaLogo(ctx, cx, cy, r) {
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = "#FFF6E6"; ctx.fill();
  const k = r * 1.5 / 100; ctx.translate(cx - 50 * k, cy - 50 * k); ctx.scale(k, k);
  ctx.strokeStyle = "#1E2235"; ctx.lineWidth = 13; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(S_PATH);
  ctx.fillStyle = "#FFB70A"; ctx.beginPath(); ctx.arc(76, 22, 10, 0, 7); ctx.fill();
  ctx.fillStyle = "#E3266A"; ctx.beginPath(); ctx.arc(24, 78, 10, 0, 7); ctx.fill();
  ctx.restore();
}
const DIAS_LONGOS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const diaLongo = s => { const x = pd(s); return DIAS_LONGOS[x.getDay()] + ", " + String(x.getDate()).padStart(2, "0") + "/" + String(x.getMonth() + 1).padStart(2, "0"); };
function paradasDoDia(d) {
  const g = route.map(id => byId[id]).filter(b => b && b.d === d).sort((a, b) => a._k.localeCompare(b._k));
  const ordem = store.get("bab-ordem", {})[d];
  if (ordem) g.sort((a, b) => (ordem.indexOf(a.id) + 1 || 99) - (ordem.indexOf(b.id) + 1 || 99));
  return g;
}
async function trechoInfo(a, b) {
  const pe = await rotaPe(a, b);
  const tp = Transporte.planejar([a.lat, a.lng], [b.lat, b.lng]);
  if (mode === "tp" && tp) {
    const ls = tp.trechos.filter(t => t.linha).map(t => "L" + t.linha.id);
    return { t: tp.total, txt: `${dur(tp.total)} de metrô/trem` + (ls.length ? ` · ${[...new Set(ls)].join(" + ")}` : "") };
  }
  return { t: pe.t, txt: `${dur(pe.t)} a pé · ${kmTxt(pe.d)}` };
}
const TEMAS = {
  rosa: { nome: "Rosa", bg: "#E3266A", fg: "#FFF6E6", sub: "#FFE9F0", sp: "#1E2235", acc: "#1E2235", pill: "#1E2235", pillFg: "#FFFFFF", line: "rgba(255,255,255,.55)", box: "rgba(255,255,255,.16)", foot: "#1E2235", footFg: "#FFF6E6", footAcc: "#FFB70A", conf: ["#FFB70A", "#7B2CDB", "#FF6A1A"] },
  noite: { nome: "Azul-noite", bg: "#1E2235", fg: "#FFF6E6", sub: "#C9CCE0", sp: "#FF4F8B", acc: "#FFB70A", pill: "#E3266A", pillFg: "#FFFFFF", line: "rgba(255,255,255,.4)", box: "rgba(255,255,255,.09)", foot: "#0F111C", footFg: "#FFF6E6", footAcc: "#FFB70A", conf: ["#FFB70A", "#E3266A", "#7B2CDB"] },
  creme: { nome: "Creme", bg: "#FFF6E6", fg: "#1E2235", sub: "#5B5F77", sp: "#E3266A", acc: "#C81D5B", pill: "#1E2235", pillFg: "#FFFFFF", line: "rgba(30,34,53,.35)", box: "rgba(30,34,53,.07)", foot: "#1E2235", footFg: "#FFF6E6", footAcc: "#FFB70A", conf: ["#E3266A", "#FFB70A", "#7B2CDB"] },
  azul: { nome: "Azul", bg: "#0A7C99", fg: "#FFFFFF", sub: "#E2F6FB", sp: "#1E2235", acc: "#1E2235", pill: "#1E2235", pillFg: "#FFFFFF", line: "rgba(255,255,255,.55)", box: "rgba(255,255,255,.15)", foot: "#1E2235", footFg: "#FFF6E6", footAcc: "#FFB70A", conf: ["#FFB70A", "#E3266A", "#FF6A1A"] },
  roxo: { nome: "Roxo", bg: "#7B2CDB", fg: "#FFF6E6", sub: "#EDE3FF", sp: "#FFB70A", acc: "#FFB70A", pill: "#1E2235", pillFg: "#FFFFFF", line: "rgba(255,255,255,.55)", box: "rgba(255,255,255,.14)", foot: "#1E2235", footFg: "#FFF6E6", footAcc: "#FFB70A", conf: ["#FFB70A", "#E3266A", "#FF6A1A"] },
  laranja: { nome: "Laranja", bg: "#FF6A1A", fg: "#1E2235", sub: "#3A1A0A", sp: "#FFF6E6", acc: "#1E2235", pill: "#1E2235", pillFg: "#FFF6E6", line: "rgba(30,34,53,.5)", box: "rgba(255,255,255,.2)", foot: "#1E2235", footFg: "#FFF6E6", footAcc: "#FFB70A", conf: ["#FFB70A", "#E3266A", "#7B2CDB"] },
  amarelo: { nome: "Amarelo", bg: "#FFB70A", fg: "#1E2235", sub: "#4A3500", sp: "#C81D5B", acc: "#A10E47", pill: "#1E2235", pillFg: "#FFF6E6", line: "rgba(30,34,53,.5)", box: "rgba(255,255,255,.3)", foot: "#1E2235", footFg: "#FFF6E6", footAcc: "#FFB70A", conf: ["#E3266A", "#7B2CDB", "#FF6A1A"] }
};
let corImg = store.get("bab-cor", "rosa"); if (!TEMAS[corImg]) corImg = "rosa";
const seletorCor = () => `<div class="cores" role="radiogroup" aria-label="Cor da imagem"><span class="cores-lbl">Cor</span>${Object.entries(TEMAS).map(([k, t]) => `<button type="button" role="radio" aria-checked="${k === corImg}" aria-label="${t.nome}" title="${t.nome}" data-cor="${k}" style="background:${t.bg}"></button>`).join("")}</div>`;
function ligarCores(body) {
  body.querySelectorAll("[data-cor]").forEach(b => b.addEventListener("click", () => {
    corImg = b.dataset.cor; store.set("bab-cor", corImg);
    body.querySelectorAll("[data-cor]").forEach(x => x.setAttribute("aria-checked", x === b));
    gerar();
  }));
}
const gerar = () => shareSt.tipo === "bloco" ? gerarImagemBloco() : gerarImagem();
const shareSt = { dias: [], fmt: "story", blobs: [], tipo: "roteiro", bloco: null };
function linkRoteiro(dias) {
  const ids = dias.flatMap(d => paradasDoDia(d).map(b => b.id));
  return location.origin + location.pathname + "?roteiro=" + ids.join(",") + "#roteiro";
}
function abrirCompartilhar() {
  const dias = [...new Set(route.map(id => byId[id]).filter(Boolean).map(b => b.d))].sort();
  if (!dias.length) return;
  shareSt.dias = dias.includes(selDay) ? [selDay] : [dias[0]];
  shareSt.tipo = "roteiro";
  $("#m-body").innerHTML = `
    <h2 id="m-title">Compartilhar roteiro</h2>
    <p class="meta" style="margin:6px 0 12px">Escolha ${dias.length > 1 ? "os dias que vão na imagem" : "o formato"} e mande para a galera. Postou? Marque o <b>@sigaobloco.sp</b>. Quem segue o bloco, segue a gente.</p>
    <p class="meta apoio-mini">Curtiu o site? <button type="button" class="linkbtn" data-apoio>Apoie com um Pix</button></p>
    ${dias.length > 1 ? `<fieldset class="share-days"><legend>Dias</legend>${dias.map(d => `<label class="chk"><input type="checkbox" value="${d}" ${shareSt.dias.includes(d) ? "checked" : ""}> ${fd(d)} <small>${paradasDoDia(d).length} ${paradasDoDia(d).length === 1 ? "bloco" : "blocos"}</small></label>`).join("")}</fieldset>` : ""}
    <div class="seg" role="group" aria-label="Formato da imagem" style="margin:10px 0">
      <button type="button" data-fmt="story" aria-pressed="${shareSt.fmt === "story"}">Story (9:16)</button>
      <button type="button" data-fmt="post" aria-pressed="${shareSt.fmt === "post"}">Post (4:5)</button>
    </div>
    ${seletorCor()}
    <div class="share-prev"><div class="share-imgs" id="share-imgs"></div><p class="ok" id="share-st">Gerando imagem…</p></div>
    <div class="mactions">
      <button type="button" class="btn" id="share-go">Compartilhar imagem</button>
      <button type="button" class="btn alt" id="share-dl">Baixar imagem</button>
      <button type="button" class="btn alt" id="share-link">Copiar link</button>
    </div>`;
  $("#modal").hidden = false; $("#modal").dataset.id = "";
  const body = $("#m-body");
  body.querySelectorAll(".share-days input").forEach(i => i.addEventListener("change", () => {
    shareSt.dias = [...body.querySelectorAll(".share-days input:checked")].map(x => x.value);
    gerarImagem();
  }));
  body.querySelectorAll("[data-fmt]").forEach(b => b.addEventListener("click", () => {
    shareSt.fmt = b.dataset.fmt;
    body.querySelectorAll("[data-fmt]").forEach(x => x.setAttribute("aria-pressed", x === b));
    gerar();
  }));
  ligarCores(body);
  $("#share-go").addEventListener("click", enviarImagem);
  $("#share-dl").addEventListener("click", baixarImagem);
  $("#share-link").addEventListener("click", () => copy(linkRoteiro(shareSt.dias.length ? shareSt.dias : dias), "Link do roteiro copiado"));
  gerarImagem();
}
function wrap(ctx, text, maxW, maxLines) {
  const words = String(text).split(/\s+/), lines = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (ctx.measureText(t).width <= maxW) line = t;
    else { if (line) lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const keep = lines.slice(0, maxLines);
    let last = keep[maxLines - 1];
    while (ctx.measureText(last + "…").width > maxW && last.length) last = last.slice(0, -1);
    keep[maxLines - 1] = last.trimEnd() + "…";
    return keep;
  }
  return lines;
}
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
let genSeq = 0;
const PIX = "00020126580014BR.GOV.BCB.PIX0136199ba08e-dbae-43e1-9429-cadb1350bd7f5204000053039865802BR5925MERQUES RODRIGUES DE LIMA6009SAO PAULO622605222LMWyyoeQxSfQT2PNsHWKn6304E98B";
function abrirApoio() {
  $("#m-body").innerHTML = `<h2 id="m-title">Apoie o Siga o Bloco</h2>
    <p class="meta">O site é aberto, gratuito e sem anúncio. Se ele te ajudou a curtir o Carnaval, qualquer valor via Pix ajuda a manter o projeto no ar. Obrigado! 💛</p>
    <div class="pix"><img src="assets/pix-qr.svg" width="220" height="220" alt="QR Code do Pix para apoiar o projeto">
    <div class="pix-txt"><button type="button" class="btn" id="pix-copy">Copiar código Pix</button>
    <p class="meta"><b>No celular:</b> copie o código, abra o app do seu banco e escolha <b>Pix copia e cola</b>. Você escolhe o valor.</p>
    <p class="meta"><b>No computador:</b> aponte a câmera do app do banco para o QR Code.</p></div></div>
    <p class="meta" style="margin-top:10px">O nome que aparece no banco é o do criador do projeto.</p>`;
  $("#modal").hidden = false; $("#modal").dataset.id = "";
  $("#pix-copy").addEventListener("click", () => copy(PIX, "Código Pix copiado. Cole no app do banco."));
  $("#pix-copy").focus();
}
document.addEventListener("click", e => { if (e.target.closest("[data-apoio]")) { e.preventDefault(); abrirApoio(); } });
const IG = "@sigaobloco.sp", IG_URL = "https://instagram.com/sigaobloco.sp";
async function gerarImagem() {
  const seq = ++genSeq;
  const st = $("#share-st"), box = $("#share-imgs");
  shareSt.blobs = [];
  if (!shareSt.dias.length) { st.textContent = "Escolha pelo menos um dia."; box.innerHTML = ""; return; }
  st.textContent = "Gerando imagem…";
  try { await Promise.all([document.fonts.load("800 40px Lexend"), document.fonts.load("800 30px Figtree"), document.fonts.load("600 30px Figtree")]); } catch (e) { }
  const dias = [];
  for (const d of shareSt.dias.slice().sort()) {
    const ps = paradasDoDia(d), legs = [];
    for (let i = 0; i + 1 < ps.length; i++) legs.push(await trechoInfo(ps[i], ps[i + 1]));
    dias.push({ d, ps, legs });
  }
  if (seq !== genSeq) return;
  const W = 1080, H = shareSt.fmt === "story" ? 1920 : 1350, T = TEMAS[corImg];
  const story = shareSt.fmt === "story";
  const TIT = "Lexend, Figtree, sans-serif", TXT = "Figtree, system-ui, sans-serif";
  const mc = document.createElement("canvas").getContext("2d");
  mc.font = `800 40px ${TXT}`;
  const nomeLinhas = p => wrap(mc, p.n, W - 260, 2);
  // unidades: cabeçalho de dia, trecho + bloco
  const top = story ? 430 : 330, bottom = 160, util = H - top - bottom;
  const DIA_H = 110, LEG_H = 74, FIM_DIA = 30;
  const altBloco = p => 70 + nomeLinhas(p).length * 48 + 46;
  const paginas = [];
  let pg = [], y = 0;
  const novaPagina = () => { paginas.push(pg); pg = []; y = 0; };
  for (const dd of dias) {
    // se o dia inteiro cabe numa imagem nova mas não no espaço que sobrou, começa outra imagem
    const altDia = DIA_H + dd.ps.reduce((t, p, i) => t + altBloco(p) + (i ? LEG_H : 0), 0);
    if (pg.length && y + FIM_DIA + altDia > util && altDia <= util) novaPagina();
    else if (pg.length) y += FIM_DIA;
    dd.ps.forEach((p, i) => {
      const leg = i > 0 ? dd.legs[i - 1] : null;
      const precisaDia = i === 0 || !pg.length;
      const h = (precisaDia ? DIA_H : 0) + (leg ? LEG_H : 0) + altBloco(p);
      if (y + h > util && pg.length) novaPagina();
      if (i === 0 || !pg.length) { pg.push({ tipo: "dia", d: dd.d, cont: i > 0 }); y += DIA_H; }
      pg.push({ tipo: "bloco", p, num: i + 1, leg, segue: i < dd.ps.length - 1 }); y += (leg ? LEG_H : 0) + altBloco(p);
    });
  }
  if (pg.length) paginas.push(pg);
  const total = dias.reduce((n, d) => n + d.ps.length, 0);
  const url = (location.host + location.pathname).replace(/\/$/, "");
  const blobs = [];
  for (let k = 0; k < paginas.length; k++) {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const ctx = c.getContext("2d");
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
    const conf = T.conf;
    let seed = 7 + k; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let i = 0, t = 0; i < 26 && t < 500; t++) { const x = rnd() * W, yy = rnd() * H; if (x > 40 && x < W - 40 && yy > 30 && yy < H - 30) continue; i++; ctx.fillStyle = conf[i % 3]; ctx.beginPath(); ctx.arc(x, yy, 5 + rnd() * 6, 0, 7); ctx.fill(); }
    // topo
    const y0 = story ? 110 : 64;
    desenhaLogo(ctx, 110, y0 + 48, 50);
    ctx.textBaseline = "middle"; ctx.fillStyle = T.fg; ctx.font = `800 40px ${TIT}`;
    ctx.fillText("Siga o Bloco", 182, y0 + 30);
    const wS = ctx.measureText("Siga o Bloco ").width; ctx.fillStyle = T.sp; ctx.fillText("SP", 182 + wS, y0 + 30);
    ctx.fillStyle = T.sub; ctx.font = `700 28px ${TXT}`; ctx.fillText(IG, 184, y0 + 74);
    if (paginas.length > 1) {
      ctx.font = `800 28px ${TXT}`; const t = `${k + 1}/${paginas.length}`, tw = ctx.measureText(t).width + 36;
      ctx.fillStyle = "rgba(30,34,53,.25)"; rrect(ctx, W - 60 - tw, y0 + 26, tw, 46, 23); ctx.fill();
      ctx.fillStyle = T.fg; ctx.textAlign = "center"; ctx.fillText(t, W - 60 - tw / 2, y0 + 50); ctx.textAlign = "left";
    }
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = T.fg; ctx.font = `800 ${story ? 96 : 80}px ${TIT}`;
    ctx.fillText(k ? "Meu roteiro (cont.)" : "Meu roteiro", 60, y0 + (story ? 230 : 192));
    ctx.fillStyle = T.sub; ctx.font = `600 32px ${TXT}`;
    ctx.fillText(`${total} ${total === 1 ? "bloco" : "blocos"} · Carnaval de rua de SP 2027`, 62, y0 + (story ? 284 : 240));
    // conteúdo
    let y = top;
    for (const u of paginas[k]) {
      if (u.tipo === "dia") {
        if (y > top) y += FIM_DIA;
        ctx.font = `800 36px ${TIT}`;
        const label = diaLongo(u.d) + (u.cont ? " (cont.)" : ""), lw = ctx.measureText(label).width + 48;
        ctx.fillStyle = T.pill; rrect(ctx, 60, y, lw, 70, 35); ctx.fill();
        ctx.fillStyle = T.pillFg; ctx.textBaseline = "middle"; ctx.fillText(label, 84, y + 36); ctx.textBaseline = "alphabetic";
        y += DIA_H; continue;
      }
      const p = u.p;
      if (u.leg) {
        ctx.strokeStyle = T.line; ctx.lineWidth = 4; ctx.setLineDash([10, 12]);
        ctx.beginPath(); ctx.moveTo(110, y - 10); ctx.lineTo(110, y + LEG_H); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = T.fg; ctx.font = `700 28px ${TXT}`; ctx.fillText("↓  " + u.leg.txt, 170, y + 42);
        y += LEG_H;
      }
      ctx.font = `800 40px ${TXT}`;
      const lines = wrap(ctx, p.n, W - 260, 2), h = 70 + lines.length * 48 + 46;
      if (u.segue) { ctx.strokeStyle = T.line; ctx.lineWidth = 4; ctx.setLineDash([10, 12]); ctx.beginPath(); ctx.moveTo(110, y + 60); ctx.lineTo(110, y + h); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = T.pill; ctx.beginPath(); ctx.arc(110, y + 30, 30, 0, 7); ctx.fill(); ctx.strokeStyle = T.fg; ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = T.pillFg; ctx.font = `800 30px ${TXT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(u.num), 110, y + 31);
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.fillStyle = T.acc; ctx.font = `800 32px ${TXT}`; ctx.fillText(`${hh(p.hc)} a ${hh(p.hf)}`, 170, y + 42);
      ctx.fillStyle = T.fg; ctx.font = `800 40px ${TXT}`; lines.forEach((l, i) => ctx.fillText(l, 170, y + 96 + i * 48));
      ctx.fillStyle = T.sub; ctx.font = `600 28px ${TXT}`;
      ctx.fillText(wrap(ctx, `${p.l} · ${p.ba}`, W - 260, 1)[0], 170, y + 96 + (lines.length - 1) * 48 + 46);
      y += h;
    }
    // rodapé
    ctx.fillStyle = T.foot; ctx.fillRect(0, H - 130, W, 130);
    ctx.textAlign = "center";
    ctx.fillStyle = T.footAcc; ctx.font = `800 34px ${TXT}`; ctx.fillText("Já que é pra seguir… " + IG, W / 2, H - 76);
    ctx.fillStyle = T.footFg; ctx.font = `600 26px ${TXT}`; ctx.fillText("Monte o seu roteiro em " + url, W / 2, H - 36);
    ctx.textAlign = "left";
    blobs.push(await new Promise(r => c.toBlob(r, "image/png")));
    if (seq !== genSeq) return;
  }
  shareSt.blobs = blobs;
  box.querySelectorAll("img").forEach(i => URL.revokeObjectURL(i.src));
  box.innerHTML = blobs.map((bl, i) => `<img src="${URL.createObjectURL(bl)}" alt="Imagem ${i + 1} de ${blobs.length} do roteiro">`).join("");
  st.textContent = blobs.length > 1 ? `O roteiro ficou em ${blobs.length} imagens. Arraste para ver todas.` : "";
  $("#share-go").textContent = blobs.length > 1 ? `Compartilhar ${blobs.length} imagens` : "Compartilhar imagem";
  $("#share-dl").textContent = blobs.length > 1 ? `Baixar ${blobs.length} imagens` : "Baixar imagem";
}

function abrirCompartilharBloco(id) {
  const b = byId[id]; if (!b) return;
  shareSt.tipo = "bloco"; shareSt.bloco = id;
  $("#m-body").innerHTML = `
    <h2 id="m-title">Compartilhar bloco</h2>
    <p class="meta" style="margin:6px 0 12px">${esc(b.n)} · ${fd(b.d)}. Postou? Marque o <b>@sigaobloco.sp</b>.</p>
    <div class="seg" role="group" aria-label="Formato da imagem" style="margin:4px 0 10px">
      <button type="button" data-fmt="story" aria-pressed="${shareSt.fmt === "story"}">Story (9:16)</button>
      <button type="button" data-fmt="post" aria-pressed="${shareSt.fmt === "post"}">Post (4:5)</button>
    </div>
    ${seletorCor()}
    <div class="share-prev"><div class="share-imgs" id="share-imgs"></div><p class="ok" id="share-st">Gerando imagem…</p></div>
    <div class="mactions">
      <button type="button" class="btn" id="share-go">Compartilhar imagem</button>
      <button type="button" class="btn alt" id="share-dl">Baixar imagem</button>
      <button type="button" class="btn alt" id="share-link">Copiar link</button>
      <button type="button" class="btn alt" id="share-back">Voltar ao bloco</button>
    </div>
    <p class="meta apoio-mini">Curtiu o site? <button type="button" class="linkbtn" data-apoio>Apoie com um Pix</button></p>`;
  $("#modal").hidden = false; $("#modal").dataset.id = "";
  const body = $("#m-body");
  body.querySelectorAll("[data-fmt]").forEach(x => x.addEventListener("click", () => {
    shareSt.fmt = x.dataset.fmt;
    body.querySelectorAll("[data-fmt]").forEach(y => y.setAttribute("aria-pressed", y === x));
    gerar();
  }));
  ligarCores(body);
  $("#share-go").addEventListener("click", enviarImagem);
  $("#share-dl").addEventListener("click", baixarImagem);
  $("#share-link").addEventListener("click", () => copy(linkBloco(id), "Link do bloco copiado"));
  $("#share-back").addEventListener("click", () => openBloco(id));
  gerarImagemBloco();
}
const linkBloco = id => byId[id] && byId[id]._slug ? location.origin + "/bloco/" + byId[id]._slug + "/" : location.origin + location.pathname + "#bloco-" + id;
async function gerarImagemBloco() {
  const seq = ++genSeq, b = byId[shareSt.bloco];
  const st = $("#share-st"), box = $("#share-imgs");
  if (!b) return;
  st.textContent = "Gerando imagem…";
  try { await Promise.all([document.fonts.load("800 40px Lexend"), document.fonts.load("800 30px Figtree"), document.fonts.load("600 30px Figtree")]); } catch (e) { }
  if (seq !== genSeq) return;
  const story = shareSt.fmt === "story", W = 1080, H = story ? 1920 : 1350, T = TEMAS[corImg];
  const TIT = "Lexend, Figtree, sans-serif", TXT = "Figtree, system-ui, sans-serif";
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
  let seed = 11; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0, t = 0; i < 26 && t < 500; t++) { const x = rnd() * W, yy = rnd() * H; if (x > 40 && x < W - 40 && yy > 30 && yy < H - 30) continue; i++; ctx.fillStyle = T.conf[i % 3]; ctx.beginPath(); ctx.arc(x, yy, 5 + rnd() * 6, 0, 7); ctx.fill(); }
  // topo
  const y0 = story ? 110 : 64;
  desenhaLogo(ctx, 110, y0 + 48, 50);
  ctx.textBaseline = "middle"; ctx.fillStyle = T.fg; ctx.font = `800 40px ${TIT}`;
  ctx.fillText("Siga o Bloco", 182, y0 + 30);
  const wS = ctx.measureText("Siga o Bloco ").width; ctx.fillStyle = T.sp; ctx.fillText("SP", 182 + wS, y0 + 30);
  ctx.fillStyle = T.sub; ctx.font = `700 28px ${TXT}`; ctx.fillText(IG, 184, y0 + 74);
  // etiquetas
  let y = y0 + (story ? 240 : 150);
  const tags = [...b.c.map(k => CATS[k][0]), RITMOS[b.r]];
  ctx.font = `800 28px ${TXT}`;
  let x = 60;
  for (const t of tags) {
    const w = ctx.measureText(t).width + 40;
    if (x + w > W - 60) break;
    ctx.fillStyle = T.pill; rrect(ctx, x, y, w, 56, 28); ctx.fill();
    ctx.fillStyle = T.pillFg; ctx.fillText(t, x + 20, y + 29);
    x += w + 12;
  }
  ctx.textBaseline = "alphabetic";
  y += story ? 120 : 86;
  // nome
  let fs = story ? 120 : 84, linhas;
  for (;;) {
    ctx.font = `800 ${fs}px ${TIT}`;
    linhas = wrap(ctx, b.n, W - 120, story ? 3 : 2);
    const cabe = linhas.every(l => ctx.measureText(l).width <= W - 120) && !linhas[linhas.length - 1].endsWith("…");
    if (cabe || fs <= 52) break;
    fs -= 6;
  }
  ctx.fillStyle = T.fg;
  linhas.forEach((l, i) => ctx.fillText(l, 60, y + fs * 0.85 + i * fs * 1.02));
  y += linhas.length * fs * 1.02 + (story ? 40 : 18);
  // dia
  ctx.fillStyle = T.acc; ctx.font = `800 ${story ? 52 : 40}px ${TIT}`;
  ctx.fillText(`${diaLongo(b.d)} · ${PERIODOS[b.p][0]}`, 60, y + 40);
  y += story ? 110 : 72;
  // nota em estrelas (só se o bloco tiver avaliações)
  const rr = Notas.resumo[b.id];
  if (rr && rr.n) {
    const sz = story ? 64 : 52, gap = story ? 10 : 8, estrela = new Path2D("M12 2l2.9 6.1 6.6.8-4.9 4.6 1.3 6.5L12 16.8 6.1 20l1.3-6.5L2.5 8.9l6.6-.8z");
    const corE = { amarelo: "#C81D5B", creme: "#E3266A", laranja: "#1E2235" }[corImg] || "#FFB70A";
    for (let i = 0; i < 5; i++) {
      const sx = 60 + i * (sz + gap), fill = Math.max(0, Math.min(1, rr.m - i));
      ctx.save(); ctx.translate(sx, y); ctx.scale(sz / 24, sz / 24);
      ctx.lineWidth = 1.6; ctx.lineJoin = "round"; ctx.strokeStyle = corE; ctx.stroke(estrela);
      if (fill > 0) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 24 * fill, 24); ctx.clip(); ctx.fillStyle = corE; ctx.fill(estrela); ctx.restore(); }
      ctx.restore();
    }
    ctx.fillStyle = T.fg; ctx.font = `800 ${story ? 40 : 34}px ${TXT}`;
    const tx = 60 + 5 * (sz + gap) + 14;
    ctx.fillText(rr.m.toFixed(1).replace(".", ","), tx, y + sz * 0.72);
    const w1 = ctx.measureText(rr.m.toFixed(1).replace(".", ",") + " ").width;
    ctx.fillStyle = T.sub; ctx.font = `600 ${story ? 30 : 26}px ${TXT}`;
    ctx.fillText(`· ${rr.n} ${rr.n === 1 ? "avaliação" : "avaliações"}`, tx + w1, y + sz * 0.72);
    y += sz + (story ? 44 : 30);
  }
  // horários
  const hs = [["Concentração", b.hc], ["Desfile", b.hi], ["Término", b.hf]];
  const bw = (W - 120 - 40) / 3, bh = story ? 200 : 140;
  hs.forEach(([lab, v], i) => {
    const bx = 60 + i * (bw + 20);
    ctx.fillStyle = T.box; rrect(ctx, bx, y, bw, bh, 28); ctx.fill();
    ctx.fillStyle = T.sub; ctx.font = `700 ${story ? 30 : 24}px ${TXT}`; ctx.fillText(lab, bx + 26, y + (story ? 60 : 44));
    ctx.fillStyle = T.fg; ctx.font = `800 ${story ? 72 : 54}px ${TIT}`; ctx.fillText(hh(v) || "–", bx + 24, y + (story ? 150 : 108));
  });
  y += bh + (story ? 70 : 36);
  // informações
  const r = Notas.resumo[b.id];
  const linhasInfo = [["Onde", b.l + (b.ap ? " (local aproximado)" : "")], ["Bairro", `${b.ba} · ${ZONAS[b.z]}`], ["Porte", (b.pt === "mega" ? "Megabloco" : PORTES[b.pt]) + " (estimado)"]];
  const tr = [];
  if (b._m) tr.push(`Metrô ${b._m.n} · ${dur(Transporte.andar(b._m.d))} a pé`);
  if (b._t) tr.push(`CPTM ${b._t.n} · ${dur(Transporte.andar(b._t.d))} a pé`);
  if (tr.length) linhasInfo.push(["Perto", tr.join("  ·  ")]);
  const lim = H - 130 - (story ? 120 : 40), vf = story ? 42 : 30, lf = story ? 30 : 22;
  for (const [lab, val] of linhasInfo) {
    ctx.font = `700 ${vf}px ${TXT}`;
    const vl = wrap(ctx, val, W - 120, 2), rh = lf + 14 + vl.length * (vf + 8) + (story ? 40 : 16);
    if (y + rh > lim) break;
    ctx.fillStyle = T.acc; ctx.font = `800 ${lf}px ${TXT}`; ctx.fillText(lab.toUpperCase(), 60, y + lf);
    ctx.fillStyle = T.fg; ctx.font = `700 ${vf}px ${TXT}`;
    vl.forEach((l, i) => ctx.fillText(l, 60, y + lf + 14 + vf + i * (vf + 8)));
    y += rh;
  }
  // rodapé
  const url = (location.host + location.pathname).replace(/\/$/, "");
  ctx.fillStyle = T.foot; ctx.fillRect(0, H - 130, W, 130);
  ctx.textAlign = "center";
  ctx.fillStyle = T.footAcc; ctx.font = `800 34px ${TXT}`; ctx.fillText("Já que é pra seguir… " + IG, W / 2, H - 76);
  ctx.fillStyle = T.footFg; ctx.font = `600 26px ${TXT}`; ctx.fillText("Veja este e outros blocos em " + url, W / 2, H - 36);
  ctx.textAlign = "left";
  const blob = await new Promise(res => c.toBlob(res, "image/png"));
  if (seq !== genSeq) return;
  shareSt.blobs = [blob];
  box.querySelectorAll("img").forEach(i => URL.revokeObjectURL(i.src));
  box.innerHTML = `<img src="${URL.createObjectURL(blob)}" alt="Imagem do bloco ${esc(b.n)} para compartilhar">`;
  st.textContent = "";
  $("#share-go").textContent = "Compartilhar imagem"; $("#share-dl").textContent = "Baixar imagem";
}
const slug = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const arquivos = () => shareSt.blobs.map((bl, i) => new File([bl], shareSt.tipo === "bloco" ? `siga-o-bloco-${slug(byId[shareSt.bloco].n)}.png` : `siga-o-bloco-roteiro${shareSt.blobs.length > 1 ? "-" + (i + 1) : ""}.png`, { type: "image/png" }));
async function enviarImagem() {
  if (!shareSt.blobs || !shareSt.blobs.length) return;
  const bl = shareSt.tipo === "bloco", files = arquivos(), link = bl ? linkBloco(shareSt.bloco) : linkRoteiro(shareSt.dias);
  const text = bl ? `Bora? ${byId[shareSt.bloco].n} 🎉 ${link}  Siga ${IG}` : `Meu roteiro de Carnaval 🎉 Monte o seu: ${link}  Siga ${IG}`;
  if (navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files, text }); } catch (e) { }
  } else { baixarImagem(); copy(link, "Imagens baixadas e link copiado"); }
}
async function baixarImagem() {
  if (!shareSt.blobs || !shareSt.blobs.length) return;
  for (const f of arquivos()) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    await new Promise(r => setTimeout(r, 350));
  }
}

// ---------- música do Carnaval ----------
const Musica = {
  lista: [], meu: store.get("bab-voto-musica", null), carregou: false,
  remoto() { return !!(CFG.supabaseUrl && CFG.supabaseAnonKey); },
  async carregar() {
    if (!this.remoto()) { $("#mus-list").innerHTML = `<li class="empty">A votação ainda não está ligada.</li>`; return; }
    try {
      const [r, v] = await Promise.all([
        fetch(CFG.supabaseUrl + "/rest/v1/ranking_musicas?select=id,spotify_id,titulo,artista,capa,votos", { headers: Notas.h() }),
        rpc("meu_voto_musica", { p_device: devId })
      ]);
      if (!r.ok) throw new Error(r.status);
      this.lista = await r.json();
      if (v.ok) { const id = await v.json().catch(() => null); this.meu = id || null; store.set("bab-voto-musica", this.meu); }
      this.carregou = true; this.render();
    } catch (e) { $("#mus-list").innerHTML = `<li class="empty">Não deu para carregar a votação agora. Recarregue a página.</li>`; }
  },
  render() {
    const L = this.lista, tot = L.reduce((a, m) => a + +m.votos, 0), max = Math.max(1, ...L.map(m => +m.votos));
    if (!L.length) { $("#mus-list").innerHTML = `<li class="empty">Nenhuma música ainda. Cole um link do Spotify acima e abra a votação!</li>`; return; }
    $("#mus-list").innerHTML = L.map((m, i) => {
      const eu = this.meu === m.id, pct = tot ? Math.round(100 * m.votos / tot) : 0;
      return `<li class="mus${eu ? " meu" : ""}" style="--w:${Math.round(100 * m.votos / max)}%">
        <span class="mus-pos">${i + 1}</span>
        ${m.capa ? `<img src="${esc(m.capa)}" alt="" loading="lazy" width="56" height="56">` : `<span class="mus-cap" aria-hidden="true">🎵</span>`}
        <div class="mus-txt"><b>${esc(m.titulo)}</b>${m.artista ? `<span>${esc(m.artista)}</span>` : ""}
          <div class="mus-bar"><i></i></div><small>${m.votos} ${+m.votos === 1 ? "voto" : "votos"} · ${pct}%</small></div>
        <div class="mus-acts"><button type="button" class="btn${eu ? "" : " alt"}" data-votar="${m.id}" aria-pressed="${eu}">${eu ? "✓ Seu voto" : "Votar"}</button>
          <button type="button" class="linkbtn" data-ouvir="${esc(m.spotify_id)}" aria-expanded="false">▶ Ouvir</button></div>
        <div class="mus-play" hidden></div>
      </li>`;
    }).join("");
  },
  async votar(id) {
    if (this.meu === id) return;
    const antes = this.meu;
    try {
      const r = await rpc("votar_musica", { p_device: devId, p_musica: id });
      if (!r.ok) throw new Error(r.status);
      for (const m of this.lista) { if (m.id === antes) m.votos = +m.votos - 1; if (m.id === id) m.votos = +m.votos + 1; }
      this.meu = id; store.set("bab-voto-musica", id); store.set("bab-pop-musica", "votou");
      this.lista.sort((a, b) => b.votos - a.votos); this.render();
      toast(antes ? "Voto trocado! 🎶" : "Voto registrado! 🎶");
    } catch (e) { toast("Não deu para votar agora. Tente de novo."); }
  },
  async adicionar(link) {
    const msg = $("#mus-msg");
    const m = link.match(/track[/:]([A-Za-z0-9]{22})/);
    if (!m) { msg.textContent = /spotify\.link|spoti\.fi/.test(link) ? "Esse é um link curto. Abra a música no Spotify, toque em Compartilhar → Copiar link da música e cole de novo." : "Isso não parece um link de música do Spotify. Ele começa com open.spotify.com/track/…"; return; }
    const ja = this.lista.find(x => x.spotify_id === m[1]);
    if (ja) { msg.textContent = "Essa música já está na lista. Votei nela pra você!"; await this.votar(ja.id); return; }
    msg.textContent = "Buscando a música no Spotify…";
    try {
      const r = await rpc("adicionar_musica", { p_spotify_id: m[1], p_device: devId });
      if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.message || r.status); }
      this.meu = await r.json(); store.set("bab-voto-musica", this.meu); store.set("bab-pop-musica", "votou");
      const jaTinha = this.lista.some(x => x.id === this.meu);
      $("#mus-link").value = ""; msg.textContent = jaTinha ? "Essa música já estava na lista (em outra versão). Seu voto foi pra ela! 🎶" : "Música adicionada e seu voto foi pra ela! 🎉";
      await this.carregar();
    } catch (e) { msg.textContent = /limite|inválido|não encontrada|não pode/.test(e.message) ? e.message.charAt(0).toUpperCase() + e.message.slice(1) + "." : "Não deu para adicionar agora. Tente de novo."; }
  }
};
$("#mus-add").addEventListener("submit", e => { e.preventDefault(); Musica.adicionar($("#mus-link").value.trim()); });
$("#mus-list").addEventListener("click", e => {
  const v = e.target.closest("[data-votar]"); if (v) return Musica.votar(+v.dataset.votar);
  const o = e.target.closest("[data-ouvir]");
  if (o) {
    const box = o.closest("li").querySelector(".mus-play"), abrir = box.hidden;
    box.hidden = !abrir; o.setAttribute("aria-expanded", abrir); o.textContent = abrir ? "■ Fechar" : "▶ Ouvir";
    box.innerHTML = abrir ? `<iframe title="Tocar no Spotify" src="https://open.spotify.com/embed/track/${o.dataset.ouvir}?utm_source=generator" width="100%" height="80" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>` : "";
  }
});
// convite para votar: aparece uma vez, depois de alguns segundos, e some por 7 dias se fechado
function convidarMusica() {
  if (!Musica.remoto()) return;
  const p = store.get("bab-pop-musica", 0);
  if (p === "votou" || (typeof p === "number" && Date.now() - p < 7 * 864e5)) return;
  setTimeout(async () => {
    if ((location.hash || "").startsWith("#musica") || !$("#modal").hidden || $("#intro")) return;
    try { const r = await fetch(CFG.supabaseUrl + "/rest/v1/ranking_musicas?select=id&limit=1", { headers: Notas.h() }); if (r.ok) $("#mus-pop").hidden = false; } catch (e) { }
  }, 9000);
}
const fecharPop = () => { $("#mus-pop").hidden = true; if (store.get("bab-pop-musica", 0) !== "votou") store.set("bab-pop-musica", Date.now()); };
$("#mus-pop-x").addEventListener("click", fecharPop);
$("#mus-pop-go").addEventListener("click", fecharPop);

// ---------- utilidades ----------
let tt;
function toast(t, acao) {
  const el = $("#toast"); el.textContent = t;
  if (acao) { const b = document.createElement("button"); b.type = "button"; b.textContent = acao.txt; b.onclick = () => { acao.fn(); el.classList.remove("show"); }; el.append(b); }
  el.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => el.classList.remove("show"), acao ? 5000 : 2600);
}
async function copy(t, msg) {
  try { await navigator.clipboard.writeText(t); toast(msg); }
  catch (e) { if (navigator.share) { try { await navigator.share({ text: t }); } catch (x) { } } else toast("Não deu para copiar neste navegador."); }
}

// ---------- rotas por hash ----------
function show() {
  const h = location.hash || "#blocos";
  const v = h.startsWith("#roteiro") ? "roteiro" : h.startsWith("#sobre") ? "sobre" : h.startsWith("#musica") ? "musica" : "blocos";
  for (const id of ["blocos", "roteiro", "musica", "sobre"]) $("#v-" + id).hidden = id !== v;
  if (v === "musica") { $("#mus-pop").hidden = true; Musica.carregar(); }
  document.querySelectorAll("[data-nav]").forEach(a => a.dataset.nav === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (v === "blocos") { setTimeout(() => map.invalidateSize(), 30); }
  if (v === "roteiro") { if (!rmap) initRMap(); setTimeout(() => { rmap.invalidateSize(); renderRoute(); }, 30); }
  if (h.startsWith("#bloco-")) openBloco(h.slice(7)); else $("#modal").hidden = true;
}
function contarVisita() {
  const h = location.hash || "#blocos", b = h.startsWith("#bloco-") ? byId[h.slice(7)] : null;
  const path = b ? "/bloco/" + b.id : "/" + h.replace(/^#/, "").split("?")[0];
  const enviar = () => window.goatcounter.count({ path, title: b ? b.n : document.title });
  if (window.goatcounter && window.goatcounter.count) enviar();
  else { let n = 0; const t = setInterval(() => { if (window.goatcounter && window.goatcounter.count) { clearInterval(t); enviar(); } else if (++n > 20) clearInterval(t); }, 500); }
}
addEventListener("hashchange", () => { contarVisita(); show(); if (!location.hash.startsWith("#bloco-")) scrollTo(0, 0); });

// ---------- abertura animada ----------
function abertura() {
  const el = $("#intro"); if (!el) return;
  const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const viu = store.get("bab-intro", false);
  if (reduz || (viu && !CFG.introSempre)) { el.remove(); return; }
  store.set("bab-intro", true);
  const cores = ["#FFB70A", "#FFF6E6", "#1E2235", "#FFB70A", "#7B2CDB", "#FFF6E6"];
  let h = "";
  for (let i = 0; i < 34; i++) {
    const ang = (i / 34) * Math.PI * 2 + (i % 3) * 0.2, dist = 170 + ((i * 53) % 190);
    const dx = Math.round(Math.cos(ang) * dist), dy = Math.round(Math.sin(ang) * dist * 0.9 + 50);
    const cor = cores[i % cores.length], delay = (1.05 + (i % 6) * 0.03).toFixed(2), r = (i % 2 ? 1 : -1) * (180 + i * 37);
    const vars = `--dx:${dx}px;--dy:${dy}px;--r:${r}deg;animation-delay:${delay}s`;
    if (i % 5 === 0) h += `<i style="${vars}"><svg width="30" height="54" viewBox="0 0 34 60"><path d="M17 58C17 40 4 34 4 20 4 9 11 2 17 2s13 7 13 18c0 14-13 20-13 38z" fill="${cor}"/></svg></i>`;
    else { const w = 12 + (i % 4) * 5, hh2 = i % 2 ? w : Math.round(w * 0.45); h += `<i style="${vars};width:${w}px;height:${hh2}px;background:${cor};border-radius:${i % 3 === 0 ? "50%" : "2px"}"></i>`; }
  }
  $("#intro-burst").innerHTML = h;
  el.hidden = false;
  const fim = () => { el.classList.add("out"); setTimeout(() => el.remove(), 500); };
  const t = setTimeout(fim, 3000);
  el.addEventListener("click", () => { clearTimeout(t); fim(); });
}
abertura();

// ---------- início ----------
async function start() {
  $("#fx").hidden = true; $("#more").setAttribute("aria-expanded", "false");
  initMap();
  $("#rating-mode").textContent = Notas.remoto
    ? "As notas são compartilhadas: todo mundo vê a mesma média."
    : "Por enquanto as notas ficam guardadas só no seu aparelho. Quando o banco de avaliações for ligado, elas passam a ser compartilhadas.";
  const [blocos, transp] = await Promise.all([fetch((CFG.base || "") + "data/blocos.json").then(r => r.json()), fetch((CFG.base || "") + "data/transporte.json").then(r => r.json())]);
  B = blocos.map(b => ({ ...b, _k: b.d + (b.hc || "99") + b.n, _s: norm(b.n + " " + b.l + " " + b.ba + " " + b.t + " " + b.sp) }));
  byId = Object.fromEntries(B.map(b => [b.id, b]));
  // endereço da página de cada bloco (igual ao scripts/build_pages.py)
  const slugify = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "bloco";
  const nSlug = {}; B.forEach(b => { b._slug = slugify(b.n); nSlug[b._slug] = (nSlug[b._slug] || 0) + 1; });
  B.forEach(b => { if (nSlug[b._slug] > 1) b._slug += "-" + b.id; });
  Transporte.montar(transp);
  for (const b of B) {
    b._h = horaDe(b);
    const m = Transporte.maisPerto([b.lat, b.lng], "Metrô"), t = Transporte.maisPerto([b.lat, b.lng], "Trem");
    b._m = !b.ap && m && m.d <= ACESSO_KM ? m : null;
    b._t = !b.ap && t && t.d <= ACESSO_KM ? t : null;
  }
  // roteiro compartilhado por link
  const sp = new URLSearchParams(location.search).get("roteiro");
  if (sp) {
    const ids = sp.split(",").filter(id => byId[id]);
    const novos = ids.filter(id => !route.includes(id));
    route = [...route, ...novos]; store.set("bab-roteiro", route);
    history.replaceState(null, "", location.pathname + "#roteiro");
    setTimeout(() => toast(novos.length ? `${novos.length} blocos do link entraram no seu roteiro` : "Esses blocos já estavam no seu roteiro"), 400);
  }
  route = route.filter(id => byId[id]);
  fillFilters();
  await Promise.all([Notas.carregar(), Check.carregar()]);
  renderList();
  $("#cnt").textContent = route.length;
  show(); contarVisita(); convidarMusica();
}
start().catch(e => { console.error(e); $("#out").innerHTML = `<p class="empty">Não foi possível carregar os blocos. Recarregue a página.</p>`; });
})();
