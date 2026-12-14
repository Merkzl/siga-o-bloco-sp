// Planejador simples de metrô e trem (Metrô + CPTM) para ir de um ponto a outro.
// Estima: caminhada até a estação, espera, viagem pelas linhas com baldeações e caminhada final.
(function () {
  const ANDAR = 4.5;          // km/h a pé
  const DESVIO = 1.3;         // ruas não são linha reta
  const ESPERA = 6;           // min esperando o trem no Carnaval
  const BALDEACAO = 6;        // min para trocar de linha
  const PARADA = 0.6;         // min parado em cada estação
  const VEL = { "Metrô": 33, "Trem": 42 }; // km/h entre estações
  const RAIO = 2.2;           // km máximos até uma estação

  function km(a, b) {
    const t = Math.PI / 180, dl = (b[0] - a[0]) * t, dg = (b[1] - a[1]) * t;
    const x = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.sin(dg / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(x));
  }
  const andar = d => d * DESVIO / ANDAR * 60;

  let G = null;
  function montar(dados) {
    const est = dados.estacoes, linhas = dados.linhas, adj = {};
    const add = (a, b, w, linha) => { (adj[a] = adj[a] || []).push({ to: b, w, linha }); };
    for (const l of linhas) {
      for (let i = 0; i + 1 < l.stations.length; i++) {
        const a = l.stations[i], b = l.stations[i + 1];
        const w = km(est[a], est[b]) / VEL[l.tipo] * 60 + PARADA;
        add(a, b, w, l); add(b, a, w, l);
      }
    }
    // baldeações a pé entre estações vizinhas de nomes diferentes (ex.: Paulista e Consolação)
    const nomes = Object.keys(est);
    for (let i = 0; i < nomes.length; i++) for (let j = i + 1; j < nomes.length; j++) {
      const d = km(est[nomes[i]], est[nomes[j]]);
      if (d < 0.45) { const w = andar(d) + 2; add(nomes[i], nomes[j], w, null); add(nomes[j], nomes[i], w, null); }
    }
    const tipos = {};
    for (const l of linhas) for (const s of l.stations) { (tipos[s] = tipos[s] || { tipos: new Set(), linhas: [] }); tipos[s].tipos.add(l.tipo); tipos[s].linhas.push(l); }
    G = { est, adj, linhas, tipos };
  }
  // estação mais próxima de um tipo ("Metrô" ou "Trem")
  function maisPerto(p, tipo) {
    let best = null;
    for (const [n, c] of Object.entries(G.est)) {
      const t = G.tipos[n]; if (!t || !t.tipos.has(tipo)) continue;
      const d = km(p, c);
      if (!best || d < best.d) best = { n, d, linhas: t.linhas.filter(l => l.tipo === tipo) };
    }
    return best;
  }

  function perto(p) {
    return Object.entries(G.est).map(([n, c]) => ({ n, c, d: km(p, c) }))
      .filter(x => x.d <= RAIO).sort((a, b) => a.d - b.d).slice(0, 5);
  }

  // Dijkstra com estado (estação, linha) para cobrar a baldeação
  function planejar(A, B) {
    if (!G) return null;
    const ori = perto(A), des = perto(B);
    if (!ori.length || !des.length) return null;
    const dist = new Map(), prev = new Map(), fila = [];
    const key = (n, l) => n + "|" + (l ? l.id : "");
    for (const o of ori) {
      const k = key(o.n, null), w = andar(o.d) + ESPERA;
      dist.set(k, w); prev.set(k, { ini: o }); fila.push([w, o.n, null]);
    }
    const destinos = new Map(des.map(x => [x.n, x]));
    let melhor = null;
    while (fila.length) {
      let mi = 0;
      for (let i = 1; i < fila.length; i++) if (fila[i][0] < fila[mi][0]) mi = i;
      const [w, n, l] = fila.splice(mi, 1)[0];
      const k = key(n, l);
      if (w > dist.get(k)) continue;
      if (melhor && w > melhor.total) break;
      if (destinos.has(n) && l) {
        const tot = w + andar(destinos.get(n).d);
        if (!melhor || tot < melhor.total) melhor = { total: tot, k, fim: destinos.get(n) };
      }
      for (const e of G.adj[n] || []) {
        let c = e.w;
        if (e.linha && l && e.linha.id !== l.id) c += BALDEACAO;
        const nl = e.linha || l;
        const nk = key(e.to, e.linha ? e.linha : null);
        const nw = w + c;
        if (!dist.has(nk) || nw < dist.get(nk)) { dist.set(nk, nw); prev.set(nk, { k, n, l, e }); fila.push([nw, e.to, e.linha || null]); }
      }
    }
    if (!melhor) return null;
    // remonta o caminho
    const nos = [];
    let k = melhor.k;
    while (prev.has(k) && !prev.get(k).ini) { const p = prev.get(k); nos.unshift({ to: k.split("|")[0], from: p.n, linha: p.e.linha }); k = p.k; }
    const ini = prev.get(k).ini;
    // agrupa trechos por linha
    const trechos = [];
    for (const s of nos) {
      const last = trechos[trechos.length - 1];
      if (last && last.linha && s.linha && last.linha.id === s.linha.id) { last.ate = s.to; last.paradas++; last.coords.push(G.est[s.to]); }
      else trechos.push({ linha: s.linha, de: s.from, ate: s.to, paradas: 1, coords: [G.est[s.from], G.est[s.to]] });
    }
    const andarIni = andar(ini.d), andarFim = andar(melhor.fim.d);
    return {
      total: melhor.total, andarIni, andarFim, estIni: ini, estFim: melhor.fim, trechos,
      dist: ini.d + melhor.fim.d
    };
  }

  window.Transporte = { montar, planejar, km, andar, maisPerto };
})();
