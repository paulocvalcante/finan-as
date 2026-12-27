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
const U = { aba: 'mes', ym: hojeYM(), tipo: 'gastos', filtro: 'Todos', cat: null, busca: '', sub: null };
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
const voltar = f => () => { E = JSON.parse(f); if (!E.meses[U.ym] && U.ym !== 'modelo') U.ym = listaMeses().pop() || hojeYM(); salvar('Desfeito.'); };

/* ---------- telas ---------- */
const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ABAS = [['mes', 'Mês', 'M3 15l5-6 4 4 8-9M3 20h18'], ['lanc', 'Lançamentos', 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01'], ['cartoes', 'Cartões', 'M3 6h18v12H3zM3 10h18'], ['hist', 'Histórico', 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z'], ['mais', 'Mais', 'M5 12h.01M12 12h.01M19 12h.01']];
function desenhar(topo) {
  const y = scrollY, tem = !!E;
  $('#abas').hidden = !tem;
  $('#abas').innerHTML = ABAS.map(([k, n, d]) => `<button data-a="aba" data-v="${k}" ${U.aba === k ? 'aria-current="page"' : ''}>${ic(d)}${n}</button>`).join('');
  $('#novo').hidden = !tem || !(U.aba === 'mes' || U.aba === 'lanc') || !(U.ym === 'modelo' || E.meses[U.ym]);
  $('#tela').innerHTML = !tem ? tInicio() : U.sub ? SUB[U.sub]() : { mes: tMes, lanc: tLanc, cartoes: tCartoes, hist: tHist, mais: tMais }[U.aba]();
  if (tem && U.aba === 'mes' && !U.sub) ligarGrafico();
  scrollTo(0, topo ? 0 : y);
}
const tInicio = () => `<div class="inicio"><h1>Suas finanças, só suas</h1><p>Escolha um arquivo de dados ou traga a cópia que você já salva no GitHub.</p><button class="bt" data-a="importar">Escolher arquivo de dados</button><button class="bt leve" data-a="conectar">Trazer do GitHub</button><button class="bt leve" data-a="zero">Começar do zero</button></div>`;

function navMes() {
  const l = listaMeses(), ult = l[l.length - 1], ant = [...l].reverse().find(x => x < U.ym), px = l.find(x => x > U.ym);
  if (U.ym === 'modelo') return `<div class="meses"><button data-a="mes" data-v="${ult}" aria-label="Voltar">${ic('M15 5l-7 7 7 7')}</button><span class="escolhe" style="width:auto">Modelo do mês</span><span></span></div>`;
  return `<div class="meses">${ant ? `<button data-a="mes" data-v="${ant}" aria-label="Mês anterior">${ic('M15 5l-7 7 7 7')}</button>` : '<span></span>'}
  <label class="escolhe">${mesAno(U.ym)}<select data-c="mes" aria-label="Escolher mês">${[...l].reverse().map(x => `<option value="${x}" ${x === U.ym ? 'selected' : ''}>${mesAno(x)}</option>`).join('')}</select></label>
  ${px ? `<button data-a="mes" data-v="${px}" aria-label="Próximo mês">${ic('M9 5l7 7-7 7')}</button>` : `<button class="criar" data-a="criar">Criar ${nomeMes(M.somaMes(ult, 1)).slice(0, 3)}</button>`}</div>`;
}
function frase(c) {
  const n = c.dias.length, neg = c.dias.filter(d => d.saldo < -.004);
  if (c.ym < hojeYM() || (!c.entra && !c.pendente)) return c.ym <= hojeYM() ? '' : 'Nada previsto ainda.';
  const de = c.ym === hojeYM() ? +hojeISO().slice(8) : 1, fut = neg.filter(d => d.dia >= de);
  if (fut.length) {
    const pior = fut.reduce((a, b) => b.saldo < a.saldo ? b : a), a = fut[0].dia, volta = c.dias.find(d => d.dia > a && d.saldo > -.005);
    return `No vermelho a partir do dia ${a}${volta ? ` até o dia ${volta.dia - 1}` : ''}. O pior é ${din(pior.saldo)}.`;
  }
  const min = c.dias.filter(d => d.dia >= de).reduce((a, b) => b.saldo < a.saldo ? b : a);
  return min.saldo < 200 ? `Fica apertado no dia ${min.dia}: sobra ${din(min.saldo)}.` : 'O mês inteiro fica no azul.';
}
const semDia = c => c.gastos.length && c.gastos.filter(g => !g.dia).length > c.gastos.length / 2;
function tMes() {
  if (!E.meses[U.ym]) return `<div class="mar" style="padding-bottom:20px">${listaMeses().length ? navMes() : ''}<div class="lido"><h1>${mesAno(U.ym)}</h1><p>Esse mês ainda não existe.</p></div></div><div class="p"><button class="bt" data-a="criarEste">Criar ${nomeMes(U.ym)}</button></div>`;
  const c = calc(U.ym), cats = Object.entries(c.cats).map(([k, v]) => [k, v, v.pago + v.previsto]).filter(x => x[2]).sort((a, b) => b[2] - a[2]), mx = cats.length ? cats[0][2] : 1, nb = c.nubank;
  const lembra = !S && INFO.mudou && (!INFO.backup || Date.now() - INFO.backup > 7 * 864e5);
  return `<div class="mar">${navMes()}<div class="lido"><p id="rot">Saldo no fim do mês</p><strong id="val" class="${c.futuro < 0 ? 'ruim' : ''}">${din(c.futuro)}</strong></div><p class="frase">${frase(c)}</p>
  ${semDia(c) ? '<p class="p" style="padding-bottom:22px">Os gastos deste mês não têm dia na planilha, então não há gráfico.</p>' : '<svg id="graf" class="graf" height="190" role="img" aria-label="Saldo dia a dia. Arraste para ver cada dia."></svg>'}</div>
  <div class="duplo"><div><small>Tenho agora</small><b class="${c.atual < 0 ? 'ruim' : ''}">${din(c.atual)}</b></div><div><small>Falta pagar</small><b>${din(c.pendente)}</b></div></div>
  <div class="duplo"><div><small>Já entrou</small><b>${din(c.entrou)}</b><small>${c.entra ? 'Ainda entra ' + din(c.entra) : 'Nada pendente'}</small></div><div><small>Já paguei</small><b>${din(c.pago)}</b><small>${c.gastos.length} gastos no mês</small></div></div>
  ${S && S.erro && S.erro !== 'rede' ? `<div class="nota"><span>${ERROS[S.erro]}</span><button data-a="subSync">Resolver</button></div>` : ''}${lembra ? `<div class="nota"><span>Tem mudança sem backup. Guarde uma cópia no app Arquivos.</span><button data-a="backup">Fazer backup</button></div>` : ''}
  ${nb ? `<section><h2>Nubank do mês</h2><dl class="conta"><div><dt>Fatura de ${nomeMes(M.somaMes(U.ym, 1))}</dt><dd>${din(nb.fatura)}</dd></div><div><dt>Cabe no mês</dt><dd>${din(nb.cabe)}</dd></div><div><dt>${E.meses[U.ym].nubankPago != null ? 'Você definiu pagar' : 'Pagando o que cabe'}</dt><dd>${din(nb.paga)}</dd></div><div><dt>Passa pro mês seguinte</dt><dd class="${nb.vai > 0 ? 'ruim' : 'bom'}">${din(nb.vai)}</dd></div></dl>${nb.vai > 0 ? '<p class="dica" style="padding-top:10px">Pagar só parte da fatura gera juros, que não estão nessa conta. O valor certo aparece no app do Nubank.</p>' : ''}<button class="bt leve" data-a="nubank">Definir quanto vou pagar</button></section>` : ''}
  ${cats.length ? `<section><h2>Pra onde vai</h2><div class="legenda"><span>Pago</span><span>Previsto</span></div>${cats.map(([k, v, t]) => `<button class="cat" data-a="cat" data-v="${esc(k)}"><div><span>${esc(k)}</span><b>${din(t)}</b></div><div class="barra"><i style="width:${v.pago / mx * 100}%"></i><i style="width:${v.previsto / mx * 100}%"></i></div></button>`).join('')}</section>` : ''}
  ${c.gastos.some(g => g.status === 'Pendente' || g.status === 'Agendado') ? `<section><h2>Próximos a pagar</h2><ul class="lista">${c.gastos.filter(g => (g.status === 'Pendente' || g.status === 'Agendado') && (g.v || g.valor == null && !g.obs)).filter(g => g.v).sort((a, b) => (a.dia || 32) - (b.dia || 32)).slice(0, 6).map(g => linha(g, 'gastos', true)).join('')}</ul></section>` : ''}`;
}
function ligarGrafico() {
  const s = $('#graf'); if (!s) return;
  const c = calc(U.ym), W = s.clientWidth || 390, H = 190, D = c.dias, n = D.length;
  let hi = Math.max(0, ...D.map(d => d.saldo)), lo = Math.min(0, ...D.map(d => d.saldo));
  const am = hi - lo || 1, X = d => (d - 1) * W / n, Y = v => 16 + (hi - v) / am * (H - 46), z = Y(0);
  let p = `M0 ${Y(D[0].saldo)}`; D.forEach((d, i) => { p += (i ? `V${Y(d.saldo)}` : '') + `H${X(d.dia + 1)}`; });
  const area = `${p}V${z}H0Z`, h = c.ym === hojeYM() ? +hojeISO().slice(8) : 0;
  s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  s.innerHTML = `<defs><clipPath id="ac"><rect width="${W}" height="${z + 1.5}"/></clipPath><clipPath id="ab"><rect y="${z + 1.5}" width="${W}" height="${H}"/></clipPath></defs>
  <path d="${area}" clip-path="url(#ac)" fill="#16181d" fill-opacity=".05"/><path d="${area}" clip-path="url(#ab)" fill="#c42347" fill-opacity=".1"/>
  <path d="M0 ${z}H${W}" stroke="#c9cdd5" stroke-width="1"/>
  <path d="${p}" fill="none" stroke="#16181d" stroke-width="2.5" clip-path="url(#ac)"/><path d="${p}" fill="none" stroke="#c42347" stroke-width="2.5" clip-path="url(#ab)"/>
  ${[1, 5, 10, 15, 20, 25, n].map(d => `<text x="${X(d) + W / n / 2}" y="${H - 8}" fill="#646a76" font-size="13" text-anchor="${d === 1 ? 'start' : d === n ? 'end' : 'middle'}" ${d === 1 ? 'dx="-2"' : d === n ? 'dx="4"' : ''}>${d}</text>`).join('')}
  <g id="cur" style="display:${h ? '' : 'none'}"><path stroke="#16181d" stroke-width="1.5" stroke-dasharray="3 3"/><circle r="5" fill="#16181d"/></g>`;
  const cur = $('#cur');
  const poe = d => { const x = X(d) + W / n / 2; cur.style.display = ''; cur.children[0].setAttribute('d', `M${x} 6V${H - 26}`); cur.children[1].setAttribute('cx', x); cur.children[1].setAttribute('cy', Y(D[d - 1].saldo)); };
  if (h) poe(h);
  const toca = e => { const r = s.getBoundingClientRect(), d = Math.max(1, Math.min(n, Math.floor((e.clientX - r.left) / r.width * n) + 1)); poe(d); $('#rot').textContent = `Saldo no dia ${d}`; $('#val').textContent = din(D[d - 1].saldo); $('#val').className = D[d - 1].saldo < 0 ? 'ruim' : ''; };
  const solta = () => { $('#rot').textContent = 'Saldo no fim do mês'; $('#val').textContent = din(c.futuro); $('#val').className = c.futuro < 0 ? 'ruim' : ''; if (h) poe(h); else cur.style.display = 'none'; };
  s.onpointerdown = e => { try { s.setPointerCapture(e.pointerId); } catch (_) { } toca(e); };
  s.onpointermove = e => { if (e.pointerType === 'mouse' || e.buttons || e.pressure) toca(e); };
  s.onpointerup = e => { if (e.pointerType !== 'mouse') solta(); }; s.onpointercancel = s.onpointerleave = solta;
}
function linha(x, tipo, comDia) {
  const ok = x.status === 'Pago' || x.status === 'Entrada', info = [];
  if (comDia) info.push(x.dia ? 'Dia ' + x.dia : 'Sem dia');
  if (tipo === 'gastos' && x.cat !== x.desc) info.push(x.cat);
  if (x.status === 'Adiado') info.push('Adiado'); if (x.status === 'Agendado') info.push('Agendado');
  if (x.plano === 'Não planejado') info.push('Não planejado');
  if (x.auto) info.push('Valor automático');
  return `<li><button class="marca" data-a="marca" data-t="${tipo}" data-v="${x.id}" aria-pressed="${ok}" aria-label="${esc(x.desc)}: ${ok ? 'feito' : 'pendente'}"><i>${ic('M5 12l5 5 9-10')}</i></button><button class="item" data-a="editar" data-t="${tipo}" data-v="${x.id}"><span><em>${esc(x.desc)}</em>${info.length ? `<small>${esc(info.join(', '))}</small>` : ''}</span><b class="${tipo === 'entradas' ? 'bom' : ''}">${x.obs && x.valor == null && !x.auto ? esc(x.obs) : din(x.v)}</b></button></li>`;
}
function modeloCalc() {
  const f = x => ({ ...x, v: x.valor || 0 });
  return { entradas: E.modelo.entradas.map(f), gastos: E.modelo.gastos.map(f) };
}
function tLanc() {
  const mod = U.ym === 'modelo';
  if (!mod && !E.meses[U.ym]) return tMes();
  const c = mod ? modeloCalc() : calc(U.ym); let l = c[U.tipo]; const cats = [...new Set(c.gastos.map(g => g.cat))];
  if (U.filtro === 'Falta') l = l.filter(x => ['Pendente', 'Agendado', 'Entrada futura', 'Adiado'].includes(x.status));
  if (U.filtro === 'Feito') l = l.filter(x => ['Pago', 'Entrada'].includes(x.status));
  if (U.cat && U.tipo === 'gastos') l = l.filter(x => x.cat === U.cat);
  const g = {}; [...l].sort((a, b) => (a.dia || 99) - (b.dia || 99)).forEach(x => (g[x.dia || 99] = g[x.dia || 99] || []).push(x));
  const tot = M.soma(l.filter(x => x.status !== 'Adiado').map(x => x.v));
  const fl = (v, t) => `<button data-a="filtro" data-v="${v}" aria-pressed="${U.filtro === v}">${t}</button>`;
  return `<div class="mar" style="padding-bottom:6px">${navMes()}</div>${mod ? '<p class="p dica" style="padding-top:14px">Estes lançamentos entram sozinhos em cada mês novo.</p>' : ''}<div style="height:16px"></div>
  <div class="troca"><button data-a="tipo" data-v="gastos" aria-pressed="${U.tipo === 'gastos'}">Gastos</button><button data-a="tipo" data-v="entradas" aria-pressed="${U.tipo === 'entradas'}">Entradas</button></div>
  <div class="filtros">${fl('Todos', 'Todos')}${U.tipo === 'gastos' ? fl('Falta', 'Falta pagar') + fl('Feito', 'Pagos') : fl('Falta', 'Vai entrar') + fl('Feito', 'Já entrou')}${U.tipo === 'gastos' ? cats.map(k => `<button data-a="filtraCat" data-v="${esc(k)}" aria-pressed="${U.cat === k}">${esc(k)}</button>`).join('') : ''}</div>
  <div class="p">${l.length ? `<p class="dica" style="padding-top:12px">${l.length} ${l.length === 1 ? 'lançamento' : 'lançamentos'}, total de <b>${din(tot)}</b></p>` + Object.keys(g).sort((a, b) => a - b).map(d => `<h2 class="dia">${d === '99' ? 'Sem dia' : 'Dia ' + d}</h2><ul class="lista">${g[d].map(x => linha(x, U.tipo)).join('')}</ul>`).join('') : '<p class="dica" style="padding-top:30px">Nada por aqui. Toque no + para lançar.</p>'}</div>`;
}
function tCartoes() {
  const dv = M.devendo(E, hojeYM()), C = E.cartoes, ord = C.ordem, todos = new Set();
  ord.forEach(k => Object.keys(C.faturas[k]).forEach(y => todos.add(y)));
  let i = hojeYM(); const cols = []; const ult = [...todos].sort().pop() || M.somaMes(i, 11);
  for (let y = i; y <= (ult > M.somaMes(i, 11) ? ult : M.somaMes(i, 11)); y = M.somaMes(y, 1)) cols.push(y);
  const nomes = ord.filter(k => dv.porCartao[k] || cols.some(y => C.faturas[k][y])), passados = [...todos].filter(y => y < i).sort();
  const tab = (cs) => `<div class="rola"><table><thead><tr><th>Fatura</th>${cs.map(y => `<th>${curto(y)}</th>`).join('')}</tr></thead><tbody>${(cs === cols ? nomes : ord).map(k => `<tr><th>${esc(k)}</th>${cs.map(y => { const f = C.faturas[k][y]; return `<td><button data-a="fatura" data-k="${esc(k)}" data-v="${y}" aria-label="${esc(k)}, ${mesAno(y)}">${f ? nu(f.v) : '0,00'}</button></td>`; }).join('')}</tr>`).join('')}</tbody><tfoot><tr><th>Total</th>${cs.map(y => `<td>${nu(M.soma(ord.map(k => M.fatura(E, k, y))))}</td>`).join('')}</tr></tfoot></table></div>`;
  const cg = E.caixinha.length ? E.caixinha[E.caixinha.length - 1].valor : 0;
  return `<header class="topo"><h1>Cartões</h1></header><section style="padding-top:0"><p class="dica">Falta pagar, somando todas as parcelas</p><p style="font-size:38px;font-weight:700;letter-spacing:-.03em;line-height:1.2">${din(dv.total)}</p><dl class="conta" style="padding-top:8px">${nomes.map(k => `<div><dt>${esc(k)}</dt><dd>${din(dv.porCartao[k])}</dd></div>`).join('')}<div><dt>Guardado na caixinha</dt><dd class="bom">${din(cg)}</dd></div></dl></section>
  <section><h2>Faturas</h2><p class="dica" style="padding-bottom:6px">Toque num valor para mudar. A fatura entra nas contas do mês anterior a ela.</p>${tab(cols)}</section>
  <section><h2>Compras parceladas</h2><ul class="lista">${C.compras.map(p => { const at = Math.max(0, Math.min(p.n, difMes(p.inicio, M.somaMes(hojeYM(), 1)))), falta = p.n - at; return `<li><button class="item" data-a="compra" data-v="${p.id}"><span><em>${esc(p.desc)}</em><small>${esc(p.cartao)}, ${p.n}x de ${din(p.valor)}, até ${curto(M.somaMes(p.inicio, p.n - 1))}</small></span><b>${falta ? din(falta * p.valor) + `<small>${falta} ${falta === 1 ? 'parcela' : 'parcelas'}</small>` : 'Quitado'}</b></button></li>`; }).join('')}</ul><button class="bt leve" data-a="compra">Lançar compra parcelada</button></section>
  <section><h2>Maiores faturas do Nubank</h2><dl class="conta">${Object.entries(C.faturas.Nubank || {}).sort((a, b) => b[1].v - a[1].v).slice(0, 5).map(([y, f]) => `<div><dt>${mesAno(y)}</dt><dd>${din(f.v)}</dd></div>`).join('')}</dl></section>
  ${passados.length ? `<section><h2>Faturas passadas</h2>${tab(passados)}</section>` : ''}`;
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
    const s = t => M.soma(r.filter(x => x[1] === t && x[2].status !== 'Adiado').map(x => x[2].v));
    return `<p class="dica" style="padding:14px 0 4px">${r.length} ${r.length === 1 ? 'resultado' : 'resultados'}. Gastos: ${din(s('gastos'))}. Entradas: ${din(s('entradas'))}.</p><ul class="lista">${r.slice(0, 150).map(([ym, t, x]) => `<li><button class="item" data-a="editar" data-m="${ym}" data-t="${t}" data-v="${x.id}"><span><em>${esc(x.desc)}</em><small>${x.dia ? x.dia + ' de ' : ''}${nomeMes(ym)} de ${ym.slice(0, 4)}${x.cat && x.cat !== x.desc ? ', ' + esc(x.cat) : ''}</small></span><b class="${t === 'entradas' ? 'bom' : ''}">${din(x.v)}</b></button></li>`).join('')}</ul>${r.length > 150 ? '<p class="dica" style="padding-top:12px">Mostrando os 150 mais recentes.</p>' : ''}`;
  }
  const anos = {}; listaMeses().forEach(y => (anos[y.slice(0, 4)] = anos[y.slice(0, 4)] || []).push(y));
  return Object.keys(anos).sort().reverse().map(a => {
    const cs = anos[a].map(calc), ent = M.soma(cs.flatMap(c => c.entradas.filter(e => !e.sobra).map(e => e.v))), sai = M.soma(cs.map(c => M.r2(c.pago + c.pendente))), ct = {};
    cs.forEach(c => Object.entries(c.cats).forEach(([k, v]) => ct[k] = (ct[k] || 0) + v.pago + v.previsto));
    const top = Object.entries(ct).sort((x, y) => y[1] - x[1]);
    return `<section style="padding-left:0;padding-right:0"><h2 style="font-size:24px">${a}</h2><p class="dica">Entrou ${din(ent)} e saiu ${din(sai)}, sem contar a sobra passada de um mês pro outro.</p>
    ${[...cs].reverse().map(c => `<button class="ano" data-a="verMes" data-v="${c.ym}"><b>${mesAno(c.ym).replace(/ de .*/, '')}</b><b class="${c.futuro < 0 ? 'ruim' : ''}">${din(c.futuro)}</b><small>Entradas ${din(M.r2(c.entrou + c.entra))}, saídas ${din(M.r2(c.pago + c.pendente))}</small></button>`).join('')}
    <details><summary style="padding:14px 0;font-weight:600;color:var(--acao)">Gastos de ${a} por categoria</summary><dl class="conta">${top.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${din(v)}</dd></div>`).join('')}</dl></details></section>`;
  }).join('');
}
const tHist = () => `<header class="topo"><h1>Histórico</h1></header><div class="p"><input class="busca" type="search" data-i="busca" placeholder="Buscar em todos os meses" aria-label="Buscar em todos os meses" value="${esc(U.busca)}"><div id="hist">${blocoHist()}</div></div>`;
function tMais() {
  const it = (a, t, s) => `<li><button class="item" data-a="${a}"><span><em>${t}</em><small>${s}</small></span></button></li>`;
  const cg = E.caixinha.length ? E.caixinha[E.caixinha.length - 1] : null;
  return `<header class="topo"><h1>Mais</h1></header><div class="p mais"><ul class="lista">
  ${it('subCaixinha', 'Caixinha', cg ? din(cg.valor) + ' guardados' : 'Registre quanto você tem guardado')}
  ${it('modelo', 'Modelo do mês', 'O que entra sozinho quando você cria um mês')}
  ${ARQ.length ? it('subPlanilha', 'Planilha original', `As ${ARQ.length} abas, como estavam no Excel`) : ''}
  ${it('subSync', 'Salvar no GitHub', S ? estadoSync() : 'Cópia automática e criptografada, para usar também no PC')}
  ${it('backup', 'Fazer backup', INFO.backup ? 'Último em ' + new Date(INFO.backup).toLocaleDateString('pt-BR') : 'Você ainda não fez nenhum')}
  ${it('importar', 'Importar arquivo', 'Troca os dados do app pelos do arquivo')}
  </ul><p class="dica" style="padding:22px 0">${S ? 'Seus dados ficam neste aparelho e, criptografados, no seu GitHub.' : 'Seus dados ficam só neste celular. Se apagar o app da Tela de Início sem backup, eles somem.'}</p><button class="bt perigo" data-a="apagar">Apagar tudo deste celular</button></div>`;
}
const volta = t => `<header class="topo" style="justify-content:flex-start"><button data-a="volta" aria-label="Voltar" style="width:44px;height:44px;margin-left:-12px">${ic('M15 5l-7 7 7 7').replace('<svg', '<svg width="26"')}</button><h1>${esc(t)}</h1></header>`;
const SUB = {
  sync() {
    if (!S) return volta('Salvar no GitHub') + `<div class="p"><p>A cada lançamento, o app envia uma cópia para o seu repositório. Ela vai criptografada, porque o repositório é público.</p>
    <ol class="passos"><li>Abra a <a href="${LINK_TOKEN}" target="_blank" rel="noopener">criação de token do GitHub</a>.</li><li>Em <b>Repository access</b>, escolha <b>Only select repositories</b> e marque só o <b>finan-as</b>.</li><li>Em <b>Permissions</b>, deixe <b>Contents</b> como <b>Read and write</b>.</li><li>Gere o token, copie e cole aqui.</li></ol><button class="bt" data-a="conectar">Colar o token</button></div>`;
    return volta('Salvar no GitHub') + `<div class="p"><dl class="conta"><div><dt>Situação</dt><dd class="${S.erro ? 'ruim' : 'bom'}">${S.erro ? 'Não salvou' : S.sujo ? 'Enviando' : 'Tudo salvo'}</dd></div><div><dt>Última cópia</dt><dd>${S.quando ? quandoTxt(S.quando) : 'Nenhuma'}</dd></div></dl>${S.erro ? `<p class="ruim" style="padding-top:12px">${ERROS[S.erro]}</p>` : ''}
    <button class="bt" data-a="sincAgora">Salvar agora</button>${S.erro === 'token' || S.erro === 'permissao' ? '<button class="bt leve" data-a="conectar">Trocar o token</button>' : ''}</div>
    <section><h2>Sua chave</h2><p class="dica">Só ela abre a cópia do GitHub. Guarde no app Senhas: sem ela, não dá para recuperar os dados em outro aparelho.</p><button class="bt leve" data-a="copiarChave">Copiar chave</button></section>
    <section><h2>Usar no PC</h2><p class="dica">Abra o mesmo endereço no computador, escolha Trazer do GitHub e cole o token e a chave.</p><button class="bt perigo" data-a="desligar">Parar de salvar no GitHub</button></section>`;
  },
  caixinha() {
    const l = E.caixinha, v = l.length ? l[l.length - 1].valor : 0, d = M.devendo(E, hojeYM()).total, p = d > 0 ? Math.min(100, v / d * 100) : 100;
    return volta('Caixinha') + `<div class="p"><dl class="conta"><div><dt>Guardado hoje</dt><dd class="bom">${din(v)}</dd></div><div><dt>Falta pagar nos cartões</dt><dd>${din(d)}</dd></div><div><dt>Falta juntar pra quitar</dt><dd>${din(Math.max(0, M.r2(d - v)))}</dd></div></dl><div class="barra" style="height:12px;border-radius:6px;margin-top:16px"><i style="width:${p}%"></i></div><p class="dica" style="padding-top:6px">${NF.format(p)}% do valor dos cartões</p><button class="bt" data-a="guardar">Registrar saldo</button></div><section><h2>Registros</h2><ul class="lista">${l.map((x, i) => `<li><button class="item" data-a="guardar" data-v="${x.id}"><span><em>${x.data.split('-').reverse().join('/')}</em></span><b>${din(x.valor)}</b></button></li>`).reverse().join('')}</ul></section>`;
  },
  planilha: () => volta('Planilha original') + `<div class="p mais"><p class="dica" style="padding-bottom:8px">Cópia só para consulta. Mudanças no app não aparecem aqui.</p><ul class="lista">${ARQ.map((a, i) => `<li><button class="item" data-a="verAba" data-v="${i}"><span><em>${esc(a.nome)}</em><small>${a.linhas.length} linhas</small></span></button></li>`).join('')}</ul></div>`,
  aba() { const a = ARQ[U.arq]; return volta(a.nome) + `<div class="p"><div class="rola"><table class="crua">${a.linhas.map(l => `<tr>${l.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>${(a.notas || []).map(n => `<p class="dica" style="padding-top:8px">${esc(n.c)}: ${esc(n.t)}</p>`).join('')}</div>`; }
};

/* ---------- formulários ---------- */
const folha = $('#folha');
let aoSalvar;
function abre(titulo, corpo, ok, extra = '', botao = 'Salvar') {
  aoSalvar = ok;
  folha.innerHTML = `<form novalidate><div class="cab"><h2>${esc(titulo)}</h2><button type="button" data-a="fecha">Cancelar</button></div>${corpo}<p class="erro" role="alert"></p><button class="bt" style="margin-top:4px">${botao}</button>${extra}</form>`;
  if (!folha.open) folha.showModal();
}
const campo = (r, h, c = '') => `<label class="campo ${c}">${r}${h}</label>`;
const inp = (n, v = '', a = '') => `<input name="${n}" value="${esc(v)}" autocomplete="off" ${a}>`;
const sel = (n, l, v) => `<select name="${n}">${l.map(o => { const [k, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
const cValor = (x, r = 'Valor') => `<div class="vmais">${campo(r, inp('valor', x, 'inputmode="decimal" placeholder="0,00"'), 'valor')}<button type="button" data-a="somar" aria-label="Somar outro valor">+</button></div>`;
const paraCampo = x => x == null ? '' : NF.format(x).replace(/\./g, '');
const erro = t => { folha.querySelector('.erro').textContent = t; return false; };
const pegaValor = (d, vazio) => { if (!d.valor.trim() && vazio) return { v: null }; const v = M.lerValor(d.valor); return v == null ? (erro('Escreva o valor assim: 12,50 ou 12,50+8.'), null) : { v, det: /\d\s*[+\-]/.test(d.valor) ? d.valor.trim().replace(/\s*([+\-])\s*/g, ' $1 ') : undefined }; };
const alvo = ym => ym === 'modelo' ? E.modelo : E.meses[ym];

function formLanc(tipo, id, ym = U.ym) {
  const L = alvo(ym)[tipo], x = id ? L.find(y => y.id === id) : null, gas = tipo === 'gastos';
  const c = x && ym !== 'modelo' ? calc(ym)[tipo].find(y => y.id === id) : null;
  const vis = x ? (x.auto ? (c ? c.v : null) : x.valor) : null;
  const dia = x ? x.dia || '' : ym === hojeYM() ? +hojeISO().slice(8) : '';
  const cats = [...new Set([...CATS, ...L.map(g => g.cat).filter(Boolean)])];
  const expl = { sobra: 'Vem do que sobrou no mês anterior.', backlog: 'Vem do que ficou do Nubank no mês anterior.', nubank: 'É o que cabe no mês, até o total da fatura.' }[x && x.auto] || (x && x.auto ? 'Vem da fatura na aba Cartões.' : '');
  abre(x ? (gas ? 'Editar gasto' : 'Editar entrada') : (gas ? 'Novo gasto' : 'Nova entrada'),
    `${x ? '' : `<div class="troca" style="margin:0"><button type="button" data-a="fTipo" data-v="gastos" aria-pressed="${gas}">Gasto</button><button type="button" data-a="fTipo" data-v="entradas" aria-pressed="${!gas}">Entrada</button></div>`}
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
  U.ym = ym; U.aba = 'mes'; salvar(`${mesAno(ym)} criado a partir do modelo.`, voltar(f)); scrollTo(0, 0);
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
const confirma = (t, txt, botao, f) => abre(t, `<p>${txt}</p>`, f, '', botao);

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
const pintaSync = () => { if (E && !folha.open && (U.aba === 'mais' || (U.aba === 'mes' && !U.sub))) desenhar(); };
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
  if (vazio || (U.ym !== 'modelo' && !E.meses[U.ym])) U.ym = E.meses[hojeYM()] ? hojeYM() : listaMeses().pop() || hojeYM();
  if (vazio) { U.aba = 'mes'; U.sub = null; }
  await gravar({ estado: E, arquivo: ARQ, info: INFO, sync: S }); desenhar(vazio); avisar('Dados atualizados do GitHub.');
}
function perguntar(r, d) {
  if (folha.open) { tSync = setTimeout(sincronizar, 4000); return; }
  perguntando = true;
  folha.innerHTML = `<div class="dentro"><h2>Qual versão vale?</h2><p style="padding-top:10px">Os dados mudaram aqui e em outro aparelho. A versão que você não escolher deixa de valer.</p><button class="bt" data-r="aqui">Ficar com a deste aparelho</button><button class="bt leve" data-r="git">Usar a do GitHub</button><button class="bt leve" data-r="">Decidir depois</button></div>`;
  folha.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
    const q = b.dataset.r; perguntando = false; folha.close(); if (!q || !S) return;
    if (q === 'git') return receber(r, d);
    try { await mandar(r.sha, r.n + 1); avisar('A versão deste aparelho foi salva.'); } catch (e) { if (e.tipo === 'mudou') { sincronizar(); return; } S.erro = ERROS[e.tipo] ? e.tipo : 'github'; }
    await gravar({ sync: S }); pintaSync();
  });
  folha.showModal();
}
folha.addEventListener('close', () => { perguntando = false; });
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
    Object.assign(U, { aba: 'mes', sub: null, ym: E.meses[hojeYM()] ? hojeYM() : listaMeses().pop() || hojeYM() });
    try { await gravar({ estado: E, arquivo: ARQ, info: INFO, sync: S }); if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); desenhar(true); avisar(`Pronto: ${listaMeses().length} meses importados.`); }
    catch (e) { desenhar(true); avisar('Os dados abriram, mas não foram salvos. Confira o espaço do celular.'); }
  };
  if (E) confirma('Trocar os dados?', 'Tudo que está no app sai e entra o conteúdo do arquivo. Se tiver mudança nova, faça um backup antes.', 'Trocar dados', poe); else poe();
}

async function ligar(token, ch, troca) {
  const b = folha.querySelector('.bt'); b.disabled = true; b.textContent = 'Conectando…'; erro('');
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
const A = {
  aba(b) { const igual = U.aba === b.dataset.v; U.aba = b.dataset.v; U.sub = null; if (U.ym === 'modelo') U.ym = E.meses[hojeYM()] ? hojeYM() : listaMeses().pop(); if (!igual) { U.filtro = 'Todos'; U.cat = null; } desenhar(true); },
  mes(b) { U.ym = b.dataset.v; if (U.cat) U.cat = null; desenhar(true); },
  verMes(b) { U.ym = b.dataset.v; U.aba = 'mes'; desenhar(true); },
  tipo(b) { U.tipo = b.dataset.v; U.filtro = 'Todos'; U.cat = null; desenhar(); },
  filtro(b) { U.filtro = b.dataset.v; if (U.filtro === 'Todos') U.cat = null; desenhar(); },
  filtraCat(b) { U.cat = U.cat === b.dataset.v ? null : b.dataset.v; const x = $('.filtros').scrollLeft; desenhar(); $('.filtros').scrollLeft = x; },
  cat(b) { U.aba = 'lanc'; U.tipo = 'gastos'; U.filtro = 'Todos'; U.cat = b.dataset.v; desenhar(true); },
  novo() { formLanc(U.aba === 'lanc' ? U.tipo : 'gastos'); },
  fTipo(b) { formLanc(b.dataset.v); },
  editar(b) { formLanc(b.dataset.t, b.dataset.v, b.dataset.m); },
  marca(b) {
    const x = alvo(U.ym)[b.dataset.t].find(y => y.id === b.dataset.v), f = foto();
    x.status = b.dataset.t === 'gastos' ? (x.status === 'Pago' ? 'Pendente' : 'Pago') : (x.status === 'Entrada' ? 'Entrada futura' : 'Entrada');
    if (x.auto === 'nubank') fixaNubank(U.ym, x);
    salvar(`${x.desc}: ${{ Pago: 'pago', Pendente: 'pendente', Entrada: 'já entrou', 'Entrada futura': 'vai entrar' }[x.status]}.`, voltar(f));
  },
  excluir(b) { const f = foto(), a = alvo(b.dataset.m), t = b.dataset.t; a[t] = a[t].filter(x => x.id !== b.dataset.v); folha.close(); salvar('Excluído.', voltar(f)); },
  excluirCompra(b) { const f = foto(), p = E.cartoes.compras.find(x => x.id === b.dataset.v); if (p.somada) mexeParcelas(p, -1); E.cartoes.compras = E.cartoes.compras.filter(x => x !== p); folha.close(); salvar('Compra excluída.', voltar(f)); },
  somar() { const i = folha.querySelector('[name=valor]'); if (i.value.trim() && !/[+\-]\s*$/.test(i.value)) i.value += '+'; i.focus(); i.setSelectionRange(i.value.length, i.value.length); },
  fecha() { folha.close(); },
  criar() { criarMes(M.somaMes(listaMeses().pop(), 1)); },
  criarEste() { criarMes(U.ym); },
  nubank() {
    const m = E.meses[U.ym], n = calc(U.ym).nubank;
    abre('Pagar do Nubank', cValor(m.nubankPago != null ? paraCampo(m.nubankPago) : '') + `<p class="dica" style="padding-top:8px">Fatura de ${din(n.fatura)}. Cabem ${din(n.cabe)} no mês. Deixe vazio para usar o que cabe.</p>`, d => {
      const p = pegaValor(d, true); if (!p) return false; if (p.v != null && (p.v < 0 || p.v > n.fatura)) return erro('O valor precisa ficar entre zero e o total da fatura.');
      const f = foto(); delete m.nubankAuto; if (p.v == null) delete m.nubankPago; else m.nubankPago = p.v; salvar('Pagamento definido.', voltar(f));
    });
  },
  fatura(b) { formFatura(b.dataset.k, b.dataset.v); },
  compra(b) { formCompra(b.dataset.v); },
  subCaixinha() { U.sub = 'caixinha'; desenhar(true); }, subPlanilha() { U.sub = 'planilha'; desenhar(true); },
  verAba(b) { U.arq = +b.dataset.v; U.sub = 'aba'; desenhar(true); },
  volta() { U.sub = U.sub === 'aba' ? 'planilha' : null; desenhar(true); },
  modelo() { U.ym = 'modelo'; U.aba = 'lanc'; U.tipo = 'gastos'; U.filtro = 'Todos'; U.cat = null; desenhar(true); },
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
  apagar() { confirma('Apagar tudo?', 'Todos os meses, cartões e registros saem deste celular. Sem um backup, não tem volta.', 'Apagar tudo', async () => { E = null; S = null; ARQ = []; INFO = {}; U.aba = 'mes'; await gravar({ estado: null, arquivo: [], info: {}, sync: null }); desenhar(true); avisar('Tudo apagado deste celular.'); }); },
  desfazer() { const f = fDesfaz; $('#aviso').className = ''; if (f) f(); }
};
document.addEventListener('click', e => { if (e.target === folha) return folha.close(); const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b); });
document.addEventListener('change', e => { if (e.target.dataset.c === 'mes') { U.ym = e.target.value; U.cat = null; desenhar(true); } });
document.addEventListener('input', e => { if (e.target.dataset.i === 'busca') { U.busca = e.target.value; $('#hist').innerHTML = blocoHist(); } });
folha.addEventListener('submit', e => { e.preventDefault(); if (aoSalvar(Object.fromEntries(new FormData(e.target))) !== false) folha.close(); });
$('#arquivo').addEventListener('change', e => e.target.files[0] && importar(e.target.files[0]));
let larg = innerWidth; addEventListener('resize', () => { if (innerWidth !== larg) { larg = innerWidth; if (E && U.aba === 'mes' && !U.sub) ligarGrafico(); } });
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
