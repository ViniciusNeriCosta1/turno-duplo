/**
 * Turno Duplo 2 — versão Google Apps Script.
 *
 * Os dados ficam nesta planilha (abas Turnos, Abastecimentos, Organizze e Ajustes).
 * O token do Organizze fica nas Propriedades do script, nunca na página.
 *
 * Propriedades do script (Configurações do projeto → Propriedades do script):
 *   ORGANIZZE_EMAIL    e-mail de login do Organizze
 *   ORGANIZZE_TOKEN    token de https://app.organizze.com.br/configuracoes/api-keys
 *   ORGANIZZE_CONTAS   IDs das contas, separados por vírgula (obrigatório; sem ele, a sincronização lista as contas e os IDs)
 *   ORGANIZZE_CARTOES  IDs dos cartões, separados por vírgula (opcional; padrão: nenhum)
 *   ORGANIZZE_CATEGORIA_GANHO  nome da categoria de ganho (padrão: EAR)
 *   ORGANIZZE_CATEGORIA_GASTO  nome da categoria de gasto (padrão: carro)
 *
 * v1: entra só o que está na conta escolhida E nas categorias EAR (ganho) ou carro (gasto).
 * As tags uber, 99, indrive e particular servem só para separar o ganho por app.
 *
 * Primeira vez: rode a função `configurar` no editor (menu Executar).
 */

const APPS = ['uber', '99', 'indrive', 'particular'];
const MESES_SYNC = 3;
const ORG_BASE = 'https://api.organizze.com.br/rest/v2';

const CFG_PADRAO = {
  metaDia: 200, diasSemana: 5, parcela: 2200, seguro: 400, ipvaAno: 0, outros: 0,
  manutKm: 0.12, oleoIntervalo: 8000, oleoUltima: null,
};

const ABAS = {
  Turnos: ['data', 'odoIni', 'hIni', 'odoFim', 'hFim', 'pausa', 'corridas',
    'ganhoUber', 'ganho99', 'ganhoIndrive', 'ganhoParticular', 'obs', 'atualizadoEm'],
  Abastecimentos: ['id', 'data', 'odometro', 'litros', 'valor', 'cheio', 'atualizadoEm'],
  Organizze: ['id', 'data', 'mes', 'tipo', 'categoria', 'descricao', 'valor', 'tags', 'origem'],
  Ajustes: ['chave', 'valor'],
};
// Colunas guardadas como texto, para o Planilhas não transformar em data/hora.
const TEXTO = {
  Turnos: ['data', 'hIni', 'hFim', 'obs', 'atualizadoEm'],
  Abastecimentos: ['id', 'data', 'atualizadoEm'],
  Organizze: ['id', 'data', 'mes', 'tipo', 'categoria', 'descricao', 'tags', 'origem'],
  Ajustes: ['chave', 'valor'],
};
const GANHO_COL = { uber: 'ganhoUber', '99': 'ganho99', indrive: 'ganhoIndrive', particular: 'ganhoParticular' };

// ---------------------------------------------------------------- página

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Turno Duplo 2')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

// ---------------------------------------------------------------- planilha

function planilha_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Este script precisa estar ligado a uma planilha (Extensões → Apps Script).');
  return ss;
}

function aba_(nome) {
  const ss = planilha_();
  let sh = ss.getSheetByName(nome);
  const cols = ABAS[nome];
  if (!sh) {
    sh = ss.insertSheet(nome);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
    TEXTO[nome].forEach(function (c) {
      const i = cols.indexOf(c) + 1;
      sh.getRange(2, i, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    });
  }
  return sh;
}

function ler_(nome) {
  const sh = aba_(nome);
  const cols = ABAS[nome];
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const vals = sh.getRange(2, 1, n, cols.length).getValues();
  const tz = Session.getScriptTimeZone();
  const FMT = { data: 'yyyy-MM-dd', mes: 'yyyy-MM', hIni: 'HH:mm', hFim: 'HH:mm' };
  return vals.map(function (r, i) {
    const o = { _linha: i + 2 };
    cols.forEach(function (c, j) {
      let v = r[j];
      // Se o Planilhas converteu um texto em data/hora, volta para texto.
      if (v instanceof Date) v = Utilities.formatDate(v, tz, FMT[c] || "yyyy-MM-dd'T'HH:mm:ss");
      o[c] = v;
    });
    return o;
  }).filter(function (o) { return o[cols[0]] !== '' && o[cols[0]] !== null; });
}

function formatarTexto_(sh, nome, linha, qtd) {
  const cols = ABAS[nome];
  TEXTO[nome].forEach(function (c) { sh.getRange(linha, cols.indexOf(c) + 1, qtd, 1).setNumberFormat('@'); });
}

function linha_(nome, obj) {
  return ABAS[nome].map(function (c) {
    const v = obj[c];
    if (v === null || v === undefined) return '';
    return TEXTO[nome].indexOf(c) >= 0 ? String(v) : v;
  });
}

function upsert_(nome, chave, obj) {
  const sh = aba_(nome);
  const linhas = ler_(nome);
  const achada = linhas.filter(function (l) { return String(l[chave]) === String(obj[chave]); })[0];
  const row = linha_(nome, obj);
  const alvo = achada ? achada._linha : sh.getLastRow() + 1;
  formatarTexto_(sh, nome, alvo, 1);
  sh.getRange(alvo, 1, 1, row.length).setValues([row]);
}

function apagar_(nome, chave, valor) {
  const sh = aba_(nome);
  const achada = ler_(nome).filter(function (l) { return String(l[chave]) === String(valor); })[0];
  if (achada) sh.deleteRow(achada._linha);
}

function comLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

const n_ = function (v) { if (v === '' || v === null || v === undefined) return null; const x = Number(v); return isFinite(x) ? x : null; };
const t_ = function (v) { return v === null || v === undefined ? '' : String(v); };
const agora_ = function () { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ssXXX"); };

function lerAjuste_(chave, padrao) {
  const l = ler_('Ajustes').filter(function (x) { return x.chave === chave; })[0];
  if (!l || !l.valor) return padrao;
  try { return JSON.parse(l.valor); } catch (e) { return padrao; }
}
function salvarAjuste_(chave, valor) { upsert_('Ajustes', 'chave', { chave: chave, valor: JSON.stringify(valor) }); }

// ---------------------------------------------------------------- leitura (página)

function getDados() {
  const turnos = ler_('Turnos').map(function (r) {
    const g = {};
    APPS.forEach(function (a) { g[a] = n_(r[GANHO_COL[a]]) || 0; });
    return {
      data: t_(r.data), odoIni: n_(r.odoIni), hIni: t_(r.hIni) || null, odoFim: n_(r.odoFim), hFim: t_(r.hFim) || null,
      pausa: n_(r.pausa) || 0, corridas: n_(r.corridas) || 0, ganhos: g, obs: t_(r.obs),
    };
  });
  const abast = ler_('Abastecimentos').map(function (r) {
    return { id: t_(r.id), data: t_(r.data), odometro: n_(r.odometro), litros: n_(r.litros), valor: n_(r.valor), cheio: r.cheio === true || String(r.cheio).toUpperCase() === 'TRUE' };
  });
  const org = ler_('Organizze').map(function (r) {
    return { id: n_(r.id), data: t_(r.data), tipo: t_(r.tipo), categoria: t_(r.categoria), descricao: t_(r.descricao), valor: n_(r.valor) || 0, tags: t_(r.tags).split(',').map(function (s) { return s.trim(); }).filter(String), origem: t_(r.origem) };
  });
  const cfg = Object.assign({}, CFG_PADRAO, lerAjuste_('ajustes', {}));
  const sync = lerAjuste_('sync', null);
  return { turnos: turnos, abast: abast, org: org, cfg: cfg, sync: sync, planilha: planilha_().getUrl() };
}

// ---------------------------------------------------------------- escrita (página)

function salvarTurno(t) {
  if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(t.data)) throw new Error('Dia do turno inválido.');
  return comLock_(function () {
    const o = {
      data: t.data, odoIni: n_(t.odoIni), hIni: t.hIni || '', odoFim: n_(t.odoFim), hFim: t.hFim || '',
      pausa: n_(t.pausa) || 0, corridas: n_(t.corridas) || 0, obs: String(t.obs || '').slice(0, 200), atualizadoEm: agora_(),
    };
    APPS.forEach(function (a) { o[GANHO_COL[a]] = n_(t.ganhos && t.ganhos[a]) || 0; });
    upsert_('Turnos', 'data', o);
    return getDados();
  });
}

function apagarTurno(data) {
  return comLock_(function () { apagar_('Turnos', 'data', data); return getDados(); });
}

function salvarAbastecimento(a) {
  if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(a.data)) throw new Error('Data do abastecimento inválida.');
  return comLock_(function () {
    upsert_('Abastecimentos', 'id', {
      id: a.id || Utilities.getUuid().slice(0, 8), data: a.data, odometro: n_(a.odometro), litros: n_(a.litros),
      valor: n_(a.valor), cheio: !!a.cheio, atualizadoEm: agora_(),
    });
    return getDados();
  });
}

function apagarAbastecimento(id) {
  return comLock_(function () { apagar_('Abastecimentos', 'id', id); return getDados(); });
}

function salvarAjustes(c) {
  return comLock_(function () {
    const limpo = {};
    Object.keys(CFG_PADRAO).forEach(function (k) { limpo[k] = (k in c) ? n_(c[k]) : CFG_PADRAO[k]; });
    salvarAjuste_('ajustes', limpo);
    return getDados();
  });
}

// ---------------------------------------------------------------- Organizze

function propsOrganizze_() {
  const p = PropertiesService.getScriptProperties();
  const email = (p.getProperty('ORGANIZZE_EMAIL') || '').trim();
  const token = (p.getProperty('ORGANIZZE_TOKEN') || '').trim();
  if (!email || !token) throw new Error('Falta ORGANIZZE_EMAIL ou ORGANIZZE_TOKEN nas Propriedades do script.');
  const ids = function (k, padrao) { const v = p.getProperty(k); return (v === null ? padrao : v).split(',').map(function (s) { return Number(s.trim()); }).filter(function (x) { return x > 0; }); };
  return {
    email: email, token: token,
    contas: ids('ORGANIZZE_CONTAS', ''),
    cartoes: ids('ORGANIZZE_CARTOES', ''),
    catGanho: (p.getProperty('ORGANIZZE_CATEGORIA_GANHO') || 'EAR').trim(),
    catGasto: (p.getProperty('ORGANIZZE_CATEGORIA_GASTO') || 'carro').trim(),
  };
}

const norm_ = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase(); };

function orgGet_(cfg, path) {
  const resp = UrlFetchApp.fetch(ORG_BASE + path, {
    headers: {
      Authorization: 'Basic ' + Utilities.base64Encode(cfg.email + ':' + cfg.token),
      'User-Agent': 'TurnoDuplo (' + cfg.email + ')',
    },
    muteHttpExceptions: true,
  });
  const code = resp.getResponseCode();
  if (code === 401) throw new Error('O Organizze recusou o e-mail ou o token (erro 401). Confira as Propriedades do script.');
  if (code >= 400) throw new Error('Erro ' + code + ' do Organizze em ' + path + '.');
  return JSON.parse(resp.getContentText());
}

/** Busca os últimos meses no Organizze e regrava esses meses na aba Organizze. */
function sincronizarOrganizze() {
  const cfg = propsOrganizze_();
  const tz = Session.getScriptTimeZone();
  const hoje = new Date();
  const meses = [];
  for (let i = MESES_SYNC - 1; i >= 0; i--) meses.push(new Date(hoje.getFullYear(), hoje.getMonth() - i, 1));

  const nomes = {};
  const contas = orgGet_(cfg, '/accounts');
  contas.forEach(function (c) { nomes['c' + c.id] = c.name; });
  if (!cfg.contas.length) throw new Error('Falta ORGANIZZE_CONTAS nas Propriedades do script. Contas existentes: ' + contas.map(function (c) { return c.name + ' (' + c.id + ')'; }).join(', ') + '.');
  if (cfg.cartoes.length) {
    const cartoes = orgGet_(cfg, '/credit_cards');
    cartoes.forEach(function (c) { nomes['k' + c.id] = c.name; });
    cfg.cartoes.forEach(function (i) {
      if (!nomes['k' + i]) throw new Error('O cartão ' + i + ' não existe no Organizze. Cartões existentes: ' + cartoes.map(function (c) { return c.name + ' (' + c.id + ')'; }).join(', ') + '. Confira ORGANIZZE_CARTOES.');
    });
  }
  cfg.contas.forEach(function (i) { if (!nomes['c' + i]) throw new Error('A conta ' + i + ' não existe no Organizze. Confira ORGANIZZE_CONTAS.'); });

  // Categorias: ganho (EAR) e gasto (carro), pelo nome, sem diferenciar maiúsculas e acentos.
  const categorias = orgGet_(cfg, '/categories');
  const acharCat = function (nome) {
    const ids = categorias.filter(function (c) { return norm_(c.name) === norm_(nome); }).map(function (c) { return c.id; });
    if (!ids.length) throw new Error('Não achei a categoria "' + nome + '" no Organizze. Categorias existentes: ' + categorias.map(function (c) { return c.name; }).join(', '));
    return ids;
  };
  const idsGanho = acharCat(cfg.catGanho), idsGasto = acharCat(cfg.catGasto);

  const novos = [];
  meses.forEach(function (ini) {
    const fim = new Date(ini.getFullYear(), ini.getMonth() + 1, 0);
    const f = function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); };
    orgGet_(cfg, '/transactions?start_date=' + f(ini) + '&end_date=' + f(fim)).forEach(function (t) {
      let origem;
      if (t.credit_card_id) {
        if (cfg.cartoes.indexOf(t.credit_card_id) < 0) return;
        origem = nomes['k' + t.credit_card_id] || 'Cartão';
      } else {
        if (cfg.contas.indexOf(t.account_id) < 0) return;
        origem = nomes['c' + t.account_id] || 'Conta';
      }
      let tipo, categoria;
      if (idsGanho.indexOf(t.category_id) >= 0) { tipo = 'ganho'; categoria = cfg.catGanho; }
      else if (idsGasto.indexOf(t.category_id) >= 0) { tipo = 'gasto'; categoria = cfg.catGasto; }
      else return;
      // As tags só separam o ganho por app (uber, 99, indrive, particular).
      const tags = (t.tags || []).map(function (x) { return norm_(x.name); })
        .filter(function (x, i, arr) { return APPS.indexOf(x) >= 0 && arr.indexOf(x) === i; });
      novos.push({ id: String(t.id), data: t.date, mes: t.date.slice(0, 7), tipo: tipo, categoria: categoria, descricao: (String(t.description || '').trim().slice(0, 110) + (t.total_installments > 1 ? ' (' + t.installment + '/' + t.total_installments + ')' : '')), valor: t.amount_cents / 100, tags: tags.join(','), origem: origem });
    });
  });

  const chaves = meses.map(function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM'); });
  return comLock_(function () {
    const sh = aba_('Organizze');
    // Versão anterior da aba (sem tipo/categoria): reescreve o cabeçalho e descarta as linhas antigas.
    const cab = sh.getRange(1, 1, 1, ABAS.Organizze.length).getValues()[0].join('|');
    let migrou = false;
    if (cab !== ABAS.Organizze.join('|')) {
      const nAntigo = sh.getLastRow() - 1;
      if (nAntigo > 0) sh.getRange(2, 1, nAntigo, sh.getLastColumn()).clearContent();
      sh.getRange(1, 1, 1, ABAS.Organizze.length).setValues([ABAS.Organizze]).setFontWeight('bold');
      migrou = true;
    }
    const antigos = migrou ? [] : ler_('Organizze').filter(function (r) { return chaves.indexOf(t_(r.mes)) < 0; })
      .map(function (r) { const o = {}; ABAS.Organizze.forEach(function (c) { o[c] = r[c]; }); return o; });
    const todos = antigos.concat(novos).sort(function (a, b) { return (String(a.data) + a.id).localeCompare(String(b.data) + b.id); });
    const n = sh.getLastRow() - 1;
    if (n > 0) sh.getRange(2, 1, n, ABAS.Organizze.length).clearContent();
    if (todos.length) formatarTexto_(sh, 'Organizze', 2, todos.length);
    if (todos.length) sh.getRange(2, 1, todos.length, ABAS.Organizze.length).setValues(todos.map(function (o) { return linha_('Organizze', o); }));
    salvarAjuste_('sync', {
      em: agora_(), meses: chaves, total: novos.length, categorias: { ganho: cfg.catGanho, gasto: cfg.catGasto },
      origens: cfg.contas.map(function (i) { return nomes['c' + i] || String(i); }).concat(cfg.cartoes.map(function (i) { return nomes['k' + i] || String(i); })),
    });
    return getDados();
  });
}

/** Chamada pelo botão "Atualizar agora" da página: devolve erro legível em vez de exceção. */
function sincronizarPelaPagina() {
  try { return { ok: true, dados: sincronizarOrganizze() }; }
  catch (e) { return { ok: false, erro: String(e.message || e) }; }
}

// ---------------------------------------------------------------- instalação

/** Rode uma vez no editor: cria as abas, o gatilho diário das 6h e faz a primeira sincronização. */
function configurar() {
  Object.keys(ABAS).forEach(aba_);
  if (!lerAjuste_('ajustes', null)) salvarAjuste_('ajustes', CFG_PADRAO);
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (tr.getHandlerFunction() === 'sincronizarOrganizze') ScriptApp.deleteTrigger(tr);
  });
  ScriptApp.newTrigger('sincronizarOrganizze').timeBased().everyDays(1).atHour(6).create();
  const d = sincronizarOrganizze();
  Logger.log('Pronto. Gatilho diário criado (6h). Lançamentos do Organizze importados: ' + d.org.length);
}
