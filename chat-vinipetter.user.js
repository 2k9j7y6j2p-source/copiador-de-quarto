// ==UserScript==
// @name         Script do VINIPETTER – Chat
// @namespace    copiador-de-quarto
// @version      1.7.2
// @description  Ajudante do Chat čøbřǎ ťööłs: leva as mensagens entre quem tem o script, passando pelo bot do Discord (CHAT PRIVADO HABBLET).
// @match        *://*.habblet.city/*
// @match        *://habblet.city/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      chatdoscrip.shardweb.app
// @sandbox      DOM
// @inject-into  content
// @updateURL    https://raw.githubusercontent.com/2k9j7y6j2p-source/CobraTools/main/chat-vinipetter.user.js
// @downloadURL  https://raw.githubusercontent.com/2k9j7y6j2p-source/CobraTools/main/chat-vinipetter.user.js
// ==/UserScript==

// O hotel não deixa o čøbřǎ ťööłs falar com sites de fora. Este ajudante roda separado da página e é o único
// que fala com o bot (chatdoscrip.shardweb.app): busca as mensagens novas, manda as suas e vê o canal de voz do Discord. Os dois scripts conversam por
// eventos no document (vinichat:…), sempre com texto JSON. Não lê nada do jogo.
// Chats privados: o ajudante guarda uma chave secreta só dele (o jogo nunca vê) e manda no cabeçalho x-app-token.
// A pessoa liga essa chave à conta do Discord com /vincular CÓDIGO, e o bot sabe quem é.

(function () {
  'use strict';
  const BASE = 'https://chatdoscrip.shardweb.app';
  const VERSAO = '1.7.2';
  let desde = 0;       // id da última mensagem recebida
  let aberto = false;  // janela do chat aberta: busca mais rápido
  let timer = null;
  let buscando = false;
  let reler = false;
  let denovo = false;  // pediram outra busca enquanto uma estava no ar
  let erros = 0;
  let vozTimer = null;
  let vozBuscando = false;
  const naFrente = () => aberto && !document.hidden; // só assim vale buscar rápido

  const avisar = (nome, dados) => document.dispatchEvent(new CustomEvent(nome, { detail: JSON.stringify(dados) }));
  const ler = (e) => { try { return JSON.parse(e.detail); } catch (_) { return null; } };

  function chave() {
    let k = GM_getValue('chave', '');
    if (!/^[A-Za-z0-9_-]{32,128}$/.test(k)) {
      const b = new Uint8Array(32);
      crypto.getRandomValues(b);
      k = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
      GM_setValue('chave', k);
    }
    return k;
  }

  function pedir(method, path, body, privado) {
    return new Promise((resolve) => {
      const headers = body ? { 'Content-Type': 'application/json' } : {};
      if (privado) headers['X-App-Token'] = chave();
      GM_xmlhttpRequest({
        method,
        url: BASE + path,
        timeout: 30000, // imagens podem levar mais tempo
        headers,
        data: body ? JSON.stringify(body) : undefined,
        onload: (r) => {
          let json = null;
          try { json = JSON.parse(r.responseText); } catch (_) { /* resposta sem JSON */ }
          resolve({ status: r.status, json });
        },
        onerror: () => resolve({ status: 0, json: null }),
        ontimeout: () => resolve({ status: 0, json: null }),
        onabort: () => resolve({ status: 0, json: null }), // sem isto, um pedido cancelado travava o chat até o F5
      });
    });
  }

  function agendar() {
    clearTimeout(timer);
    const base = naFrente() ? 2500 : 12000; // janela fechada ou aba escondida: só conta as novas
    timer = setTimeout(buscar, Math.min(60000, base * (1 + Math.min(erros, 4))));
  }

  async function buscar() {
    if (buscando) { denovo = true; return; }
    clearTimeout(timer);
    buscando = true;
    try {
      const r = await pedir('GET', `/app-chat/mensagens?desde=${desde}`, undefined, true);
      const lista = r.status === 200 && r.json && Array.isArray(r.json.mensagens) ? r.json.mensagens : null;
      if (lista) {
        erros = 0;
        if (lista.length) desde = lista[lista.length - 1].id;
        avisar('vinichat:mensagens', { ok: true, lista });
      } else {
        erros++;
        avisar('vinichat:mensagens', { ok: false, lista: [] });
      }
    } finally {
      buscando = false;
      if (reler) desde = 0;
      if (reler || denovo) { reler = denovo = false; buscar(); } else agendar();
    }
  }

  // Chat de voz: o canal de voz do Discord (quem está lá e o convite). Com a janela aberta, de 20 em 20 s.
  async function buscarVoz() {
    clearTimeout(vozTimer);
    if (vozBuscando) return;
    vozBuscando = true;
    const r = await pedir('GET', '/app-chat/voz').finally(() => { vozBuscando = false; });
    avisar('vinichat:voz', r.status === 200 && r.json ? { ok: true, voz: r.json.voz || null } : { ok: false, voz: null });
    if (naFrente()) vozTimer = setTimeout(buscarVoz, 20000);
  }

  document.addEventListener('vinichat:ola', () => {
    avisar('vinichat:pronto', { versao: VERSAO });
    if (!timer && !buscando) buscar();
    buscarVoz();
  });
  document.addEventListener('vinichat:modo', (e) => {
    const d = ler(e);
    const antes = aberto;
    aberto = !!(d && d.aberto);
    if (aberto && !antes) { buscar(); buscarVoz(); }
    if (!aberto) clearTimeout(vozTimer);
  });
  document.addEventListener('visibilitychange', () => {
    if (!aberto) return;
    if (document.hidden) clearTimeout(vozTimer);
    else { buscar(); buscarVoz(); }
  });
  document.addEventListener('vinichat:enviar', async (e) => {
    const d = ler(e);
    if (!d || typeof d.nick !== 'string' || typeof d.texto !== 'string') return;
    const r = await pedir('POST', '/app-chat/enviar', { nick: d.nick, texto: d.texto });
    const erro = r.status === 200 ? null : (r.json && r.json.erro) || (r.status ? `http ${r.status}` : 'sem conexão');
    avisar('vinichat:resposta', { id: d.id, ok: r.status === 200, erro });
    if (r.status === 200) buscar();
  });

  // Chats privados: o jogo pede, o ajudante põe a chave e leva ao bot. Só os caminhos dos chats privados.
  const Q = "(\\?q=[A-Za-z0-9%._~!*'()-]{0,120})?";
  const PRIV = new RegExp('^/app-chat/(conta(/codigo|/entrar|/discord)?|voz/ticket|midia/(?:status|link)|imagem(/[0-9a-f]{16})?|pessoas' + Q + '|discord/membros' + Q +
    '|grupos(/\\d{1,9}/(convidar|sair|enviar|mensagens(\\?desde=\\d{1,12})?))?)$');
  document.addEventListener('vinichat:priv', async (e) => {
    const d = ler(e);
    if (!d || typeof d.id !== 'string' || typeof d.path !== 'string' || !PRIV.test(d.path) || !['GET', 'POST'].includes(d.method)) return;
    const r = await pedir(d.method, d.path, d.method === 'POST' ? (d.body && typeof d.body === 'object' ? d.body : {}) : undefined, true);
    avisar('vinichat:priv-resposta', { id: d.id, status: r.status, json: r.json });
    if(r.status===200&&d.path==='/app-chat/conta/entrar'){if(buscando)reler=true;else{desde=0;buscar();}}
    if(r.status===200&&(d.path==='/app-chat/midia/link'||d.path==='/app-chat/imagem'))buscar();
  });

  avisar('vinichat:pronto', { versao: VERSAO });
})();
