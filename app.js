'use strict';
const $ = s => document.querySelector(s), M = Motor;
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NF = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const din = v => (v < 0 ? '−' : '') + 'R$\u00a0' + NF.format(Math.abs(v || 0));
const nu = v => (v < 0 ? '−' : '') + NF.format(Math.abs(v || 0));
const NOMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMes = ym => NOMES[+ym.slice(5) - 1];
const mesAno = ym => { const n = nomeMes(ym); return n[0].toUpperCase() + n.slice(1) + ' de ' + ym.slice(0, 4); };
const curto = ym => nomeMes(ym).slice(0, 3) + '/' + ym.slice(2, 4);
const hojeISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const hojeYM = () => hojeISO().slice(0, 7);
const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const CATS = ['Contas', 'Educação', 'Jantar/Comer fora', 'Shoppe/MeLi', 'Ônibus/Uber', 'Passeios', 'Supermercado', 'Salão de beleza', 'Casa', 'Outros'];

/* ---------- guardar no aparelho ---------- */
let bd;
const abrir = () => new Promise((ok, no) => {
  const r = indexedDB.open('financas', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(bd = r.result); r.onerror = () => no(r.error);
});
const ler = k => new Promise((ok, no) => { const r = bd.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const gravar = pares => new Promise((ok, no) => {
  const t = bd.transaction('kv', 'readwrite');
  for (const k in pares) t.objectStore('kv').put(pares[k], k);
  t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error);
});

let E = null, ARQ = [], INFO = {}, memo = {}, S = null; // S: ligação com o GitHub
const U = { aba: 'inicio', ym: hojeYM(), seg: null, busca: '', sub: null };
const calc = ym => M.calcular(E, ym, memo);
const listaMeses = () => Object.keys(E.meses).sort();
async function salvar(msg, desfaz) {
  memo = {}; INFO.mudou = true; sujar();
  desenhar();
  try { await gravar({ estado: E, info: INFO, sync: S }); if (msg) avisar(msg, desfaz); }
  catch (e) { avisar('Não deu pra salvar. Faça um backup agora e confira o espaço do celular.'); }
}
let tAviso, fDesfaz;
function avisar(t, desfaz) {
  fDesfaz = desfaz; clearTimeout(tAviso);
  $('#aviso').innerHTML = `<span>${esc(t)}</span>` + (desfaz ? '<button data-a="desfazer">Desfazer</button>' : '');
  $('#aviso').className = 'v'; tAviso = setTimeout(() => $('#aviso').className = '', 5500);
}
const foto = () => JSON.stringify(E);
const voltar = f => () => { E = JSON.parse(f); if (!E.meses[U.ym]) U.ym = listaMeses().pop() || hojeYM(); salvar('Desfeito.'); };

/* ---------- telas ---------- */
const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const SETA = ic('M9 5l7 7-7 7'), CHECK = ic('M5 12.5l4.5 4.5L19 7.5');
const ABAS = [['inicio', 'Início', 'M4 11l8-7 8 7v9h-5v-6H9v6H4z'], ['contas', 'Contas', 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01'], ['cartoes', 'Cartões', 'M3 6h18v12H3zM3 10.5h18'], ['mais', 'Mais', 'M5 12h.01M12 12h.01M19 12h.01']];
const COR = { Nubank: '#820ad1', 'Itaú': '#ec7000', 'Mercado Pago': '#00a5e5', Amazon: '#232f3e', BB: '#e8c400' };
const ponto = k => `<i class="ponto" style="background:${COR[k] || '#8a8f9c'}"></i>`;
const maiusc = t => t[0].toUpperCase() + t.slice(1);
const limpa = t => String(t || '').replace(/^[^\p{L}\p{N}]+/u, '') || t;
const nomeVis = (x, ym) => x.auto === 'backlog' ? 'Nubank que ficou de ' + (ym ? nomeMes(M.somaMes(ym, -1)) : 'antes') : limpa(x.desc);
const cartaoDe = x => x.auto === 'nubank' || x.auto === 'backlog' || /nubank/i.test(x.desc) && /cart|backlog/i.test(x.desc) ? 'Nubank' : x.auto && x.auto.startsWith('cartao:') ? x.auto.slice(7) : /^cartão/i.test(x.desc) ? (/ita/i.test(x.desc) ? 'Itaú' : /mercado/i.test(x.desc) ? 'Mercado Pago' : /amazon/i.test(x.desc) ? 'Amazon' : /bb/i.test(x.desc) ? 'BB' : null) : null;
const aberto = x => x.status === 'Pendente' || x.status === 'Agendado';
function quando(ym, dia) {
  const h = hojeISO(), d = new Date(+ym.slice(0, 4), +ym.slice(5) - 1, dia, 12), dif = Math.round((d - new Date(+h.slice(0, 4), +h.slice(5, 7) - 1, +h.slice(8), 12)) / 864e5);
  const data = `${dia} de ${nomeMes(ym)}`;
  return dif === 0 ? 'Hoje' : dif === 1 ? 'Amanhã' : dif < 7 && dif > 0 ? maiusc(d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')) + `, ${data}` : data;
}

function desenhar(topo) {
  const y = scrollY, tem = !!E;
  $('#abas').hidden = !tem;
  const bt = ([k, n, d]) => `<button data-a="aba" data-v="${k}" ${U.aba === k ? 'aria-current="page"' : ''}>${ic(d)}<span>${n}</span></button>`;
  $('#abas').innerHTML = ABAS.slice(0, 2).map(bt).join('') + `<button class="novo" data-a="novo" aria-label="Novo lançamento"><i>${ic('M12 5v14M5 12h14')}</i></button>` + ABAS.slice(2).map(bt).join('');
  $('#tela').innerHTML = !tem ? tVazio() : U.sub ? SUB[U.sub]() : { inicio: tInicio, contas: tContas, cartoes: tCartoes, mais: tMais }[U.aba]();
  scrollTo(0, topo ? 0 : y);
}
const tVazio = () => `<div class="vazio"><h1>Suas finanças, só suas</h1><p>Escolha um arquivo de dados ou traga a cópia que você já salva no GitHub.</p><button class="bt" data-a="importar">Escolher arquivo de dados</button><button class="bt leve" data-a="conectar">Trazer do GitHub</button><button class="bt leve" data-a="zero">Começar do zero</button></div>`;
const cab = (t, dir = '') => `<header class="topo"><h1>${esc(t)}</h1>${dir}</header>`;
const volta = t => `<header class="topo volta"><button data-a="volta" aria-label="Voltar">${ic('M15 5l-7 7 7 7')}</button><h1>${esc(t)}</h1></header>`;
const avisoSync = () => S && S.erro && S.erro !== 'rede' ? `<button class="alerta" data-a="subSync"><span>${ERROS[S.erro]}</span>${SETA}</button>` : !S && INFO.mudou && (!INFO.backup || Date.now() - INFO.backup > 7 * 864e5) ? `<button class="alerta neutro" data-a="subSync"><span>Tem mudança sem cópia. Ligue o salvamento no GitHub.</span>${SETA}</button>` : '';

/* Uma conta. Tocar no círculo paga, tocar no resto edita. */
function linha(x, tipo, ym, op = {}) {
  const ok = x.status === 'Pago' || x.status === 'Entrada', k = tipo === 'gastos' ? cartaoDe(x) : null, nome = nomeVis(x, ym === 'modelo' ? null : ym);
  const valor = x.obs && x.valor == null && !x.auto ? `<b class="fraco">${esc(x.obs)}</b>` : `<b class="${tipo === 'entradas' ? 'bom' : ''}">${op.sinal ? '+' : ''}${din(x.v)}</b>`;
  return `<li>${ym === 'modelo' || op.semMarca ? '' : `<button class="marca" data-a="marca" data-m="${ym}" data-t="${tipo}" data-v="${esc(x.id)}" aria-pressed="${ok}" aria-label="${esc(nome)}: ${ok ? 'feito' : 'pendente'}"><i>${CHECK}</i></button>`}
  <button class="item" data-a="editar" data-m="${ym}" data-t="${tipo}" data-v="${esc(x.id)}"><span class="nome">${k ? ponto(k) : ''}${esc(nome)}</span>${valor}${op.sub ? `<small>${op.sub}</small>` : ''}</button></li>`;
}
/* O que vem pela frente, com o dinheiro que vai ter em cada dia. */
function blocosDias(ev) {
  const dias = []; ev.forEach(e => { const k = e.ym + e.dia, u = dias[dias.length - 1]; if (u && u.k === k) u.l.push(e); else dias.push({ k, l: [e] }); });
  return dias.map(({ l }) => {
    const e0 = l[0], fim = l[l.length - 1].saldo;
    return `<div class="dia"><h3>${quando(e0.ym, e0.dia)}</h3><span class="${fim < 0 ? 'ruim' : ''}">${fim < 0 ? 'faltam ' : 'fica com '}${din(Math.abs(fim))}</span></div><ul class="g lista">${l.map(e => linha(e.x, e.t, e.ym, e.t === 'entradas' ? { sinal: true, sub: 'Vai entrar' } : { sub: (e.atrasado ? '<span class="ruim">Atrasada. </span>' : '') + (e.falta ? `<span class="ruim">Vai faltar ${din(e.falta)}</span>` : '<span class="bom">Vai ter dinheiro</span>') })).join('')}</ul>`;
  }).join('');
}
function cartoesDoMes(ym) {
  const c = calc(ym); if (!c) return null;
  const l = c.gastos.filter(x => cartaoDe(x) && x.status !== 'Adiado');
  return { l, falta: M.soma(l.filter(aberto).map(x => x.v)), pago: M.soma(l.filter(x => x.status === 'Pago').map(x => x.v)) };
}
function tInicio() {
  const h = hojeYM(), c = calc(h);
  if (!c) return cab('Início') + `<div class="g pad"><p>${mesAno(h)} ainda não foi criado.</p><button class="bt" data-a="criarHoje">Criar ${nomeMes(h)}</button></div>`;
  const ev = M.linhaDoTempo(E, hojeISO()), ct = cartoesDoMes(h), nb = c.nubank, px = M.somaMes(h, 1);
  const f = ev.find(e => e.falta), pc = ev.slice(0, 7).pop(), N = U.tudo || !pc ? ev.length : ev.filter(e => e.ym < pc.ym || e.ym === pc.ym && e.dia <= pc.dia).length, pagouNu = c.gastos.some(x => x.auto === 'nubank' && x.status === 'Pago');
  return `<header class="saldo"><p>Você tem agora</p><strong class="${c.atual < 0 ? 'ruim' : ''}">${din(c.atual)}</strong>
  <dl><div><dt>Falta pagar em ${nomeMes(h)}</dt><dd>${din(c.pendente)}</dd></div>${c.entra ? `<div><dt>Ainda entra</dt><dd>${din(c.entra)}</dd></div>` : ''}<div><dt>Sobra no fim do mês</dt><dd class="${c.futuro < 0 ? 'ruim' : ''}">${din(c.futuro)}</dd></div></dl></header>
  ${avisoSync()}
  <div class="par"><button class="g quadro" data-a="aba" data-v="cartoes"><span>Cartões em ${nomeMes(h)}</span><b>${din(ct.falta)}</b><small>${ct.falta ? 'falta pagar' : 'tudo pago'}</small></button>
  ${nb ? `<button class="g quadro nu" data-a="nubank" data-m="${h}"><span>${pagouNu ? 'Você adiantou' : 'Dá pra adiantar'}</span><b>${din(pagouNu ? nb.paga : nb.cabe)}</b><small>da fatura Nubank</small></button>` : `<button class="g quadro" data-a="aba" data-v="contas"><span>Já paguei</span><b>${din(c.pago)}</b><small>em ${nomeMes(h)}</small></button>`}</div>
  <h2>O que vem por aí</h2>
  ${f ? `<p class="recado ruim">No dia ${f.dia} de ${nomeMes(f.ym)} vai faltar ${din(f.falta)} para ${esc(nomeVis(f.x, f.ym))}.</p>` : ev.some(e => e.t === 'gastos') ? '<p class="recado bom">Pelo previsto, vai ter dinheiro para tudo.</p>' : ''}
  ${ev.length ? blocosDias(ev.slice(0, N)) : '<div class="g pad"><p class="fraco">Nada pendente. Toque no + para lançar.</p></div>'}
  ${ev.length > N ? `<button class="bt leve fora" data-a="verTudo">Ver mais ${ev.length - N}</button>` : !E.meses[px] ? `<button class="bt leve fora" data-a="criar">Criar ${nomeMes(px)} para ver mais longe</button>` : ''}`;
}

function navMes() {
  const l = listaMeses(), ant = [...l].reverse().find(x => x < U.ym), px = l.find(x => x > U.ym), ult = l[l.length - 1];
  return `<header class="meses">${ant ? `<button data-a="mes" data-v="${ant}" aria-label="Mês anterior">${ic('M15 5l-7 7 7 7')}</button>` : '<span></span>'}
  <label>${mesAno(U.ym)}<select data-c="mes" aria-label="Escolher mês">${[...l].reverse().map(x => `<option value="${x}" ${x === U.ym ? 'selected' : ''}>${mesAno(x)}</option>`).join('')}</select></label>
  ${px ? `<button data-a="mes" data-v="${px}" aria-label="Próximo mês">${SETA}</button>` : `<button class="criar" data-a="criar">Criar ${nomeMes(M.somaMes(ult, 1)).slice(0, 3)}</button>`}</header>`;
}
const seg = (at, l) => `<div class="seg">${l.map(([v, t]) => `<button data-a="seg" data-v="${v}" aria-pressed="${at === v}">${t}</button>`).join('')}</div>`;
const porDia = (a, b) => (a.dia || 99) - (b.dia || 99) || b.v - a.v;
function tContas() {
  if (!E.meses[U.ym]) U.ym = listaMeses().pop();
  if (!U.ym) return cab('Contas') + `<div class="g pad"><button class="bt" data-a="criarHoje">Criar ${nomeMes(hojeYM())}</button></div>`;
  const ym = U.ym, c = calc(ym), falta = c.gastos.filter(x => x.status !== 'Pago' && !(x.obs && x.valor == null) && (x.v || !x.auto)), pagos = c.gastos.filter(x => x.status === 'Pago' || x.obs && x.valor == null);
  const s = U.seg || (falta.length ? 'falta' : 'pagos'), l = { falta, pagos, entradas: c.entradas }[s];
  const cats = Object.entries(c.cats).map(([k, v]) => [k, v.pago + v.previsto]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), mx = cats.length ? cats[0][1] : 1;
  const sub = x => [x.dia ? 'Dia ' + x.dia : '', x.cat && x.cat !== x.desc && x.cat !== 'Sem categoria' && !cartaoDe(x) ? esc(x.cat) : '', x.status === 'Adiado' || x.status === 'Agendado' ? x.status : ''].filter(Boolean).join(', ');
  return navMes() + `<dl class="g tres"><div><dt>Entradas</dt><dd>${din(M.r2(c.entrou + c.entra))}</dd></div><div><dt>Saídas</dt><dd>${din(M.r2(c.pago + c.pendente))}</dd></div><div><dt>Fica</dt><dd class="${c.futuro < 0 ? 'ruim' : ''}">${din(c.futuro)}</dd></div></dl>
  ${seg(s, [['falta', 'A pagar'], ['pagos', 'Pagas'], ['entradas', 'Entradas']])}
  ${l.length ? `<div class="dia"><h3>${l.length} ${l.length === 1 ? 'item' : 'itens'}</h3><span>${din(M.soma(l.map(x => x.v)))}</span></div><ul class="g lista">${[...l].sort(porDia).map(x => linha(x, s === 'entradas' ? 'entradas' : 'gastos', ym, { sub: sub(x) })).join('')}</ul>` : `<div class="g pad"><p class="fraco">${s === 'falta' ? 'Tudo pago neste mês.' : 'Nada por aqui ainda.'}</p></div>`}
  ${cats.length ? `<h2>Pra onde vai</h2><div class="g pad cats">${cats.map(([k, v]) => `<div><p><span>${esc(k)}</span><b>${din(v)}</b></p><i style="width:${Math.max(1, v / mx * 100)}%"></i></div>`).join('')}</div>` : ''}`;
}

function blocoNubank(ym) {
  const c = calc(ym), n = c && c.nubank; if (!n) return '';
  const pg = c.gastos.some(x => x.auto === 'nubank' && x.status === 'Pago');
  return `<div class="g pad nu"><p>${pg ? 'Você adiantou' : 'Dá pra adiantar'} em ${nomeMes(ym)}</p><strong>${din(pg ? n.paga : n.cabe)}</strong><div class="trilho"><i style="width:${n.fatura ? Math.min(100, n.paga / n.fatura * 100) : 0}%"></i></div>
  <dl><div><dt>Fatura de ${nomeMes(M.somaMes(ym, 1))}</dt><dd>${din(n.fatura)}</dd></div>${!pg && n.paga !== n.cabe ? `<div><dt>Você planejou pagar</dt><dd>${din(n.paga)}</dd></div>` : ''}<div><dt>Fica pra ${nomeMes(M.somaMes(ym, 1))}</dt><dd>${din(n.vai)}</dd></div></dl><button class="bt" data-a="nubank" data-m="${ym}">Simular quanto pagar</button></div>`;
}
function tCartoes() {
  const h = hojeYM(), px = M.somaMes(h, 1), C = E.cartoes, dv = M.devendo(E, h), todos = new Set();
  C.ordem.forEach(k => Object.keys(C.faturas[k]).forEach(y => todos.add(y)));
  const tot = y => M.soma(C.ordem.map(k => M.fatura(E, k, y))), ord = [...todos].filter(tot).sort(), fut = ord.filter(y => y > h), pas = ord.filter(y => y <= h).reverse();
  const vis = U.fat === 'pas' ? pas : U.fat === 'todas' ? fut : fut.slice(0, 6), mx = Math.max(1, ...ord.map(tot));
  const mes = ym => { const r = cartoesDoMes(ym); if (!r) return ''; const l = r.l.filter(x => x.v); if (!l.length) return ''; return `<h2>Pagar em ${nomeMes(ym)}</h2><div class="dia"><h3>${r.falta ? 'Falta ' + din(r.falta) : 'Tudo pago'}</h3>${r.pago ? `<span>já pagou ${din(r.pago)}</span>` : ''}</div><ul class="g lista">${l.sort((a, b) => aberto(b) - aberto(a) || porDia(a, b)).map(x => linha(x, 'gastos', ym, { sub: x.dia ? 'Dia ' + x.dia : '' })).join('')}</ul>`; };
  return cab('Cartões') + blocoNubank(h) + mes(h) + mes(px) +
  `<h2>Faturas por mês</h2>${pas.length ? `<div class="seg"><button data-a="fat" data-v="" aria-pressed="${U.fat !== 'pas'}">Próximas</button><button data-a="fat" data-v="pas" aria-pressed="${U.fat === 'pas'}">Passadas</button></div>` : ''}
  <div class="g barras">${vis.map(y => `<button data-a="verFat" data-v="${y}"><span>${maiusc(nomeMes(y).slice(0, 3))}${y.slice(0, 4) !== h.slice(0, 4) ? ' ' + y.slice(2, 4) : ''}</span><i>${C.ordem.map(k => { const v = M.fatura(E, k, y); return v ? `<u style="width:${v / mx * 100}%;background:${COR[k] || '#8a8f9c'}"></u>` : ''; }).join('')}</i><b>${nu(tot(y))}</b></button>`).join('') || '<p class="pad fraco">Nenhuma fatura lançada.</p>'}</div>
  <p class="chaves">${C.ordem.filter(k => vis.some(y => M.fatura(E, k, y))).map(k => `<span>${ponto(k)}${esc(k)}</span>`).join('')}</p>
  ${U.fat !== 'pas' && fut.length > 6 && U.fat !== 'todas' ? `<button class="bt leve fora" data-a="fat" data-v="todas">Ver até ${mesAno(fut[fut.length - 1]).toLowerCase()}</button>` : ''}
  <h2>Compras parceladas</h2><ul class="g lista">${C.compras.map(p => { const falta = p.n - Math.max(0, Math.min(p.n, difMes(p.inicio, px))); return `<li><button class="item" data-a="compra" data-v="${esc(p.id)}"><span class="nome">${ponto(p.cartao)}${esc(p.desc)}</span><b>${falta ? din(p.valor) : 'Quitado'}</b><small>${falta ? `Faltam ${falta} de ${p.n}, até ${curto(M.somaMes(p.inicio, p.n - 1))}` : `${p.n} parcelas`}</small></button></li>`; }).join('')}<li><button class="item acao" data-a="compra"><span class="nome">Lançar compra parcelada</span></button></li></ul>
  <p class="recado fraco">Somando tudo que ainda vai vencer, você deve ${din(dv.total)} nos cartões.</p>`;
}
const difMes = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5) - +a.slice(5));
const semAcento = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function resultado() {
  const q = semAcento(U.busca.trim()), r = [];
  if (!q) return null;
  listaMeses().reverse().forEach(ym => { const c = calc(ym); [['gastos', c.gastos], ['entradas', c.entradas]].forEach(([t, l]) => l.forEach(x => { if (semAcento(x.desc + ' ' + (x.cat || '')).includes(q)) r.push([ym, t, x]); })); });
  return r;
}
function blocoHist() {
  const r = resultado();
  if (r) {
    const s = M.soma(r.filter(x => x[1] === 'gastos' && x[2].status !== 'Adiado').map(x => x[2].v));
    return `<div class="dia"><h3>${r.length} ${r.length === 1 ? 'resultado' : 'resultados'}</h3><span>${din(s)} em gastos</span></div>${r.length ? `<ul class="g lista">${r.slice(0, 120).map(([ym, t, x]) => linha(x, t, ym, { semMarca: true, sub: (x.dia ? x.dia + ' de ' : '') + nomeMes(ym) + ' de ' + ym.slice(0, 4) })).join('')}</ul>` : ''}${r.length > 120 ? '<p class="recado fraco">Mostrando os 120 mais recentes.</p>' : ''}`;
  }
  const anos = {}; listaMeses().forEach(y => (anos[y.slice(0, 4)] = anos[y.slice(0, 4)] || []).push(y));
  return Object.keys(anos).sort().reverse().map(a => `<h2>${a}</h2><ul class="g lista">${anos[a].reverse().map(ym => { const c = calc(ym); return `<li><button class="item" data-a="verMes" data-v="${ym}"><span class="nome">${maiusc(nomeMes(ym))}</span><b class="${c.futuro < 0 ? 'ruim' : ''}">${din(c.futuro)}</b><small>Entrou ${nu(M.r2(c.entrou + c.entra))}, saiu ${nu(M.r2(c.pago + c.pendente))}</small></button></li>`; }).join('')}</ul>`).join('');
}
function tMais() {
  const it = (a, t, s) => `<li><button class="item vai" data-a="${a}"><span class="nome">${t}</span>${SETA}${s ? `<small>${s}</small>` : ''}</button></li>`;
  const cg = E.caixinha.length ? E.caixinha[E.caixinha.length - 1] : null;
  return cab('Mais') + `<ul class="g lista">${it('subHist', 'Histórico', 'Todos os meses e busca')}${it('subCaixinha', 'Caixinha', cg ? din(cg.valor) + ' guardados' : 'Registre quanto tem guardado')}${it('modelo', 'Modelo do mês', 'O que entra sozinho em cada mês novo')}</ul>
  <h2>Seus dados</h2><ul class="g lista">${it('subSync', 'Salvar no GitHub', S ? estadoSync() : 'Cópia automática e criptografada')}${it('backup', 'Fazer backup', INFO.backup ? 'Último em ' + new Date(INFO.backup).toLocaleDateString('pt-BR') : 'Gera um arquivo com tudo')}${it('importar', 'Importar arquivo', 'Troca os dados do app')}${ARQ.length ? it('subPlanilha', 'Planilha original', `As ${ARQ.length} abas do Excel`) : ''}</ul>
  <button class="bt perigo fora" data-a="apagar">Apagar tudo deste celular</button>`;
}
const SUB = {
  hist: () => volta('Histórico') + `<div class="fora"><input class="busca" type="search" data-i="busca" placeholder="Buscar em todos os meses" aria-label="Buscar em todos os meses" value="${esc(U.busca)}"></div><div id="hist">${blocoHist()}</div>`,
  modelo() {
    const s = U.segM || 'gastos', l = E.modelo[s].map(x => ({ ...x, v: x.valor || 0 }));
    return volta('Modelo do mês') + `<p class="recado fraco">Isto entra sozinho em cada mês que você criar.</p><div class="seg"><button data-a="segM" data-v="gastos" aria-pressed="${s === 'gastos'}">Contas</button><button data-a="segM" data-v="entradas" aria-pressed="${s === 'entradas'}">Entradas</button></div><ul class="g lista">${l.sort(porDia).map(x => x.auto ? linha({ ...x, obs: 'Automático', valor: null, auto: undefined, desc: nomeVis(x) }, s, 'modelo', { sub: x.dia ? 'Dia ' + x.dia : '' }) : linha(x, s, 'modelo', { sub: x.dia ? 'Dia ' + x.dia : '' })).join('')}</ul>`;
  },
  sync() {
    if (!S) return volta('Salvar no GitHub') + `<div class="g pad"><p>A cada lançamento, o app envia uma cópia para o seu repositório. Ela vai criptografada, porque o repositório é público.</p>
    <ol class="passos"><li>Abra a <a href="${LINK_TOKEN}" target="_blank" rel="noopener">criação de token do GitHub</a>.</li><li>Em <b>Repository access</b>, escolha <b>Only select repositories</b> e marque só o <b>finan-as</b>.</li><li>Em <b>Permissions</b>, deixe <b>Contents</b> como <b>Read and write</b>.</li><li>Gere o token, copie e cole aqui.</li></ol><button class="bt" data-a="conectar">Colar o token</button></div>`;
    return volta('Salvar no GitHub') + `<div class="g pad"><dl class="conta"><div><dt>Situação</dt><dd class="${S.erro ? 'ruim' : 'bom'}">${S.erro ? 'Não salvou' : S.sujo ? 'Enviando' : 'Tudo salvo'}</dd></div><div><dt>Última cópia</dt><dd>${S.quando ? quandoTxt(S.quando) : 'Nenhuma'}</dd></div></dl>${S.erro ? `<p class="ruim" style="padding-top:10px">${ERROS[S.erro]}</p>` : ''}
    <button class="bt" data-a="sincAgora">Salvar agora</button><button class="bt leve" data-a="conectar">Trocar o token</button></div>
    <h2>Sua chave</h2><div class="g pad"><p class="fraco">Só ela abre a cópia do GitHub. Guarde no app Senhas: sem ela, não dá para recuperar os dados em outro aparelho.</p><button class="bt leve" data-a="copiarChave">Copiar chave</button></div>
    <button class="bt perigo fora" data-a="desligar">Parar de salvar no GitHub</button>`;
  },
  caixinha() {
    const l = E.caixinha, v = l.length ? l[l.length - 1].valor : 0, d = M.devendo(E, hojeYM()).total;
    return volta('Caixinha') + `<div class="g pad"><dl class="conta"><div><dt>Guardado</dt><dd class="bom">${din(v)}</dd></div><div><dt>Falta pagar nos cartões</dt><dd>${din(d)}</dd></div><div><dt>Falta juntar pra quitar</dt><dd>${din(Math.max(0, M.r2(d - v)))}</dd></div></dl><button class="bt" data-a="guardar">Registrar saldo</button></div>${l.length ? `<h2>Registros</h2><ul class="g lista">${l.map(x => `<li><button class="item" data-a="guardar" data-v="${esc(x.id)}"><span class="nome">${esc(x.data.split('-').reverse().join('/'))}</span><b>${din(x.valor)}</b></button></li>`).reverse().join('')}</ul>` : ''}`;
  },
  planilha: () => volta('Planilha original') + `<p class="recado fraco">Cópia só para consulta. O que você muda no app não aparece aqui.</p><ul class="g lista">${ARQ.map((a, i) => `<li><button class="item vai" data-a="verAba" data-v="${i}"><span class="nome">${esc(a.nome)}</span>${SETA}</button></li>`).join('')}</ul>`,
  aba() { const a = ARQ[U.arq]; return volta(a.nome) + `<div class="crua"><table>${a.linhas.map(l => `<tr>${l.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>${(a.notas || []).map(n => `<p class="recado fraco">${esc(n.c)}: ${esc(n.t)}</p>`).join('')}`; }
};

/* ---------- formulários ---------- */
const folha = $('#folha');
let aoSalvar;
function mostra(html, curta) {
  folha.innerHTML = html; folha.className = curta ? 'curta' : '';
  if (!folha.open) { folha.showModal(); document.body.classList.add('preso'); } folha.scrollTop = 0; folha.focus();
}
function abre(titulo, corpo, ok, extra = '', botao = 'Salvar', curta) {
  aoSalvar = ok;
  mostra(`<form novalidate><div class="cab"><button type="button" data-a="fecha">${botao === 'Fechar' || curta ? '' : 'Cancelar'}</button><h2>${esc(titulo)}</h2><button type="submit">${curta ? '' : botao}</button></div><p class="erro" role="alert"></p>${corpo}${curta ? `<button class="bt" type="submit">${botao}</button><button class="bt leve" type="button" data-a="fecha">Cancelar</button>` : ''}${extra}</form>`, curta);
}
const campo = (r, h, c = '') => `<label class="campo ${c}">${r}${h}</label>`;
const inp = (n, v = '', a = '') => `<input name="${n}" value="${esc(v)}" autocomplete="off" ${a}>`;
const sel = (n, l, v) => `<select name="${n}">${l.map(o => { const [k, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
const cValor = (x, r = 'Valor') => `<div class="vmais">${campo(r, inp('valor', x, 'inputmode="decimal" placeholder="0,00"'), 'valor')}<button type="button" data-a="somar" aria-label="Somar outro valor">+</button></div>`;
const paraCampo = x => x == null ? '' : NF.format(x).replace(/\./g, '');
const erro = t => { folha.querySelector('.erro').textContent = t; return false; };
const pegaValor = (d, vazio) => { if (!d.valor.trim() && vazio) return { v: null }; const v = M.lerValor(d.valor); return v == null ? (erro('Escreva o valor assim: 12,50 ou 12,50+8.'), null) : { v, det: /\d\s*[+\-]/.test(d.valor) ? d.valor.trim().replace(/\s*([+\-])\s*/g, ' $1 ') : undefined }; };
const alvo = ym => ym === 'modelo' ? E.modelo : E.meses[ym];

let formYM;
function formLanc(tipo, id, ym = formYM) {
  formYM = ym;
  const L = alvo(ym)[tipo], x = id ? L.find(y => y.id === id) : null, gas = tipo === 'gastos';
  const c = x && ym !== 'modelo' ? calc(ym)[tipo].find(y => y.id === id) : null;
  const vis = x ? (x.auto ? (c ? c.v : null) : x.valor) : null;
  const dia = x ? x.dia || '' : ym === hojeYM() ? +hojeISO().slice(8) : '';
  const cats = [...new Set([...CATS, ...L.map(g => g.cat).filter(Boolean)])];
  const expl = { sobra: 'Vem do que sobrou no mês anterior.', backlog: 'Vem do que ficou do Nubank no mês anterior.', nubank: 'É o que cabe no mês, até o total da fatura.' }[x && x.auto] || (x && x.auto ? 'Vem da fatura na aba Cartões.' : '');
  abre(x ? (gas ? 'Editar gasto' : 'Editar entrada') : (gas ? 'Novo gasto' : 'Nova entrada'),
    `${x ? '' : `<div class="seg"><button type="button" data-a="fTipo" data-v="gastos" aria-pressed="${gas}">Gasto</button><button type="button" data-a="fTipo" data-v="entradas" aria-pressed="${!gas}">Entrada</button></div>`}
    ${cValor(x && x.detalhe && !x.auto ? x.detalhe : paraCampo(vis))}${expl ? `<p class="dica" style="padding-top:8px">${expl} Se mudar, passa a valer o que você escrever.</p>` : ''}${x && x.obs ? `<p class="dica" style="padding-top:8px">${esc(x.obs)}: não soma no mês, já está na fatura.</p>` : ''}
    ${campo('Descrição', inp('desc', x ? x.desc : '', 'enterkeyhint="done"'))}
    <div class="lado">${campo('Dia', inp('dia', dia, 'inputmode="numeric" maxlength="2"'))}${campo('Situação', sel('status', gas ? ['Pago', 'Pendente', 'Agendado', 'Adiado'] : [['Entrada', 'Já entrou'], ['Entrada futura', 'Vai entrar']], x ? x.status : ym === 'modelo' ? (gas ? 'Pendente' : 'Entrada futura') : gas ? 'Pago' : 'Entrada'))}</div>
    ${gas ? campo('Categoria', sel('cat', cats, x ? x.cat : 'Outros')) + campo('Estava planejado?', sel('plano', [['Planejado', 'Sim'], ['Não planejado', 'Não'], ['', 'Não informado']], x ? x.plano || '' : ym === 'modelo' ? 'Planejado' : 'Não planejado')) : ''}`,
    d => {
      const pv = pegaValor(d, x && (x.auto || x.valor == null)); if (!pv) return false;
      const desc = d.desc.trim() || (gas ? d.cat : 'Entrada'); let dd = null;
      if (d.dia.trim()) { dd = +d.dia; if (!Number.isInteger(dd) || dd < 1 || dd > (ym === 'modelo' ? 31 : M.diasNoMes(ym))) return erro('Esse dia não existe no mês.'); }
      const f = foto(), o = x || { id: uid() };
      if (x && x.auto) { if (pv.v != null && pv.v !== vis) { if (x.auto === 'nubank') alvo(ym).nubankPago = pv.v; else { delete o.auto; o.valor = pv.v; } } }
      else { o.valor = pv.v; if (pv.det) o.detalhe = pv.det; else delete o.detalhe; if (pv.v != null) delete o.obs; }
      const st = o.status; Object.assign(o, { desc, dia: dd, status: d.status }); if (gas) { o.cat = d.cat; o.plano = d.plano || null; }
      if (x && x.auto === 'nubank' && st !== d.status) fixaNubank(ym, o);
      if (!x) L.push(o);
      salvar(x ? 'Alterado.' : 'Lançado.', voltar(f));
    }, x ? `<button type="button" class="bt perigo" data-a="excluir" data-t="${tipo}" data-v="${id}" data-m="${ym}">Excluir</button>` : '');
}
// Ao marcar o Nubank como pago, o valor para de mudar junto com o mês.
function fixaNubank(ym, x) {
  const m = E.meses[ym]; if (!m) return;
  if (x.status === 'Pago') { if (m.nubankPago == null) { memo = {}; x.status = 'Pendente'; m.nubankPago = calc(ym).nubank.paga; x.status = 'Pago'; m.nubankAuto = true; } }
  else if (m.nubankAuto) { delete m.nubankPago; delete m.nubankAuto; }
}
function criarMes(ym) {
  const f = foto(), cp = l => l.map(x => ({ ...x, id: uid() }));
  E.meses[ym] = { entradas: cp(E.modelo.entradas), gastos: cp(E.modelo.gastos) };
  const n = M.diasNoMes(ym); [...E.meses[ym].entradas, ...E.meses[ym].gastos].forEach(x => { if (x.dia > n) x.dia = n; });
  U.ym = ym; U.aba = 'contas'; U.sub = null; U.seg = null; salvar(`${mesAno(ym)} criado a partir do modelo.`, voltar(f)); scrollTo(0, 0);
}
function formFatura(k, ym) {
  const f = E.cartoes.faturas[k][ym];
  abre(`${k}, ${curto(ym)}`, cValor(f ? f.detalhe || paraCampo(f.v) : ''), d => {
    const p = pegaValor(d, true); if (!p) return false; const ft = foto();
    if (!p.v) delete E.cartoes.faturas[k][ym]; else E.cartoes.faturas[k][ym] = p.det ? { v: p.v, detalhe: p.det } : { v: p.v };
    salvar('Fatura alterada.', voltar(ft));
  });
}
function mexeParcelas(p, sinal) {
  for (let i = 0; i < p.n; i++) { const ym = M.somaMes(p.inicio, i), F = E.cartoes.faturas[p.cartao], v = M.r2(((F[ym] || {}).v || 0) + sinal * p.valor); if (v > 0) F[ym] = { v }; else delete F[ym]; }
}
function formCompra(id) {
  const x = id && E.cartoes.compras.find(p => p.id === id);
  if (x) {
    abre(x.desc, `<p>${esc(x.cartao)}, ${x.n}x de ${din(x.valor)}.</p><p class="dica" style="padding-top:8px">De ${mesAno(x.inicio)} a ${mesAno(M.somaMes(x.inicio, x.n - 1))}, total de ${din(x.n * x.valor)}. ${x.somada ? 'Excluir também tira as parcelas das faturas.' : 'As faturas da planilha já incluem essa compra. Excluir tira só daqui.'}</p>`, () => { }, `<button type="button" class="bt perigo" data-a="excluirCompra" data-v="${id}">Excluir compra</button>`, 'Fechar');
    return;
  }
  const ops = Array.from({ length: 14 }, (_, i) => { const y = M.somaMes(hojeYM(), i); return [y, mesAno(y)]; });
  abre('Compra parcelada', campo('O que você comprou', inp('desc')) + cValor('', 'Valor de cada parcela') + `<div class="lado">${campo('Parcelas', inp('n', '', 'inputmode="numeric"'))}${campo('Cartão', sel('cartao', E.cartoes.ordem, 'Nubank'))}</div>` + campo('Primeira fatura', sel('inicio', ops, M.somaMes(hojeYM(), 1))) + '<p class="dica" style="padding-top:10px">As parcelas são somadas nas faturas desses meses.</p>', d => {
    if (!d.desc.trim()) return erro('Escreva o que você comprou.');
    const p = pegaValor(d); if (!p) return false; const n = +d.n; if (!Number.isInteger(n) || n < 1 || n > 60) return erro('As parcelas vão de 1 a 60.');
    const f = foto(), o = { id: uid(), cartao: d.cartao, desc: d.desc.trim(), valor: p.v, n, inicio: d.inicio, somada: true };
    E.cartoes.compras.push(o); mexeParcelas(o, 1); salvar('Compra lançada nas faturas.', voltar(f));
  });
}
const confirma = (t, txt, botao, f) => abre(t, `<p>${txt}</p>`, f, '', botao, true);

/* ---------- cópia no GitHub ---------- */
const LINK_TOKEN = 'https://github.com/settings/personal-access-tokens/new?name=App%20Financas&description=Salvar%20os%20dados%20criptografados%20do%20app&expires_in=365&contents=write';
const ERROS = {
  rede: 'Sem internet. O app envia sozinho quando ela voltar.', token: 'O token venceu ou foi cancelado. Crie outro e cole no app.',
  permissao: 'O token não pode gravar no finan-as. Confira se Contents está como Read and write.', limite: 'O GitHub pediu para esperar. O app tenta de novo mais tarde.',
  github: 'O GitHub não respondeu direito. O app tenta de novo mais tarde.', chave: 'A chave não abre a cópia que está no GitHub. Confira se copiou a chave inteira.'
};
const quandoTxt = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const estadoSync = () => S.erro ? ERROS[S.erro] : S.sujo ? 'Enviando a última mudança' : S.quando ? 'Salvo em ' + quandoTxt(S.quando) : 'Conectado';
let rev = 0, tSync, rodando = null, perguntando = false;
function sujar() { rev++; if (S) { S.sujo = true; clearTimeout(tSync); tSync = setTimeout(sincronizar, 2500); } }
const pintaSync = () => { if (E && !folha.open && (U.aba === 'mais' || U.aba === 'inicio')) desenhar(); };
function sincronizar() { return rodando || (rodando = passo(0).finally(() => { rodando = null; })); }
async function passo(vez) {
  if (!S || perguntando) return;
  clearTimeout(tSync); const cfg = S, antes = S.erro + '|' + S.sujo + '|' + S.quando;
  try {
    const r = await Nuvem.buscar(cfg.token);
    if (S !== cfg) return;
    // n só cresce. Se vier um número antigo, é resposta atrasada do GitHub.
    const nova = r && r.sha !== S.sha && r.n > S.n;
    if (nova) {
      const d = await Nuvem.abrir(r.pacote, S.chave);
      if (!valido(d)) throw Object.assign(new Error(), { tipo: 'github' });
      if (S !== cfg) return;
      if (E && S.sujo) return perguntar(r, d);
      if (folha.open) { tSync = setTimeout(sincronizar, 4000); return; }
      await receber(r, d);
    } else if (S.sujo && E) await mandar(r ? (r.n >= S.n ? r.sha : S.sha) : undefined, Math.max(S.n, r ? r.n : 0) + 1);
    else S.erro = null;
  } catch (e) {
    if (S !== cfg) return;
    if (e.tipo === 'mudou' && vez < 2) return passo(vez + 1);
    S.erro = ERROS[e.tipo] ? e.tipo : 'github';
  }
  if (S !== cfg) return;
  await gravar({ sync: S }); if (antes !== S.erro + '|' + S.sujo + '|' + S.quando) pintaSync();
}
async function mandar(sha, n) {
  const r0 = rev, cfg = S, txt = await Nuvem.fechar({ app: 'financas', v: 1, exportado: hojeISO(), estado: E, arquivo: ARQ }, S.chave, n);
  const novo = await Nuvem.enviar(cfg.token, txt, sha);
  Object.assign(cfg, { sha: novo, n, quando: Date.now(), erro: null });
  if (rev === r0) { cfg.sujo = false; INFO.mudou = false; } else tSync = setTimeout(sincronizar, 1500);
}
async function receber(r, d) {
  const vazio = !E; E = d.estado; ARQ = Array.isArray(d.arquivo) ? d.arquivo : []; memo = {}; INFO.mudou = false; fDesfaz = null;
  Object.assign(S, { sha: r.sha, n: r.n, quando: Date.now(), erro: null, sujo: false });
  if (vazio || !E.meses[U.ym]) U.ym = E.meses[hojeYM()] ? hojeYM() : listaMeses().pop() || hojeYM();
  if (vazio) { U.aba = 'inicio'; U.sub = null; }
  await gravar({ estado: E, arquivo: ARQ, info: INFO, sync: S }); desenhar(vazio); avisar('Dados atualizados do GitHub.');
}
function perguntar(r, d) {
  if (folha.open) { tSync = setTimeout(sincronizar, 4000); return; }
  perguntando = true;
  mostra(`<div class="dentro"><h2>Qual versão vale?</h2><p style="padding-top:10px">Os dados mudaram aqui e em outro aparelho. A versão que você não escolher deixa de valer.</p><button class="bt" data-r="aqui">Ficar com a deste aparelho</button><button class="bt leve" data-r="git">Usar a do GitHub</button><button class="bt leve" data-r="">Decidir depois</button></div>`, true);
  folha.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
    const q = b.dataset.r; perguntando = false; folha.close(); if (!q || !S) return;
    if (q === 'git') return receber(r, d);
    try { await mandar(r.sha, r.n + 1); avisar('A versão deste aparelho foi salva.'); } catch (e) { if (e.tipo === 'mudou') { sincronizar(); return; } S.erro = ERROS[e.tipo] ? e.tipo : 'github'; }
    await gravar({ sync: S }); pintaSync();
  });
}
folha.addEventListener('close', () => { perguntando = false; document.body.classList.remove('preso'); });
document.addEventListener('visibilitychange', () => { if (S) sincronizar(); });
addEventListener('online', () => { if (S) sincronizar(); });

/* ---------- backup ---------- */
async function backup() {
  const txt = JSON.stringify({ app: 'financas', v: 1, exportado: hojeISO(), estado: E, arquivo: ARQ }), nome = `financas-backup-${hojeISO()}.json`;
  const arq = new File([txt], nome, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [arq] }) && matchMedia('(pointer:coarse)').matches) await navigator.share({ files: [arq] });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(arq); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9e3); }
  } catch (e) { if (e.name === 'AbortError') return; return avisar('Não deu pra gerar o backup. Tente de novo.'); }
  INFO.backup = Date.now(); INFO.mudou = false; await gravar({ info: INFO }); desenhar(); avisar('Backup feito.');
}
function valido(d) {
  try {
    if (d.app !== 'financas') return false; const s = d.estado, ls = [...Object.values(s.meses), s.modelo];
    return Object.keys(s.meses).every(k => /^\d{4}-(0[1-9]|1[0-2])$/.test(k)) && ls.every(m => [...m.entradas, ...m.gastos].every(x => /^[\w-]+$/.test(x.id) && (x.valor == null || Number.isFinite(x.valor)))) && Array.isArray(s.cartoes.ordem) && s.cartoes.ordem.every(k => s.cartoes.faturas[k]) && Array.isArray(s.cartoes.compras) && Array.isArray(s.caixinha);
  } catch (e) { return false; }
}
async function importar(file) {
  let d; try { d = JSON.parse(await file.text()); } catch (e) { }
  if (!d || !valido(d)) return avisar('Esse arquivo não é um backup do app. Escolha o .json de dados.');
  const poe = async () => {
    E = d.estado; ARQ = Array.isArray(d.arquivo) ? d.arquivo : []; memo = {}; INFO = { backup: Date.now(), mudou: false }; sujar();
    Object.assign(U, { aba: 'inicio', sub: null, seg: null, ym: E.meses[hojeYM()] ? hojeYM() : listaMeses().pop() || hojeYM() });
    try { await gravar({ estado: E, arquivo: ARQ, info: INFO, sync: S }); if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); desenhar(true); avisar(`Pronto: ${listaMeses().length} meses importados.`); }
    catch (e) { desenhar(true); avisar('Os dados abriram, mas não foram salvos. Confira o espaço do celular.'); }
  };
  if (E) confirma('Trocar os dados?', 'Tudo que está no app sai e entra o conteúdo do arquivo. Se tiver mudança nova, faça um backup antes.', 'Trocar dados', poe); else poe();
}

async function ligar(token, ch, troca) {
  const b = folha.querySelector('[type=submit]'); b.disabled = true; b.textContent = 'Conectando…'; erro('');
  const falhou = t => { if (!folha.open) return avisar(t); erro(t); b.disabled = false; b.textContent = 'Conectar'; };
  try {
    if (troca) { S.token = token; S.erro = null; S.sujo = true; folha.close(); await sincronizar(); return avisar(S.erro ? ERROS[S.erro] : 'Token trocado e dados salvos.'); }
    const r = await Nuvem.buscar(token);
    if (r && !ch) return falhou('Já existe uma cópia no GitHub. Cole também a chave que está no outro aparelho.');
    if (!r && !E) return falhou('Ainda não há cópia no GitHub. Comece pelo arquivo de dados.');
    let d = null; if (r) { d = await Nuvem.abrir(r.pacote, ch); if (!valido(d)) return falhou(ERROS.github); }
    const cfg = { token, chave: ch || Nuvem.novaChave(), sha: null, n: 0, sujo: !!E, erro: null, quando: null };
    if (r) { S = cfg; await gravar({ sync: S }); folha.close(); if (E) perguntar(r, d); else await receber(r, d); return; }
    S = cfg; try { await mandar(undefined, 1); } catch (e) { S = null; throw e; }
    await gravar({ sync: S, info: INFO }); folha.close(); U.aba = 'mais'; U.sub = 'sync'; desenhar(true); avisar('Conectado. Agora copie sua chave e guarde.');
  } catch (e) { falhou(ERROS[e.tipo] || ERROS.github); }
}

/* ---------- toques ---------- */
let simular;
const A = {
  aba(b) { U.aba = b.dataset.v; U.sub = null; U.tudo = false; if (U.aba === 'contas') { U.ym = E.meses[hojeYM()] ? hojeYM() : listaMeses().pop(); U.seg = null; } desenhar(true); },
  mes(b) { U.ym = b.dataset.v; U.seg = null; desenhar(true); },
  verMes(b) { U.ym = b.dataset.v; U.aba = 'contas'; U.sub = null; U.seg = null; desenhar(true); },
  seg(b) { U.seg = b.dataset.v; desenhar(); }, segM(b) { U.segM = b.dataset.v; desenhar(); }, fat(b) { U.fat = b.dataset.v; desenhar(); },
  verTudo() { U.tudo = true; desenhar(); },
  novo() {
    if (U.sub === 'modelo') return formLanc(U.segM || 'gastos', null, 'modelo');
    const ym = U.aba === 'contas' && !U.sub ? U.ym : hojeYM(); if (!E.meses[ym]) return avisar('Crie o mês antes de lançar.');
    formLanc(U.aba === 'contas' && U.seg === 'entradas' ? 'entradas' : 'gastos', null, ym);
  },
  fTipo(b) { formLanc(b.dataset.v); },
  editar(b) { formLanc(b.dataset.t, b.dataset.v, b.dataset.m); },
  marca(b) {
    const ym = b.dataset.m, x = alvo(ym)[b.dataset.t].find(y => y.id === b.dataset.v), f = foto();
    x.status = b.dataset.t === 'gastos' ? (x.status === 'Pago' ? 'Pendente' : 'Pago') : (x.status === 'Entrada' ? 'Entrada futura' : 'Entrada');
    if (x.auto === 'nubank') fixaNubank(ym, x);
    if (U.aba === 'contas' && !U.sub && !U.seg) U.seg = x.status === 'Pago' ? 'falta' : 'pagos';
    salvar(`${nomeVis(x, ym)}: ${{ Pago: 'pago', Pendente: 'a pagar', Entrada: 'já entrou', 'Entrada futura': 'vai entrar' }[x.status]}.`, voltar(f));
  },
  excluir(b) { const f = foto(), a = alvo(b.dataset.m), t = b.dataset.t; a[t] = a[t].filter(x => x.id !== b.dataset.v); folha.close(); salvar('Excluído.', voltar(f)); },
  excluirCompra(b) { const f = foto(), p = E.cartoes.compras.find(x => x.id === b.dataset.v); if (p.somada) mexeParcelas(p, -1); E.cartoes.compras = E.cartoes.compras.filter(x => x !== p); folha.close(); salvar('Compra excluída.', voltar(f)); },
  somar() { const i = folha.querySelector('[name=valor]'); if (i.value.trim() && !/[+\-]\s*$/.test(i.value)) i.value += '+'; i.focus(); i.setSelectionRange(i.value.length, i.value.length); },
  fecha() { folha.close(); },
  criar() { criarMes(M.somaMes(listaMeses().pop(), 1)); },
  criarHoje() { criarMes(hojeYM()); },
  nubank(b) {
    const ym = b.dataset.m, m = E.meses[ym], n = calc(ym).nubank, px = nomeMes(M.somaMes(ym, 1)), base = m.nubankPago != null ? m.nubankPago : n.cabe;
    abre('Adiantar Nubank', `<p class="sim">Fatura de ${px}: <b>${din(n.fatura)}</b></p>${cValor(paraCampo(base), 'Quanto quer pagar em ' + nomeMes(ym))}<input type="range" class="regua" data-i="regua" min="0" max="${n.fatura}" step="0.01" value="${base}" aria-label="Quanto pagar"><div class="atalhos"><button type="button" data-a="nuVai" data-v="${n.cabe}">O que cabe</button><button type="button" data-a="nuVai" data-v="${M.r2(n.fatura / 2)}">Metade</button><button type="button" data-a="nuVai" data-v="${n.fatura}">Tudo</button></div><dl class="conta" id="simula"></dl><p class="fraco" style="padding-top:12px">Pagar só parte da fatura até o vencimento gera juros, que não entram nesta conta. Confira o valor no app do Nubank.</p>`, d => {
      const p = pegaValor(d, true); if (!p) return false; if (p.v != null && (p.v < 0 || p.v > n.fatura)) return erro('O valor vai de zero até o total da fatura.');
      const f = foto(); delete m.nubankAuto; if (p.v == null || p.v === n.cabe) delete m.nubankPago; else m.nubankPago = p.v; salvar('Plano do Nubank salvo.', voltar(f));
    });
    const livre = M.r2(calc(ym).futuro + n.paga);
    simular = v => { const s = M.r2(livre - v); $('#simula').innerHTML = `<div><dt>Fica pra ${px}</dt><dd>${din(M.r2(Math.max(0, n.fatura - v)))}</dd></div><div><dt>${s < 0 ? 'Vai faltar no mês' : 'Sobra no fim do mês'}</dt><dd class="${s < 0 ? 'ruim' : 'bom'}">${din(Math.abs(s))}</dd></div>`; };
    simular(base);
  },
  nuVai(b) { const v = +b.dataset.v; folha.querySelector('[name=valor]').value = paraCampo(v); folha.querySelector('.regua').value = v; simular(v); },
  verFat(b) {
    const y = b.dataset.v, C = E.cartoes;
    abre('Fatura de ' + mesAno(y).toLowerCase(), `<ul class="lista">${C.ordem.map(k => `<li><button type="button" class="item vai" data-a="fatura" data-k="${esc(k)}" data-v="${y}"><span class="nome">${ponto(k)}${esc(k)}</span><b>${din(M.fatura(E, k, y))}</b></button></li>`).join('')}</ul><p class="fraco" style="padding-top:12px">Toque num cartão para mudar o valor. Esta fatura entra nas contas de ${nomeMes(M.somaMes(y, -1))}.</p>`, () => { }, '', 'Fechar');
  },
  fatura(b) { formFatura(b.dataset.k, b.dataset.v); },
  compra(b) { formCompra(b.dataset.v); },
  subCaixinha() { U.sub = 'caixinha'; desenhar(true); }, subPlanilha() { U.sub = 'planilha'; desenhar(true); },
  verAba(b) { U.arq = +b.dataset.v; U.sub = 'aba'; desenhar(true); },
  volta() { U.sub = U.sub === 'aba' ? 'planilha' : null; desenhar(true); },
  modelo() { U.sub = 'modelo'; desenhar(true); }, subHist() { U.sub = 'hist'; U.busca = ''; desenhar(true); },
  guardar(b) {
    const x = E.caixinha.find(y => y.id === b.dataset.v);
    abre('Saldo da caixinha', cValor(x ? paraCampo(x.valor) : '', 'Quanto tem guardado') + campo('Data', inp('data', x ? x.data : hojeISO(), 'type="date"')), d => {
      const p = pegaValor(d); if (!p) return false; if (!d.data) return erro('Escolha a data.'); const f = foto();
      if (x) Object.assign(x, { valor: p.v, data: d.data }); else E.caixinha.push({ id: uid(), valor: p.v, data: d.data });
      E.caixinha.sort((a, c) => a.data < c.data ? -1 : a.data > c.data ? 1 : 0); salvar('Saldo registrado.', voltar(f));
    });
  },
  subSync() { U.aba = 'mais'; U.sub = 'sync'; desenhar(true); },
  sincAgora() { S.sujo = true; sincronizar().then(() => { if (S) avisar(S.erro ? ERROS[S.erro] : 'Salvo no GitHub.'); }); },
  async copiarChave() { try { await navigator.clipboard.writeText(S.chave); avisar('Chave copiada. Guarde no app Senhas.'); } catch (e) { abre('Sua chave', campo('Copie e guarde', inp('k', S.chave, 'readonly')), () => { }, '', 'Fechar'); } },
  desligar() { confirma('Parar de salvar no GitHub?', 'O app esquece o token e a chave. A última cópia continua no GitHub. Copie a chave antes, se quiser abrir essa cópia depois.', 'Parar de salvar', async () => { S = null; await gravar({ sync: null }); desenhar(true); avisar('O app não salva mais no GitHub.'); }); },
  conectar() {
    const troca = !!S;
    abre(troca ? 'Trocar o token' : 'Conectar ao GitHub', campo('Token do GitHub', inp('token', '', 'type="password" placeholder="github_pat_…" autocapitalize="off" spellcheck="false"')) + (troca ? '' : campo('Chave (só se já usa em outro aparelho)', inp('chave', '', 'autocapitalize="off" autocorrect="off" spellcheck="false"'))) + '<p class="dica" style="padding-top:10px">Os dois ficam guardados só neste aparelho.</p>', d => {
      const token = d.token.trim(), ch = (d.chave || '').trim();
      if (!/^(github_pat_|ghp_)\w{20,}$/.test(token)) return erro('Isso não parece um token do GitHub. Ele começa com github_pat_.');
      if (ch && !Nuvem.chaveOk(ch)) return erro('A chave tem 43 letras e números. Confira se copiou inteira.');
      ligar(token, ch, troca); return false;
    }, '', 'Conectar');
  },
  backup, importar() { $('#arquivo').value = ''; $('#arquivo').click(); },
  zero() { const v = {}; ['Nubank', 'Itaú', 'Mercado Pago'].forEach(k => v[k] = {}); E = { meses: { [hojeYM()]: { entradas: [], gastos: [] } }, modelo: { entradas: [{ id: uid(), dia: 1, desc: 'Sobra', valor: null, status: 'Entrada', sobra: true, auto: 'sobra' }], gastos: [] }, cartoes: { ordem: Object.keys(v), faturas: v, compras: [] }, caixinha: [] }; U.ym = hojeYM(); salvar('Pronto. Toque no + para lançar.'); },
  apagar() { confirma('Apagar tudo?', 'Todos os meses, cartões e registros saem deste celular. Sem um backup, não tem volta.', 'Apagar tudo', async () => { E = null; S = null; ARQ = []; INFO = {}; U.aba = 'inicio'; U.sub = null; await gravar({ estado: null, arquivo: [], info: {}, sync: null }); desenhar(true); avisar('Tudo apagado deste celular.'); }); },
  desfazer() { const f = fDesfaz; $('#aviso').className = ''; if (f) f(); }
};
document.addEventListener('click', e => { if (e.target === folha) return folha.close(); const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b); });
document.addEventListener('change', e => { if (e.target.dataset.c === 'mes') { U.ym = e.target.value; U.seg = null; desenhar(true); } });
document.addEventListener('input', e => { if (e.target.dataset.i === 'busca') { U.busca = e.target.value; $('#hist').innerHTML = blocoHist(); }
  else if (e.target.dataset.i === 'regua') { const v = +e.target.value; folha.querySelector('[name=valor]').value = paraCampo(v); simular(v); }
  else if (e.target.name === 'valor' && folha.querySelector('.regua')) { const v = M.lerValor(e.target.value); if (v != null) { folha.querySelector('.regua').value = v; simular(v); } } });
folha.addEventListener('submit', e => { e.preventDefault(); if (aoSalvar(Object.fromEntries(new FormData(e.target))) !== false) folha.close(); });
$('#arquivo').addEventListener('change', e => e.target.files[0] && importar(e.target.files[0]));
(async () => {
  try { await abrir(); E = await ler('estado') || null; ARQ = await ler('arquivo') || []; INFO = await ler('info') || {}; S = await ler('sync') || null; }
  catch (e) { desenhar(); return avisar('O navegador bloqueou o armazenamento. Saia do modo privado e abra de novo.'); }
  if (E && !E.meses[U.ym]) U.ym = listaMeses().pop() || U.ym;
  desenhar(true);
  if (S) sincronizar();
  if ('serviceWorker' in navigator) {
    const tinha = !!navigator.serviceWorker.controller; let foi = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha && !foi && !folha.open) { foi = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').catch(() => { });
  }
})();
