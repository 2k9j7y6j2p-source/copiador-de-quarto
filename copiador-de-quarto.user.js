

  const W = window;
  if (W.__roomCopier) return;

  const TAG = '[Copiador de Quarto]';
  const VERSION = '3.0.1';

  // Headers do protocolo usado pelo Nitro + Arcturus (PRODUCTION-201611291003-338511768).
  // Se o seu hotel usar outros nÃºmeros, as listas de mobis sÃ£o detectadas pelo formato do pacote.
  const ROUTES = new Map([
    [2031, 'roomReady'],   // modelo + id do quarto
    [687, 'roomInfo'],     // nome, dono e descriÃ§Ã£o do quarto (onde fica o selo anticÃ³pia)
    [383, 'wiredTrigger'], // configuraÃ§Ã£o de um wired aberto (clique duplo): ativador
    [1434, 'wiredAction'], // efeito
    [1108, 'wiredCondition'], // condiÃ§Ã£o
    [356, 'wiredAddon'],   // extra
    [362, 'wireelector'], // seletor
    [368, 'wiredVariable'], // variÃ¡vel
    [1155, 'wireaved'],  // o hotel guardou o wired
    [370, 'wiredVars'],    // as variÃ¡veis que um wired enxerga (id â†’ nome)
    [1301, 'heightmap'],   // planta do quarto (nÃveis de cada quadrado)
    [1664, 'door'],        // porta do quarto (posiÃ§Ã£o e direÃ§Ã£o)
    [2753, 'stackMap'],    // altura de empilhar de cada quadrado (piso + mobis)
    [558, 'stackUpdate'],  // mudanÃ§a na altura de empilhar de alguns quadrados
    [1640, 'unitStatus'],  // posiÃ§Ã£o e altura dos avatares no quarto
    [374, 'units'],        // quem estÃ¡ no quarto (para achar o seu boneco)
    [2661, 'unitRemove'],  // alguÃ©m saiu do quarto
    [2454, 'paint'],       // piso / papel de parede / paisagem
    [3547, 'thickness'],   // espessura de parede e piso
    [1778, 'floorList'],   // mobis de chÃ£o
    [1534, 'floorAdd'],
    [3776, 'floorUpdate'],
    [2703, 'floorRemove'],
    [2547, 'itemData'],    // mudanÃ§a de estado de um mobi de chÃ£o
    [1369, 'wallList'],    // mobis de parede
    [2187, 'wallAdd'],
    [2009, 'wallUpdate'],
    [3208, 'wallRemove'],
    // usados para colar
    [994, 'inventory'],          // inventÃ¡rio de mobis (em fragmentos)
    [1032, 'catalogIndex'],      // Ã¡rvore de pÃ¡ginas do catÃ¡logo
    [804, 'catalogPage'],        // ofertas de uma pÃ¡gina do catÃ¡logo
    [869, 'purchaseOk'],
    [1404, 'purchaseError'],
    [3770, 'purchaseNotAllowed'],
    [3914, 'notEnoughBalance'],
    [377, 'limiteoldOut'],
    [1992, 'notification'],      // aviso em balÃ£o (ex.: erro ao colocar mobi)
    [566, 'flood'],              // anti-flood do chat: espere N segundos
    [2704, 'whisper'],           // sussurro (o Habblet responde o :up assim)
    [2725, 'userInfo'],          // seus dados ao entrar no hotel (id e nome)
  ]);

  // Pacotes que o script envia (cliente â†’ servidor), mesma revisÃ£o.
  const OUT = {
    INVENTORY: 3150,     // pedir o inventÃ¡rio
    CATALOG_INDEX: 1195, // pedir o Ãndice do catÃ¡logo
    CATALOG_PAGE: 412,   // pedir uma pÃ¡gina do catÃ¡logo
    PURCHASE: 3492,      // comprar uma oferta
    PLACE: 1258,         // colocar um mobi do inventÃ¡rio no quarto
    MOVE: 248,           // mover / girar um mobi de chÃ£o
    USE: 99,             // "usar" um mobi de chÃ£o (o mesmo do botÃ£o Usar / clique duplo): muda o estado
    MOVE_WALL: 168,      // mover um mobi de parede
    CHAT: 1314,          // falar no chat (comandos como :up)
    SHOUT: 2085,         // gritar no chat
    WHISPER: 1543,       // sussurrar no quarto
    LOOK: 3301,          // avatar olha para um ponto (acontece ao clicar num mobi)
    WALK: 3320,          // andar atÃ© um quadrado (para tirar o avatar do caminho)
    FLOOR_DOOR: 3559,    // pedir a porta do quarto (o editor de planta pede isso ao abrir)
    FLOOR_SAVE: 875,     // salvar a planta (o mesmo que o editor de planta / :floor envia)
    PAINT: 711,          // usar piso / papel de parede / paisagem do inventÃ¡rio no quarto
    WIRED_VARS: 369,     // pedir as variÃ¡veis que um wired enxerga
    STACK_HELPER: 3839,  // altura da lajota andÃ¡vel / piso mÃ¡gico: [id, altura Ã— 100] (-100 = em cima da pilha)
    PICKUP: 3456,        // recolher um mobi do quarto para o inventÃ¡rio (o mesmo do botÃ£o Pegar): categoria 10 = chÃ£o
  };

  // Pacotes que podem ter dados extras no fim: nÃ£o exigem que todos os bytes sejam lidos.
  const LOOSE = new Set(['roomInfo', 'wiredTrigger', 'wiredAction', 'wiredCondition', 'wiredAddon', 'wireelector', 'wiredVariable', 'wireaved', 'wiredVars', 'catalogIndex', 'catalogPage', 'purchaseOk', 'purchaseError', 'purchaseNotAllowed',
    'notEnoughBalance', 'limiteoldOut', 'notification', 'whisper', 'userInfo', 'heightmap', 'heightmapScan', 'stackMap', 'units', 'unitRemove']);

  const COPY_KEY = 'copiadorDeQuarto.copia.v1';
  const OBRAS_KEY = 'copiadorDeQuarto.obras.v1';          // seus quartos autorais: amostra dos mobis para achar cÃ³pias
  const SELO_RE = /Â©|#autoral|\[autoral\]|anti-?c[oÃ³]pia/i; // selo no nome/descriÃ§Ã£o: sÃ³ o dono copia o quarto
  const CATALOG_KEY = 'copiadorDeQuarto.catalogo.v1';
  const HEIGHT_KEY = 'copiadorDeQuarto.altura.v1';
  const ME_KEY = 'copiadorDeQuarto.eu.v1';
  const FLOOR_KEY = 'copiadorDeQuarto.piso.v1';
  const LEARN_KEY = 'copiadorDeQuarto.pisoAprendido.v1';
  const LOGIN_KEY = 'copiadorDeQuarto.login.v1';
  const CODES_KEY = 'copiadorDeQuarto.codigos.v1';
  const CEO_STORE_KEY = 'copiadorDeQuarto.ceo.v1';
  const CEO_HIST_KEY = 'copiadorDeQuarto.ceoHistorico.v1';
  const NOTES_KEY = 'copiadorDeQuarto.ia.v1';              // notas que vocÃª pediu para lembrar (vÃ£o junto para o Claude)
  const OLD_AI_KEY_KEY = 'copiadorDeQuarto.ia.chave.v1';   // chave da API da versÃ£o 2.20 (apagada ao carregar)
  const MARK_KEY = 'copiadorDeQuarto.marcadores.v1';       // marcadores do mapa (nÃ£o existem no jogo)
  const TAUGHT_KEY = 'copiadorDeQuarto.alturaExata.v1';    // altura exata ensinada em cada quadrado, por quarto
  const PATTERN_KEY = 'copiadorDeQuarto.padraoPiso.v1';    // padrÃ£o de cada quarto: nÃvel lido â†’ altura certa
  const OFFSET_KEY = 'copiadorDeQuarto.primeiroPiso.v1';   // quarto â†’ quanto somar na leitura (pela altura do primeiro piso)
  const CHAT_BLOCK_KEY = 'copiadorDeQuarto.bloquearChat.v1'; // bloquear o chat do quarto enquanto monta
  const STATES_KEY = 'copiadorDeQuarto.estados.v1';        // sprite â†’ estados observados (quantos ao usar, altura de cada)

  // Login e cargos. A senha do CEO NÃƒO fica no app: ela sÃ³ protege a chave de CEO, que Ã© criada
  // no navegador do CEO e nunca sai de lÃ¡. O app sÃ³ carrega a chave PÃšBLICA, que confere os
  // cÃ³digos de upgrade mas nÃ£o consegue criar nenhum.
  const CEO_USER = 'ViniPetter';
  const MARKERS_ON = false; // marcadores desligados: o cÃ³digo do floor Ã© sÃ³ a leitura (com o aprendizado dos testes)
  const LOGIN_ON = false; // pÃ¡gina de login desligada por enquanto: tudo liberado
  const CEO_PUBLIC_KEY = ''; // o CEO copia na aba "ceo" depois de criar a chave; vai aqui antes de compartilhar o app

  const store = {
    get(k) { try { const v = W.localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (_) { return null; } },
    set(k, v) { try { W.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } },
  };

  function loadRoomMaps(key) {
    const m = new Map();
    for (const [k, v] of Object.entries(store.get(key) || {})) m.set(Number(k.slice(1)), new Map(Object.entries(v)));
    return m;
  }
  function loadTaught() {
    const m = new Map();
    for (const [k, v] of Object.entries(store.get(TAUGHT_KEY) || {})) m.set(Number(k.slice(1)), new Map(Object.entries(v)));
    return m;
  }

  // CatÃ¡logo compacto (para guardar no navegador e para ir dentro do arquivo): uma oferta por linha,
  // "chave|pÃ¡gina|oferta|moedas" e, sÃ³ quando nÃ£o Ã© o padrÃ£o, "|pontos|tipo de ponto|quantidade|pacote".
  const KEY_SHORT = [['floor:', 'f'], ['wall:', 'w'], ['paint:', 'p']];
  function encodeCatalog(offers) {
    const out = [];
    for (const [k, o] of Object.entries(offers)) {
      const pre = KEY_SHORT.find(([long]) => k.startsWith(long));
      let line = `${pre ? pre[1] + k.slice(pre[0].length) : '=' + k}|${o.pageId}|${o.offerId}|${o.credits}`;
      if (o.points || (o.count || 1) !== 1 || o.bundle === false) { // o tipo de ponto sÃ³ importa com pontos
        line += `|${o.points || 0}|${o.points ? o.pointsType || 0 : 0}|${o.count || 1}|${o.bundle === false ? 0 : 1}`;
      }
      out.push(line);
    }
    return out.join('\n');
  }
  function decodeCatalog(text) {
    const offers = {};
    for (const line of String(text || '').split('\n')) {
      const f = line.split('|');
      if (f.length < 4) continue;
      const pre = KEY_SHORT.find(([, short]) => f[0][0] === short);
      const key = pre ? pre[0] + f[0].slice(1) : f[0][0] === '=' ? f[0].slice(1) : null;
      if (!key) continue;
      offers[key] = { pageId: +f[1], offerId: +f[2], credits: +f[3], points: +(f[4] || 0), pointsType: +(f[5] || 0),
        count: +(f[6] || 1), bundle: f[7] !== '0' };
    }
    return offers;
  }
  function loadCatalog() {
    const raw = store.get(CATALOG_KEY) || {};
    const offers = typeof raw.offers === 'string' ? decodeCatalog(raw.offers) : raw.offers || {};
    for (const o of Object.values(offers)) delete o.name; // versÃµes antigas guardavam o nome (nÃ£o Ã© usado)
    return { offers, missing: raw.missing || {}, pages: raw.pages || {} };
  }
  // No IndexedDB (o catÃ¡logo inteiro nÃ£o cabe no localStorage do hotel, que jÃ¡ estÃ¡ quase cheio); sem ele, no localStorage.
  const saveCatalog = () => {
    const data = { v: 2, offers: encodeCatalog(S.catalog.offers), missing: S.catalog.missing, pages: S.catalog.pages || {} };
    idbPut('catalogo', data).then(() => { try { W.localStorage.removeItem(CATALOG_KEY); } catch (_) { /* nada */ } })
      .catch(() => store.set(CATALOG_KEY, data));
  };

  // Mobis que mudam ao "usar" (luminÃ¡rias de vÃ¡rios tamanhos/coresâ€¦): o que o script observa de cada tipo.
  //   n: quantos estados ele tem ao usar (descoberto quando o estado dÃ¡ a volta para 0)
  //   max: o maior estado jÃ¡ visto + 1 (pelo menos isso de estados)
  //   h: estado â†’ altura (o "tamanho" de cada estado, para empilhar em cima)
  const STATES = store.get(STATES_KEY) || {};
  let statesTimer = null;
  const saveStatesSoon = () => { clearTimeout(statesTimer); statesTimer = setTimeout(() => store.set(STATES_KEY, STATES), 1500); };
  function noteState(it, withHeight = true) {
    if (!it || it.spriteId == null || !/^\d{1,2}$/.test(String(it.state ?? ''))) return;
    const e = STATES[it.spriteId] || (STATES[it.spriteId] = { n: null, max: 0, h: {} });
    const st = String(it.state);
    let changed = false;
    if (+st + 1 > (e.max || 0)) { e.max = +st + 1; changed = true; }
    if (withHeight && Number.isFinite(it.height) && e.h[st] !== it.height) { e.h[st] = it.height; changed = true; }
    if (changed) saveStatesSoon();
  }
  const statesOf = (spriteId) => STATES[spriteId] || null;

  const emptyRoom = () => ({ id: null, model: null, heightmap: null, wallHeight: null, paint: {}, thickness: null });

  const S = {
    room: emptyRoom(),
    floor: new Map(),
    wall: new Map(),
    owners: new Map(),
    roomInfo: new Map(),                                    // quarto â†’ { name, ownerId, ownerName, description }
    obras: store.get(OBRAS_KEY) || [],                      // seus quartos autorais registrados
    copyAlert: null,                                        // este quarto parece cÃ³pia de uma obra sua
    furni: { floor: new Map(), wall: new Map(), sources: [] },
    seen: { floorList: false, wallList: false },
    learned: {},
    stats: { sockets: 0, packets: 0, handled: 0, badFrames: 0 },
    recent: [],                                             // Ãºltimos pacotes recebidos [header, tamanho]
    ws: null,
    copy: store.get(COPY_KEY),                              // quarto guardado para colar
    catalog: loadCatalog(),                                  // ofertas vistas / nÃ£o vendidas
    heightMacro: (() => { // como o hotel muda a altura (aprendido)
      const m = loadMacro();
      if (m && !m.placeMode && /habblet/i.test((W.location && W.location.host) || '') && !m.migratedPlace) return null; // vira o modo do Habblet
      return m;
    })(),
    me: store.get(ME_KEY),                                  // vocÃª: { id, name } (para saber quais mobis sÃ£o seus)
    floorMacro: loadFloorMacro(),                           // como o seu :floor muda o nÃvel do piso (aprendido)
    floorObs: { stack: null, units: new Map(), live: new Set(), me: null, pre: null }, // o que se vÃª da altura do piso neste quarto
    markers: store.get(MARK_KEY) || {},                     // marcadores (sÃ³ no plugin): quarto â†’ [{ n: 'A', x, y }]
    markMode: null,                                         // 'map' = clique no mapa marca Â· 'game' = clique no jogo marca
    lastWalk: null,                                         // Ãºltimo clique para andar (para achar o seu boneco)
    lvCheck: null,                                          // Ãºltima conferÃªncia das alturas deste quarto
    floorWatch: null,                                       // observaÃ§Ã£o em andamento (aprender a altura)
    floorLearn: loadFloorLearn(),                           // alturas 0â€“10 aprendidas: como o hotel mostra cada uma
    lvLevel: 1,                                             // altura escolhida na tela de aprendizagem
    lvSel: null,                                            // quadrado selecionado no observador (os detalhes dele aparecem)
    lvPick: new Set(),                                      // quadrados selecionados para ensinar ("x,y")
    lvDrag: null,                                           // seleÃ§Ã£o sendo arrastada no mapa
    lvTaught: loadTaught(),                                 // quarto â†’ ("x,y" â†’ altura exata que vocÃª ensinou)
    roomPattern: loadRoomMaps(PATTERN_KEY),                 // quarto â†’ (nÃvel lido â†’ altura certa), do MARCADOR
    mkDrag: null,                                           // marcador sendo arrastado no mapa
    hideBare: store.get('copiadorDeQuarto.chaoSemMobi.v1') !== false, // quarto montado: chÃ£o sem mobi/sÃ³ sombra â†’ x
    chatBlock: store.get(CHAT_BLOCK_KEY) !== false,          // montando: o chat do quarto fica bloqueado (o console nÃ£o)
    useAdjust: true,                                        // cÃ³digo do floor com os seus ajustes (MARCADOR / primeiro piso)
    roomOffset: new Map(Object.entries(store.get(OFFSET_KEY) || {}).map(([k, v]) => [Number(k.slice(1)), v])), // quarto â†’ soma
    firstFloorNext: null,                                   // altura do primeiro piso para o prÃ³ximo quarto em que entrar
    rec: null,                                              // gravaÃ§Ã£o de pacotes enviados
    authMsg: '',                                            // mensagem da tela de login
    sticky: { z: null, clickOnly: null, comman: 0 },      // Ãºltima altura mandada com o comando
    up: { mode: 'off', z: null, seen: false, wantOff: 0 },  // :up no jogo (pelas respostas do hotel): off | on (altura z) | test
    mutedUntil: 0,                                          // mudo pelo anti-flood do hotel atÃ© (ms): o :up nÃ£o vai
    plan: null,
    log: [],
  };

  // ---------------------------------------------------------------- leitura binÃ¡ria

  const utf8 = new TextDecoder('utf-8');
  const strict8 = new TextDecoder('utf-8', { fatal: true });

  // Uma planta Ã© texto com uma linha por fileira: nÃveis '0'â€“'9', 'a'â€¦ e 'x' onde nÃ£o tem piso.
  function isHeightmap(s) {
    if (typeof s !== 'string' || s.length < 3 || !/^[0-9a-z\r\n]+$/i.test(s)) return false;
    const rows = s.split(/\r\n?|\n/).filter(Boolean);
    return rows.length >= 2 && rows.some((r) => /[^x]/i.test(r));
  }

  // Procura a planta em qualquer lugar do pacote (para hotÃ©is que mandam em outro formato ou com dados a mais).
  function scanHeightmap(body) {
    if (body.length < 8) return null;
    const dv = new DataView(body.buffer, body.byteOffset, body.byteLength);
    let best = null;
    for (let i = 0; i + 2 <= body.length; i++) {
      const n = dv.getUint16(i);
      if (n < 3 || i + 2 + n > body.length || (best && n <= best.map.length)) continue;
      let s;
      try { s = strict8.decode(body.subarray(i + 2, i + 2 + n)); } catch (_) { continue; }
      if (!isHeightmap(s)) continue;
      const wh = i >= 4 ? dv.getInt32(i - 4) : null;
      best = { map: s, wallHeight: wh != null && wh >= -1 && wh <= 15 ? wh : null };
    }
    return best;
  }
  const utf8enc = new TextEncoder();

  class Reader {
    constructor(u8) {
      this.u8 = u8;
      this.dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      this.p = 0;
    }
    need(n) { if (this.p + n > this.u8.length) throw new RangeError('fim do pacote'); }
    int() { this.need(4); const v = this.dv.getInt32(this.p); this.p += 4; return v; }
    short() { this.need(2); const v = this.dv.getInt16(this.p); this.p += 2; return v; }
    long() { this.need(8); const v = Number(this.dv.getBigInt64(this.p)); this.p += 8; return v; }
    byte() { this.need(1); return this.u8[this.p++]; }
    bool() {
      this.need(1);
      const b = this.u8[this.p++];
      if (b > 1) throw new RangeError('booleano invÃ¡lido');
      return b === 1;
    }
    str() {
      this.need(2);
      const n = this.dv.getUint16(this.p);
      this.p += 2;
      this.need(n);
      const s = utf8.decode(this.u8.subarray(this.p, this.p + n));
      this.p += n;
      return s;
    }
    get left() { return this.u8.length - this.p; }
  }

  function count(r, max = 20000) {
    const n = r.int();
    if (n < 0 || n > max) throw new RangeError('contagem invÃ¡lida ' + n);
    return n;
  }

  // Alguns emuladores mandam "0,5" em vez de "0.5".
  const num = (s) => parseFloat(String(s).replace(',', '.'));

  function reatuff(r) {
    const flags = r.int();
    const d = { type: flags & 0xff, state: '' };
    switch (d.type) {
      case 0: // legado: string simples
        d.state = r.str();
        break;
      case 1: { // mapa chave/valor
        const n = count(r, 1000);
        d.map = {};
        for (let i = 0; i < n; i++) { const k = r.str(); d.map[k] = r.str(); }
        d.state = d.map.state || '';
        break;
      }
      case 2: { // lista de strings
        const n = count(r, 1000);
        d.values = [];
        for (let i = 0; i < n; i++) d.values.push(r.str());
        d.state = d.values[0] || '';
        break;
      }
      case 3: // votaÃ§Ã£o
        d.state = r.str();
        d.result = r.int();
        break;
      case 4: // vazio
        break;
      case 5: { // lista de inteiros
        const n = count(r, 1000);
        d.values = [];
        for (let i = 0; i < n; i++) d.values.push(r.int());
        break;
      }
      case 6: { // placar (o do Habblet tem nome, colunas de variÃ¡vel e pontos em 8 bytes)
        d.state = r.str();
        d.name = r.str();
        d.scoreType = r.int();
        d.userColumn = r.str();
        d.scoreColumn = r.str();
        d.variableScoreType = r.int();
        d.clearType = r.int();
        const n = count(r, 1000);
        d.scores = [];
        for (let i = 0; i < n; i++) {
          const score = r.long();
          const m = count(r, 1000);
          const users = [];
          for (let j = 0; j < m; j++) users.push(r.str());
          d.scores.push({ score, users });
        }
        break;
      }
      case 7: // quebrÃ¡vel
        d.state = r.str();
        d.hits = r.int();
        d.target = r.int();
        break;
      default:
        throw new RangeError('stuffdata desconhecido ' + d.type);
    }
    if (flags & 256) { // raro limitado (LTD)
      d.limitedNumber = r.int();
      d.limitedTotal = r.int();
    }
    return d;
  }

  function readFloorItem(r) {
    const it = { id: r.int(), spriteId: r.int(), x: r.int(), y: r.int(), rot: r.int() };
    it.z = num(r.str());
    it.height = num(r.str());
    it.extra = r.int();
    it.stuff = reatuff(r);
    it.state = it.stuff.state;
    it.expires = r.int();
    it.usagePolicy = r.int();
    it.ownerId = r.int();
    if (it.spriteId < 0) it.classname = r.str();
    const ok = it.x >= 0 && it.x < 256 && it.y >= 0 && it.y < 256 &&
      it.rot >= 0 && it.rot < 8 && Number.isFinite(it.z) && Math.abs(it.z) < 10000;
    if (!ok) throw new RangeError('mobi de chÃ£o invÃ¡lido');
    return it;
  }

  const WALL_RE = /:w=(-?\d+),(-?\d+)\s+l=(-?\d+),(-?\d+)\s+([lr])/;

  function readWallItem(r) {
    const rawId = r.str();
    if (!/^-?\d+$/.test(rawId)) throw new RangeError('id de mobi de parede invÃ¡lido');
    const it = { id: parseInt(rawId, 10), spriteId: r.int(), location: r.str(), state: r.str() };
    it.expires = r.int();
    it.usagePolicy = r.int();
    it.ownerId = r.int();
    const m = WALL_RE.exec(it.location);
    if (m) it.pos = { wallX: +m[1], wallY: +m[2], localX: +m[3], localY: +m[4], side: m[5] };
    return it;
  }

  function readOwners(r) {
    const n = count(r, 10000);
    const owners = new Map();
    for (let i = 0; i < n; i++) { const id = r.int(); owners.set(id, r.str()); }
    return owners;
  }

  function readInventoryItem(r) {
    const it = { id: r.int(), type: r.str().toUpperCase(), ref: r.int(), spriteId: r.int(), category: r.int() };
    it.stuff = reatuff(r);
    it.state = it.stuff.state;
    r.bool(); r.bool(); r.bool(); r.bool(); // reciclÃ¡vel / negociÃ¡vel / agrupÃ¡vel / vendÃ¡vel
    it.expires = r.int();
    r.bool();                               // aluguel comeÃ§ou
    it.flatId = r.int();
    if (it.type === 'S') { r.str(); r.int(); }
    return it;
  }

  function readCatalogNode(r, depth) {
    if (depth > 30) throw new RangeError('catÃ¡logo profundo demais');
    const node = { visible: r.bool(), icon: r.int(), pageId: r.int(), name: r.str(), caption: r.str(), offerI: [], children: [] };
    const offers = count(r, 100000);
    for (let i = 0; i < offers; i++) node.offerI.push(r.int()); // ofertas da pÃ¡gina (o offerid da furnidata)
    const n = count(r, 10000);
    for (let i = 0; i < n; i++) node.children.push(readCatalogNode(r, depth + 1));
    return node;
  }

  function readOffer(r) {
    const o = { offerId: r.int(), name: r.str(), rent: r.bool(), credits: r.int(), points: r.int(), pointsType: r.int(), giftable: r.bool(), products: [] };
    const n = count(r, 200);
    for (let i = 0; i < n; i++) {
      const p = { type: r.str().toLowerCase() };
      if (p.type === 'b') {
        p.extra = r.str();
        p.count = 1;
      } else {
        p.spriteId = r.int();
        p.extra = r.str();
        p.count = r.int();
        p.limited = r.bool();
        if (p.limited) { p.limitedTotal = r.int(); p.limitedLeft = r.int(); }
      }
      o.products.push(p);
    }
    o.clubLevel = r.int();
    o.bundle = r.bool();
    o.isPet = r.bool();
    o.preview = r.str();
    return o;
  }

  const parsers = {
    roomReady: (r) => ({ model: r.str(), id: r.int() }),
    wiredTrigger: (r) => readWiredDef(r, 'wiredTrigger'),
    wiredAction: (r) => readWiredDef(r, 'wiredAction'),
    wiredCondition: (r) => readWiredDef(r, 'wiredCondition'),
    wiredAddon: (r) => readWiredDef(r, 'wiredAddon'),
    wireelector: (r) => readWiredDef(r, 'wireelector'),
    wiredVariable: (r) => readWiredDef(r, 'wiredVariable'),
    wireaved: () => ({}),
    wiredVars: (r) => {
      const d = { wiredId: r.int(), mode: r.int(), vars: [] };
      for (let n = count(r, 5000); n > 0; n--) {
        const v = { id: r.long(), type: r.int(), name: r.str() };
        r.bool(); r.bool(); r.bool();
        if (d.mode === 1) { r.int(); r.str(); } // de outro quarto: id e nome do quarto
        d.vars.push(v);
      }
      return d;
    },
    roomInfo: (r) => {
      r.bool(); // entrando no quarto (o mesmo pacote chega ao abrir as informaÃ§Ãµes de outro quarto)
      const id = r.int(), name = r.str(), ownerId = r.int(), ownerName = r.str();
      r.int(); r.int(); r.int(); // porta, usuÃ¡rios, mÃ¡ximo
      return { id, name, ownerId, ownerName, description: r.str() };
    },
    heightmap: (r) => {
      r.bool();
      const d = { wallHeight: r.int(), map: r.str() };
      if (!isHeightmap(d.map)) throw new RangeError('planta invÃ¡lida');
      return d;
    },
    heightmapScan: (r) => { const d = scanHeightmap(r.u8); if (!d) throw new RangeError('sem planta'); return d; },
    door: (r) => ({ x: r.int(), y: r.int(), dir: r.int() }),
    stackMap: (r) => {
      const w = r.int();
      const n = count(r, 128 * 128);
      if (w <= 0 || n % w) throw new RangeError('mapa de alturas invÃ¡lido');
      const values = [];
      for (let i = 0; i < n; i++) values.push(r.short());
      return { w, h: n / w, values };
    },
    stackUpdate: (r) => {
      const n = r.byte();
      const tiles = [];
      for (let i = 0; i < n; i++) tiles.push({ x: r.byte(), y: r.byte(), v: r.short() });
      return tiles;
    },
    unitStatus: (r) => {
      const n = count(r, 1000);
      const units = [];
      for (let i = 0; i < n; i++) {
        const u = { id: r.int(), x: r.int(), y: r.int(), z: num(r.str()) };
        r.int(); r.int(); // direÃ§Ãµes
        u.st = r.str();   // aÃ§Ãµes, ex.: "/mv 3,4,0.0/" ou "/sit 0.5/"
        units.push(u);
      }
      return units;
    },
    // SÃ³ o comeÃ§o de cada um importa (conta, nome, nÃºmero no quarto, posiÃ§Ã£o); o resto muda de hotel para hotel.
    units: (r) => {
      const out = [];
      try {
        const n = count(r, 1000);
        for (let i = 0; i < n; i++) {
          const u = { userId: r.int(), name: r.str() };
          r.str(); r.str(); // missÃ£o, visual
          u.id = r.int(); u.x = r.int(); u.y = r.int(); u.z = num(r.str());
          u.dir = r.int(); // direÃ§Ã£o
          u.type = r.int(); // 1 = pessoa, 2 = pet, 3/4 = bot
          out.push(u);
          if (u.type === 1) { r.str(); r.int(); r.int(); r.str(); r.str(); r.int(); r.bool(); }
          else if (u.type === 2) { r.int(); r.int(); r.str(); r.int(); for (let k = 0; k < 6; k++) r.bool(); r.int(); r.str(); }
          else if (u.type === 4) { r.str(); r.int(); r.str(); const k = count(r, 100); for (let j = 0; j < k; j++) r.short(); }
        }
      } catch (_) { /* formato diferente no fim: fica com o que deu para ler */ }
      return out;
    },
    unitRemove: (r) => parseInt(r.str(), 10),
    paint: (r) => ({ key: r.str(), value: r.str() }),
    thickness: (r) => ({ hideWalls: r.bool(), wall: r.int(), floor: r.int() }),
    floorList: (r) => {
      const owners = readOwners(r);
      const n = count(r);
      const items = [];
      for (let i = 0; i < n; i++) items.push(readFloorItem(r));
      return { owners, items };
    },
    floorAdd: (r) => { const it = readFloorItem(r); it.owner = r.str(); return it; },
    floorUpdate: readFloorItem,
    floorRemove: (r) => { const id = parseInt(r.str(), 10); r.bool(); r.int(); r.int(); return id; },
    itemData: (r) => ({ id: parseInt(r.str(), 10), stuff: reatuff(r) }),
    wallList: (r) => {
      const owners = readOwners(r);
      const n = count(r);
      const items = [];
      for (let i = 0; i < n; i++) items.push(readWallItem(r));
      return { owners, items };
    },
    wallAdd: (r) => { const it = readWallItem(r); it.owner = r.str(); return it; },
    wallUpdate: readWallItem,
    wallRemove: (r) => { const id = parseInt(r.str(), 10); r.int(); return id; },
    inventory: (r) => {
      const total = r.int();
      const fragment = r.int();
      const n = count(r, 100000);
      const items = [];
      for (let i = 0; i < n; i++) items.push(readInventoryItem(r));
      return { total, fragment, items };
    },
    catalogIndex: (r) => ({ root: readCatalogNode(r, 0) }),
    catalogPage: (r) => {
      const page = { pageId: r.int(), catalogType: r.str(), layout: r.str(), offers: [] };
      const images = count(r, 1000);
      for (let i = 0; i < images; i++) r.str();
      const texts = count(r, 1000);
      for (let i = 0; i < texts; i++) r.str();
      const n = count(r, 5000);
      for (let i = 0; i < n; i++) page.offers.push(readOffer(r));
      return page;
    },
    purchaseOk: () => ({}),
    purchaseError: (r) => ({ code: r.int() }),
    purchaseNotAllowed: (r) => ({ code: r.int() }),
    notEnoughBalance: () => ({}),
    limiteoldOut: () => ({}),
    notification: (r) => {
      const d = { type: r.str(), params: {} };
      try {
        const n = count(r, 50);
        for (let i = 0; i < n; i++) { const k = r.str(); d.params[k] = r.str(); }
      } catch (_) { /* aviso sem parÃ¢metros */ }
      return d;
    },
    flood: (r) => ({ secon: r.int() }),
    whisper: (r) => ({ index: r.int(), text: r.str() }),
    userInfo: (r) => ({ id: r.int(), name: r.str() }),
  };

  // O pacote sÃ³ Ã© aceito se o parser consumir exatamente todos os bytes.
  function parseExact(fn, body) {
    const r = new Reader(body);
    const out = fn(r);
    if (r.left !== 0) throw new RangeError('sobraram ' + r.left + ' bytes');
    return out;
  }

  // ---------------------------------------------------------------- estado do quarto

  function apply(kind, d) {
    if (/^(roomReady|floor)/.test(kind)) furniIdx = null;
    switch (kind) {
      case 'roomReady':
        S.floorObs = { stack: null, units: new Map(), live: new Set(), me: null, pre: null };
        S.lvCheck = null;
        if (BUIL.rec && BUIL.rec.roomId !== d.id) { BUIL.rec = null; pasteLog('ConstruÃ§Ã£o: gravaÃ§Ã£o parada (vocÃª trocou de quarto)'); }
        BUIL.pick = null;
        // Ao entrar (ou recarregar) o quarto, nada fica selecionado nem marcando.
        S.lvPick.clear();
        if (S.lajPrev) S.lajPrev.clear(); // as prÃ©vias do quarto anterior somem com ele
        S.lajMode = false;
        S.lvSel = null;
        S.lvDrag = null;
        S.mkDrag = null;
        S.markMode = null;
        S.room = emptyRoom();
        S.room.id = d.id;
        S.room.model = d.model;
        S.floor.clear();
        S.wall.clear();
        S.owners.clear();
        S.copyAlert = null;
        S.seen.floorList = S.seen.wallList = false;
        break;
      case 'heightmap':
        S.room.heightmap = d.map;
        S.room.planDerived = false;
        S.room.wallHeight = d.wallHeight;
        entryCopy('planta do hotel');
        requestDoorSoon();
        checkWatch();
        break;
      case 'stackMap':
        S.floorObs.stack = d;
        // Chegou antes dos mobis: copia na hora (confere quando os mobis chegarem se era o piso puro).
        if (!S.seen.floorList) S.floorObs.pre = { values: d.values.slice(), w: d.w, h: d.h, clean: null };
        derivePlan(); // antes da cÃ³pia: a planta deduzida mostra onde fica a porta
        if (!S.seen.floorList && S.room.planDerived) entryCopy('altura de empilhar antes dos mobis');
        checkWatch();
        break;
      case 'stackUpdate': {
        const st = S.floorObs.stack;
        if (!st) return;
        const taught = S.lvTaught.get(S.room.id);
        let stale = false;
        for (const t of d) {
          if (t.x >= st.w || t.y >= st.h) continue;
          st.values[t.y * st.w + t.x] = t.v;
          S.floorObs.live.add(t.y * st.w + t.x);
          const k = t.x + ',' + t.y;
          if (taught && taught.has(k) && !furniOn(t.x, t.y)) {
            const lv = decodeStack(t.v);
            if (isWholeLevel(lv) && lv !== taught.get(k)) { taught.delete(k); stale = true; }
          }
        }
        if (stale) saveTaught();
        derivePlan();
        checkWatch();
        break;
      }
      case 'units':
        for (const u of d) {
          S.floorObs.units.set(u.id, { ...S.floorObs.units.get(u.id), x: u.x, y: u.y, z: u.z, t: Date.now(), name: u.name, type: u.type });
          if (u.type === 1 && S.me && (u.userId === S.me.id || (S.me.name && u.name.toLowerCase() === S.me.name.toLowerCase()))) {
            S.floorObs.me = u.id;
            // Ao entrar, o seu boneco nasce na porta: guarda (o hotel sÃ³ informa a porta para o dono do quarto).
            if (!S.room.entry && S.room.id != null) S.room.entry = { x: u.x, y: u.y, dir: u.dir };
          }
        }
        break;
      case 'unitRemove':
        S.floorObs.units.delete(d);
        if (S.floorObs.me === d) S.floorObs.me = null;
        break;
      case 'unitStatus':
        for (const u of d) {
          S.floorObs.units.set(u.id, { ...S.floorObs.units.get(u.id), x: u.x, y: u.y, z: u.z, t: Date.now() });
          // Sem a lista de quem estÃ¡ no quarto: o seu boneco Ã© quem dÃ¡ o Ãºltimo passo atÃ© onde vocÃª clicou.
          const lw = S.lastWalk;
          if (S.floorObs.me == null && lw && Date.now() - lw.t < 20000 && u.st && u.st.includes(`mv ${lw.x},${lw.y},`)) S.floorObs.me = u.id;
        }
        break;
      case 'door':
        S.room.door = d;
        break;
      case 'roomInfo':
        S.roomInfo.set(d.id, d);
        if (d.id === S.room.id) scheduleRender();
        break;
      case 'paint':
        S.room.paint[d.key] = d.value;
        break;
      case 'thickness':
        S.room.thickness = d;
        break;
      case 'floorList':
      case 'wallList': {
        const target = kind === 'floorList' ? S.floor : S.wall;
        target.clear();
        d.owners.forEach((name, id) => S.owners.set(id, name));
        d.items.forEach((it) => target.set(it.id, it));
        if (kind === 'floorList') d.items.forEach((it) => noteState(it));
        S.seen[kind] = true;
        if (kind === 'floorList') checkCopiesSoon();
        break;
      }
      case 'floorAdd':
      case 'floorUpdate':
        if (S.floor.has(d.id)) d.prevZ = S.floor.get(d.id).z;
        if (!S.seen.floorList) return;
        if (kind === 'floorUpdate' && !S.floor.has(d.id)) return;
        if (d.owner) S.owners.set(d.ownerId, d.owner);
        S.floor.set(d.id, d);
        noteState(d);
        break;
      case 'floorRemove':
        S.floor.delete(d);
        break;
      case 'itemData': {
        const it = S.floor.get(d.id);
        if (!it) return;
        it.stuff = d.stuff;
        it.state = d.stuff.state;
        noteState(it, false); // aqui o hotel nÃ£o manda a altura nova
        break;
      }
      case 'wallAdd':
      case 'wallUpdate':
        if (!S.seen.wallList) return;
        if (kind === 'wallUpdate' && !S.wall.has(d.id)) return;
        if (d.owner) S.owners.set(d.ownerId, d.owner);
        S.wall.set(d.id, d);
        break;
      case 'wallRemove':
        S.wall.delete(d);
        break;
      case 'catalogPage':
        learnOffers(d);
        break;
      case 'flood': // o hotel deixou vocÃª mudo por N segundos (falou rÃ¡pido demais)
        S.mutedUntil = Date.now() + Math.max(0, d.secon) * 1000;
        break;
      case 'userInfo':
        if (d.id > 0 && /^[\w\-=?!@:.,]{1,40}$/.test(d.name)) setMe(d.id, d.name);
        break;
      case 'whisper':
        if (S.floorObs.me == null || d.index === S.floorObs.me) upFromWhisper(d.text);
        break;
    }
  }

  // A porta nÃ£o vem junto com a planta: pede ao hotel, como o editor de planta faz.
  let doorTimer = null;
  function requestDoorSoon() {
    clearTimeout(doorTimer);
    doorTimer = setTimeout(() => { try { if (connected()) send(OUT.FLOOR_DOOR); } catch (_) { /* ignorado */ } }, 300);
  }

  function setMe(id, name) {
    if (S.me && S.me.id === id && (S.me.name || !name)) return;
    S.me = { id, name: name || (S.me && S.me.id === id ? S.me.name : '') || '' };
    store.set(ME_KEY, S.me);
    restoreLogin();
  }

  // Mobi seu? (Sem saber quem Ã© vocÃª, considera todos seus, como antes.)
  const isMine = (o) => !S.me || o.ownerId === S.me.id;

  // ---------------------------------------------------------------- login, cargos e upgrade
  //
  // UsuÃ¡rio: entra com a conta do hotel (o script jÃ¡ sabe qual Ã©). A funÃ§Ã£o floor (planta, nÃveis,
  // :floor) sÃ³ funciona com upgrade: um cÃ³digo que o CEO gera para a conta do usuÃ¡rio, assinado com
  // a chave de CEO. O app confere a assinatura com a chave pÃºblica; sem a chave privada ninguÃ©m
  // consegue fazer um cÃ³digo. Obs.: como todo programa que roda no navegador, quem souber
  // programar pode editar a prÃ³pria cÃ³pia; isso segura o usuÃ¡rio comum.

  const ECA = { name: 'ECA', namedCurve: 'P-256' };
  const SIGN = { name: 'ECA', hash: 'SHA-256' };
  const b64e = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const b64ue = (buf) => b64e(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64ud = (s) => b64d(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  function subtle() {
    const c = W.crypto && W.crypto.subtle;
    if (!c) throw new Error('este navegador nÃ£o tem a criptografia necessÃ¡ria (use o Chrome ou o Firefox atualizado)');
    return c;
  }

  const emptyAuth = () => ({ logged: false, role: 'free', name: null, expires: 0, code: null });
  let AUTH = emptyAuth(); // fora do estado pÃºblico: nÃ£o dÃ¡ para virar CEO pelo console
  const canFloor = () => !LOGIN_ON || AUTH.logged &&
    (AUTH.role === 'ceo' || (AUTH.role === 'upgrade' && (!AUTH.expires || Date.now() < AUTH.expires)));
  function requireFloor() {
    if (!canFloor()) throw new Error('a funÃ§Ã£o floor Ã© sÃ³ para contas com upgrade: peÃ§a o cÃ³digo ao CEO e ative na tela de login');
  }

  let ceoPub = null;
  function ceoPublicKey() {
    if (!CEO_PUBLIC_KEY) return null;
    return ceoPub || (ceoPub = subtle().importKey('spki', b64d(CEO_PUBLIC_KEY), ECA, false, ['verify']));
  }

  // CÃ³digo de upgrade = dados (conta, cargo, validade) + assinatura do CEO.
  async function readCode(code) {
    const [p, sig] = String(code || '').trim().split('.');
    const key = ceoPublicKey();
    if (!p || !sig || !key) return null;
    try {
      if (!(await subtle().verify(SIGN, await key, b64ud(sig), utf8enc.encode(p)))) return null;
      return JSON.parse(utf8.decode(b64ud(p)));
    } catch (_) {
      return null;
    }
  }

  async function applyCode(code, strict) {
    const d = await readCode(code);
    const mine = ((S.me && S.me.name) || '').toLowerCase();
    const err = !d || d.r !== 'upgrade' ? 'cÃ³digo invÃ¡lido'
      : d.u !== mine ? `esse cÃ³digo Ã© da conta â€œ${d.u}â€, nÃ£o da sua (${mine || '?'})`
      : d.e && Date.now() > d.e ? 'esse cÃ³digo jÃ¡ venceu: peÃ§a outro ao CEO'
      : null;
    if (err) { if (strict) throw new Error(err); return false; }
    Object.assign(AUTH, { role: 'upgrade', expires: d.e || 0, code: String(code).trim() });
    return true;
  }

  // Entra de novo sozinho ao recarregar o hotel, se for a mesma conta.
  async function restoreLogin() {
    if (AUTH.role === 'ceo') return;
    const saved = store.get(LOGIN_KEY);
    const me = (S.me && S.me.name) || '';
    if (!saved || !me || saved.name.toLowerCase() !== me.toLowerCase()) {
      if (AUTH.logged) AUTH = emptyAuth(); // outra conta entrou no hotel
      scheduleRender();
      return;
    }
    AUTH = { ...emptyAuth(), logged: true, name: me };
    const code = (store.get(CODES_KEY) || {})[me.toLowerCase()];
    if (code) await applyCode(code, false);
    scheduleRender();
  }

  async function loginUser() {
    if (!S.me || !S.me.name) throw new Error('ainda nÃ£o sei qual Ã© a sua conta do hotel: recarregue o hotel');
    store.set(LOGIN_KEY, { name: S.me.name });
    await restoreLogin();
  }

  async function activateCode(code) {
    if (!S.me || !S.me.name) throw new Error('ainda nÃ£o sei qual Ã© a sua conta do hotel: recarregue o hotel');
    if (!CEO_PUBLIC_KEY) throw new Error('o upgrade ainda nÃ£o foi configurado pelo CEO neste app');
    if (!AUTH.logged || AUTH.role === 'ceo') {
      store.set(LOGIN_KEY, { name: S.me.name });
      AUTH = { ...emptyAuth(), logged: true, name: S.me.name };
    }
    await applyCode(code, true);
    const codes = store.get(CODES_KEY) || {};
    codes[S.me.name.toLowerCase()] = String(code).trim();
    store.set(CODES_KEY, codes);
    scheduleRender();
  }

  function logout() {
    store.set(LOGIN_KEY, null);
    ceoKey = null;
    AUTH = emptyAuth();
    scheduleRender();
  }

  // --- CEO: a chave privada fica sÃ³ neste navegador, protegida pela senha (PBKDF2 + AES-GCM).
  let ceoKey = null; // sÃ³ na memÃ³ria desta pÃ¡gina, nunca no estado pÃºblico do script
  const hasCeoKey = () => !!store.get(CEO_STORE_KEY);

  async function passKey(pass, salt) {
    const base = await subtle().importKey('raw', utf8enc.encode(String(pass)), 'PBKDF2', false, ['deriveKey']);
    return subtle().deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, base,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function ceoCreate(user, pass) {
    if (String(user).trim().toLowerCase() !== CEO_USER.toLowerCase()) throw new Error('usuÃ¡rio de CEO incorreto');
    if (String(pass).length < 6) throw new Error('use uma senha com pelo menos 6 caracteres');
    if (hasCeoKey()) throw new Error('jÃ¡ existe uma chave de CEO neste navegador: entre com a senha');
    const pair = await subtle().generateKey(ECA, true, ['sign', 'verify']);
    const pkcs8 = await subtle().exportKey('pkcs8', pair.privateKey);
    const pub = b64e(await subtle().exportKey('spki', pair.publicKey));
    const salt = W.crypto.getRandomValues(new Uint8Array(16));
    const iv = W.crypto.getRandomValues(new Uint8Array(12));
    const data = await subtle().encrypt({ name: 'AES-GCM', iv }, await passKey(pass, salt), pkcs8);
    store.set(CEO_STORE_KEY, { v: 1, pub, s: b64e(salt), i: b64e(iv), d: b64e(data) });
    return ceoLogin(user, pass);
  }

  async function ceoLogin(user, pass) {
    const rec = store.get(CEO_STORE_KEY);
    if (String(user).trim().toLowerCase() !== CEO_USER.toLowerCase() || !rec) {
      throw new Error(rec ? 'usuÃ¡rio ou senha incorretos' : 'nÃ£o hÃ¡ chave de CEO neste navegador: crie uma ou importe o backup');
    }
    let raw;
    try {
      raw = await subtle().decrypt({ name: 'AES-GCM', iv: b64d(rec.i) }, await passKey(pass, b64d(rec.s)), b64d(rec.d));
    } catch (_) {
      throw new Error('usuÃ¡rio ou senha incorretos');
    }
    ceoKey = await subtle().importKey('pkcs8', raw, ECA, false, ['sign']);
    AUTH = { ...emptyAuth(), logged: true, role: 'ceo', name: CEO_USER };
    scheduleRender();
    return { pub: rec.pub, inApp: CEO_PUBLIC_KEY === rec.pub };
  }

  const ceoInfo = () => { const rec = store.get(CEO_STORE_KEY); return rec ? { pub: rec.pub, inApp: CEO_PUBLIC_KEY === rec.pub } : null; };
  const ceoBackup = () => { const rec = store.get(CEO_STORE_KEY); if (!rec) throw new Error('nÃ£o hÃ¡ chave de CEO neste navegador'); return JSON.stringify(rec); };
  function ceoImport(text) {
    let rec;
    try { rec = JSON.parse(String(text).trim()); } catch (_) { rec = null; }
    if (!rec || !rec.pub || !rec.s || !rec.i || !rec.d) throw new Error('isso nÃ£o Ã© um backup de chave de CEO');
    store.set(CEO_STORE_KEY, rec);
  }
  function ceoForget() {
    store.set(CEO_STORE_KEY, null);
    if (AUTH.role === 'ceo') logout();
  }

  // Dar cargo: cÃ³digo de upgrade para a conta do hotel do usuÃ¡rio.
  async function issueCode(name, days) {
    if (!ceoKey || AUTH.role !== 'ceo') throw new Error('entre como CEO');
    const u = String(name || '').trim().toLowerCase();
    if (!u) throw new Error('digite a conta do hotel do usuÃ¡rio');
    const d = Number(days) || 0;
    const payload = { v: 1, u, r: 'upgrade', t: Date.now(), e: d > 0 ? Math.round(Date.now() + d * 86400000) : 0 };
    const p = b64ue(utf8enc.encode(JSON.stringify(payload)));
    const code = p + '.' + b64ue(await subtle().sign(SIGN, ceoKey, utf8enc.encode(p)));
    const hist = store.get(CEO_HIST_KEY) || [];
    hist.unshift({ u, e: payload.e, t: payload.t, code });
    store.set(CEO_HIST_KEY, hist.slice(0, 200));
    scheduleRender();
    return code;
  }

  function handled(kind, out, ws) {
    if (ws && (kind === 'roomReady' || kind === 'floorList')) S.ws = ws;
    S.stats.handled++;
    apply(kind, out);
    if (kind === 'floorList') checkPre();
    // Planta deduzida: mobis e avatares ajudam a achar o piso embaixo deles.
    if (S.room.planDerived && /^(floorList|floorAdd|floorUpdate|floorRemove|unitStatus)$/.test(kind)) {
      clearTimeout(derivePlan.timer);
      derivePlan.timer = setTimeout(() => { derivePlan(); scheduleRender(); }, 250);
    }
    notify(kind, out);
    scheduleRender();
  }

  // Para hotÃ©is com headers diferentes: reconhece a planta e as listas de mobis pelo formato.
  function tryLearn(header, body, ws) {
    if (!S.room.heightmap && !S.learned.heightmap) {
      const hm = scanHeightmap(body);
      if (hm) {
        ROUTES.set(header, 'heightmapScan');
        S.learned.heightmap = header;
        console.info(TAG, `header ${header} reconhecido como planta do quarto`);
        handled('heightmap', hm, ws);
        return;
      }
    }
    if (body.length < 40) return;
    for (const kind of ['floorList', 'wallList']) {
      if (S.seen[kind] || S.learned[kind]) continue;
      let out;
      try { out = parseExact(parsers[kind], body); } catch (_) { continue; }
      if (!out.items.length) continue;
      if (kind === 'wallList' && !out.items.every((it) => it.pos)) continue;
      ROUTES.set(header, kind);
      S.learned[kind] = header;
      console.info(TAG, `header ${header} reconhecido como ${kind}`);
      handled(kind, out, ws);
      return;
    }
  }

  function onPacket(header, body, ws) {
    S.stats.packets++;
    S.recent.push([header, body.length]); // sÃ³ nÃºmero e tamanho, para o diagnÃ³stico
    if (S.recent.length > 300) S.recent.shift();
    const kind = ROUTES.get(header);
    if (!kind) return tryLearn(header, body, ws);
    let out;
    try {
      out = LOOSE.has(kind) ? parsers[kind](new Reader(body)) : parseExact(parsers[kind], body);
    } catch (e) {
      if (kind === 'heightmap') { // formato diferente: procura a planta dentro do pacote
        const hm = scanHeightmap(body);
        if (hm) return handled('heightmap', hm, ws);
      }
      if (kind === 'floorList' || kind === 'wallList' || kind === 'inventory' || kind === 'heightmap') {
        console.warn(TAG, `nÃ£o consegui ler ${kind}:`, e.message);
      }
      return;
    }
    handled(kind === 'heightmapScan' ? 'heightmap' : kind, out, ws);
  }

  // ---------------------------------------------------------------- WebSocket

  function concat(a, b) {
    const out = new Uint8Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
  }

  // Cada pacote: [int32 tamanho][int16 header][corpo]. Um frame pode ter vÃ¡rios pacotes
  // ou sÃ³ um pedaÃ§o de um.
  function feed(st, chunk) {
    let buf = st.buf.length ? concat(st.buf, chunk) : chunk;
    let off = 0;
    while (buf.length - off >= 4) {
      const dv = new DataView(buf.buffer, buf.byteOffset + off);
      const len = dv.getInt32(0);
      if (len < 2 || len > 16 * 1024 * 1024) { // fluxo que nÃ£o Ã© o protocolo esperado (criptografado?)
        S.stats.badFrames++;
        st.buf = new Uint8Array(0);
        return;
      }
      if (buf.length - off - 4 < len) break;
      const header = dv.getInt16(4);
      try { onPacket(header, buf.subarray(off + 6, off + 4 + len), st.ws); } catch (e) { console.warn(TAG, e); }
      off += 4 + len;
    }
    st.buf = off ? buf.slice(off) : buf;
  }

  function watch(ws) {
    S.stats.sockets++;
    S.up = { mode: 'off', z: null, seen: S.up.seen, wantOff: 0 }; // conexÃ£o nova: o :up do jogo comeÃ§a desligado
    S.ws = ws;
    const st = { ws, buf: new Uint8Array(0), chain: Promise.resolve() };
    const nativeSend = ws.send;
    ws.send = function (data) {
      if (S.rec) { try { recordOut(data); } catch (_) { /* ignorado */ } }
      if (!ownSend) {
        let walk = null, chat = null;
        try { walk = walkOf(data); chat = null; } catch (_) { /* pacote invÃ¡lido */ }
      }
      return nativeSend.apply(this, arguments);
    };
  }
})();
