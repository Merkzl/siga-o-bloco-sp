// Bloco a Bloco SP — aplicação principal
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
const PERIODOS = { pre: ["Pré-Carnaval", "#0A9FBF"], carnaval: ["Carnaval", "#E3266A"], pos: ["Pós-Carnaval", "#FFB70A"] };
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
let st = { q: "", day: "", ritmo: "", ba: "", z: new Set(), c: new Set(), per: "", sort: "hora" };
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
  h() { return { apikey: CFG.supabaseAnonKey, Authorization: "Bearer " + CFG.supabaseAnonKey, "Content-Type": "application/json" }; },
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
  const days = [...new Set(B.map(b => b.d))].sort();
  $("#fday").innerHTML = `<option value="">Todos os dias</option>` + days.map(d => `<option value="${d}">${fd(d)} · ${B.filter(b => b.d === d).length} blocos</option>`).join("");
  $("#fritmo").innerHTML = `<option value="">Todos os ritmos</option>` + Object.entries(RITMOS).map(([k, v]) => `<option value="${k}">${v} (${B.filter(b => b.r === k).length})</option>`).join("");
  $("#fz").innerHTML = ZORD.map(z => `<button type="button" class="chip" aria-pressed="false" data-z="${z}">${ZONAS[z]}</button>`).join("");
  $("#fc").innerHTML = Object.entries(CATS).map(([k, [n, c]]) => `<button type="button" class="chip" aria-pressed="false" data-c="${k}"><i style="background:${c}"></i>${n}</button>`).join("");
  const tot = B.length;
  $("#total").textContent = tot;
  $("#periods").innerHTML = Object.entries(PERIODOS).map(([k, [n, c]]) => {
    const l = B.filter(b => b.p === k), ds = [...new Set(l.map(b => b.d))].sort();
    return `<button type="button" class="per" data-per="${k}" aria-pressed="false"><span>${n}<small>${ds.length ? fd(ds[0]).slice(4) + " a " + fd(ds[ds.length - 1]).slice(4) : ""}</small></span><i style="width:${l.length / tot * 100}%;background:${c}"></i><b>${l.length}</b></button>`;
  }).join("");
  fillBairros();
}
function fillBairros() {
  const base = B.filter(b => !st.z.size || st.z.has(b.z));
  const list = [...new Set(base.map(b => b.ba))].sort((a, b) => a.localeCompare(b, "pt"));
  if (!list.includes(st.ba)) st.ba = "";
  $("#fbairro").innerHTML = `<option value="">Todos os bairros</option>` + list.map(b => `<option${b === st.ba ? " selected" : ""}>${esc(b)}</option>`).join("");
}
function filt() {
  const q = norm(st.q.trim());
  return B.filter(b => (!st.z.size || st.z.has(b.z)) && (!st.c.size || b.c.some(c => st.c.has(c))) && (!st.day || b.d === st.day)
    && (!st.ritmo || b.r === st.ritmo) && (!st.ba || b.ba === st.ba) && (!st.per || b.p === st.per)
    && (!q || b._s.includes(q)));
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
  $("#active").innerHTML = a.map(([k, t]) => `<button type="button" data-rm="${esc(k)}" aria-label="Remover filtro ${esc(t)}">${esc(t)} ×</button>`).join("") + (a.length ? `<button type="button" class="clear" data-rm="*">Limpar tudo</button>` : "");
}
function syncControls() {
  $("#q").value = st.q; $("#fday").value = st.day; $("#fritmo").value = st.ritmo; $("#sort").value = st.sort;
  document.querySelectorAll("[data-z]").forEach(e => e.setAttribute("aria-pressed", st.z.has(e.dataset.z)));
  document.querySelectorAll("[data-c]").forEach(e => e.setAttribute("aria-pressed", st.c.has(e.dataset.c)));
  document.querySelectorAll("[data-per]").forEach(e => e.setAttribute("aria-pressed", st.per === e.dataset.per));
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
    <div class="card-foot">${starsTxt(b.id)}<button type="button" class="add" data-add="${b.id}" aria-pressed="${on}">${on ? "✓ No roteiro" : "+ Roteiro"}</button></div>
  </article>`;
}
const LIMITE_ABERTO = 40;
function renderList() {
  cur = filt().sort(sorter());
  $("#count").textContent = cur.length === B.length ? `${cur.length} blocos` : `${cur.length} de ${B.length} blocos`;
  activeChips();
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
      <dt>Trajeto</dt><dd>${esc(b.t)}</dd></dl>
    <div class="rate"><span><b>Sua nota</b></span><div class="stars" role="radiogroup" aria-label="Sua nota para ${esc(b.n)}">${[1, 2, 3, 4, 5].map(i => `<button type="button" role="radio" aria-checked="${mine === i}" aria-label="${i} ${i === 1 ? "estrela" : "estrelas"}" data-star="${i}" class="${i <= mine ? "on" : ""}">★</button>`).join("")}</div>
      <span class="avg" id="m-avg">${s && s.n ? `Média ${s.m.toFixed(1).replace(".", ",")} de ${s.n} ${s.n === 1 ? "avaliação" : "avaliações"}` : "Ainda sem avaliações"}</span></div>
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
    document.querySelectorAll(`#c-${CSS.escape(id)} .stars-sm`).forEach(x => x.outerHTML = starsTxt(id));
    return;
  }
  const v = e.target.closest("[data-ver]");
  if (v) { const b = byId[v.dataset.ver]; closeModal(); location.hash = "#blocos"; showMapMobile(true); setTimeout(() => { map.invalidateSize(); map.setView([b.lat, b.lng], 16); markers[b.id] && cluster.zoomToShowLayer(markers[b.id], () => markers[b.id].openPopup()); }, 80); return; }
  const sh = e.target.closest("[data-share]");
  if (sh) { const url = location.origin + location.pathname + "#bloco-" + sh.dataset.share; copy(url, "Link do bloco copiado"); }
});
addEventListener("keydown", e => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });

// ---------- cliques globais ----------
document.addEventListener("click", e => {
  const a = e.target.closest("[data-add]"); if (a) { toggleRoute(a.dataset.add); return; }
  const o = e.target.closest("[data-open]"); if (o) { openBloco(o.dataset.open); return; }
});
$("#filters").addEventListener("click", e => {
  const z = e.target.closest("[data-z]"), c = e.target.closest("[data-c]"), r = e.target.closest("[data-rm]");
  if (z) { st.z.has(z.dataset.z) ? st.z.delete(z.dataset.z) : st.z.add(z.dataset.z); }
  else if (c) { st.c.has(c.dataset.c) ? st.c.delete(c.dataset.c) : st.c.add(c.dataset.c); }
  else if (r) {
    const k = r.dataset.rm;
    if (k === "*") st = { q: "", day: "", ritmo: "", ba: "", z: new Set(), c: new Set(), per: "", sort: st.sort };
    else if (k.startsWith("z:")) st.z.delete(k.slice(2)); else if (k.startsWith("c:")) st.c.delete(k.slice(2)); else st[k] = "";
  } else if (e.target.id === "more") {
    const x = $("#fx"); x.hidden = !x.hidden; e.target.setAttribute("aria-expanded", !x.hidden); return;
  } else return;
  syncControls(); renderList();
});
$("#periods").addEventListener("click", e => { const p = e.target.closest("[data-per]"); if (!p) return; st.per = st.per === p.dataset.per ? "" : p.dataset.per; st.day = ""; syncControls(); renderList(); });
let qt; $("#q").addEventListener("input", e => { clearTimeout(qt); qt = setTimeout(() => { st.q = e.target.value; renderList(); }, 180); });
$("#fday").addEventListener("change", e => { st.day = e.target.value; renderList(); });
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
async function renderRoute() {
  const seq = ++renderSeq;
  const pts = route.map(id => byId[id]).filter(Boolean).sort((a, b) => a._k.localeCompare(b._k));
  $("#cnt").textContent = route.length;
  const days = [...new Set(pts.map(p => p.d))];
  if (!pts.length) {
    $("#days").innerHTML = "";
    $("#rlist").innerHTML = `<div class="rempty"><h2>Seu roteiro está vazio</h2><p>Escolha blocos na lista e toque em “+ Roteiro”. Eles aparecem aqui em ordem de dia e hora, com o caminho de um para o outro.</p><a class="btn" href="#blocos">Ver blocos</a></div>`;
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
      <button type="button" class="rm" data-rrm="${p.id}">Tirar do roteiro</button></div>
      <div class="ord"><button type="button" data-up="${i}" aria-label="Subir" ${i ? "" : "disabled"}>▲</button><button type="button" data-down="${i}" aria-label="Descer" ${i < g.length - 1 ? "" : "disabled"}>▼</button></div></div>`;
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
  if (rm) { route = route.filter(x => x !== rm.dataset.rrm); store.set("bab-roteiro", route); renderRoute(); return; }
  const up = e.target.closest("[data-up]"), dn = e.target.closest("[data-down]");
  if (up || dn) {
    const ids = [...document.querySelectorAll("#rlist [data-rrm]")].map(x => x.dataset.rrm);
    const i = +(up ? up.dataset.up : dn.dataset.down), j = up ? i - 1 : i + 1;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const o = store.get("bab-ordem", {}); o[selDay] = ids; store.set("bab-ordem", o); renderRoute(); return;
  }
  if (e.target.id === "clear-r") { if (confirmar()) { route = []; store.set("bab-roteiro", route); renderRoute(); } return; }
  if (e.target.id === "share-r") { copy(location.origin + location.pathname + "?roteiro=" + route.join(",") + "#roteiro", "Link do roteiro copiado. Mande para a galera!"); return; }
  if (e.target.id === "copy-r") {
    const pts = route.map(id => byId[id]).filter(Boolean).sort((a, b) => a._k.localeCompare(b._k));
    copy("Meu roteiro de Carnaval 🎉\n" + pts.map(p => `${fd(p.d)} ${hh(p.hc)} – ${p.n} (${p.l}, ${p.ba})`).join("\n"), "Roteiro copiado");
  }
});
let clearArmed = 0;
function confirmar() { if (Date.now() - clearArmed < 4000) return true; clearArmed = Date.now(); toast("Toque de novo em “Limpar roteiro” para confirmar"); return false; }
const setMode = m => { mode = m; store.set("bab-modo", m); $("#m-pe").setAttribute("aria-pressed", m === "pe"); $("#m-tp").setAttribute("aria-pressed", m === "tp"); renderRoute(); };
$("#m-pe").addEventListener("click", () => setMode("pe"));
$("#m-tp").addEventListener("click", () => setMode("tp"));
$("#stay").value = String(stay);
$("#stay").addEventListener("change", e => { stay = +e.target.value; store.set("bab-stay", stay); renderRoute(); });

// ---------- utilidades ----------
let tt;
function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => el.classList.remove("show"), 2600); }
async function copy(t, msg) {
  try { await navigator.clipboard.writeText(t); toast(msg); }
  catch (e) { if (navigator.share) { try { await navigator.share({ text: t }); } catch (x) { } } else toast("Não deu para copiar neste navegador."); }
}

// ---------- rotas por hash ----------
function show() {
  const h = location.hash || "#blocos";
  const v = h.startsWith("#roteiro") ? "roteiro" : h.startsWith("#sobre") ? "sobre" : "blocos";
  for (const id of ["blocos", "roteiro", "sobre"]) $("#v-" + id).hidden = id !== v;
  document.querySelectorAll("[data-nav]").forEach(a => a.dataset.nav === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (v === "blocos") { setTimeout(() => map.invalidateSize(), 30); }
  if (v === "roteiro") { if (!rmap) initRMap(); setTimeout(() => { rmap.invalidateSize(); renderRoute(); }, 30); }
  if (h.startsWith("#bloco-")) openBloco(h.slice(7));
}
addEventListener("hashchange", () => { show(); if (!location.hash.startsWith("#bloco-")) scrollTo(0, 0); });

// ---------- início ----------
async function start() {
  if (innerWidth <= 720) { $("#fx").hidden = true; $("#more").setAttribute("aria-expanded", "false"); } else $("#more").setAttribute("aria-expanded", "true");
  initMap();
  $("#rating-mode").textContent = Notas.remoto
    ? "As notas são compartilhadas: todo mundo vê a mesma média."
    : "Por enquanto as notas ficam guardadas só no seu aparelho. Quando o banco de avaliações for ligado, elas passam a ser compartilhadas.";
  const [blocos, transp] = await Promise.all([fetch("data/blocos.json").then(r => r.json()), fetch("data/transporte.json").then(r => r.json())]);
  B = blocos.map(b => ({ ...b, _k: b.d + (b.hc || "99") + b.n, _s: norm(b.n + " " + b.l + " " + b.ba + " " + b.t + " " + b.sp) }));
  byId = Object.fromEntries(B.map(b => [b.id, b]));
  Transporte.montar(transp);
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
  await Notas.carregar();
  renderList();
  $("#cnt").textContent = route.length;
  show();
}
start().catch(e => { console.error(e); $("#out").innerHTML = `<p class="empty">Não foi possível carregar os blocos. Recarregue a página.</p>`; });
})();
