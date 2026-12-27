// Regras da planilha, sem nada de tela. Funciona no navegador e no Node.
(function (g) {
  'use strict';
  const r2 = x => Math.round((x + (x >= 0 ? 1e-9 : -1e-9)) * 100) / 100;
  const somaMes = (ym, n) => {
    const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + n;
    return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0');
  };
  const diasNoMes = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const fatura = (s, cartao, ym) => (((s.cartoes.faturas[cartao] || {})[ym]) || {}).v || 0;
  const ehNubank = g => g.auto === 'nubank' || g.desc === 'Cartão Nubank';
  const soma = l => r2(l.reduce((a, b) => a + b, 0));

  // Calcula um mês. As ligações (sobra, resto do Nubank) vêm do mês anterior.
  function calcular(s, ym, memo) {
    memo = memo || {};
    if (memo[ym]) return memo[ym];
    const M = s.meses[ym];
    if (!M) return null;
    const ant = s.meses[somaMes(ym, -1)] ? calcular(s, somaMes(ym, -1), memo) : null;
    const prox = somaMes(ym, 1);
    const entradas = M.entradas.map(e => ({ ...e, v: e.auto === 'sobra' ? (ant ? ant.futuro : 0) : e.valor || 0 }));
    const totalEntradas = soma(entradas.map(e => e.v));
    const gastos = M.gastos.map(x => {
      let v = x.valor || 0;
      if (x.auto === 'backlog') v = ant && ant.nubank ? ant.nubank.vai : 0;
      else if (x.auto && x.auto.startsWith('cartao:')) v = fatura(s, x.auto.slice(7), prox);
      return { ...x, v };
    });
    let nubank = null;
    if (M.nubankPago != null || M.gastos.some(x => x.auto === 'nubank')) {
      const f = fatura(s, 'Nubank', prox);
      const outros = soma(gastos.filter(x => x.status !== 'Adiado' && !ehNubank(x)).map(x => x.v));
      const cabe = r2(Math.min(f, Math.max(0, totalEntradas - outros)));
      const paga = M.nubankPago != null ? M.nubankPago : cabe;
      nubank = { fatura: f, cabe, paga, vai: r2(f - paga) };
      gastos.forEach(x => { if (x.auto === 'nubank') x.v = nubank.paga; });
    }
    const por = (l, ...st) => soma(l.filter(x => st.includes(x.status)).map(x => x.v));
    const entrou = por(entradas, 'Entrada'), entra = por(entradas, 'Entrada futura');
    const pago = por(gastos, 'Pago'), pendente = por(gastos, 'Pendente', 'Agendado');
    const atual = r2(entrou - pago), futuro = r2(atual + entra - pendente);
    const n = diasNoMes(ym), dias = [];
    let saldo = 0;
    for (let d = 1; d <= n; d++) {
      const no = x => (x.dia ? Math.min(x.dia, n) : n) === d;
      const e = soma(entradas.filter(no).map(x => x.v));
      const p = soma(gastos.filter(x => no(x) && x.status !== 'Adiado').map(x => x.v));
      saldo = r2(saldo + e - p);
      dias.push({ dia: d, entra: e, sai: p, saldo });
    }
    const cats = {};
    gastos.forEach(x => {
      if (x.status === 'Adiado') return;
      const c = cats[x.cat || 'Sem categoria'] = cats[x.cat || 'Sem categoria'] || { pago: 0, previsto: 0 };
      if (x.status === 'Pago') c.pago = r2(c.pago + x.v); else c.previsto = r2(c.previsto + x.v);
    });
    return memo[ym] = { ym, entradas, gastos, entrou, entra, pago, pendente, atual, futuro, dias, cats, nubank };
  }

  // Tudo que ainda falta pagar nos cartões, a partir do mês corrente.
  function devendo(s, hoje) {
    const c = calcular(s, hoje), porCartao = {};
    s.cartoes.ordem.forEach(k => {
      let t = 0;
      for (const ym in s.cartoes.faturas[k] || {}) if (ym > hoje) t += s.cartoes.faturas[k][ym].v;
      if (c) c.gastos.forEach(x => {
        if (x.auto === 'cartao:' + k && x.status === 'Pago') t -= x.v;
        if (k === 'Nubank' && x.auto === 'nubank' && x.status === 'Pago') t -= x.v;
        if (k === 'Nubank' && x.auto === 'backlog' && x.status !== 'Pago') t += x.v;
      });
      porCartao[k] = r2(t);
    });
    return { porCartao, total: soma(Object.values(porCartao)) };
  }

  // Contas e entradas que ainda vêm, em ordem, com o dinheiro que sobra depois de cada uma.
  // No mesmo dia, entra primeiro o dinheiro e as contas menores são pagas antes dos cartões.
  function linhaDoTempo(s, hojeISO) {
    const h = hojeISO.slice(0, 7), d0 = +hojeISO.slice(8), memo = {}, ev = [], c0 = calcular(s, h, memo);
    if (!c0) return [];
    let saldo = c0.atual;
    [h, somaMes(h, 1)].forEach((ym, i) => {
      const c = calcular(s, ym, memo); if (!c) return;
      const n = diasNoMes(ym), dia = x => Math.min(x.dia || n, n);
      if (i) saldo = r2(saldo + soma(c.entradas.filter(x => x.status === 'Entrada' && !x.sobra).map(x => x.v)) - c.pago);
      c.entradas.forEach(x => { if (x.status === 'Entrada futura' && x.v && !(i && x.sobra)) ev.push({ t: 'entradas', ym, dia: i ? dia(x) : Math.max(d0, dia(x)), x, p: 0 }); });
      c.gastos.forEach(x => { if ((x.status === 'Pendente' || x.status === 'Agendado') && x.v) ev.push({ t: 'gastos', ym, dia: i ? dia(x) : Math.max(d0, dia(x)), atrasado: !i && dia(x) < d0, x, p: x.auto ? 2 : 1 }); });
    });
    ev.sort((a, b) => (a.ym < b.ym ? -1 : a.ym > b.ym ? 1 : 0) || a.dia - b.dia || a.p - b.p || a.x.v - b.x.v);
    ev.forEach(e => {
      if (e.t === 'entradas') saldo = r2(saldo + e.x.v);
      else { saldo = r2(saldo - e.x.v); e.falta = saldo < 0 ? r2(Math.min(e.x.v, -saldo)) : 0; }
      e.saldo = saldo;
    });
    return ev;
  }

  // "12,50 + 8" vira 20.5. Devolve null se não der pra entender.
  function lerValor(t) {
    t = String(t || '').replace(/R\$|\s/g, '').replace(/−/g, '-');
    if (!t || !/^[+\-]?[\d.,]+([+\-][\d.,]+)*$/.test(t)) return null;
    let tot = 0;
    for (const p of t.match(/[+\-]?[\d.,]+/g)) {
      let x = p.replace(/^[+\-]/, '');
      if (x.includes(',')) x = x.replace(/\./g, '').replace(',', '.');
      else if (/^\d{1,3}(\.\d{3})+$/.test(x)) x = x.replace(/\./g, '');
      if (!/^\d*\.?\d*$/.test(x) || !/\d/.test(x)) return null;
      tot += (p[0] === '-' ? -1 : 1) * parseFloat(x);
    }
    return r2(tot);
  }
  const api = { r2, somaMes, diasNoMes, fatura, calcular, devendo, linhaDoTempo, lerValor, soma };
  if (typeof module !== 'undefined') module.exports = api; else g.Motor = api;
})(this);
