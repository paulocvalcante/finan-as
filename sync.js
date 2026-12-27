'use strict';
// Cópia no GitHub. O repositório é público, então os dados saem daqui sempre
// criptografados (AES-256-GCM). A chave e o token ficam só no aparelho.
(function (g) {
  const API = 'https://api.github.com/repos/paulocvalcante/finan-as/contents/dados.json', RAMO = 'dados';
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const de64 = t => Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0));
  const novaChave = () => b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const chaveOk = t => /^[\w-]{43}$/.test(t);
  const usar = t => crypto.subtle.importKey('raw', de64(t.replace(/-/g, '+').replace(/_/g, '/') + '='), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const passa = async (u, T, f) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new T(f))).arrayBuffer());
  class Falha extends Error { constructor(tipo) { super(tipo); this.tipo = tipo; } }

  async function fechar(obj, chave, n) {
    let u = new TextEncoder().encode(JSON.stringify(obj)); const z = typeof CompressionStream !== 'undefined';
    if (z) u = await passa(u, CompressionStream, 'gzip');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const d = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await usar(chave), u));
    return JSON.stringify({ app: 'financas-cifrado', v: 1, n, z, iv: b64(iv), d: b64(d) });
  }
  async function abrir(p, chave) {
    let u;
    try { u = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: de64(p.iv) }, await usar(chave), de64(p.d))); }
    catch (e) { throw new Falha('chave'); }
    if (p.z) u = await passa(u, DecompressionStream, 'gzip');
    return JSON.parse(new TextDecoder().decode(u));
  }
  async function pedir(token, url, op) {
    let r;
    try { r = await fetch(url, { cache: 'no-store', ...op, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' } }); }
    catch (e) { throw new Falha('rede'); }
    if (r.status === 401) throw new Falha('token');
    return r;
  }
  // Devolve null quando ainda não há cópia.
  async function buscar(token) {
    const r = await pedir(token, API + '?ref=' + RAMO);
    if (r.status === 404) return null;
    if (!r.ok) throw new Falha(r.status === 403 || r.status === 429 ? 'limite' : 'github');
    const j = await r.json(); let p;
    try { p = JSON.parse(new TextDecoder().decode(de64(j.content))); } catch (e) { throw new Falha('github'); }
    if (p.app !== 'financas-cifrado' || !Number.isInteger(p.n)) throw new Falha('github');
    return { sha: j.sha, n: p.n, pacote: p };
  }
  async function enviar(token, texto, sha) {
    const corpo = { message: 'Atualiza os dados', branch: RAMO, content: b64(new TextEncoder().encode(texto)) };
    if (sha) corpo.sha = sha;
    const r = await pedir(token, API, { method: 'PUT', body: JSON.stringify(corpo) });
    if (r.status === 409 || r.status === 422) throw new Falha('mudou');
    if (r.status === 403 || r.status === 404) throw new Falha('permissao');
    if (!r.ok) throw new Falha('github');
    return (await r.json()).content.sha;
  }
  g.Nuvem = { novaChave, chaveOk, fechar, abrir, buscar, enviar };
})(this);
