// ==UserScript==
// @name         Script do VINIPETTER – Chat
// @namespace    copiador-de-quarto
// @version      1.1.0
// @description  Ajudante do chat do Script do VINIPETTER: leva as mensagens entre quem tem o script, passando pelo bot do Discord.
// @match        *://*.habblet.city/*
// @match        *://habblet.city/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @connect      cobritabot.shardweb.app
// @sandbox      DOM
// @inject-into  content
// @updateURL    https://raw.githubusercontent.com/2k9j7y6j2p-source/copiador-de-quarto/main/chat-vinipetter.user.js
// @downloadURL  https://raw.githubusercontent.com/2k9j7y6j2p-source/copiador-de-quarto/main/chat-vinipetter.user.js
// ==/UserScript==

// O hotel não deixa o Script do VINIPETTER falar com sites de fora. Este ajudante roda separado da página e é o único
// que fala com o bot (cobritabot.shardweb.app): busca as mensagens novas, manda as suas e vê o canal de voz do Discord. Os dois scripts conversam por
// eventos no document (vinichat:…), sempre com texto JSON. Não guarda nada e não lê nada do jogo.

(function () {
  'use strict';
  const BASE = 'https://cobritabot.shardweb.app';
  const VERSAO = '1.1.0';
  let desde = 0;       // id da última mensagem recebida
  let aberto = false;  // janela do chat aberta: busca mais rápido
  let timer = null;
  let buscando = false;
  let erros = 0;
  let vozTimer = null;

  const avisar = (nome, dados) => document.dispatchEvent(new CustomEvent(nome, { detail: JSON.stringify(dados) }));
  const ler = (e) => { try { return JSON.parse(e.detail); } catch (_) { return null; } };

  function pedir(method, path, body) {
    return new Promise((resolve) => {
      GM_xmlhttpRequest({
        method,
        url: BASE + path,
        timeout: 15000,
        headers: body ? { 'Content-Type': 'application/json' } : {},
        data: body ? JSON.stringify(body) : undefined,
        onload: (r) => {
          let json = null;
          try { json = JSON.parse(r.responseText); } catch (_) { /* resposta sem JSON */ }
          resolve({ status: r.status, json });
        },
        onerror: () => resolve({ status: 0, json: null }),
        ontimeout: () => resolve({ status: 0, json: null }),
      });
    });
  }

  function agendar() {
    clearTimeout(timer);
    const base = aberto ? 2500 : 12000; // com a janela fechada só conta as novas
    timer = setTimeout(buscar, Math.min(60000, base * (1 + Math.min(erros, 4))));
  }

  async function buscar() {
    if (buscando) return;
    buscando = true;
    try {
      const r = await pedir('GET', `/app-chat/mensagens?desde=${desde}`);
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
      agendar();
    }
  }

  // Chat de voz: o canal de voz do Discord (quem está lá e o convite). Com a janela aberta, de 20 em 20 s.
  async function buscarVoz() {
    clearTimeout(vozTimer);
    const r = await pedir('GET', '/app-chat/voz');
    avisar('vinichat:voz', r.status === 200 && r.json ? { ok: true, voz: r.json.voz || null } : { ok: false, voz: null });
    if (aberto) vozTimer = setTimeout(buscarVoz, 20000);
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
  document.addEventListener('vinichat:enviar', async (e) => {
    const d = ler(e);
    if (!d || typeof d.nick !== 'string' || typeof d.texto !== 'string') return;
    const r = await pedir('POST', '/app-chat/enviar', { nick: d.nick, texto: d.texto });
    const erro = r.status === 200 ? null : (r.json && r.json.erro) || (r.status ? `http ${r.status}` : 'sem conexão');
    avisar('vinichat:resposta', { id: d.id, ok: r.status === 200, erro });
    if (r.status === 200) buscar();
  });

  avisar('vinichat:pronto', { versao: VERSAO });
})();
