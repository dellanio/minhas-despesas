/* =====================================================================
   CONFIGURAÇÃO DO FIREBASE (opcional)
   Vem de firebase-config.js (fora do Git; modelo em firebase-config.example.js).
   Sem ele, o app funciona offline e a nuvem pode ser configurada em Mais › Nuvem.
   ===================================================================== */
const FIREBASE_CONFIG = (() => {
  const c = window.FIREBASE_CONFIG;
  return c && c.apiKey && c.projectId && c.appId && !String(c.apiKey).startsWith('COLE_') ? c : null;
})();

/* ================= utilidades ================= */
const $ = (s) => document.querySelector(s);
const KEY = 'minhas-despesas-v3';
const pad = (n) => String(n).padStart(2, '0');
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => toISO(new Date());
const thisMonth = () => today().slice(0, 7);
const shiftMonth = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const monthsBetween = (a, b) => { const [ay, am] = a.split('-').map(Number); const [by, bm] = b.split('-').map(Number); return (by - ay) * 12 + (bm - am); };
const daysIn = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const monthName = (ym, opt = { month: 'long' }) => { const [y, m] = ym.split('-').map(Number); return cap(new Date(y, m - 1, 1).toLocaleDateString('pt-BR', opt).replace('.', '')); };
const monthLabel = (ym) => ym.slice(0, 4) === thisMonth().slice(0, 4) ? monthName(ym) : `${monthName(ym, { month: 'short' })} ${ym.slice(0, 4)}`;
const num = (v) => Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const brl = (v) => `R$ ${num(v)}`;
const brlShort = (v) => v >= 1000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : Math.round(v).toLocaleString('pt-BR');
const r2 = (v) => Math.round(v * 100) / 100;
const sum = (a) => r2(a.reduce((s, e) => s + e.value, 0));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const buzz = () => { try { navigator.vibrate && navigator.vibrate(8); } catch (e) {} };
const dmy = (iso) => iso.split('-').reverse().join('/');
const dayLabel = (iso) => {
  if (iso === today()) return 'Hoje';
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (iso === toISO(y)) return 'Ontem';
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }).replace(/\./g, '');
};
const CHECK = '<svg class="i" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';

/* ================= categorias iniciais ================= */
const COLORS = ['#D4F56A', '#7C9CFF', '#FF8FB1', '#FFC857', '#5EE6C9', '#B892FF', '#FF8A5B', '#6FD3FF', '#5EE6A8', '#F7A8FF', '#E8D27A', '#A0A6B8'];
const EMOJIS = ['🏠', '🍽️', '🚌', '🚗', '💊', '📚', '🎬', '👨‍👩‍👧', '🧾', '💼', '👕', '✨', '🛒', '⛽', '✈️', '🐾', '💡', '📱', '🎁', '☕', '🍺', '🏋️', '🎮', '💇', '🔧', '💳', '💰', '💸', '📈', '🎓', '👶', '🧹'];
const SEED_CATS = [
  ['moradia', 'Moradia', '🏠', '#7C9CFF', 'despesa', ['Aluguel', 'Condomínio', 'Energia', 'Água', 'Gás', 'Internet', 'IPTU', 'Manutenção', 'Móveis e decoração']],
  ['alimentacao', 'Alimentação', '🍽️', '#D4F56A', 'despesa', ['Supermercado', 'Restaurante', 'Delivery', 'Padaria', 'Lanches', 'Feira']],
  ['transporte', 'Transporte', '🚌', '#6FD3FF', 'despesa', ['Uber/99', 'Ônibus/Metrô', 'Passagens', 'Bicicleta/Patinete']],
  ['carro', 'Carro', '🚗', '#FFC857', 'despesa', ['Combustível', 'Estacionamento', 'Pedágio', 'Manutenção', 'Seguro', 'IPVA/Licenciamento', 'Lavagem', 'Financiamento']],
  ['saude', 'Saúde', '💊', '#5EE6C9', 'despesa', ['Plano de saúde', 'Farmácia', 'Consultas', 'Exames', 'Dentista', 'Academia', 'Terapia']],
  ['educacao', 'Educação', '📚', '#B892FF', 'despesa', ['Escola', 'Faculdade', 'Cursos', 'Livros', 'Material escolar', 'Idiomas']],
  ['lazer', 'Lazer', '🎬', '#FF8FB1', 'despesa', ['Streaming', 'Cinema e shows', 'Bares', 'Viagens', 'Hobbies', 'Jogos']],
  ['familia', 'Família', '👨‍👩‍👧', '#FF8A5B', 'despesa', ['Filhos', 'Pets', 'Presentes', 'Mesada', 'Ajuda a familiares']],
  ['servicos', 'Serviços', '🧾', '#E8D27A', 'despesa', ['Celular', 'Assinaturas', 'Bancos e tarifas', 'Seguros', 'Diarista', 'Cabeleireiro/Estética']],
  ['trabalho', 'Trabalho', '💼', '#F7A8FF', 'despesa', ['Material de escritório', 'Equipamentos', 'Software', 'Coworking', 'Refeições', 'Deslocamento']],
  ['vestuario', 'Vestuário', '👕', '#7C9CFF', 'despesa', ['Roupas', 'Calçados', 'Acessórios', 'Lavanderia']],
  ['outros', 'Outros', '✨', '#A0A6B8', 'despesa', ['Diversos']],
  ['salario', 'Salário', '💰', '#5EE6A8', 'receita', ['Salário', '13º salário', 'Férias', 'Bônus']],
  ['renda-extra', 'Renda extra', '💸', '#D4F56A', 'receita', ['Freelance', 'Vendas', 'Aluguel recebido']],
  ['investimentos', 'Investimentos', '📈', '#6FD3FF', 'receita', ['Rendimentos', 'Dividendos']],
  ['outras-receitas', 'Outras receitas', '🎁', '#A0A6B8', 'receita', ['Reembolsos', 'Presentes', 'Diversos']],
];
const buildCats = () => SEED_CATS.map(([id, name, icon, color, type, subs]) => ({ id, name, icon, color, type, budget: 0, subs: subs.map((n) => ({ id: `${id}.${slug(n)}`, name: n })) }));

/* regras de palavras-chave: [categoria, subcategoria, regex] */
const CAT_RULES = [
  ['alimentacao', 'delivery', /ifood|rappi|ze delivery|aiqfome/i],
  ['alimentacao', 'supermercado', /mercado(?! ?livre|pago)|supermerc|atacad|assa[ií]|carrefour|p[aã]o de a[cç]|hortifr|a[cç]ougue|sacol[aã]o/i],
  ['alimentacao', 'padaria', /padaria|panific|confeit/i],
  ['alimentacao', 'restaurante', /restaur|burger|pizz|sushi|churrasc|bistr|outback|mc ?donald|subway|lanchon|grill|cozinha/i],
  ['transporte', 'uber-99', /uber|\b99\b|99app|99 ?pop|cabify|indriver/i],
  ['transporte', 'onibus-metro', /metr[oô]|[oô]nibus|bilhete [uú]nico|sptrans|riocard/i],
  ['transporte', 'passagens', /latam|gol linhas|azul linhas|rodovi[aá]ria|clickbus|buser/i],
  ['carro', 'combustivel', /posto|combust|shell|ipiranga|petrobr|br mania/i],
  ['carro', 'estacionamento', /estacion|estapar|parking|zona azul/i],
  ['carro', 'pedagio', /ped[aá]gio|sem parar|conectcar|veloe/i],
  ['carro', 'lavagem', /lava ?(jato|car|r[aá]pido)|lavagem/i],
  ['saude', 'farmacia', /farm|drogar|droga|raia|pacheco|panvel|drogasil|pague menos/i],
  ['saude', 'academia', /smart ?fit|academia|bluefit|bodytech|selfit|gympass|wellhub|totalpass/i],
  ['saude', 'exames', /laborat|fleury|lavoisier|exame/i],
  ['saude', 'dentista', /odonto|dentist/i],
  ['saude', 'consultas', /cl[ií]nica|hospital|m[eé]dic|consult/i],
  ['educacao', 'cursos', /udemy|alura|coursera|hotmart|curso/i],
  ['educacao', 'livros', /livraria|kindle|saraiva/i],
  ['lazer', 'streaming', /netflix|spotify|disney|hbo|\bmax\b|prime ?video|youtube|deezer|globoplay|paramount|crunchyroll/i],
  ['lazer', 'cinema-e-shows', /cinema|cinemark|ingresso|sympla|eventim|teatro|\bshow\b/i],
  ['lazer', 'bares', /\bbar\b|choperia|cervej|\bpub\b|boteco|adega/i],
  ['lazer', 'jogos', /steam|playstation|xbox|nintendo|epic games/i],
  ['lazer', 'viagens', /hotel|airbnb|booking|pousada|decolar|hurb/i],
  ['familia', 'pets', /pet ?shop|petz|cobasi|veterin/i],
  ['servicos', 'celular', /\bvivo\b|\bclaro\b|\btim\b|\boi\b/i],
  ['servicos', 'assinaturas', /google ?play|app ?store|play ?store|icloud|google ?one|canva|picpay/i],
  ['servicos', 'bancos-e-tarifas', /tarifa|anuidade|\biof\b|juros/i],
  ['servicos', 'cabeleireiro-estetica', /barbear|cabelei|sal[aã]o|est[eé]tica|manicure/i],
  ['moradia', 'energia', /enel|\blight\b|cemig|copel|celesc|coelba|energisa|neoenergia|equatorial/i],
  ['moradia', 'agua', /sabesp|cedae|copasa|sanepar|embasa|saneam/i],
  ['moradia', 'gas', /comg[aá]s|ultragaz|liquig[aá]s|naturgy/i],
  ['moradia', 'internet', /internet|\bnet\b|fibra/i],
  ['moradia', 'moveis-e-decoracao', /tok ?stok|etna|camicado|leroy|telha norte/i],
  ['vestuario', 'roupas', /renner|riachuelo|c&a|zara|shein|hering|marisa|youcom/i],
  ['vestuario', 'calcados', /centauro|netshoes|cal[cç]ado|arezzo|nike|adidas/i],
  ['trabalho', 'software', /google ?workspace|microsoft|adobe|notion|github|openai|chatgpt/i],
  ['outros', 'diversos', /amazon|mercado ?livre|magalu|magazine|shopee|aliexpress|americanas|casas bahia|kabum/i],
];

/* ================= estado ================= */
const SEED_LAYOUTS = [
  { id: 'nu-compra', bank: 'Nubank', name: 'Compra Nubank', active: true, kind: 'template', sender: '', required: 'compra', pattern: '{*}Compra{*}de {valor} em {loja}{*}', valueMode: 'parcela', hits: 0, seeded: true },
  { id: 'itau-compra', bank: 'Itaú', name: 'Compra Itaú', active: true, kind: 'template', sender: '', required: 'compra', pattern: '{*}Compra aprovada no cartao final {cartao} - {loja} {valor}{*}', valueMode: 'parcela', hits: 0, seeded: true },
];
const emptyState = () => ({ v: 3, cats: buildCats(), exps: [], recs: [], overrides: {}, merchants: {}, smsIgnored: [], layouts: SEED_LAYOUTS.map((x) => ({ ...x })), smsFailed: [], settings: { generic: true } });
/* ================= validação de dados externos (backup importado e Firestore) =================
   Tudo o que vem de fora passa por aqui antes de entrar no estado: ids, cores, datas e números com
   formato inválido são corrigidos, para que nenhum desses campos consiga levar HTML para a tela. */
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ID_KEYS = new Set(['id', 'catId', 'subId', 'recId', 'nativeId', 'layoutId']);
const NUM_KEYS = new Set(['value', 'total', 'budget', 'day', 'parcels', 'count', 'hits', 'smsTs', 'ts']);
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const cleanId = (v) => { const t = String(v ?? ''); return /^[\w.:-]{0,100}$/.test(t) ? t : t.replace(/[^\w.:-]/g, '_').slice(0, 100); };
const cleanColor = (v) => /^#[0-9a-f]{3,8}$/i.test(String(v)) ? v : '#5C6170';
const cleanIcon = (v) => Array.from(String(v ?? '').replace(/[<>&"'`]/g, '')).slice(0, 8).join('') || '❔';
const cleanNum = (v) => { if (typeof v === 'number' && Number.isFinite(v)) return v; const n = Number(v); return Number.isFinite(n) ? n : 0; };
function cleanItem(o) {
  if (!isObj(o)) return null;
  const out = {};
  for (const k of Object.keys(o)) {
    if (BAD_KEYS.has(k)) continue;
    let v = o[k];
    if (v != null) {
      if (ID_KEYS.has(k)) v = cleanId(v);
      else if (NUM_KEYS.has(k)) v = cleanNum(v);
      else if (k === 'color') v = cleanColor(v);
      else if (k === 'icon') v = cleanIcon(v);
      else if (k === 'date') v = /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? v : today();
      else if (k === 'startYm') v = /^\d{4}-\d{2}$/.test(String(v)) ? v : thisMonth();
      else if (k === 'endYm' || k === 'ym') v = v === '' || /^\d{4}-\d{2}$/.test(String(v)) ? v : '';
      else if (k === 'subs') v = Array.isArray(v) ? v.map(cleanItem).filter(Boolean) : [];
    }
    out[k] = v;
  }
  return out;
}
const cleanArr = (a) => Array.isArray(a) ? a.map(cleanItem).filter(Boolean) : [];
function cleanMap(m) {
  const out = {};
  if (isObj(m)) for (const k of Object.keys(m)) { if (BAD_KEYS.has(k)) continue; const v = cleanItem(m[k]); if (v) out[k] = v; }
  return out;
}
function sanitizeState(s) {
  s.cats = cleanArr(s.cats).filter((c) => c.id).map((c) => (Array.isArray(c.subs) ? c : { ...c, subs: [] }));
  s.exps = cleanArr(s.exps).map((e) => (e.date ? e : { ...e, date: today() }));
  s.recs = cleanArr(s.recs).map((r) => (r.startYm ? r : { ...r, startYm: thisMonth() }));
  s.layouts = Array.isArray(s.layouts) ? cleanArr(s.layouts) : SEED_LAYOUTS.map((x) => ({ ...x }));
  s.smsFailed = cleanArr(s.smsFailed);
  s.smsIgnored = cleanArr(s.smsIgnored);
  s.merchants = cleanMap(s.merchants);
  s.overrides = cleanMap(s.overrides);
  s.settings = isObj(s.settings) ? cleanItem(s.settings) : { generic: true };
  return s;
}
function migrate(s) { return sanitizeState(migrateRaw(s)); }
function migrateRaw(s) {
  if (s && s.v === 3) return { ...emptyState(), ...s, layouts: Array.isArray(s.layouts) ? s.layouts : SEED_LAYOUTS.map((x) => ({ ...x })), smsFailed: Array.isArray(s.smsFailed) ? s.smsFailed : [], settings: { generic: true, ...(s.settings || {}) } };
  const st = emptyState();
  if (!s) return st;
  const map = { c1: 'moradia', c2: 'alimentacao', c3: 'transporte', c4: 'lazer', c5: 'saude', c6: 'vestuario', c7: 'outros' };
  (s.cats || []).forEach((c) => {
    const t = st.cats.find((x) => x.id === map[c.id]);
    if (t) { if (c.budget) t.budget = c.budget; }
    else if (!st.cats.some((x) => x.name.toLowerCase() === String(c.name).toLowerCase())) st.cats.push({ ...c, type: 'despesa', subs: [] });
  });
  st.exps = (s.exps || []).map((e) => ({ ...e, type: 'despesa', catId: map[e.catId] || e.catId, subId: '' }));
  st.smsIgnored = s.smsIgnored || [];
  return st;
}
function load() {
  try {
    const raw = localStorage.getItem(KEY) || localStorage.getItem('minhas-despesas-v1');
    if (raw) { const s = JSON.parse(raw); if (s && Array.isArray(s.cats)) return migrate(s); }
  } catch (e) {}
  return emptyState();
}
let state = load();
if (!state.settings.reviewFrom) state.settings.reviewFrom = today(); // revisão só vale para o que for capturado daqui para frente
const ui = { tab: 'home', ym: thisMonth(), filter: 'all', q: '', catType: 'despesa', fixType: 'despesa', openCat: null };
let sheetCtx = null, lastDeleted = null, installEvt = null, renderTimer = null;

function saveLocal() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  try {
    if (typeof window.Android !== 'undefined' && Android.syncClassifierData) {
      Android.syncClassifierData(JSON.stringify(state.merchants || {}), JSON.stringify(state.cats || []));
    }
    if (typeof window.Android !== 'undefined' && Android.syncSnapshot) Android.syncSnapshot(JSON.stringify(buildSnapshot()));
  } catch (e) {}
}
function save() { saveLocal(); scheduleSync(); }

/* Resumo do mês enviado ao lado nativo (widget, alertas de orçamento e lembretes de contas em segundo plano). */
function buildSnapshot() {
  const ym = thisMonth(), list = entries(ym);
  const exps = list.filter(isExp), t = totalsBy(exps);
  const cats = catsOf('despesa').filter((c) => +c.budget > 0).map((c) => ({ id: c.id, name: c.name, budget: +c.budget, spent: r2(t[c.id] || 0) }));
  const bills = list.concat(entries(shiftMonth(ym, 1))).filter((e) => e.kind === 'rec' && isExp(e)).slice(0, 120)
    .map((e) => ({ id: e.id, desc: e.desc, value: e.value, date: e.date, paid: !!e.paid }));
  return { ym, total: sum(exps), income: sum(list.filter((e) => !isExp(e))), budget: r2(cats.reduce((a, c) => a + c.budget, 0)), cats, bills };
}
/* Aviso dentro do app quando o lançamento recém-criado leva a categoria a 80% ou 100% do orçamento. */
function budgetNote(catId, ym, added) {
  const c = catById(catId); if (!(+c.budget > 0)) return '';
  const spent = totalsBy(entries(ym).filter(isExp))[catId] || 0;
  const lvl = Features.crossedLevel(spent - added, spent, +c.budget);
  if (lvl === 100) return `⚠️ ${c.name} passou do orçamento: ${brl(spent)} de ${brl(c.budget)}`;
  if (lvl === 80) return `${c.name} já está em ${Math.round((spent / c.budget) * 100)}% do orçamento`;
  return '';
}

const catById = (id) => state.cats.find((c) => c.id === id) || { id, name: 'Sem categoria', icon: '❔', color: '#5C6170', budget: 0, subs: [], type: 'despesa' };
const subName = (catId, subId) => { if (!subId) return ''; const s = catById(catId).subs.find((x) => x.id === subId); return s ? s.name : ''; };
const catLabel = (catId, subId) => { const c = catById(catId); const s = subName(catId, subId); return s ? `${c.name} › ${s}` : c.name; };
const catsOf = (type) => state.cats.filter((c) => (c.type || 'despesa') === type);
const isExp = (e) => e.type !== 'receita';

/* ================= recorrências (fixas e parceladas) ================= */
function recOcc(ym) {
  const out = [];
  for (const r of state.recs) {
    const idx = monthsBetween(r.startYm, ym);
    if (idx < 0) continue;
    if (r.mode === 'parcelada' && idx >= r.parcels) continue;
    if (r.endYm && ym > r.endYm) continue;
    const key = `${r.id}|${ym}`;
    const o = state.overrides[key] || {};
    if (o.deleted) continue;
    let value = r.value;
    if (r.mode === 'parcelada' && idx === r.parcels - 1 && r.total) value = r2(r.total - r.value * (r.parcels - 1));
    if (o.value != null) value = o.value;
    out.push({
      id: 'r:' + key, kind: 'rec', recId: r.id, ym, type: r.type || 'despesa', mode: r.mode, idx,
      desc: r.desc + (r.mode === 'parcelada' ? ` (${idx + 1}/${r.parcels})` : ''), value,
      date: `${ym}-${pad(Math.min(r.day, daysIn(ym)))}`, catId: r.catId, subId: r.subId, paid: !!o.paid,
    });
  }
  return out;
}
const recEndYm = (r) => r.mode === 'parcelada' ? shiftMonth(r.startYm, r.parcels - 1) : r.endYm || null;
const recActiveIn = (r, ym) => monthsBetween(r.startYm, ym) >= 0 && (!recEndYm(r) || ym <= recEndYm(r));
function entries(ym) {
  return state.exps.filter((e) => e.date.slice(0, 7) === ym).map((e) => ({ ...e, kind: 'exp', type: e.type || 'despesa' })).concat(recOcc(ym));
}

/* ================= leitura de SMS e Push ================= */
const SMS_SKIP = /(recusad|negad|n[aã]o autoriz|n[aã]o aprovad|n[aã]o realizad|estorn|cancelad|devolu[cç]|reembols|voc[eê]\s+recebeu|recebeu\s+(?:um|uma|r\$|pix|transfer)|recebid[oa]\s+(?:pix|transfer|via\s+pix|em\s+conta)|(?:pix|transfer[eê]ncia|dep[oó]sito|valor|cr[eé]dito|dinheiro|cashback|sal[aá]rio)\s+recebid|cr[eé]dito em conta|dep[oó]sito|fatura|c[oó]digo|token|senha|bloquead|saldo\s+dispon|limite\s+dispon|extrato|pedido\s+(?:enviad|entreg)|saiu\s+para\s+entrega|motorista\s+a\s+caminho|cupom|cupons|oferta|promo[cç][aã]o|aproveite|a\s+partir\s+de|ganhe|gr[aá]tis|empr[eé]stimo|pr[eé]-aprovad|simule|concorra|sorteio|imperd[ií]vel|expira|s[oó]\s+hoje|pe[cç]a\s+seu|solicite|desconto\s+de|de\s+desconto|\boff\b|black\s+friday|no\s+carrinho)/i;
const SMS_BUY = /(compra|d[eé]bito|pagamento|pago\b|pagou|pix|transfer[eê]ncia|saque|aprovad|transa[cç][aã]o|lan[cç]amento|utiliza[cç][aã]o|movimenta[cç][aã]o|cobran[cç]a|cobrado|debitado|gasto|consumo|aquisi[cç][aã]o|pedido\s+(?:confirmad|realizad|efetuad|conclu[ií]d|finalizad|pago)|(?:viagem|corrida)\s+(?:finalizad|conclu[ií]d|encerrad|total)|sua\s+(?:viagem|corrida)|recibo|comprovante|nota\s+fiscal|assinatura|renova[cç][aã]o|recarga\s+(?:realizad|confirmad|efetuad|feita)|estacionamento|ped[aá]gio|valor\s+(?:pago|total|cobrado)|(?:visa|mastercard|elo|hipercard|amex)\b|cart[aã]o\s+(?:de\s+)?(?:cr[eé]dito|d[eé]bito)|final\s+\d{4}|[•*]{4}\s*\d{4})/i;
const SMS_AMT = /(?:R\$|\bBRL)\s*(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d+(?:\.\d{2})?)(?![\d,])/gi;
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s\-*\/.])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase());
const cleanName = (s) => titleCase(s.replace(/\s+/g, ' ').replace(/^[\s\-–:]+|[\s\-–:.,;]+$/g, '').slice(0, 40)).trim();
const isReadableSender = (f) => !!f && !/^\+?\d[\d\s-]*$/.test(f.trim());

function parseSms(text, ts, from = '') {
  if (!text) return null;
  let t = String(text).replace(/\s+/g, ' ').trim();
  if (SMS_SKIP.test(t) || !SMS_BUY.test(t)) return null;
  const sender = isReadableSender(from) ? from.trim() : '';
  if (sender && t.toLowerCase().startsWith(sender.toLowerCase() + ' - ')) {
    t = t.slice(sender.length + 3).trim();
  }
  let value = null, amtEnd = -1, m;
  SMS_AMT.lastIndex = 0;
  while ((m = SMS_AMT.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 30), m.index);
    if (/(limite|saldo|dispon)/i.test(before)) continue;
    const raw = m[1].includes(',') ? m[1].replace(/\./g, '').replace(',', '.') : m[1];
    value = parseFloat(raw); amtEnd = m.index + m[0].length; break;
  }
  if (!value || value <= 0) return null;
  let installments = null;
  const mXDe = t.match(/\b(\d{1,2})\s*x\s+de\s+(?:R\$|BRL)\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+(?:\.\d{2})?)/i);
  const mSlash = t.match(/parc(?:ela)?\s*(\d{1,2})\s*\/\s*(\d{1,2})\b/i);
  const mEmX = t.match(/(?:\bem|parcelad[oa]\s+em)\s*(\d{1,2})\s*x\b/i);
  if (mXDe) {
    const tot = +mXDe[1], per = moneyBR(mXDe[2]);
    if (tot >= 2 && tot <= 72 && per > 0) { installments = { current: 1, total: tot }; value = per; }
  } else if (mSlash) {
    const cur = +mSlash[1], tot = +mSlash[2];
    if (tot >= 2 && tot <= 72 && cur >= 1 && cur <= tot) { installments = { current: cur, total: tot }; }
  } else if (mEmX) {
    const tot = +mEmX[1];
    if (tot >= 2 && tot <= 72) { installments = { current: 1, total: tot }; value = r2(value / tot); }
  }
  const isPix = /\bpix\b|transfer[eê]ncia/i.test(t);
  const isSaque = /\bsaque\b/i.test(t);
  const after = t.slice(amtEnd);
  const STOP = '(?=\\s+(?:para o cart|para cart|no cart|no valor|por R\\$|de R\\$|R\\$|em \\d{1,2}\\s*x|parcelad|cart[aã]o|com o cart|com (?:visa|master|elo|amex|hiper)|final \\d|em \\d{1,2}\\/|dia \\d|[aà]s \\d|hoje|limite|saldo|foi )|(?:\\s*[.;,](?:\\s|$))|$)';
  let desc = null;
  const tries = [
    /local:?\s*([^,.;]+)/i,
    new RegExp('^\\s*(?:em|no|na|-|–|:)\\s+([^\\d\\s][^]*?)' + STOP, 'i'),
    new RegExp('^\\s+([A-Z][A-Z0-9*&\'.\\- ]{2,}?)' + STOP),
    /final \d{4}\s*[-–:]\s*(.+?)\s+(?:valor\s+)?(?:R\$|BRL)/i,
    /^([A-ZÀ-Ú0-9][^–\-:|]{1,40}?)\s*[-–:]\s*(?:R\$|BRL)\s*\d/i,
    new RegExp('estabelecimento:?\\s*([^]+?)' + STOP, 'i'),
    new RegExp('\\b(?:em|no|na)\\s+([A-Z0-9][A-Z0-9*&\'.\\- ]{2,}?)' + STOP),
    new RegExp('pedido\\s+(?:confirmad[oa]|realizad[oa]|feito)\\s+(?:em|no|na)\\s+([^]+?)' + STOP, 'i'),
  ];
  const BAD_DESC = /^(?:seu|sua|meu|minha|cart[aã]o|foi|aprovad|confirmad|realizad|efetuad|conclu|finaliz|valor|total|(?:o\s+|a\s+)?pedido|compra|pagamento|pix|novo|nova|visa|mastercard|elo|hipercard|sua\s+viagem|sua\s+corrida)\b/i;
  for (let i = 0; i < tries.length && !desc; i++) {
    const src = i === 1 || i === 2 ? after : t;
    const r = src.match(tries[i]);
    if (r && r[1] && /[a-zA-Z]{2}/.test(r[1]) && !BAD_DESC.test(r[1].trim())) desc = r[1];
  }
  if (!desc && (isPix || /\bpag(?:ou|o|amento)\b/i.test(t))) {
    const r = t.match(new RegExp('\\bpara\\s+([^]+?)' + STOP, 'i'));
    if (r && !BAD_DESC.test(r[1].trim())) desc = r[1];
  }
  const bank = guessBank(`${sender} ${t}`);
  const card = (t.match(/(?:final|[•*]{4})\s*(\d{4})/i) || [])[1] || '';
  if (desc) desc = cleanName(desc);
  if (!desc && sender) desc = cleanName(sender);
  const merchant = !!desc;
  if (!desc) desc = isSaque ? 'Saque' : isPix ? 'Pix enviado' : `Compra${bank ? ' ' + bank : ''}${card ? ' final ' + card : ''}`;
  else if (isPix && !/^pix/i.test(desc) && (!sender || desc.toLowerCase() !== sender.toLowerCase())) desc = 'Pix ' + desc;
  const base = new Date(ts || Date.now());
  let date = toISO(base);
  const dm = t.match(/(?:^|[^\d,/])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?![\d,/])/);
  if (dm && !/parc/i.test(t.slice(Math.max(0, dm.index - 10), dm.index + 1))) {
    const d = +dm[1], mo = +dm[2];
    let y = dm[3] ? (+dm[3] < 100 ? 2000 + +dm[3] : +dm[3]) : base.getFullYear();
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
      if (!dm[3] && new Date(y, mo - 1, d) - base > 2 * 864e5) y--;
      date = `${y}-${pad(mo)}-${pad(d)}`;
    }
  }
  return { value: r2(value), desc, date, bank, card, merchant, installments, kind: isSaque ? 'saque' : isPix ? 'pix' : 'compra' };
}

/* ================= layouts de SMS ================= */
const foldSMS = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const foldSMSLiteral = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').toLowerCase();
const escRE = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function guessBank(s) {
  const str = String(s || '');
  if (/nubank|nu pagamentos|\bnu\b/i.test(str)) return 'Nubank';
  if (/ita[uú]/i.test(str)) return 'Itaú';
  if (/banco inter|\binter\b/i.test(str)) return 'Inter';
  if (/bradesco/i.test(str)) return 'Bradesco';
  if (/santander/i.test(str)) return 'Santander';
  if (/banco do brasil|\bbb\b/i.test(str)) return 'Banco do Brasil';
  if (/caixa econ|caixa tem|\bcaixa\b/i.test(str)) return 'Caixa';
  if (/c6 ?bank|\bc6\b/i.test(str)) return 'C6 Bank';
  if (/picpay/i.test(str)) return 'PicPay';
  if (/mercado pago/i.test(str)) return 'Mercado Pago';
  if (/pagbank|pagseguro/i.test(str)) return 'PagBank';
  if (/btg/i.test(str)) return 'BTG';
  if (/\bxp\b/i.test(str)) return 'XP';
  if (/neon/i.test(str)) return 'Neon';
  if (/will ?bank/i.test(str)) return 'Will Bank';
  if (/sicredi/i.test(str)) return 'Sicredi';
  if (/sicoob/i.test(str)) return 'Sicoob';
  if (/google wallet|carteira do google|google pay/i.test(str)) return 'Google Wallet';
  if (/samsung wallet|samsung pay/i.test(str)) return 'Samsung Wallet';
  return '';
}
function moneyBR(raw) {
  if (!raw) return 0;
  let s = String(raw).replace(/R\$|\s/gi, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? r2(n) : 0;
}
function resolveDate(raw, text, ts) {
  const base = new Date(Number(ts) || Date.now());
  const src = String(raw || (String(text || '').match(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/) || [])[0] || '');
  const m = src.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (!m) return toISO(base);
  const d = +m[1], mo = +m[2]; let y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : base.getFullYear();
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return toISO(base);
  if (!m[3] && new Date(y, mo - 1, d) - base > 2 * 864e5) y--;
  return `${y}-${pad(mo)}-${pad(d)}`;
}
function templateRegex(pattern) {
  const names = { valor: 'R\\s*\\$\\s*(?:(?:\\d{1,3}(?:\\.\\d{3})*|\\d+),\\d{2}|\\d+\\.\\d{2})', loja: '[\\p{L}\\p{N}][\\p{L}\\p{N}* .&/#()_-]{1,60}', estabelecimento: '[\\p{L}\\p{N}][\\p{L}\\p{N}* .&/#()_-]{1,60}', data: '\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?', hora: '\\d{1,2}:\\d{2}', cartao: '(?:final\\s*)?\\d{4}', parcelas: '\\d{1,2}\\s*\\/\\s*\\d{1,2}' };
  const re = /\{(valor|loja|estabelecimento|data|hora|cartao|parcelas|\*)\}/gi;
  let src = '^', at = 0, m;
  while ((m = re.exec(pattern))) {
    const literal = foldSMSLiteral(pattern.slice(at, m.index));
    src += escRE(literal).replace(/\\\s+/g, '\\s+');
    const name = m[1].toLowerCase();
    src += name === '*' ? '[\\s\\S]*?' : `(?<${name}>${names[name] || '.+?'})`;
    at = m.index + m[0].length;
  }
  src += escRE(foldSMSLiteral(pattern.slice(at))).replace(/\\\s+/g, '\\s+');
  try { return new RegExp(src, 'iu'); } catch (e) { return null; }
}
function cleanMerchantSMS(raw) {
  const s = String(raw || '').replace(/ (?:para o |no seu |no |do )?cart[aã]o.*$/i, '').replace(/ final {4}.*$/i, '').replace(/[.;,:].*$/, '');
  return cleanName(s);
}
// Limites contra padrões que travam o app (ReDoS): padrão curto, sem repetição dentro de repetição,
// e só os primeiros caracteres da mensagem são analisados.
const MAX_PATTERN = 300, MAX_TEXT = 2000;
function unsafePatternReason(pattern, kind) {
  const s = String(pattern || '');
  if (s.length > MAX_PATTERN) return `O padrão pode ter no máximo ${MAX_PATTERN} caracteres.`;
  if (kind === 'regex' && /\((?:[^()\\]|\\.)*(?:[+*]|\{\d+,\d*\})(?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,\d*\})/.test(s)) return 'O padrão tem repetição dentro de repetição, como (a+)+, que pode travar o app.';
  if (kind === 'regex' && /\\[1-9]|\\k</.test(s)) return 'Referências a grupos anteriores (\\1, \\k<nome>) não são aceitas.';
  return '';
}
function applyLayout(layout, text, from = '', ts = Date.now()) {
  if (!layout || layout.active === false) return null;
  if (unsafePatternReason(layout.pattern, layout.kind === 'regex' ? 'regex' : 'template')) return null;
  text = String(text || '').slice(0, MAX_TEXT);
  if (layout.sender && !foldSMS(from).includes(foldSMS(layout.sender))) return null;
  if (layout.required && !foldSMS(text).includes(foldSMS(layout.required))) return null;
  let re;
  try { re = layout.kind === 'regex' ? new RegExp(layout.pattern, 'iu') : templateRegex(layout.pattern || ''); } catch (e) { return null; }
  if (!re) return null;
  const m = String(text || '').match(re); if (!m) return null;
  if (layout.kind === 'ignore') return { ignored: true, layoutId: layout.id };
  const g = m.groups || {};
  const rawVal = g.valor || (String(text).match(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+(?:\.\d{2})?)/i) || [])[0];
  const rawParc = g.parcelas || (String(text).match(/\b(\d{1,2})\s*\/\s*(\d{1,2})\b/) || [])[0];
  let value = moneyBR(rawVal); if (!(value > 0)) return null;
  const pm = String(rawParc || '').match(/(\d{1,2})\s*\/\s*(\d{1,2})/);
  const installments = pm && +pm[2] >= 2 && +pm[1] >= 1 && +pm[1] <= +pm[2] ? { current: +pm[1], total: +pm[2] } : null;
  if (installments && layout.valueMode === 'total') value = r2(value / installments.total);
  let desc = cleanMerchantSMS(g.loja || g.estabelecimento || '');
  const bank = layout.bank && layout.bank !== 'Geral' ? layout.bank : guessBank(`${from} ${text}`);
  const card = (String(g.cartao || (String(text).match(/final\s*(\d{4})/i) || [])[1] || '')).match(/\d{4}/)?.[0] || '';
  return { value, desc: desc || (bank ? `Compra ${bank}` : 'Compra'), date: resolveDate(g.data, text, ts), bank, card, merchant: !!desc, kind: /\bpix\b/i.test(text) ? 'pix' : /\bsaque\b/i.test(text) ? 'saque' : 'compra', installments, layoutId: layout.id };
}
function parseMessage(m) {
  const text = String(m.body || '').slice(0, MAX_TEXT * 2).replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT), from = String(m.from || '').slice(0, 100);
  if (!text || SMS_SKIP.test(text) || !SMS_BUY.test(text)) return { status: 'ignored' };
  const bank = guessBank(`${from} ${text}`);
  const layouts = (state.layouts || []).filter((x) => x.active !== false && (x.bank === 'Geral' || (bank && x.bank === bank) || (x.sender && foldSMS(from).includes(foldSMS(x.sender))))).slice().sort((a, b) => (a.bank === bank ? -1 : 0) - (b.bank === bank ? -1 : 0));
  for (const l of layouts) {
    const p = applyLayout(l, text, from, m.ts);
    if (p && p.ignored) return { status: 'ignored', layoutId: p.layoutId };
    if (p) return { status: 'parsed', parsed: p };
  }
  if (state.settings?.generic !== false) {
    const p = parseSms(text, m.ts, from);
    if (p) return { status: 'parsed', parsed: { ...p, bank: p.bank || bank, from, layoutId: 'generic', installments: p.installments || null } };
  }
  return { status: 'failed', reason: 'Nenhum layout reconheceu valor e estabelecimento.' };
}

/* ================= aprendizado de estabelecimentos ================= */
const STOPW = new Set(['ltda', 'me', 'eireli', 'sa', 'br', 'com', 'www', 'de', 'da', 'do', 'dos', 'das', 'e', 'sao', 'paulo', 'rio', 'janeiro', 'bh', 'comercio', 'pix', 'loja', 'filial']);
const merchantKey = (d) => String(d).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !STOPW.has(w)).slice(0, 3).join(' ');
function validCat(catId, subId) {
  const c = state.cats.find((x) => x.id === catId);
  if (!c) { const o = state.cats.find((x) => x.id === 'outros') || catsOf('despesa')[0]; return { catId: o.id, subId: '' }; }
  return { catId, subId: c.subs.some((s) => s.id === subId) ? subId : '' };
}
function guessCat(desc) {
  for (const [cat, sub, re] of CAT_RULES) if (re.test(desc) && state.cats.some((c) => c.id === cat)) return validCat(cat, `${cat}.${sub}`);
  return validCat('outros', 'outros.diversos');
}
function applyMerchant(key, exceptId) {
  const r = state.merchants[key]; if (!r) return 0;
  let n = 0;
  state.exps.forEach((e) => {
    if (e.mkey !== key || e.id === exceptId) return;
    if (e.catAuto !== false) { e.catId = r.catId; e.subId = r.subId; }
    if (r.alias) e.desc = r.alias;
    n++;
  });
  return n;
}

/* ================= ponte com o Android ================= */
const NATIVE = typeof window.Android !== 'undefined';
const smsSupported = () => { try { return !NATIVE || !Android.isSmsSupported || Android.isSmsSupported(); } catch (e) { return true; } };
const smsOn = () => { try { return NATIVE && smsSupported() && Android.hasSmsPermission(); } catch (e) { return false; } };
const notifOn = () => { try { return NATIVE && Android.hasNotificationAccess && Android.hasNotificationAccess(); } catch (e) { return false; } };
const postNotifOn = () => { try { return !NATIVE || !Android.hasPostNotificationsPermission || Android.hasPostNotificationsPermission(); } catch (e) { return true; } };
const smsHash = (s) => { let x = 0; for (const ch of String(s)) x = (x * 31 + ch.charCodeAt(0)) | 0; return (x >>> 0).toString(36); };
const sameSms = (a, h, ts) => a.smsHash === h && Math.abs((a.smsTs || 0) - ts) < 5 * 60 * 1000;
function guessCatForParsed(p) {
  let c = guessCat(p.desc);
  if (c.catId === 'outros' && p.from) {
    const fc = guessCat(p.from);
    if (fc.catId !== 'outros') c = fc;
  }
  return c;
}
function resolveMerchant(p, mode = 'count') {
  const key = p.merchant ? merchantKey(p.desc) : '';
  if (!key) { const cat = guessCatForParsed(p); return { key: '', cat, desc: p.desc }; }
  let r = state.merchants[key];
  if (!r && mode !== 'dry') {
    const g = guessCatForParsed(p);
    r = state.merchants[key] = { key, name: p.desc, alias: '', catId: g.catId, subId: g.subId, count: 0, confirmed: false };
  }
  if (!r) { const cat = guessCatForParsed(p); return { key, cat, desc: p.desc }; }
  if (mode === 'count') { r.count = (r.count || 0) + 1; r.lastSeen = Date.now(); }
  return { key, cat: validCat(r.catId, r.subId), desc: r.alias || p.desc };
}
const isGenericAutoDesc = (d, f, b) => !d || /^compra\b/i.test(d) || (f && d.toLowerCase() === String(f).trim().toLowerCase()) || (b && d.toLowerCase() === String(b).trim().toLowerCase());
function addFromSms(list) {
  let added = 0, failed = 0, pushCount = 0, smsCount = 0, updatedExisting = false;
  for (const m of list) {
    const body = String(m.body || ''), ts = Number(m.ts) || Date.now(), from = String(m.from || ''), pkg = String(m.pkg || ''), h = smsHash(body), src = m.source === 'push' ? 'push' : 'sms', nativeId = String(m.id || ''), docId = nativeId || uid();
    if (!body || state.exps.some((e) => e.id === docId || (nativeId && e.nativeId === nativeId) || sameSms(e, h, ts)) || state.recs.some((r) => r.id === docId || (nativeId && r.nativeId === nativeId) || sameSms(r, h, ts)) || state.smsIgnored.some((e) => (nativeId && e.nativeId === nativeId) || sameSms(e, h, ts))) continue;
    const result = parseMessage({ body, from, ts });
    if (result.status === 'ignored') continue;
    if (result.status === 'failed') {
      if (!state.smsFailed.some((f) => (nativeId && f.nativeId === nativeId) || sameSms(f, h, ts))) state.smsFailed.push({ id: docId, nativeId, smsHash: h, smsTs: ts, body: body.slice(0, 1000), from, pkg, source: src, bank: guessBank(`${from} ${body}`), reason: result.reason });
      failed++; continue;
    }
    const p = result.parsed;
    if (!p.from) p.from = from;
    const resolved = resolveMerchant(p, 'dry');

    // Deduplicacao por valor + janela curta (evita 2 lancamentos simultaneos de notificacoes duplas ou Carteira + Banco)
    const winMs = (x) => ((pkg && x.pkg === pkg) || (from && x.from === from)) ? 120000 : 90000;
    if (p.installments && p.installments.total > 1) {
      const dupRec = state.recs.find((r) => (r.source === 'sms' || r.source === 'push') && r.parcels === p.installments.total && Math.abs(r.value - p.value) < 0.005 && Math.abs((r.smsTs || 0) - ts) < winMs(r));
      if (dupRec) {
        if (isGenericAutoDesc(dupRec.desc, dupRec.from, dupRec.bank) && !isGenericAutoDesc(resolved.desc, from, p.bank)) {
          const counted = resolveMerchant(p, 'count');
          Object.assign(dupRec, { desc: counted.desc, catId: counted.cat.catId, subId: counted.cat.subId, mkey: counted.key });
          updatedExisting = true;
        }
        continue;
      }
    } else {
      const dupExp = state.exps.find((e) => (e.source === 'sms' || e.source === 'push') && Math.abs(e.value - p.value) < 0.005 && Math.abs((e.smsTs || 0) - ts) < winMs(e));
      if (dupExp) {
        if (isGenericAutoDesc(dupExp.desc, dupExp.from, dupExp.bank) && !isGenericAutoDesc(resolved.desc, from, p.bank)) {
          const counted = resolveMerchant(p, 'count');
          Object.assign(dupExp, { desc: counted.desc, catId: counted.cat.catId, subId: counted.cat.subId, mkey: counted.key });
          updatedExisting = true;
        }
        continue;
      }
    }

    const counted = resolveMerchant(p, 'count');
    state.smsFailed = state.smsFailed.filter((f) => !((nativeId && f.nativeId === nativeId) || sameSms(f, h, ts)));
    if (p.layoutId && p.layoutId !== 'generic') { const l = state.layouts.find((x) => x.id === p.layoutId); if (l) l.hits = (l.hits || 0) + 1; }
    if (p.installments && p.installments.total > 1) {
      const startYm = shiftMonth(p.date.slice(0, 7), -(p.installments.current - 1));
      state.recs.push({ id: docId, nativeId, type: 'despesa', desc: counted.desc, value: p.value, total: r2(p.value * p.installments.total), catId: counted.cat.catId, subId: counted.cat.subId, day: +p.date.slice(8), startYm, mode: 'parcelada', parcels: p.installments.total, endYm: null, source: src, bank: p.bank, layoutId: p.layoutId, smsHash: h, smsTs: ts, raw: body.slice(0, 400), from, pkg, mkey: counted.key });
    } else {
      state.exps.push({ id: docId, nativeId, type: 'despesa', desc: counted.desc, value: p.value, date: p.date, catId: counted.cat.catId, subId: counted.cat.subId, source: src, bank: p.bank, smsHash: h, smsTs: ts, raw: body.slice(0, 400), from, pkg, mkey: counted.key, catAuto: true, layoutId: p.layoutId });
    }
    if (src === 'push') pushCount++; else smsCount++;
    added++;
  }
  if (added || failed || updatedExisting) save();
  return { added, pushCount, smsCount };
}
function retryFailed(id) {
  const f = state.smsFailed.find((x) => x.id === id); if (!f) return false;
  const result = parseMessage(f);
  if (result.status === 'ignored') {
    state.smsIgnored.push({ smsHash: f.smsHash, smsTs: f.smsTs });
    state.smsFailed = state.smsFailed.filter((x) => x.id !== id); save(); return true;
  }
  if (result.status === 'parsed') { addFromSms([{ ...f, ts: f.smsTs }]); return !state.smsFailed.some((x) => x.id === id); }
  f.reason = result.reason; save(); return false;
}
function reparseExpense(id) {
  const e = state.exps.find((x) => x.id === id); if (!e || !e.raw) return false;
  const result = parseMessage({ body: e.raw, from: e.from || '', ts: e.smsTs || Date.now() });
  if (result.status !== 'parsed') return false;
  const p = result.parsed;
  if (!p.from) p.from = e.from || '';
  const resolved = resolveMerchant(p, 'nocount');
  Object.assign(e, { desc: resolved.desc, value: p.value, date: p.date, catId: resolved.cat.catId, subId: resolved.cat.subId, bank: p.bank, layoutId: p.layoutId, mkey: resolved.key, catAuto: true });
  if (p.layoutId && p.layoutId !== 'generic') { const l = state.layouts.find((x) => x.id === p.layoutId); if (l) l.hits = (l.hits || 0) + 1; }
  save(); return true;
}
function pullPending() {
  if (!NATIVE) return;
  let list = [];
  try { list = JSON.parse(Android.takePending() || '[]'); } catch (e) {}
  let before = state.smsFailed.length, res = list.length ? addFromSms(list) : { added: 0, pushCount: 0, smsCount: 0 }, n = res.added, failAdded = state.smsFailed.length - before;

  // Processa itens excluidos pelo botao 'Excluir' da notificacao do Android
  let dismissed = [];
  try { dismissed = JSON.parse((Android.takeDismissed && Android.takeDismissed()) || '[]'); } catch (e) {}
  let removedCount = 0;
  for (const d of dismissed) {
    const did = String(d.id || ''), dh = d.body ? smsHash(d.body) : '', dts = Number(d.ts) || Date.now();
    const matchItem = (x) => (did && x.nativeId === did) || (dh && sameSms(x, dh, dts));
    const expLen = state.exps.length, recLen = state.recs.length, failLen = state.smsFailed.length;
    state.exps = state.exps.filter((x) => !matchItem(x));
    state.recs = state.recs.filter((x) => !matchItem(x));
    state.smsFailed = state.smsFailed.filter((x) => !matchItem(x));
    if (state.exps.length !== expLen || state.recs.length !== recLen || state.smsFailed.length !== failLen) removedCount++;
    if (dh || did) state.smsIgnored.push({ nativeId: did, smsHash: dh, smsTs: dts });
  }
  if (removedCount || dismissed.length) save();

  // Verifica se o usuario tocou em 'Editar' na notificacao
  let editId = '';
  try { editId = (Android.takeEditTarget && Android.takeEditTarget()) || ''; } catch (e) {}

  if (n || failAdded || removedCount) {
    render();
    if (!editId) {
      if (removedCount && !n) toast('Lançamento excluído pela notificação');
      else if (n || failAdded) {
        const via = res.pushCount && res.smsCount ? 'SMS e Notificações' : res.pushCount ? 'Notificação' : 'SMS';
        toast(n ? `${n} despesa${n > 1 ? 's' : ''} lançada${n > 1 ? 's' : ''} (${via})${failAdded ? ` · ${failAdded} para revisar` : ''}` : `${failAdded} mensagem para revisar em Layouts`);
      }
    }
  }

  if (editId) {
    const exp = state.exps.find((x) => x.nativeId === editId);
    if (exp) {
      ui.ym = exp.date.slice(0, 7);
      render();
      openEntrySheet({ id: exp.id });
      return;
    }
    const rec = state.recs.find((x) => x.nativeId === editId);
    if (rec) {
      ui.ym = rec.startYm;
      render();
      openEntrySheet({ recId: rec.id });
      return;
    }
    const fail = state.smsFailed.find((x) => x.nativeId === editId);
    if (fail) {
      openFail(fail.id);
    }
  }
}
window.onNativeSms = pullPending;
let smsWasOn = smsOn();
let notifWasOn = notifOn();
window.onPermissionResult = () => {
  const on = smsOn();
  const non = notifOn();
  if (on === smsWasOn && non === notifWasOn) return;
  const firstSms = on && !smsWasOn;
  const firstNotif = non && !notifWasOn;
  smsWasOn = on; notifWasOn = non; render();
  if (sheetCtx && sheetCtx.type === 'settings') openSettings();
  if (firstSms) setTimeout(() => { if (confirm('Leitura de SMS ativada! Deseja importar as compras dos últimos 60 dias?')) actions['sms-import'](); }, 400);
  else if (firstNotif) toast('Captura de notificações ativada!');
};
window.handleBack = () => {
  if ($('#sheetWrap').classList.contains('open')) { closeSheet(); return 1; }
  if (SUBS.includes(ui.tab)) { go('mais'); return 1; }
  if (ui.tab !== 'home') { go('home'); return 1; }
  return 0;
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) pullPending(); });

/* ================= Firebase (Auth + Firestore) ================= */
const COLS = { exps: 'lancamentos', cats: 'categorias', recs: 'recorrentes', merchants: 'estabelecimentos', layouts: 'layoutsSms', smsFailed: 'smsNaoReconhecidos' };
const cloud = { fb: null, user: null, status: 'off', msg: '', unsub: [], synced: null, pushing: false, again: false, loaded: {}, lastSync: null, timer: null };
const FB_ERR = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.', 'auth/wrong-password': 'E-mail ou senha incorretos.', 'auth/user-not-found': 'Conta não encontrada.',
  'auth/email-already-in-use': 'Este e-mail já tem conta. Use “Entrar”.', 'auth/weak-password': 'A senha precisa ter pelo menos 6 caracteres.',
  'auth/invalid-email': 'E-mail inválido.', 'auth/network-request-failed': 'Sem conexão com a internet.', 'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
  'auth/operation-not-allowed': 'Ative o login por e-mail/senha no Firebase (Authentication › Sign-in method).',
  'auth/invalid-api-key': 'apiKey inválida na configuração.', 'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'apiKey inválida na configuração.',
  'permission-denied': 'Sem permissão no Firestore. Confira as regras de segurança.', 'unavailable': 'Firestore indisponível no momento (sem internet?).',
};
const fbMsg = (e) => FB_ERR[e && e.code] || (e && e.message) || 'Erro desconhecido.';
// Aceita só os campos de um firebaseConfig, no formato do Firebase e com domínio de login do próprio Firebase.
function cleanFbConfig(c) {
  if (!isObj(c)) return null;
  const str = (k) => (typeof c[k] === 'string' ? c[k].trim() : '');
  const out = { apiKey: str('apiKey'), authDomain: str('authDomain'), projectId: str('projectId'), storageBucket: str('storageBucket'), messagingSenderId: str('messagingSenderId'), appId: str('appId') };
  if (!/^AIza[\w-]{35}$/.test(out.apiKey)) return null;
  if (!/^[a-z0-9][a-z0-9-]{4,28}[a-z0-9]$/.test(out.projectId)) return null;
  if (!/^\d+:\d+:web:[0-9a-f]+$/.test(out.appId)) return null;
  if (!out.authDomain) out.authDomain = `${out.projectId}.firebaseapp.com`;
  if (!/^[a-z0-9-]+\.(firebaseapp\.com|web\.app)$/.test(out.authDomain)) return null;
  if (!/^[a-z0-9.-]+$/.test(out.storageBucket)) delete out.storageBucket;
  if (!/^\d+$/.test(out.messagingSenderId)) delete out.messagingSenderId;
  return out;
}
function getFbConfig() {
  try { const s = localStorage.getItem('md-fbcfg'); if (s) return cleanFbConfig(JSON.parse(s)); } catch (e) {}
  return cleanFbConfig(FIREBASE_CONFIG);
}
function parseFbConfig(text) {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const json = m[0].replace(/\/\/.*$/gm, '').replace(/([{,]\s*)([A-Za-z0-9_]+)\s*:/g, '$1"$2":').replace(/'/g, '"').replace(/,\s*}/g, '}');
    const c = JSON.parse(json);
    return c.apiKey && c.projectId && c.appId ? c : null;
  } catch (e) { return null; }
}
async function initFirebase() {
  const cfg = getFbConfig();
  if (!cfg || cloud.fb) return;
  cloud.status = 'loading'; refreshCloudUI();
  try {
    // SDK do Firebase empacotado no app (pacote oficial do npm, gerado por "npm run build:web").
    const { A, Au, F } = await import('./firebase-sdk.js');
    const app = A.initializeApp(cfg);
    // Só login por e-mail: sem o resolvedor de popup/redirect, o Auth não abre iframe nem carrega scripts do Google,
    // e a CSP pode bloquear qualquer iframe (a ponte Android ficaria exposta a ele).
    const auth = Au.initializeAuth(app, { persistence: [Au.indexedDBLocalPersistence, Au.browserLocalPersistence, Au.browserSessionPersistence] });
    const db = F.getFirestore(app);
    cloud.fb = { A, Au, F, app, auth, db };
    cloud.status = 'ready';
    Au.onAuthStateChanged(auth, onUser);
  } catch (e) {
    cloud.status = 'offline'; cloud.msg = 'Não foi possível iniciar o Firebase. Confira a configuração em Mais › Nuvem. O app segue funcionando no aparelho.';
    refreshCloudUI();
  }
}
/* Login com Google: só no app Android (seletor de contas do sistema). O ID de cliente web do projeto é
   descoberto pela própria API do Firebase e guardado; também pode vir de GOOGLE_WEB_CLIENT_ID em firebase-config.js. */
const googleAvailable = () => !!(NATIVE && Android.googleSignIn);
async function googleClientId() {
  const cfg = getFbConfig();
  const fixed = typeof GOOGLE_WEB_CLIENT_ID === 'string' ? GOOGLE_WEB_CLIENT_ID : '';
  const ok = (v) => /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(v || '');
  if (ok(fixed)) return fixed;
  const key = 'md-gclient-' + cfg.projectId;
  const saved = localStorage.getItem(key);
  if (ok(saved)) return saved;
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=' + encodeURIComponent(cfg.apiKey), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ providerId: 'google.com', continueUri: 'https://' + cfg.authDomain + '/__/auth/handler' }),
  });
  if (!r.ok) return '';
  const j = await r.json();
  const id = new URL(j.authUri || 'https://x/').searchParams.get('client_id');
  if (!ok(id)) return '';
  localStorage.setItem(key, id);
  return id;
}
window.onGoogleResult = async (idToken, err) => {
  if (err) return fbErr(err === 'cancelado' ? '' : err);
  try {
    fbErr('Entrando…');
    const { Au, auth } = cloud.fb;
    await Au.signInWithCredential(auth, Au.GoogleAuthProvider.credential(idToken));
    toast('Conectado à nuvem');
  } catch (e) { fbErr(e && e.code === 'auth/operation-not-allowed' ? 'Ative o login com Google no Firebase (Authentication › Sign-in method).' : fbMsg(e)); }
};
function onUser(u) {
  cloud.unsub.forEach((f) => f()); cloud.unsub = []; cloud.loaded = {};
  cloud.user = u;
  if (u) {
    try {
      const cfg = getFbConfig();
      const rt = u.refreshToken || (u.stsTokenManager && u.stsTokenManager.refreshToken) || '';
      if (NATIVE && Android.syncFirebaseAuth && cfg && rt) {
        Android.syncFirebaseAuth(cfg.apiKey, cfg.projectId, u.uid, rt);
      }
    } catch (e) {}
    try { cloud.synced = JSON.parse(localStorage.getItem('md-sync-' + u.uid) || 'null'); } catch (e) {}
    cloud.synced = cloud.synced || { exps: {}, cats: {}, recs: {}, merchants: {}, layouts: {}, smsFailed: {}, meta: '' };
    for (const k of Object.keys(COLS)) cloud.synced[k] = cloud.synced[k] || {};
    cloud.status = 'syncing'; startListeners();
  } else {
    try { if (NATIVE && Android.clearFirebaseAuth) Android.clearFirebaseAuth(); } catch (e) {}
    cloud.status = 'ready';
  }
  refreshCloudUI();
}
const userRef = (...p) => cloud.fb.F.doc(cloud.fb.db, 'users', cloud.user.uid, ...p);
const stableJSON = (o) => Array.isArray(o) ? `[${o.map(stableJSON).join(',')}]` : o && typeof o === 'object' ? `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stableJSON(o[k])}`).join(',')}}` : JSON.stringify(o);
/* 'raw' (texto original de SMS/notificação) fica só no aparelho: nunca vai para a nuvem e não entra no hash de sincronização. */
const noRaw = (o) => { if (!o || typeof o !== 'object' || !('raw' in o)) return o; const { raw, ...rest } = o; return rest; };
const hashObj = (o) => smsHash(stableJSON(noRaw(o)));
const plain = (o) => JSON.parse(JSON.stringify(noRaw(o)));
const safeId = (id) => String(id).replace(/\//g, '_');
function collItems(k) { return k === 'merchants' ? Object.values(state.merchants).map((o) => [safeId(o.key), o]) : state[k].map((o) => [safeId(o.id), o]); }
function persistSynced() { if (cloud.user) localStorage.setItem('md-sync-' + cloud.user.uid, JSON.stringify(cloud.synced)); }
function upsertLocal(k, id, data) {
  data = cleanItem(data); if (!data) return;
  if (k === 'merchants') { const mk = String(data.key || id); if (!BAD_KEYS.has(mk)) state.merchants[mk] = data; return; }
  if (k === 'exps' && state.recs.some((r) => safeId(r.id) === id)) return;
  if (k === 'recs') state.exps = state.exps.filter((e) => safeId(e.id) !== id);
  const arr = state[k]; const i = arr.findIndex((x) => safeId(x.id) === id);
  if (i >= 0) arr[i] = (arr[i].raw && !data.raw) ? { ...data, raw: arr[i].raw } : data; else arr.push(data);
}
function removeLocal(k, id) {
  if (k === 'merchants') { for (const key in state.merchants) if (safeId(key) === id) delete state.merchants[key]; return; }
  state[k] = state[k].filter((x) => safeId(x.id) !== id);
}
function localHash(k, id) {
  const item = k === 'merchants' ? Object.values(state.merchants).find((x) => safeId(x.key) === id) : state[k].find((x) => safeId(x.id) === id);
  return item ? hashObj(item) : null;
}
function startListeners() {
  const { F, db } = cloud.fb; const uidv = cloud.user.uid;
  for (const k of Object.keys(COLS)) {
    cloud.unsub.push(F.onSnapshot(F.collection(db, 'users', uidv, COLS[k]), (snap) => {
      let changed = false;
      const first = !cloud.loaded[k];
      if (first) {
        const remoteIds = new Set(snap.docs.map((d) => d.id));
        for (const id of Object.keys(cloud.synced[k])) {
          if (remoteIds.has(id)) continue;
          const local = localHash(k, id);
          if (local && local !== cloud.synced[k][id]) continue; // preserva alteração local ainda não sincronizada
          removeLocal(k, id); delete cloud.synced[k][id]; changed = true;
        }
      }
      snap.docChanges().forEach((ch) => {
        if (ch.doc.metadata.hasPendingWrites) return;
        const id = ch.doc.id;
        if (ch.type === 'removed') {
          if (localHash(k, id) === cloud.synced[k][id]) { removeLocal(k, id); delete cloud.synced[k][id]; changed = true; }
        } else {
          const data = ch.doc.data(); const local = localHash(k, id);
          if (cloud.synced[k][id] && local && local !== cloud.synced[k][id]) return; // conflito: preserva local e reenvia na próxima sincronização
          upsertLocal(k, id, data); cloud.synced[k][id] = hashObj(data); changed = true;
        }
      });
      cloud.loaded[k] = true;
      if (changed) { saveLocal(); persistSynced(); scheduleRender(); }
      afterLoad();
    }, onSyncError));
  }
  cloud.unsub.push(F.onSnapshot(userRef('meta', 'estado'), (d) => {
    if (d.exists() && !d.metadata.hasPendingWrites) {
      const raw = d.data() || {};
      const m = { overrides: cleanMap(raw.overrides), settings: isObj(raw.settings) ? cleanItem(raw.settings) : {}, smsIgnored: cleanArr(raw.smsIgnored) };
      state.overrides = { ...state.overrides, ...m.overrides };
      state.settings = { ...state.settings, ...m.settings };
      const seen = new Set(state.smsIgnored.map((x) => x.smsHash + x.smsTs));
      (m.smsIgnored || []).forEach((x) => { if (!seen.has(x.smsHash + x.smsTs)) state.smsIgnored.push(x); });
      cloud.synced.meta = hashObj(metaObj());
      saveLocal(); persistSynced(); scheduleRender();
    }
    cloud.loaded.meta = true; afterLoad();
  }, onSyncError));
}
function afterLoad() {
  if (Object.keys(COLS).every((k) => cloud.loaded[k]) && cloud.loaded.meta && cloud.status === 'syncing') { cloud.status = 'ok'; pushChanges(); refreshCloudUI(); }
}
function onSyncError(e) { cloud.status = 'erro'; cloud.msg = fbMsg(e); refreshCloudUI(); }
const metaObj = () => ({ overrides: state.overrides, smsIgnored: state.smsIgnored.slice(-300), settings: state.settings });
function scheduleSync() { if (!cloud.user) return; clearTimeout(cloud.timer); cloud.timer = setTimeout(pushChanges, 800); }
async function pushChanges() {
  if (!cloud.user || cloud.status === 'syncing') return;
  if (cloud.pushing) { cloud.again = true; return; }
  cloud.pushing = true;
  try {
    const { F, db } = cloud.fb; const ops = [];
    for (const k of Object.keys(COLS)) {
      const cur = new Map(collItems(k)); const prev = cloud.synced[k];
      for (const [id, o] of cur) { const h = hashObj(o); if (prev[id] !== h) ops.push({ k, id, o, h }); }
      for (const id of Object.keys(prev)) if (!cur.has(id)) ops.push({ k, id, del: true });
    }
    const meta = metaObj(); const mh = hashObj(meta);
    if (cloud.synced.meta !== mh) ops.push({ k: 'meta', o: meta, h: mh });
    for (let i = 0; i < ops.length; i += 400) {
      const chunk = ops.slice(i, i + 400); const b = F.writeBatch(db);
      chunk.forEach((op) => {
        const ref = op.k === 'meta' ? userRef('meta', 'estado') : F.doc(db, 'users', cloud.user.uid, COLS[op.k], op.id);
        op.del ? b.delete(ref) : b.set(ref, plain(op.o));
      });
      await b.commit();
      chunk.forEach((op) => { if (op.k === 'meta') cloud.synced.meta = op.h; else if (op.del) delete cloud.synced[op.k][op.id]; else cloud.synced[op.k][op.id] = op.h; });
      persistSynced();
    }
    cloud.status = 'ok'; cloud.msg = ''; cloud.lastSync = new Date();
  } catch (e) { onSyncError(e); }
  finally {
    cloud.pushing = false; refreshCloudUI();
    if (cloud.again) { cloud.again = false; setTimeout(pushChanges, 300); }
  }
}
function refreshCloudUI() {
  const d = $('#cloudDot');
  if (d) d.style.background = cloudColor();
  if (ui.tab === 'nuvem' && !document.activeElement?.matches('input,textarea')) render();
}
const cloudColor = () => !cloud.user ? 'var(--dim)' : cloud.status === 'erro' ? 'var(--danger)' : cloud.status === 'ok' ? 'var(--ok)' : 'var(--warn)';

/* ================= componentes ================= */
const amountHTML = (v) => { const [i, d] = num(v).split(','); return `<span class="cur">R$</span>${i}<small>,${d}</small>`; };
function txHTML(e, showDate = true) {
  const c = catById(e.catId); const inc = e.type === 'receita';
  const tags = [];
  if (e.source === 'sms') tags.push('<span class="badge">SMS</span>');
  else if (e.source === 'push') tags.push('<span class="badge">PUSH</span>');
  if (e.kind === 'rec') {
    tags.push(`<span class="badge b2">${e.mode === 'parcelada' ? 'PARCELA' : 'FIXA'}</span>`);
    tags.push(e.paid ? `<span class="badge ok">${inc ? 'RECEBIDO' : 'PAGO'}</span>` : `<span class="badge ${e.date < today() ? 'warn' : 'dim'}">${inc ? 'A RECEBER' : e.date < today() ? 'ATRASADA' : 'PENDENTE'}</span>`);
  }
  const sub = subName(e.catId, e.subId);
  return `<button class="tx" data-action="${e.kind === 'rec' ? 'open-occ' : 'edit-exp'}" data-id="${esc(e.id)}">
    <span class="cat-ico sm" style="--c:${esc(c.color)}">${esc(c.icon)}</span>
    <div class="tx-mid"><b>${esc(e.desc)}</b><small>${esc(sub || c.name)}${showDate ? ' · ' + esc(e.date.slice(8) + '/' + e.date.slice(5, 7)) : ''}${tags.join('')}</small></div>
    <span class="tx-amt ${inc ? 't-inc' : ''}">${inc ? '+' : '−'}${brl(e.value)}</span></button>`;
}
function billHTML(o) {
  return `<div class="bill"><button class="chk ${o.paid ? 'on' : ''}" data-action="toggle-paid" data-id="${esc(o.id)}" aria-label="${o.paid ? 'Desmarcar' : 'Marcar como pago'}" aria-pressed="${o.paid}">${CHECK}</button>${txHTML(o)}</div>`;
}
function catRowHTML(c, spent, total, action = 'filter-cat') {
  const pct = c.budget > 0 ? (spent / c.budget) * 100 : total ? (spent / total) * 100 : 0;
  const col = c.budget > 0 && pct > 100 ? 'var(--danger)' : c.budget > 0 && pct >= 80 ? 'var(--warn)' : c.color;
  let sub;
  if (!c.budget) sub = `<span>${Math.round(pct)}% do total</span><span>${c.subs.length} subcategorias</span>`;
  else if (pct > 100) sub = `<span>${Math.round(pct)}% de ${brl(c.budget)}</span><span class="t-danger">Excedeu ${brl(spent - c.budget)}</span>`;
  else sub = `<span>${Math.round(pct)}% de ${brl(c.budget)}</span><span class="${pct >= 80 ? 't-warn' : ''}">Restam ${brl(c.budget - spent)}</span>`;
  return `<button class="cat-row" data-action="${action}" data-id="${esc(c.id)}">
    <span class="cat-ico" style="--c:${esc(c.color)}">${esc(c.icon)}</span>
    <div class="cat-mid"><div class="cat-line"><span>${esc(c.name)}</span><span>${brl(spent)}</span></div>
    <div class="bar"><i style="width:${Math.min(pct, 100)}%;background:${esc(col)}"></i></div><div class="cat-sub">${sub}</div></div></button>`;
}
const totalsBy = (list) => list.reduce((t, e) => ((t[e.catId] = r2((t[e.catId] || 0) + e.value)), t), {});

/* ================= gráfico de evolução ================= */
function cumSeries(ym) {
  const n = daysIn(ym); const daily = Array(n).fill(0);
  entries(ym).filter(isExp).forEach((e) => { const d = +e.date.slice(8) - 1; if (d >= 0 && d < n) daily[d] += e.value; });
  let acc = 0; return daily.map((v) => (acc = r2(acc + v)));
}
let chart = null;
function chartHTML() {
  const ym = ui.ym, n = daysIn(ym), cur = cumSeries(ym), prev = cumSeries(shiftMonth(ym, -1));
  const tm = thisMonth();
  const last = ym === tm ? new Date().getDate() : ym < tm ? n : 0;
  const max = Math.max(cur[n - 1], prev[prev.length - 1], 1) * 1.12;
  const W = 320, H = 150, pl = 6, pr = 6, pt = 10, pb = 20;
  const x = (i) => pl + (i / (n - 1)) * (W - pl - pr);
  const y = (v) => pt + (1 - v / max) * (H - pt - pb);
  const path = (arr, a, b) => arr.slice(a, b + 1).map((v, j) => `${j ? 'L' : 'M'}${x(a + j).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const prevPath = path(prev.slice(0, n), 0, Math.min(prev.length, n) - 1);
  const solid = last > 0 ? path(cur, 0, last - 1) : '';
  const dashed = last < n ? path(cur, Math.max(last - 1, 0), n - 1) : '';
  const area = last > 0 ? `${solid}L${x(last - 1).toFixed(1)},${y(0)}L${x(0)},${y(0)}Z` : '';
  const grid = [0.33, 0.66, 1].map((f) => `<line x1="${pl}" x2="${W - pr}" y1="${y(max / 1.12 * f)}" y2="${y(max / 1.12 * f)}" stroke="rgba(255,255,255,.05)"/><text x="${W - pr}" y="${y(max / 1.12 * f) - 3}" text-anchor="end" fill="#5C6170" font-size="8" font-weight="700">${brlShort(max / 1.12 * f)}</text>`).join('');
  const xl = [1, 10, 20, n].map((d) => `<text x="${x(d - 1)}" y="${H - 5}" text-anchor="${d === 1 ? 'start' : d === n ? 'end' : 'middle'}" fill="#5C6170" font-size="9" font-weight="700">${d}</text>`).join('');
  chart = { n, cur, prev, x, y, def: last > 0 ? last - 1 : n - 1 };
  return `<section class="card chart-card sec">
    <div class="sec-h" style="margin-bottom:8px"><h2>Evolução no mês</h2><div class="lg"><span><i style="background:var(--accent)"></i>${monthName(ym, { month: 'short' })}</span><span><i style="background:#5C6170"></i>${monthName(shiftMonth(ym, -1), { month: 'short' })}</span></div></div>
    <div class="chart-info" id="chartInfo"></div>
    <svg id="evo" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução acumulada das despesas no mês">
      <defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D4F56A" stop-opacity=".28"/><stop offset="1" stop-color="#D4F56A" stop-opacity="0"/></linearGradient></defs>
      ${grid}
      <path d="${prevPath}" fill="none" stroke="#5C6170" stroke-width="1.6" stroke-dasharray="3 3"/>
      ${area ? `<path d="${area}" fill="url(#ga)"/>` : ''}
      ${dashed ? `<path d="${dashed}" fill="none" stroke="#D4F56A" stroke-opacity=".45" stroke-width="2" stroke-dasharray="4 4"/>` : ''}
      ${solid ? `<path d="${solid}" fill="none" stroke="#D4F56A" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
      <line id="guide" y1="${pt}" y2="${H - pb}" stroke="rgba(255,255,255,.18)" stroke-width="1"/>
      <circle id="mark" r="4.5" fill="#D4F56A" stroke="#0B0C10" stroke-width="2"/>
      ${xl}
    </svg>
    ${last < n && last > 0 ? '<p class="note" style="text-align:left;margin-top:4px">Linha tracejada: contas fixas e parcelas ainda por vir.</p>' : ''}
  </section>`;
}
function chartShow(i) {
  if (!chart) return;
  const { cur, prev, x, y } = chart;
  const g = $('#guide'), mk = $('#mark'), info = $('#chartInfo');
  if (!g) return;
  g.setAttribute('x1', x(i)); g.setAttribute('x2', x(i));
  mk.setAttribute('cx', x(i)); mk.setAttribute('cy', y(cur[i]));
  const pv = prev[Math.min(i, prev.length - 1)] || 0;
  const diff = pv ? Math.round(((cur[i] - pv) / pv) * 100) : null;
  info.innerHTML = `<b>${brl(cur[i])}</b><small>Acumulado até o dia ${i + 1}${diff === null ? '' : ` · ${diff > 0 ? '▲' : '▼'} ${Math.abs(diff)}% vs mês anterior (${brl(pv)})`}</small>`;
}
function mountChart() {
  const svg = $('#evo'); if (!svg || !chart) return;
  chartShow(chart.def);
  const pick = (ev) => {
    const rect = svg.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * 320;
    const i = Math.max(0, Math.min(chart.n - 1, Math.round(((px - 6) / 308) * (chart.n - 1))));
    chartShow(i);
  };
  svg.addEventListener('pointerdown', pick);
  svg.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType !== 'mouse') pick(e); else pick(e); });
  svg.addEventListener('pointerleave', () => chartShow(chart.def));
}

/* ================= telas ================= */
function monthStrip() {
  const cur = thisMonth();
  let from = shiftMonth(cur, -18), to = shiftMonth(cur, 6);
  if (ui.ym < from) from = ui.ym; if (ui.ym > to) to = ui.ym;
  const ms = []; for (let m = from; m <= to; m = shiftMonth(m, 1)) ms.push(m);
  return `<div class="mstrip" id="mstrip" role="tablist" aria-label="Selecionar mês">${ms.map((m) => `<button class="mchip ${m === ui.ym ? 'sel' : ''} ${m === cur ? 'now' : ''}" role="tab" aria-selected="${m === ui.ym}" data-action="set-month" data-ym="${m}"><b>${monthName(m, { month: 'short' })}</b><small>${m.slice(0, 4)}</small></button>`).join('')}</div>`;
}
function viewHome() {
  const needSms = smsSupported() && !smsOn();
  const needNotif = !notifOn();
  const banner = NATIVE && (needSms || needNotif) ? `<button class="banner" data-action="${needNotif ? 'notif-disclosure' : 'sms-enable'}"><span class="si">🔔</span><div><b>${needNotif ? 'Ative a leitura de Notificações' : 'Ative a leitura de SMS'}</b><small>${needNotif ? 'Capture compras de bancos, carteiras, delivery e mensagens' : 'Importe também SMS antigos dos últimos 60 dias'}</small></div></button>` : '';
  const nRev = pendingReview().length;
  const reviewBanner = nRev ? `<button class="banner" data-action="review"><span class="si">🔎</span><div><b>${nRev} lançamento${nRev > 1 ? 's' : ''} automático${nRev > 1 ? 's' : ''} para revisar</b><small>Confirme a categoria que o app entendeu</small></div></button>` : '';
  const failedBanner = state.smsFailed.length ? `<button class="banner" data-action="goto-sub" data-tab="layouts"><span class="si">⚠️</span><div><b>${state.smsFailed.length} SMS/Notificações para revisar</b><small>Ajuste o layout ou lance manualmente</small></div></button>` : '';
  if (!state.exps.length && !state.recs.length) {
    return monthStrip() + banner + failedBanner + reviewBanner + `<div class="empty card" style="padding:44px 22px"><div class="big">💸</div><h3>Comece a controlar seus gastos</h3>
      <p>Toque no <b>+</b> para lançar uma despesa, ou cadastre suas contas fixas e parcelas.</p>
      <div class="stack"><button class="btn btn-primary" data-action="add">Novo lançamento</button>
      <button class="btn btn-soft" data-action="new-fixa">Cadastrar despesa fixa</button>
      <button class="btn btn-soft" data-action="sample">Ver com dados de exemplo</button></div></div>`;
  }
  const list = entries(ui.ym);
  const exps = list.filter(isExp), incs = list.filter((e) => !isExp(e));
  const total = sum(exps), income = sum(incs), saldo = r2(income - total);
  const budget = catsOf('despesa').reduce((s, c) => s + (+c.budget || 0), 0);
  const prevTotal = sum(entries(shiftMonth(ui.ym, -1)).filter(isExp));
  const diff = prevTotal ? ((total - prevTotal) / prevTotal) * 100 : null;
  const ref = income || budget; const pct = ref ? (total / ref) * 100 : 0;
  const pend = list.filter((e) => e.kind === 'rec' && !e.paid && isExp(e));
  const t = totalsBy(exps);
  const cats = catsOf('despesa').filter((c) => t[c.id] || c.budget).sort((a, b) => (t[b.id] || 0) - (t[a.id] || 0));
  const bills = list.filter((e) => e.kind === 'rec').sort((a, b) => (a.paid - b.paid) || a.date.localeCompare(b.date));
  const recent = list.filter((e) => e.kind === 'exp').sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))).slice(0, 5);
  return monthStrip() + banner + failedBanner + reviewBanner + `
  <section class="hero">
    <div class="hero-top"><span class="eyebrow">Despesas em ${monthName(ui.ym).toLowerCase()}</span>${diff === null ? '' : `<span class="pill">${diff > 0 ? '▲' : '▼'} ${Math.abs(Math.round(diff))}% vs mês anterior</span>`}</div>
    <div class="hero-amount">${amountHTML(total)}</div>
    ${ref ? `<div class="hbar ${pct > 100 ? 'over' : ''}"><i style="width:${Math.min(pct, 100)}%"></i></div>` : ''}
    <div class="hero-foot"><span>${income ? `${Math.round(pct)}% da receita` : budget ? `${Math.round(pct)}% do orçamento` : 'Cadastre receitas ou orçamentos'}</span><span>${ref ? (total > ref ? 'Excedeu ' + brl(total - ref) : 'Sobram ' + brl(ref - total)) : ''}</span></div>
  </section>
  <div class="stats">
    <button class="stat" data-action="filter-type" data-v="receita"><small>Receitas</small><b class="t-inc">${brl(income)}</b></button>
    <div class="stat"><small>Saldo</small><b class="${saldo < 0 ? 't-danger' : ''}">${saldo < 0 ? '−' : ''}${brl(saldo)}</b></div>
    <button class="stat" data-action="go" data-tab="fixas"><small>A pagar</small><b class="${pend.length ? 't-warn' : ''}">${brl(sum(pend))}</b></button>
  </div>
  ${chartHTML()}
  ${bills.length ? `<section class="sec"><div class="sec-h"><h2>Contas do mês</h2><button class="link" data-action="go" data-tab="fixas">Gerenciar</button></div>
    <div class="card">${bills.slice(0, 6).map(billHTML).join('')}</div></section>` : ''}
  <section class="sec"><div class="sec-h"><h2>Por categoria</h2><button class="link" data-action="goto-sub" data-tab="relatorios">Relatórios</button></div>
    <div class="card">${cats.length ? cats.map((c) => catRowHTML(c, t[c.id] || 0, total)).join('') : '<div class="empty"><p style="margin:0">Nenhuma despesa neste mês.</p></div>'}</div></section>
  <section class="sec"><div class="sec-h"><h2>Recentes</h2>${list.length ? '<button class="link" data-action="see-all">Ver tudo</button>' : ''}</div>
    <div class="card">${recent.length ? recent.map((e) => txHTML(e)).join('') : `<div class="empty"><p style="margin:0">Nenhum lançamento avulso em ${monthName(ui.ym).toLowerCase()}.</p></div>`}</div></section>`;
}

function viewExtrato() {
  const f = (id, label) => `<button class="chip" data-action="chip" data-id="${esc(id)}" aria-pressed="${ui.filter === id}">${label}</button>`;
  return `<label class="search"><svg class="i" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
    <input id="q" type="search" placeholder="Buscar lançamento" value="${esc(ui.q)}" autocomplete="off" aria-label="Buscar lançamento" /></label>
  <div class="chips" id="chips">${f('all', 'Todos')}${f('t:despesa', 'Despesas')}${f('t:receita', 'Receitas')}${f('k:rec', 'Fixas e parcelas')}${f('k:sms', 'SMS / Push')}
    ${state.cats.map((c) => f(c.id, `${esc(c.icon)} ${esc(c.name)}`)).join('')}</div><div id="txList"></div>`;
}
function renderTxList() {
  const el = $('#txList'); if (!el) return;
  const q = ui.q.trim().toLowerCase(); const fl = ui.filter;
  const list = entries(ui.ym).filter((e) => fl === 'all' || (fl === 't:despesa' && isExp(e)) || (fl === 't:receita' && !isExp(e)) || (fl === 'k:rec' && e.kind === 'rec') || (fl === 'k:sms' && (e.source === 'sms' || e.source === 'push')) || e.catId === fl)
    .filter((e) => !q || e.desc.toLowerCase().includes(q) || catLabel(e.catId, e.subId).toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
  if (!list.length) { el.innerHTML = `<div class="empty"><div class="big">🧾</div><h3>Nada por aqui</h3><p>${q || fl !== 'all' ? 'Nenhum lançamento corresponde ao filtro.' : 'Nenhum lançamento neste mês.'}</p></div>`; return; }
  const groups = {}; list.forEach((e) => (groups[e.date] = groups[e.date] || []).push(e));
  const ex = sum(list.filter(isExp)), inc = sum(list.filter((e) => !isExp(e)));
  el.innerHTML = `<div class="sum-line"><small>${list.length} lançamento${list.length > 1 ? 's' : ''}</small><span>${inc ? `<b class="t-inc">+${brl(inc)}</b> &nbsp;` : ''}<b>−${brl(ex)}</b></span></div>` +
    Object.keys(groups).map((d) => { const g = groups[d]; const net = r2(sum(g.filter((e) => !isExp(e))) - sum(g.filter(isExp)));
      return `<div class="day-h"><span>${dayLabel(d)}</span><span>${net >= 0 ? '+' : '−'}${brl(net)}</span></div><div class="card">${g.map((e) => txHTML(e, false)).join('')}</div>`; }).join('');
}

function viewFixas() {
  const occ = recOcc(ui.ym);
  const commit = sum(occ.filter(isExp)), incs = sum(occ.filter((o) => !isExp(o)));
  const paid = sum(occ.filter((o) => isExp(o) && o.paid));
  const recs = state.recs.filter((r) => (r.type || 'despesa') === ui.fixType);
  const active = recs.filter((r) => recActiveIn(r, ui.ym) || monthsBetween(ui.ym, r.startYm) > 0);
  const ended = recs.filter((r) => !active.includes(r));
  const row = (r) => {
    const c = catById(r.catId); const o = occ.find((x) => x.recId === r.id);
    const end = recEndYm(r);
    let info;
    if (r.mode === 'parcelada') { const idx = monthsBetween(r.startYm, ui.ym); info = idx < 0 ? `Começa em ${monthLabel(r.startYm)} · ${r.parcels}x` : idx >= r.parcels ? `Quitado · ${r.parcels}x` : `Parcela ${idx + 1}/${r.parcels} · termina ${monthLabel(end)}`; }
    else info = `Todo dia ${r.day}${end ? ' · até ' + monthLabel(end) : ''}${monthsBetween(ui.ym, r.startYm) > 0 ? ' · começa ' + monthLabel(r.startYm) : ''}`;
    const st = o ? (o.paid ? `<span class="badge ok">${r.type === 'receita' ? 'RECEBIDO' : 'PAGO'}</span>` : '<span class="badge dim">PENDENTE</span>') : '';
    return `<button class="tx" data-action="open-rec" data-id="${esc(r.id)}"><span class="cat-ico sm" style="--c:${esc(c.color)}">${esc(c.icon)}</span>
      <div class="tx-mid"><b>${esc(r.desc)}</b><small>${esc(info)}${st}</small></div>
      <span class="tx-amt ${r.type === 'receita' ? 't-inc' : ''}">${brl(r.value)}${r.mode === 'parcelada' ? '<small style="display:block;text-align:right;color:var(--muted);font-size:11px">por mês</small>' : ''}</span></button>`;
  };
  const fixas = active.filter((r) => r.mode !== 'parcelada'), parc = active.filter((r) => r.mode === 'parcelada');
  return `<div class="cmp">
    <div class="stat"><small>Comprometido em ${monthName(ui.ym).toLowerCase()}</small><b>${brl(commit)}</b></div>
    <div class="stat"><small>Receitas fixas</small><b class="t-inc">${brl(incs)}</b></div></div>
  ${commit ? `<div class="card" style="margin-top:10px;padding:14px 16px"><div class="cat-sub" style="margin:0"><span>Pago ${brl(paid)}</span><span>Falta ${brl(commit - paid)}</span></div><div class="bar" style="margin:8px 0 0"><i style="width:${(paid / commit) * 100}%;background:var(--ok)"></i></div></div>` : ''}
  <div class="seg" style="margin-top:18px"><button data-action="fix-type" data-v="despesa" aria-pressed="${ui.fixType === 'despesa'}">Despesas</button><button data-action="fix-type" data-v="receita" aria-pressed="${ui.fixType === 'receita'}">Receitas</button></div>
  <button class="btn btn-soft" data-action="new-fixa">+ Nova ${ui.fixType === 'receita' ? 'receita fixa' : 'despesa fixa ou parcelada'}</button>
  ${!recs.length ? `<div class="empty"><div class="big">🔁</div><h3>Nada cadastrado</h3><p>${ui.fixType === 'receita' ? 'Cadastre seu salário e outras receitas que se repetem todo mês.' : 'Cadastre aluguel, contas, assinaturas e compras parceladas. Elas aparecem sozinhas todo mês.'}</p></div>` : ''}
  ${fixas.length ? `<div class="sec-label">${ui.fixType === 'receita' ? 'Receitas fixas' : 'Despesas fixas'}</div><div class="card">${fixas.map(row).join('')}</div>` : ''}
  ${parc.length ? `<div class="sec-label">Parcelamentos</div><div class="card">${parc.map(row).join('')}</div>` : ''}
  ${ended.length ? `<div class="sec-label">Encerradas</div><div class="card dimmed">${ended.map(row).join('')}</div>` : ''}`;
}

function viewMais() {
  const r = (tab, icon, title, sub, action = 'goto-sub') => `<button class="set-row" data-action="${action}" data-tab="${tab}"><span class="si">${icon}</span><div>${title}<small>${sub}</small></div><span class="chev">›</span></button>`;
  const nm = Object.keys(state.merchants).length;
  return `<div class="card">
    ${r('relatorios', '📊', 'Relatórios', 'Gastos por categoria e subcategoria, evolução')}
    ${r('categorias', '🗂️', 'Categorias e subcategorias', `${catsOf('despesa').length} de despesa · ${catsOf('receita').length} de receita`)}
    ${r('assinaturas', '🔁', 'Assinaturas detectadas', detectedSubs().length ? `${detectedSubs().length} cobranças mensais encontradas` : 'Cobranças que se repetem todo mês')}
    ${r('estabelecimentos', '🏪', 'Estabelecimentos aprendidos', nm ? `${nm} lojas reconhecidas nos SMS` : 'O app aprende com suas correções')}
    ${r('layouts', '🧩', 'Layouts de SMS', `${state.layouts.length} modelos · ${state.smsFailed.length ? `${state.smsFailed.length} para revisar` : 'corrija leituras dos bancos'}`)}
    ${r('nuvem', '☁️', 'Nuvem (Firebase)', cloud.user ? `Conectado · ${esc(cloud.user.email || '')}` : getFbConfig() ? 'Configurado · faça login' : 'Sincronize e faça backup automático')}
  </div>
  <div class="card" style="margin-top:12px">
    ${r('', '📩', smsSupported() ? 'SMS e Notificações' : 'Captura de Notificações', notifOn() ? 'Captura ativa' : NATIVE ? 'Toque para ativar' : 'Disponível no app Android', 'settings')}
    ${r('', '💾', 'Backup e dados', 'Exportar, restaurar, planilha CSV', 'settings')}
    ${r('', '🛡️', 'Política de Privacidade', 'Como seus dados e notificações são tratados', 'open-privacy')}
  </div>
  <p class="note">Minhas Despesas · v4 · ${state.exps.length} lançamentos · ${state.recs.length} recorrências</p>`;
}

function donutSVG(data, total) {
  const R = 80, C = 2 * Math.PI * R, gap = data.length > 1 ? 3 : 0; let acc = 0;
  const segs = data.map((d) => { const len = (d.value / total) * C; const s = `<circle cx="100" cy="100" r="${R}" fill="none" stroke="${esc(d.color)}" stroke-width="22" stroke-dasharray="${Math.max(len - gap, 0.5)} ${C}" stroke-dashoffset="${-acc}"/>`; acc += len; return s; }).join('');
  return `<svg viewBox="0 0 200 200" role="img" aria-label="Distribuição por categoria"><circle cx="100" cy="100" r="${R}" fill="none" stroke="#1C1F27" stroke-width="22"/>${segs}</svg>`;
}
function viewRel() {
  const list = entries(ui.ym).filter(isExp); const total = sum(list); const t = totalsBy(list);
  const data = Object.keys(t).sort((a, b) => t[b] - t[a]).map((id) => ({ ...catById(id), value: t[id] }));
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(ui.ym, i - 5));
  const me = months.map((m) => sum(entries(m).filter(isExp))), mi = months.map((m) => sum(entries(m).filter((e) => !isExp(e))));
  const max = Math.max(...me, ...mi, 1);
  const biggest = [...list].sort((a, b) => b.value - a.value).slice(0, 5);
  const subRows = (c) => {
    const st = {}; list.filter((e) => e.catId === c.id).forEach((e) => { const k = e.subId || ''; st[k] = r2((st[k] || 0) + e.value); });
    return Object.keys(st).sort((a, b) => st[b] - st[a]).map((k) => `<div class="legend subl"><span class="n">↳ ${esc(subName(c.id, k) || 'Sem subcategoria')}</span><span class="p">${Math.round((st[k] / c.value) * 100)}%</span><span class="v">${brl(st[k])}</span></div>`).join('');
  };
  return `<section class="card" style="padding:18px 18px 8px">
    <div class="sec-h" style="margin:0"><h2>Despesas por categoria</h2></div>
    ${total ? `<div class="donut-wrap">${donutSVG(data, total)}<div class="donut-c"><small>Total</small><b>${brl(total)}</b></div></div>
      <div>${data.map((d) => `<button class="legend" data-action="toggle-cat" data-id="${esc(d.id)}" aria-expanded="${ui.openCat === d.id}"><span class="dot" style="background:${esc(d.color)}"></span><span class="n">${esc(d.icon)} ${esc(d.name)} <span style="color:var(--dim)">${ui.openCat === d.id ? '▾' : '▸'}</span></span><span class="p">${Math.round((d.value / total) * 100)}%</span><span class="v">${brl(d.value)}</span></button>${ui.openCat === d.id ? subRows(d) : ''}`).join('')}</div>
      <p class="note">Toque numa categoria para ver as subcategorias.</p>` : `<div class="empty"><div class="big">📊</div><p style="margin:0">Sem despesas neste mês.</p></div>`}
  </section>
  <section class="sec"><div class="sec-h"><h2>Últimos 6 meses</h2><div class="lg"><span><i style="background:var(--accent)"></i>Despesas</span><span><i style="background:color-mix(in srgb,var(--ok) 45%,var(--surface3))"></i>Receitas</span></div></div>
    <div class="card" style="padding:4px 14px 16px"><div class="bars">${months.map((m, i) => `<div class="bcol ${i === 5 ? 'cur' : ''}"><span class="bv">${me[i] ? brlShort(me[i]) : ''}</span><div class="bpair"><div class="b exp" style="height:${(me[i] / max) * 100}%"></div><div class="b inc" style="height:${(mi[i] / max) * 100}%"></div></div><span class="bl">${monthName(m, { month: 'short' })}</span></div>`).join('')}</div></div></section>
  ${biggest.length ? `<section class="sec"><div class="sec-h"><h2>Maiores despesas</h2></div><div class="card">${biggest.map((e) => txHTML(e)).join('')}</div></section>` : ''}`;
}

function viewCats() {
  const list = entries(ui.ym); const t = totalsBy(list.filter((e) => (e.type || 'despesa') === ui.catType)); const total = sum(list.filter((e) => (e.type || 'despesa') === ui.catType));
  const cats = catsOf(ui.catType);
  return `<div class="seg"><button data-action="cat-type" data-v="despesa" aria-pressed="${ui.catType === 'despesa'}">Despesas</button><button data-action="cat-type" data-v="receita" aria-pressed="${ui.catType === 'receita'}">Receitas</button></div>
  <button class="btn btn-soft" data-action="new-cat">+ Nova categoria</button>
  <div class="card" style="margin-top:12px">${cats.map((c) => catRowHTML(c, t[c.id] || 0, total, 'edit-cat')).join('')}</div>
  <p class="note">Toque numa categoria para editar nome, ícone, cor, orçamento e subcategorias.</p>`;
}

function viewLayouts() {
  const layouts = (state.layouts || []).slice().sort((a, b) => String(a.bank).localeCompare(String(b.bank)) || String(a.name).localeCompare(String(b.name)));
  const layoutCard = (l) => `<div class="card" style="margin-bottom:10px;padding:12px 14px">
    <div class="set-row" style="padding:4px 0"><span class="si">🏦</span><div><b>${esc(l.name || l.bank || 'Layout')}</b><small>${esc(l.bank || 'Geral')} · ${l.active === false ? 'pausado' : 'ativo'} · ${Number(l.hits) || 0} acerto${l.hits === 1 ? '' : 's'} · ${l.kind === 'regex' ? 'regex' : 'modelo'}</small></div><button class="link" data-action="edit-layout" data-id="${esc(l.id)}">Editar</button></div>
    <div class="raw" style="margin:8px 0"><b>Formato</b>${esc(l.pattern || 'Sem padrão')}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="chip" data-action="toggle-layout" data-id="${esc(l.id)}">${l.active === false ? 'Ativar' : 'Pausar'}</button><button class="chip" data-action="duplicate-layout" data-id="${esc(l.id)}">Duplicar</button><button class="chip" data-action="del-layout" data-id="${esc(l.id)}">Excluir</button></div>
  </div>`;
  const failures = (state.smsFailed || []).slice().sort((a, b) => b.smsTs - a.smsTs);
  return `<div class="raw" style="margin-bottom:12px"><b>Layouts de SMS</b>Crie regras para extrair valor, estabelecimento e data. Os modelos Nubank/Itaú são exemplos iniciais: revise com mensagens reais do seu aparelho. A leitura ocorre no aparelho; com Firebase conectado, layouts, lançamentos e itens pendentes de revisão podem sincronizar.</div>
    <div class="card" style="margin-bottom:14px">
      <button class="set-row" data-action="toggle-generic"><span class="si">🧠</span><div>Leitor genérico<small>${state.settings?.generic !== false ? 'Ativo como alternativa quando nenhum layout combina' : 'Desativado; só os layouts abaixo serão usados'}</small></div><span class="chev">${state.settings?.generic !== false ? '✓' : '○'}</span></button>
      <button class="btn btn-primary" data-action="new-layout" style="margin:8px 0">+ Novo layout</button>
    </div>
    <div class="sec-label">Modelos cadastrados (${layouts.length})</div>
    ${layouts.length ? layouts.map(layoutCard).join('') : '<div class="empty card"><p>Nenhum layout cadastrado ainda.</p></div>'}
    <div class="sec-label">Mensagens para revisar (${failures.length})</div>
    ${failures.length ? `<div class="card">${failures.map((f) => `<button class="tx" data-action="open-fail" data-id="${esc(f.id)}"><span class="cat-ico sm" style="--c:#FFC857">⚠️</span><span class="tx-mid"><b>${esc(f.bank || f.from || 'SMS não reconhecido')}</b><small>${esc(String(f.body || '').slice(0, 100))}</small></span><span class="chev">›</span></button>`).join('')}</div>` : '<div class="empty card"><p>Nenhuma mensagem pendente.</p></div>'}`;
}

function viewMerchants() {
  const ms = Object.values(state.merchants).sort((a, b) => (b.count || 0) - (a.count || 0));
  return `<div class="raw" style="margin-bottom:14px"><b>Como funciona</b>Toda loja que aparece num SMS de compra entra aqui, já com uma categoria sugerida. Quando você corrige a categoria ou o nome de uma compra, o app memoriza e aplica nas próximas compras e nas já lançadas.</div>
  ${ms.length ? `<div class="card">${ms.map((m) => { const c = catById(m.catId); return `<button class="tx" data-action="open-merch" data-id="${esc(m.key)}"><span class="cat-ico sm" style="--c:${esc(c.color)}">${esc(c.icon)}</span>
    <div class="tx-mid"><b>${esc(m.alias || m.name)}</b><small>${esc(catLabel(m.catId, m.subId))} · ${Number(m.count) || 0} compra${m.count === 1 ? '' : 's'}${m.confirmed ? '<span class="badge ok">CONFIRMADO</span>' : '<span class="badge dim">AUTOMÁTICO</span>'}</small></div><span class="chev">›</span></button>`; }).join('')}</div>`
    : `<div class="empty"><div class="big">🏪</div><h3>Nenhum estabelecimento ainda</h3><p>Assim que chegarem SMS de compra do Nubank ou Itaú, as lojas aparecem aqui.</p><button class="btn btn-soft" data-action="sms-test">Testar com uma mensagem</button></div>`}`;
}

/* ---------- assinaturas detectadas ---------- */
function detectedSubs() {
  const ign = new Set(state.settings.subsIgnored ? String(state.settings.subsIgnored).split('|') : []);
  return Features.detectSubscriptions(state.exps, state.recs, today()).filter((x) => !ign.has(x.key));
}
function viewAssin() {
  const list = detectedSubs();
  const month = r2(list.reduce((a, x) => a + x.value, 0));
  const head = `<div class="raw" style="margin-bottom:14px"><b>Como funciona</b>O app procura cobranças que se repetem todo mês, com valor parecido, e que ainda não estão nas suas despesas fixas. Cadastrando como fixa, ela passa a aparecer em “A pagar” e entra nos lembretes de vencimento.</div>`;
  if (!list.length) return head + `<div class="empty card" style="padding:36px 22px"><div class="big">🔁</div><h3>Nenhuma assinatura nova</h3><p>Assim que o app encontrar uma cobrança mensal repetida, ela aparece aqui. É preciso ao menos 3 meses de histórico.</p></div>`;
  return head + `<div class="stats"><div class="stat"><small>Por mês</small><b>${brl(month)}</b></div><div class="stat"><small>Por ano</small><b class="t-warn">${brl(r2(month * 12))}</b></div><div class="stat"><small>Encontradas</small><b>${list.length}</b></div></div>
  <div class="card" style="margin-top:12px">${list.map((x) => { const c = catById(x.catId); return `<div class="tx" style="cursor:default"><span class="cat-ico sm" style="--c:${esc(c.color)}">${esc(c.icon)}</span>
    <div class="tx-mid"><b>${esc(x.desc)}</b><small>${esc(catLabel(x.catId, x.subId))} · todo dia ${x.day} · ${x.months} meses seguidos · ${brl(x.yearly)}/ano</small>
    <small style="display:flex;gap:8px;margin-top:8px"><button class="btn btn-soft" style="padding:6px 12px" data-action="sub-add" data-key="${esc(x.key)}">Cadastrar como fixa</button><button class="btn btn-soft" style="padding:6px 12px" data-action="sub-ignore" data-key="${esc(x.key)}">Ignorar</button></small></div>
    <span class="tx-amt">−${brl(x.value)}</span></div>`; }).join('')}</div>`;
}

/* ---------- revisão dos lançamentos capturados automaticamente ---------- */
const pendingReview = () => state.exps.filter((e) => (e.source === 'sms' || e.source === 'push') && !e.reviewed && e.date >= (state.settings.reviewFrom || '0000'));
function openReview() {
  const list = pendingReview().sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) { closeSheet(); toast('Tudo revisado ✓'); render(); return; }
  openSheet(`<h3>Revisar lançamentos automáticos</h3>
    <p class="note" style="text-align:left;margin:0 0 10px">Confira se o estabelecimento e a categoria que o app entendeu estão certos. Tocar em ✓ confirma; tocar no lançamento permite corrigir (e o app aprende).</p>
    <div class="card" style="background:var(--surface2)">${list.slice(0, 30).map((e) => { const c = catById(e.catId); return `<div class="tx" style="padding:10px 0">
      <button class="tx" style="flex:1;min-width:0;width:auto;padding:0;border:0" data-action="edit-exp" data-id="${esc(e.id)}"><span class="cat-ico sm" style="--c:${esc(c.color)}">${esc(c.icon)}</span><span class="tx-mid"><b>${esc(e.desc)}</b><small>${esc(catLabel(e.catId, e.subId))} · ${esc(e.date.slice(8) + '/' + e.date.slice(5, 7))} · −${esc(brl(e.value))}</small></span></button>
      <button class="btn btn-primary" style="flex:none;width:48px;height:40px;border-radius:12px;font-size:18px" data-action="review-ok" data-id="${esc(e.id)}" aria-label="Confirmar ${esc(e.desc)}">✓</button></div>`; }).join('')}</div>
    ${list.length > 30 ? `<p class="note">Mostrando 30 de ${list.length}.</p>` : ''}
    <div class="stack"><button class="btn btn-primary" data-action="review-all">Confirmar todos (${list.length})</button></div>`);
  sheetCtx = { type: 'review' };
}

function viewNuvem() {
  const cfg = getFbConfig();
  const err = cloud.msg ? `<p class="err" style="text-align:left">${esc(cloud.msg)}</p>` : '<p class="err" id="fbErr" style="text-align:left"></p>';
  if (!cfg) return `<div class="raw"><b>Conecte ao seu Firebase</b>Seus lançamentos ficam salvos no Firestore do seu projeto, com login por e-mail. Você pode usar o app em outro celular e não perde nada ao trocar de aparelho.</div>
    <ol class="steps"><li>No <b>console.firebase.google.com</b>, abra seu projeto › ⚙️ Configurações › <b>Seus apps</b> › Adicionar app <b>Web</b>.</li><li>Copie o bloco <b>firebaseConfig</b> e cole abaixo.</li><li>Em <b>Authentication</b>, ative <b>E-mail/senha</b>. Em <b>Firestore</b>, crie o banco e aplique as regras do LEIA-ME.</li></ol>
    <label class="field" style="margin-top:14px"><span>firebaseConfig</span><textarea id="fbCfg" rows="8" placeholder='{ apiKey: "...", authDomain: "...", projectId: "...", appId: "..." }'></textarea></label>
    <p class="err" id="fbErr"></p><button class="btn btn-primary" data-action="fb-save-cfg">Salvar configuração</button>`;
  if (cloud.status === 'loading' || (cloud.status === 'off' && !cloud.fb)) return `<div class="empty"><div class="big">☁️</div><p>Conectando ao Firebase…</p></div>`;
  if (cloud.status === 'offline') return `<div class="empty"><div class="big">📡</div><h3>Sem conexão</h3><p>${esc(cloud.msg)}</p><div class="stack"><button class="btn btn-soft" data-action="fb-retry">Tentar novamente</button><button class="btn btn-danger" data-action="fb-clear">Trocar configuração</button></div></div>`;
  if (!cloud.user) return `<div class="raw"><b>Projeto ${esc(cfg.projectId)}</b>Entre com e-mail e senha. Na primeira vez, toque em “Criar conta”. Os lançamentos que já estão no celular são enviados para a nuvem.</div>
    <label class="field"><span>E-mail</span><input type="email" id="fbEmail" autocomplete="email" inputmode="email" /></label>
    <label class="field"><span>Senha</span><input type="password" id="fbPass" autocomplete="current-password" /></label>
    ${err}<div class="stack">${googleAvailable() ? '<button class="btn btn-primary" data-action="fb-google">Entrar com o Google</button><p class="note" style="text-align:center;margin:0">ou com e-mail e senha</p>' : ''}<button class="btn ${googleAvailable() ? 'btn-soft' : 'btn-primary'}" data-action="fb-login">Entrar</button><button class="btn btn-soft" data-action="fb-signup">Criar conta</button>
    <button class="btn btn-danger" data-action="fb-reset" style="height:44px;font-size:14px">Esqueci minha senha</button></div>
    <p class="note"><button class="link" data-action="fb-clear">Trocar configuração do Firebase</button></p>`;
  const st = { ok: '✅ Sincronizado', syncing: '🔄 Sincronizando…', erro: '⚠️ Erro na sincronização' }[cloud.status] || '☁️ Conectado';
  return `<div class="card"><div class="set-row"><span class="si">☁️</span><div>${st}<small>${esc(cloud.user.email || '')} · projeto ${esc(cfg.projectId)}</small></div></div>
    <div class="set-row"><span class="si">🕒</span><div>Última sincronização<small>${cloud.lastSync ? cloud.lastSync.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—'}</small></div></div></div>
    ${cloud.msg ? `<p class="err" style="margin-top:12px">${esc(cloud.msg)}</p>` : ''}
    <div class="stack" style="margin-top:14px"><button class="btn btn-soft" data-action="fb-sync">Sincronizar agora</button><button class="btn btn-danger" data-action="fb-logout">Sair da conta</button><button class="btn btn-danger" data-action="fb-delete-account" style="height:44px;font-size:14px">Excluir minha conta e dados na nuvem</button></div>
    <p class="note">Os dados ficam em users/${esc(cloud.user.uid.slice(0, 6))}… no Firestore e continuam disponíveis offline neste aparelho.</p>`;
}

/* ================= render ================= */
const SUBS = ['relatorios', 'categorias', 'estabelecimentos', 'layouts', 'nuvem', 'assinaturas'];
const MONTHLY = ['extrato', 'relatorios', 'fixas'];
const TITLES = { home: 'Visão geral', extrato: 'Extrato', fixas: 'Fixas e parcelas', mais: 'Mais', relatorios: 'Relatórios', categorias: 'Categorias', estabelecimentos: 'Estabelecimentos', layouts: 'Layouts de SMS', nuvem: 'Nuvem', assinaturas: 'Assinaturas' };
function renderHeader() {
  const sub = SUBS.includes(ui.tab);
  $('#top').innerHTML = `<div class="brand">${sub ? '<button class="back" data-action="back" aria-label="Voltar">‹</button>' : ''}<div style="min-width:0">
    <small>${sub ? 'Mais' : 'Minhas Despesas'}</small><h1>${TITLES[ui.tab]}</h1>
    ${MONTHLY.includes(ui.tab) ? `<div class="month"><button data-action="prev" aria-label="Mês anterior">‹</button><span>${monthLabel(ui.ym)}</span><button data-action="next" aria-label="Próximo mês">›</button></div>` : ''}</div></div>
    <button class="icon-btn" data-action="goto-sub" data-tab="nuvem" aria-label="Nuvem e sincronização"><svg class="i" viewBox="0 0 24 24"><path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 9.5a4.5 4.5 0 0 1-1 8.5z"/></svg><i class="cdot" id="cloudDot" style="background:${cloudColor()}"></i></button>`;
}
function render(anim = false) {
  renderHeader();
  const navTab = SUBS.includes(ui.tab) ? 'mais' : ui.tab;
  document.querySelectorAll('.nav-btn').forEach((b) => { const on = b.dataset.tab === navTab; b.classList.toggle('active', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  const views = { home: viewHome, extrato: viewExtrato, fixas: viewFixas, mais: viewMais, relatorios: viewRel, categorias: viewCats, estabelecimentos: viewMerchants, layouts: viewLayouts, nuvem: viewNuvem, assinaturas: viewAssin };
  const v = $('#view');
  v.classList.toggle('anim', anim);
  v.innerHTML = views[ui.tab]();
  if (ui.tab === 'extrato') { renderTxList(); $('#q').addEventListener('input', (e) => { ui.q = e.target.value; renderTxList(); }); }
  if (ui.tab === 'home') {
    mountChart();
    const s = $('#mstrip'), sel = s && s.querySelector('.sel');
    if (sel) s.scrollLeft = sel.offsetLeft - s.clientWidth / 2 + sel.clientWidth / 2;
  }
}
function scheduleRender() { clearTimeout(renderTimer); renderTimer = setTimeout(() => { if (!document.activeElement?.matches('input,textarea')) render(); }, 150); }
function go(tab) { ui.tab = tab; if (tab !== 'extrato') ui.q = ''; render(true); window.scrollTo({ top: 0 }); }

/* ================= sheets ================= */
function openSheet(html, focusSel) {
  $('#sheetBody').innerHTML = html; $('#sheet').scrollTop = 0; $('#sheetWrap').classList.add('open');
  if (focusSel) setTimeout(() => { const el = $(focusSel); el && el.focus(); }, 380);
}
function closeSheet() { $('#sheetWrap').classList.remove('open'); $('#sheet').style.transform = ''; sheetCtx = null; }
function moneyMask(input, key, onChange) {
  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '').slice(0, 10);
    sheetCtx[key] = parseInt(digits || '0', 10);
    input.value = num(sheetCtx[key] / 100);
    onChange && onChange();
  });
  input.addEventListener('focus', () => setTimeout(() => input.setSelectionRange(input.value.length, input.value.length), 0));
}
const catGridHTML = () => catsOf(sheetCtx.etype).map((c) => `<button class="cat-pick" data-action="pick-cat" data-id="${esc(c.id)}" aria-pressed="${c.id === sheetCtx.catId}"><em>${esc(c.icon)}</em><span>${esc(c.name)}</span></button>`).join('');
const subChipsHTML = () => { const c = catById(sheetCtx.catId); return `<button class="chip" data-action="pick-sub" data-id="" aria-pressed="${!sheetCtx.subId}">Nenhuma</button>` + c.subs.map((s) => `<button class="chip" data-action="pick-sub" data-id="${esc(s.id)}" aria-pressed="${s.id === sheetCtx.subId}">${esc(s.name)}</button>`).join(''); };
function refreshPickers() {
  const g = $('#catGrid'); if (g) g.innerHTML = catGridHTML();
  const s = $('#subChips'); if (s) s.innerHTML = subChipsHTML();
}

/* lançamento: avulso, fixo ou parcelado (despesa ou receita) */
function openEntrySheet(opts = {}) {
  const e = opts.id ? state.exps.find((x) => x.id === opts.id) : null;
  const r = opts.recId ? state.recs.find((x) => x.id === opts.recId) : null;
  const prefill = opts.prefill || null;
  const src = e || r;
  const etype = src ? src.type || 'despesa' : opts.type || 'despesa';
  const mode = r ? r.mode : opts.mode || 'none';
  const date = e ? e.date : r ? `${r.startYm}-${pad(Math.min(r.day, daysIn(r.startYm)))}` : prefill?.date || (ui.ym === thisMonth() ? today() : `${ui.ym}-01`);
  const cents = e ? Math.round(e.value * 100) : r ? Math.round((r.mode === 'parcelada' ? r.total || r.value * r.parcels : r.value) * 100) : prefill?.value ? Math.round(prefill.value * 100) : 0;
  const firstCat = (ui.tab === 'extrato' && state.cats.some((c) => c.id === ui.filter && (c.type || 'despesa') === etype)) ? ui.filter : catsOf(etype)[0]?.id;
  sheetCtx = { type: 'entry', id: e ? e.id : null, recId: r ? r.id : null, fromFailId: opts.fromFailId || null, etype, mode, parcels: r ? r.parcels || 2 : 2, cents, catId: src ? src.catId : firstCat, subId: src ? src.subId || '' : '' };
  const title = r ? 'Editar recorrência' : e ? 'Editar lançamento' : mode === 'fixa' ? 'Nova fixa' : 'Novo lançamento';
  openSheet(`<h3>${title}</h3>
    <div class="seg type" id="typeSeg"><button data-action="etype" data-v="despesa" aria-pressed="${etype === 'despesa'}">Despesa</button><button data-action="etype" data-v="receita" aria-pressed="${etype === 'receita'}">Receita</button></div>
    <div class="amount-in ${etype === 'receita' ? 'inc' : ''}" id="amtWrap"><span>R$</span><input id="fAmount" inputmode="numeric" autocomplete="off" aria-label="Valor" value="${num(cents / 100)}" /></div>
    <label class="field"><span>Descrição</span><input type="text" id="fDesc" maxlength="60" placeholder="Ex.: Aluguel, Mercado, Salário" value="${e || r ? esc(src.desc) : prefill?.desc ? esc(prefill.desc) : opts.fromFailId ? 'Compra pelo SMS' : ''}" /></label>
    <div class="field"><span>Categoria</span><div class="cat-grid" id="catGrid">${catGridHTML()}</div></div>
    <div class="field"><span>Subcategoria</span><div class="sub-chips" id="subChips">${subChipsHTML()}</div></div>
    ${e ? '' : `<div class="field"><span>Repetição</span><div class="seg" id="repSeg" style="margin-bottom:10px">
      ${r ? '' : `<button data-action="rep" data-v="none" aria-pressed="${mode === 'none'}">Não repete</button>`}
      <button data-action="rep" data-v="fixa" aria-pressed="${mode === 'fixa'}">Fixa mensal</button>
      <button data-action="rep" data-v="parcelada" aria-pressed="${mode === 'parcelada'}">Parcelada</button></div>
      <div id="repExtra"></div></div>`}
    <label class="field"><span id="dateLbl">Data</span><input type="date" id="fDate" value="${esc(date)}" /></label>
    ${e && e.raw ? `<p class="raw"><b>${e.source === 'push' ? 'Notificação' : 'SMS'} ${esc(e.bank || e.from || 'original')}</b>${esc(e.raw)}</p>${e.source === 'sms' || e.source === 'push' ? `<button class="btn btn-soft" data-action="fix-layout" data-id="${esc(e.id)}" style="margin-bottom:10px">Ajustar layout desta mensagem</button>` : ''}${e.source === 'push' && e.pkg && NATIVE ? `<button class="btn btn-soft" data-action="block-exp-app" data-pkg="${esc(e.pkg)}" data-name="${esc(e.from || e.pkg)}" style="margin-bottom:10px">🚫 Ignorar notificações de ${esc(e.from || e.pkg)}</button>` : ''}` : opts.fromFailId ? `<p class="raw"><b>Mensagem original</b>${esc(state.smsFailed.find((f) => f.id === opts.fromFailId)?.body || '')}</p>` : ''}
    <p class="err" id="fErr"></p>
    <div class="stack"><button class="btn btn-primary" data-action="save-entry">${e || r ? 'Salvar alterações' : 'Salvar'}</button>
      ${e ? '<button class="btn btn-danger" data-action="del-exp">Excluir lançamento</button>' : ''}
      ${r ? '<button class="btn btn-danger" data-action="del-rec">Excluir recorrência (todos os meses)</button>' : ''}</div>`, src ? null : '#fAmount');
  moneyMask($('#fAmount'), 'cents', renderRepExtra);
  renderRepExtra();
}
function renderRepExtra() {
  const box = $('#repExtra'); const lbl = $('#dateLbl');
  if (lbl) lbl.textContent = sheetCtx.mode === 'fixa' ? 'Primeiro vencimento (repete todo mês neste dia)' : sheetCtx.mode === 'parcelada' ? 'Data da 1ª parcela' : 'Data';
  if (!box) return;
  if (sheetCtx.mode === 'parcelada') {
    const n = sheetCtx.parcels; const per = r2(sheetCtx.cents / 100 / n);
    box.innerHTML = `<div class="stepper"><button data-action="parc" data-d="-1" aria-label="Menos parcelas">−</button><b>${n}x</b><button data-action="parc" data-d="1" aria-label="Mais parcelas">+</button><small>${sheetCtx.cents ? `de ${brl(per)}` : 'informe o valor total'}</small></div>
      <p class="note" style="text-align:left">Informe acima o <b>valor total</b> da compra.</p>`;
  } else if (sheetCtx.mode === 'fixa') box.innerHTML = `<p class="note" style="text-align:left;margin:0">Aparece todo mês até você encerrar. Dá para marcar como ${sheetCtx.etype === 'receita' ? 'recebida' : 'paga'} e ajustar o valor de um mês específico.</p>`;
  else box.innerHTML = '';
}

function openOcc(id) {
  const key = id.slice(2); const [recId, ym] = key.split('|');
  const r = state.recs.find((x) => x.id === recId); if (!r) return;
  const o = recOcc(ym).find((x) => x.id === id); if (!o) return;
  const inc = o.type === 'receita'; const c = catById(o.catId);
  sheetCtx = { type: 'occ', recId, ym, occId: id, cents: Math.round(o.value * 100) };
  openSheet(`<h3>${esc(o.desc)}</h3>
    <div class="occ-head"><span>${esc(c.icon)} ${esc(catLabel(o.catId, o.subId))}</span><span>·</span><span>${inc ? 'Recebe' : 'Vence'} ${dmy(o.date)}</span></div>
    <div class="amount-in ${inc ? 'inc' : ''}"><span>R$</span><input id="oAmount" inputmode="numeric" autocomplete="off" aria-label="Valor deste mês" value="${num(o.value)}" /></div>
    <p class="note" style="margin:-8px 0 16px">Alterar o valor aqui muda só ${monthName(ym).toLowerCase()}.</p>
    <div class="stack">
      <button class="btn btn-primary" data-action="occ-paid">${o.paid ? 'Desmarcar' : inc ? 'Marcar como recebido' : 'Marcar como pago'}</button>
      <button class="btn btn-soft" data-action="occ-save">Salvar valor deste mês</button>
      <button class="btn btn-soft" data-action="open-rec" data-id="${esc(r.id)}">Editar recorrência</button>
      <button class="btn btn-danger" data-action="occ-del">Excluir só este mês</button>
      <button class="btn btn-danger" data-action="occ-end">${r.mode === 'parcelada' ? 'Cancelar parcelas a partir deste mês' : 'Encerrar a partir deste mês'}</button>
    </div>`);
  moneyMask($('#oAmount'), 'cents');
}

function openCatSheet(id) {
  const c = id ? state.cats.find((x) => x.id === id) : null;
  const ctype = c ? c.type || 'despesa' : ui.catType;
  const used = c && (state.exps.some((e) => e.catId === c.id) || state.recs.some((r) => r.catId === c.id));
  sheetCtx = { type: 'cat', id: c ? c.id : null, ctype, icon: c ? c.icon : '✨', color: c ? c.color : COLORS[state.cats.length % COLORS.length], cents: c ? Math.round((+c.budget || 0) * 100) : 0, subs: c ? c.subs.map((s) => ({ ...s })) : [] };
  openSheet(`<h3>${c ? 'Editar categoria' : `Nova categoria de ${ctype}`}</h3>
    <label class="field"><span>Nome</span><input type="text" id="cName" maxlength="24" placeholder="Ex.: Pets" value="${c ? esc(c.name) : ''}" /></label>
    ${ctype === 'despesa' ? `<label class="field"><span>Orçamento mensal (opcional)</span><input class="money" id="cBudget" inputmode="numeric" autocomplete="off" value="${num(sheetCtx.cents / 100)}" /></label>` : ''}
    <div class="field"><span>Subcategorias</span><div id="subList"></div>
      <div class="add-sub"><input id="newSub" maxlength="30" placeholder="Nova subcategoria" /><button data-action="add-sub">Adicionar</button></div></div>
    <div class="field"><span>Ícone</span><div class="emoji-grid" id="emojiGrid">${EMOJIS.map((em) => `<button data-action="pick-emoji" data-v="${em}" aria-pressed="${em === sheetCtx.icon}" aria-label="Ícone ${em}">${em}</button>`).join('')}</div></div>
    <div class="field"><span>Cor</span><div class="color-row" id="colorRow">${COLORS.map((co) => `<button data-action="pick-color" data-v="${co}" style="background:${co}" aria-pressed="${co === sheetCtx.color}" aria-label="Cor ${co}"></button>`).join('')}</div></div>
    <p class="err" id="cErr"></p>
    <div class="stack"><button class="btn btn-primary" data-action="save-cat">${c ? 'Salvar alterações' : 'Criar categoria'}</button>
      ${c ? `<button class="btn btn-danger" data-action="del-cat" ${used ? 'disabled' : ''}>Excluir categoria</button>${used ? '<p class="note">Categoria em uso por lançamentos ou recorrências: não pode ser excluída.</p>' : ''}` : ''}</div>`, c ? null : '#cName');
  if ($('#cBudget')) moneyMask($('#cBudget'), 'cents');
  renderSubList();
  $('#newSub').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); actions['add-sub'](); } });
}
function syncSubNames() { document.querySelectorAll('#subList input[data-sub]').forEach((i) => { const s = sheetCtx.subs.find((x) => x.id === i.dataset.sub); if (s) s.name = i.value; }); }
function renderSubList() {
  $('#subList').innerHTML = sheetCtx.subs.length ? sheetCtx.subs.map((s) => `<div class="sub-edit"><input data-sub="${esc(s.id)}" value="${esc(s.name)}" maxlength="30" aria-label="Nome da subcategoria" /><button data-action="del-sub" data-id="${esc(s.id)}" aria-label="Remover ${esc(s.name)}">✕</button></div>`).join('') : '<p class="note" style="text-align:left;margin:0 0 10px">Nenhuma subcategoria.</p>';
}

function openMerchant(key) {
  const m = state.merchants[key]; if (!m) return;
  const n = state.exps.filter((e) => e.mkey === key).length;
  sheetCtx = { type: 'merch', key, etype: 'despesa', catId: validCat(m.catId, m.subId).catId, subId: validCat(m.catId, m.subId).subId };
  openSheet(`<h3>Estabelecimento</h3>
    <p class="raw"><b>Como aparece no SMS</b>${esc(m.name)}</p>
    <label class="field"><span>Mostrar como</span><input type="text" id="mAlias" maxlength="40" placeholder="${esc(m.name)}" value="${esc(m.alias || '')}" /></label>
    <div class="field"><span>Categoria</span><div class="cat-grid" id="catGrid">${catGridHTML()}</div></div>
    <div class="field"><span>Subcategoria</span><div class="sub-chips" id="subChips">${subChipsHTML()}</div></div>
    ${n ? `<label class="check-row"><input type="checkbox" id="mApply" checked /> Atualizar também os ${n} lançamento${n > 1 ? 's' : ''} já feito${n > 1 ? 's' : ''}</label>` : ''}
    <div class="stack"><button class="btn btn-primary" data-action="save-merch">Salvar</button><button class="btn btn-danger" data-action="del-merch">Esquecer estabelecimento</button></div>`);
}

function openSettings() {
  const on = smsOn();
  const non = notifOn();
  const pnon = postNotifOn();
  const lockAvail = NATIVE && Android.isLockAvailable && Android.isLockAvailable();
  const lockOn = lockAvail && Android.isLockEnabled();
  openSheet(`<h3>Captura e dados</h3>
    ${lockAvail ? `<div class="sec-label">Segurança</div><div class="card" style="background:var(--surface2)"><button class="set-row" data-action="toggle-lock"><span class="si">🔒</span><div>Bloquear o app<small>${lockOn ? 'Ativado: pede PIN, padrão ou biometria ao abrir' : 'Pedir PIN, padrão ou biometria do aparelho ao abrir'}</small></div></button></div>` : ''}
    ${NATIVE && Android.getAlertPref ? `<div class="sec-label">Avisos</div><div class="card" style="background:var(--surface2)">
      <button class="set-row" data-action="toggle-alert" data-v="budget"><span class="si">${Android.getAlertPref('budget') ? '🔔' : '🔕'}</span><div>Alertas de orçamento<small>${Android.getAlertPref('budget') ? 'Ativado: avisa ao chegar a 80% e 100% do orçamento da categoria' : 'Desativado'}</small></div></button>
      <button class="set-row" data-action="toggle-alert" data-v="reminders"><span class="si">${Android.getAlertPref('reminders') ? '🔔' : '🔕'}</span><div>Lembretes de contas<small>${Android.getAlertPref('reminders') ? 'Ativado: avisa no dia anterior e no dia do vencimento' : 'Desativado'}</small></div></button></div>` : ''}
    <div class="sec-label">Leitura de compras</div>
    <div class="card" style="background:var(--surface2)">
      ${!NATIVE ? `<div class="set-row"><span class="si">ℹ️</span><div>Leitura automática indisponível<small>Funciona só no app Android instalado</small></div></div>`
        : `${smsSupported() ? `<div class="set-row"><span class="si">${on ? '✅' : '❌'}</span><div>Leitura de SMS ${on ? 'ativa' : 'desativada'}<small>${on ? 'Recebimento de SMS automático' : 'Toque abaixo para conceder permissão'}</small></div></div>
           ${!on ? `<button class="set-row" data-action="sms-enable"><span class="si">📩</span><div>Ativar permissão de SMS<small>Permitir ler SMS do sistema</small></div></button>` : `<button class="set-row" data-action="sms-import"><span class="si">📥</span><div>Importar SMS antigos<small>Busca compras dos últimos 60 dias</small></div></button>`}` : ''}
           <div class="set-row"><span class="si">${non ? '✅' : '🔔'}</span><div>Leitura de Notificações ${non ? 'ativa' : 'pendente'}<small>${non ? 'Notificações push de bancos, delivery, carteiras e mensagens' : 'Permita acesso às notificações do Android'}</small></div></div>
           ${!non ? `<button class="set-row" data-action="notif-disclosure"><span class="si">⚙️</span><div>Conceder Acesso a Notificações<small>Veja o aviso de privacidade e abra as configurações</small></div></button>` : ''}
           ${!pnon ? `<button class="set-row" data-action="post-notif-enable"><span class="si">📢</span><div>Permitir alertas de confirmação<small>Exibe notificação com botões Editar e Excluir</small></div></button>` : ''}
           ${non ? `<button class="set-row" data-action="push-scan"><span class="si">🔄</span><div>Forçar leitura das notificações ativas<small>Lê agora o que está na barra de notificações do Android</small></div></button>` : ''}
           <button class="set-row" data-action="push-diag"><span class="si">🔎</span><div>Notificações ignoradas<small>Veja por que uma notificação não virou compra</small></div></button>
           <button class="set-row" data-action="push-apps"><span class="si">🚫</span><div>Apps ignorados no Push<small>Bloquear mensageiros (WhatsApp, Telegram) ou outros apps</small></div></button>`}
      <button class="set-row" data-action="sms-test"><span class="si">🧪</span><div>Testar uma mensagem<small>Cole um SMS/notificação e veja como o app entende</small></div></button>
      <button class="set-row" data-action="goto-sub" data-tab="layouts"><span class="si">🧩</span><div>Layouts de leitura<small>Editar regras e revisar mensagens com erro</small></div></button>
    </div>
    <div class="sec-label">Dados</div>
    <div class="card" style="background:var(--surface2)">
      <button class="set-row" data-action="export"><span class="si">⬇️</span><div>Exportar backup<small>Arquivo .json com todos os dados</small></div></button>
      <button class="set-row" data-action="import-stmt"><span class="si">🏦</span><div>Importar extrato do banco<small>Arquivo .ofx ou .csv (conta ou fatura do cartão)</small></div></button>
      <button class="set-row" data-action="export-enc"><span class="si">🔐</span><div>Exportar backup com senha<small>Arquivo .mdbackup criptografado (AES-256)</small></div></button>
      <button class="set-row" data-action="import"><span class="si">⬆️</span><div>Restaurar backup<small>Importa um arquivo .json ou .mdbackup</small></div></button>
      <button class="set-row" data-action="export-csv"><span class="si">📄</span><div>Exportar planilha (CSV)<small>Lançamentos de ${monthName(ui.ym).toLowerCase()}</small></div></button>
      <button class="set-row" data-action="sample"><span class="si">🧪</span><div>Carregar dados de exemplo<small>Substitui lançamentos e recorrências</small></div></button>
      <button class="set-row danger" data-action="wipe"><span class="si">🗑️</span><div>Apagar todos os dados<small>Também apaga na nuvem, se conectado</small></div></button>
    </div>`);
  sheetCtx = { type: 'settings' };
}
function openBackupPassword(mode, payload) {
  const enc = mode === 'encrypt';
  openSheet(`<h3>${enc ? 'Backup protegido por senha' : 'Backup protegido'}</h3>
    <p class="note" style="text-align:left;margin:0 0 12px">${enc ? 'O arquivo é criptografado com a sua senha (AES-256). <b>Sem a senha não há como recuperar o backup</b> — o app não a guarda em lugar nenhum.' : 'Este backup está protegido. Digite a senha usada na exportação.'}</p>
    <label class="field"><span>Senha${enc ? ' (mínimo 8 caracteres)' : ''}</span><input type="password" id="bkPw" autocomplete="off" /></label>
    ${enc ? '<label class="field"><span>Repita a senha</span><input type="password" id="bkPw2" autocomplete="off" /></label>' : ''}
    <p class="err" id="bkErr" role="alert"></p>
    <div class="stack"><button class="btn btn-primary" id="bkGo" data-action="bk-go">${enc ? 'Exportar' : 'Abrir backup'}</button></div>`, '#bkPw');
  sheetCtx = { type: 'bkpw', mode, payload };
}
/* ---------- importar extrato (OFX / CSV) ---------- */
const STMT_MAX = 2000;
function decodeStatement(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch (e) { return new TextDecoder('windows-1252').decode(buf); } // OFX de banco costuma vir em Latin-1
}
function statementCat(t) {
  if (t.type === 'receita') { const c = catsOf('receita').find((x) => x.id === 'outras-receitas') || catsOf('receita')[0]; return { catId: c ? c.id : '', subId: '' }; }
  const key = merchantKey(t.desc), m = key && state.merchants[key];
  return m ? validCat(m.catId, m.subId) : guessCat(t.desc);
}
function openImportPreview(items, source) {
  const { fresh, dup } = Features.splitDuplicates(items, state.exps);
  if (!fresh.length) { toast(dup.length ? `Nada novo: os ${dup.length} lançamentos já estão no app` : 'Nenhum lançamento encontrado no arquivo'); return; }
  const rows = fresh.slice().sort((a, b) => b.date.localeCompare(a.date));
  const shown = rows.slice(0, 150);
  openSheet(`<h3>Importar extrato</h3>
    <p class="note" style="text-align:left;margin:0 0 10px"><b>${fresh.length}</b> lançamento${fresh.length > 1 ? 's' : ''} novo${fresh.length > 1 ? 's' : ''}${dup.length ? ` · ${dup.length} já existente${dup.length > 1 ? 's' : ''} (ignorados)` : ''}. Desmarque o que não quiser importar. As categorias são sugeridas e você pode corrigir depois.</p>
    <div class="card" style="background:var(--surface2)">${shown.map((t, i) => { const k = statementCat(t), c = catById(k.catId); return `<label class="tx" style="cursor:pointer"><input type="checkbox" class="imp-chk" data-i="${i}" checked aria-label="Importar ${esc(t.desc)}" style="margin-right:6px">
      <span class="cat-ico sm" style="--c:${esc(c.color)}">${esc(c.icon)}</span><div class="tx-mid"><b>${esc(t.desc)}</b><small>${esc(catLabel(k.catId, k.subId))} · ${esc(t.date.slice(8) + '/' + t.date.slice(5, 7) + '/' + t.date.slice(0, 4))}</small></div>
      <span class="tx-amt ${t.type === 'receita' ? 't-inc' : ''}">${t.type === 'receita' ? '+' : '−'}${brl(t.value)}</span></label>`; }).join('')}</div>
    ${rows.length > shown.length ? `<p class="note">Mostrando os ${shown.length} mais recentes; os outros ${rows.length - shown.length} também serão importados.</p>` : ''}
    <div class="stack"><button class="btn btn-primary" data-action="import-go">Importar</button></div>`);
  sheetCtx = { type: 'stmt', rows, shownCount: shown.length, source };
}
$('#stmtFile').addEventListener('change', (e) => {
  const f = e.target.files[0]; if (!f) return;
  if (f.size > 5 * 1024 * 1024) { toast('Arquivo grande demais para um extrato'); e.target.value = ''; return; }
  const rd = new FileReader();
  rd.onload = () => {
    e.target.value = '';
    const text = decodeStatement(rd.result);
    let items = [], err = '';
    if (/<STMTTRN>/i.test(text)) items = Features.parseOFX(text);
    else { const r = Features.parseCSV(text); items = r.items; err = r.error; }
    if (err) { toast(err); return; }
    if (!items.length) { toast('Não encontrei lançamentos neste arquivo'); return; }
    if (items.length > STMT_MAX) { toast(`Arquivo com ${items.length} lançamentos: importe em partes de até ${STMT_MAX}`); return; }
    openImportPreview(items, /<STMTTRN>/i.test(text) ? 'ofx' : 'csv');
  };
  rd.readAsArrayBuffer(f);
});
function openNotifDisclosure() {
  sheetCtx = { type: 'disclosure' };
  openSheet(`<h3>Acesso às Notificações</h3>
    <div class="raw"><b>Por que pedimos esta permissão?</b>O Minhas Despesas lê o texto de notificações recebidas no aparelho (bancos, carteiras digitais, apps de compras/delivery e avisos de compra) exclusivamente para extrair valor, estabelecimento e data e registrar suas despesas automaticamente.</div>
    <div class="raw"><b>Privacidade e controle</b>• Mensageiros pessoais (WhatsApp, Telegram, Instagram, Messenger, Discord, Slack e Teams) vêm <b>ignorados por padrão</b>.<br>• Você pode escolher quais apps ignorar em <i>Mais › Captura de Notificações › Apps ignorados no Push</i>.<br>• O processamento ocorre no seu celular; os dados só são enviados à nuvem se você criar conta opcionalmente em <i>Mais › Nuvem</i>.</div>
    <div class="raw"><b>Se a opção aparecer cinza ou bloqueada</b>No Android 13 ou mais novo, apps instalados por APK têm essa permissão restrita. Abra <i>Configurações › Apps › Minhas Despesas</i>, toque nos três pontinhos (⋮) e em <b>Permitir configurações restritas</b>; depois volte e ative o acesso.<br>Em alguns bancos o Android 15 oculta o texto de notificações com números de cartão; nesses casos a captura por SMS cobre a compra.</div>
    <div class="stack"><button class="btn btn-primary" data-action="notif-enable">Concordar e abrir configurações</button><button class="btn btn-soft" data-action="close-sheet">Agora não</button></div>`);
}
function openPushAppsSheet() {
  if (!NATIVE || !Android.getPushFilterApps) return toast('Disponível apenas no app Android');
  let apps = [];
  try { apps = JSON.parse(Android.getPushFilterApps() || '[]'); } catch (e) {}
  sheetCtx = { type: 'pushapps', apps, q: '' };
  openSheet(`<h3>Apps ignorados no Push</h3>
    <p class="raw"><b>Como funciona</b>Marque os aplicativos cujas notificações <b>não</b> devem virar despesas (ex.: WhatsApp, Telegram). Apps desmarcados continuam monitorados normalmente.</p>
    <label class="search" style="margin-bottom:12px"><svg class="i" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="appSearch" type="search" placeholder="Filtrar aplicativo" autocomplete="off" /></label>
    <div class="card" id="pushAppsList" style="background:var(--surface2);max-height:52dvh;overflow-y:auto"></div>
    <div class="stack" style="margin-top:12px"><button class="btn btn-soft" data-action="settings">Voltar</button></div>`);
  renderPushAppsList();
  $('#appSearch').addEventListener('input', (ev) => { sheetCtx.q = ev.target.value; renderPushAppsList(); });
}
function renderPushAppsList() {
  const box = $('#pushAppsList'); if (!box || !sheetCtx || sheetCtx.type !== 'pushapps') return;
  const q = (sheetCtx.q || '').trim().toLowerCase();
  const list = (sheetCtx.apps || []).filter((a) => !q || a.name.toLowerCase().includes(q) || a.pkg.toLowerCase().includes(q));
  if (!list.length) { box.innerHTML = '<div class="empty"><p style="margin:0">Nenhum app encontrado.</p></div>'; return; }
  box.innerHTML = list.map((a) => `<label class="set-row" style="cursor:pointer">
    <div>${esc(a.name)}<small>${esc(a.pkg)}${a.seen ? ' · já enviou notificação' : ''}</small></div>
    <input type="checkbox" data-action="toggle-push-app" data-pkg="${esc(a.pkg)}" ${a.blocked ? 'checked' : ''} />
  </label>`).join('');
}
function layoutFromForm() {
  const old = sheetCtx?.draft || {};
  return { ...old, id: old.id || uid(), bank: $('#lBank')?.value || 'Geral', name: $('#lName')?.value.trim() || $('#lBank')?.value || 'Meu layout', sender: $('#lSender')?.value.trim() || '', required: $('#lRequired')?.value.trim() || '', kind: $('#lKind')?.value || 'template', pattern: $('#lPattern')?.value.trim() || '', valueMode: $('#lMode')?.value || 'parcela', active: !!$('#lActive')?.checked, hits: old.hits || 0 };
}
function runLayoutTest() {
  const out = $('#lTestOut'), raw = $('#lTest')?.value.trim(); if (!out) return;
  if (!raw) { out.innerHTML = '<p class="note">Cole um SMS de exemplo para testar o padrão.</p>'; return; }
  const l = layoutFromForm();
  if (!l.pattern) { out.innerHTML = '<p class="err">Informe o padrão antes de testar.</p>'; return; }
  const unsafe = unsafePatternReason(l.pattern, l.kind === 'regex' ? 'regex' : 'template');
  if (unsafe) { out.innerHTML = `<p class="err">${esc(unsafe)}</p>`; return; }
  const p = applyLayout(l, raw, $('#lSender')?.value || '', Date.now());
  if (!p) { out.innerHTML = '<p class="err">Este layout não encontrou os campos obrigatórios. Confira o padrão, o remetente e a frase obrigatória.</p>'; return; }
  if (p.ignored) { out.innerHTML = '<p class="note">Esta mensagem será ignorada por este layout.</p>'; return; }
  const c = guessCat(p.desc);
  out.innerHTML = `<div class="parsed"><div class="tx"><span class="cat-ico sm" style="--c:${esc(catById(c.catId).color)}">${esc(catById(c.catId).icon)}</span><span class="tx-mid"><b>${esc(p.desc)}</b><small>${esc(catLabel(c.catId, c.subId))} · ${dmy(p.date)}${p.bank ? ' · ' + esc(p.bank) : ''}</small></span><b class="tx-amt">−${brl(p.value)}</b></div><div class="parsed-meta"><span>Layout reconhecido</span>${p.card ? `<span>Final ${esc(p.card)}</span>` : ''}${p.installments ? `<span>${p.installments.current}/${p.installments.total} parcelas</span>` : ''}</div></div>`;
}
function autoTemplate() {
  const raw = $('#lTest')?.value.trim(); if (!raw) { toast('Cole primeiro uma mensagem de exemplo'); return; }
  let pattern = raw.replace(/R\$\s*(?:\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+(?:\.\d{2})?)/i, '{valor}');
  pattern = pattern.replace(/\b(\d{1,2})\s*\/\s*(\d{1,2})\b/, '{parcelas}').replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/, '{data}').replace(/\b\d{1,2}:\d{2}\b/, '{hora}').replace(/final\s*\d{4}/i, 'final {cartao}');
  const p = parseSms(raw, Date.now());
  if (p?.merchant) {
    const merchant = p.desc.replace(/^Pix\s+/i, '').trim();
    const at = raw.toLowerCase().indexOf(merchant.toLowerCase());
    if (at >= 0) pattern = pattern.slice(0, at) + '{loja}' + pattern.slice(at + merchant.length);
  }
  $('#lPattern').value = pattern.replace(/\s+/g, ' ').trim();
  if (!$('#lRequired').value.trim()) $('#lRequired').value = 'compra';
  runLayoutTest();
}
function openLayoutSheet(id = null, opts = {}) {
  const found = id ? state.layouts.find((x) => x.id === id) : null;
  const d = found ? { ...found } : { id: '', bank: opts.bank || 'Geral', name: '', sender: '', required: '', kind: 'template', pattern: '', valueMode: 'parcela', active: true, hits: 0 };
  sheetCtx = { type: 'layout', draft: d, reparseId: opts.reparseId || null, retryFailId: opts.retryFailId || null };
  const bank = ['Nubank', 'Itaú', 'Geral'].includes(d.bank) ? d.bank : 'Geral';
  openSheet(`<h3>${found ? 'Editar layout de SMS' : 'Novo layout de SMS'}</h3>
    <label class="field"><span>Banco / grupo</span><select id="lBank"><option ${bank === 'Nubank' ? 'selected' : ''}>Nubank</option><option ${bank === 'Itaú' ? 'selected' : ''}>Itaú</option><option ${bank === 'Geral' ? 'selected' : ''}>Geral</option></select></label>
    <label class="field"><span>Nome do layout</span><input id="lName" maxlength="50" value="${esc(d.name || '')}" placeholder="Ex.: Compra no cartão" /></label>
    <label class="field"><span>Remetente contém (opcional)</span><input id="lSender" maxlength="80" value="${esc(d.sender || '')}" placeholder="Nome ou número que aparece como remetente" /></label>
    <label class="field"><span>Frase obrigatória (opcional)</span><input id="lRequired" maxlength="80" value="${esc(d.required || '')}" placeholder="Ex.: compra aprovada" /></label>
    <label class="field"><span>Tipo de regra</span><select id="lKind"><option value="template" ${d.kind !== 'regex' ? 'selected' : ''}>Modelo com marcadores</option><option value="regex" ${d.kind === 'regex' ? 'selected' : ''}>Expressão regular (grupos nomeados)</option></select></label>
    <label class="field"><span>Padrão</span><textarea id="lPattern" rows="4" placeholder="Ex.: {*}Compra de {valor} em {loja}{*}">${esc(d.pattern || '')}</textarea></label>
    <p class="note" style="text-align:left;margin-top:-8px">No modo Regex, use grupos nomeados com os nomes <code>valor</code>, <code>loja</code>, <code>data</code>, <code>hora</code>, <code>cartao</code> e <code>parcelas</code>, conforme precisar.</p>
    <div class="field"><span>Inserir marcador no padrão</span><div class="ph-row">${[['{valor}','Valor'],['{loja}','Loja'],['{data}','Data'],['{hora}','Hora'],['{cartao}','Cartão'],['{parcelas}','Parcelas'],['{*}','Trecho variável']].map(([v,n]) => `<button class="chip" data-action="l-ph" data-marker="${v}" data-keepfocus>${n}</button>`).join('')}</div></div>
    <label class="field"><span>O valor do SMS representa</span><select id="lMode"><option value="parcela" ${d.valueMode !== 'total' ? 'selected' : ''}>o valor desta parcela / compra</option><option value="total" ${d.valueMode === 'total' ? 'selected' : ''}>o total dividido pelo número de parcelas</option></select></label>
    <label class="check-row"><input id="lActive" type="checkbox" ${d.active === false ? '' : 'checked'} /> Layout ativo</label>
    <div class="field"><span>SMS para testar</span><textarea id="lTest" rows="4" placeholder="Cole aqui uma mensagem real (os dados ficam no aparelho)">${esc(opts.sample || '')}</textarea></div>
    <button class="btn btn-soft" data-action="l-autogen" style="margin-bottom:10px">Gerar modelo a partir do SMS</button>
    <div id="lTestOut"></div>
    <div class="stack"><button class="btn btn-primary" data-action="save-layout">${opts.reparseId ? 'Salvar e corrigir lançamento' : opts.retryFailId ? 'Salvar e tentar novamente' : 'Salvar layout'}</button><button class="btn btn-soft" data-action="sms-test-layout">Testar padrão</button></div>`, '#lTest');
  ['lTest','lPattern','lSender','lRequired','lKind','lMode','lBank'].forEach((id) => { const el = $('#' + id); if (el) el.addEventListener('input', runLayoutTest); });
  document.querySelectorAll('[data-keepfocus]').forEach((b) => b.addEventListener('mousedown', (e) => e.preventDefault()));
  runLayoutTest();
}
function openFail(id) {
  const f = state.smsFailed.find((x) => x.id === id); if (!f) return;
  sheetCtx = { type: 'smsfail', id };
  openSheet(`<h3>SMS não reconhecido</h3>
    <div class="parsed-meta"><span>${esc(f.bank || 'Banco não identificado')}</span><span>${new Date(f.smsTs).toLocaleString('pt-BR')}</span></div>
    <p class="raw"><b>Remetente</b>${esc(f.from || 'Não informado')}</p><p class="raw"><b>Mensagem original</b>${esc(f.body || '')}</p>
    <p class="err">${esc(f.reason || 'Nenhum layout reconheceu esta mensagem.')}</p>
    <div class="stack"><button class="btn btn-primary" data-action="fail-layout" data-id="${esc(f.id)}">Criar / ajustar layout para este SMS</button><button class="btn btn-soft" data-action="fail-manual" data-id="${esc(f.id)}">Lançar manualmente</button><button class="btn btn-soft" data-action="retry-failed" data-id="${esc(f.id)}">Tentar novamente com os layouts atuais</button><button class="btn btn-danger" data-action="fail-ignore" data-id="${esc(f.id)}">Descartar / ignorar</button></div>`);
}
function openSmsTest() {
  sheetCtx = { type: 'smstest', parsed: null };
  openSheet(`<h3>Testar mensagem</h3>
    <label class="field"><span>Remetente ou App (opcional)</span><input id="smsFrom" maxlength="80" placeholder="Ex.: iFood, Uber, Nubank ou 4828" /></label>
    <label class="field"><span>Cole o SMS ou notificação aqui</span><textarea id="smsText" rows="5" placeholder="Ex.: iFood - Pedido confirmado no Madero - R$ 45,90"></textarea></label>
    <div id="smsOut"></div><div class="stack"><button class="btn btn-soft" data-action="sms-test-run">Analisar mensagem</button><button class="btn btn-soft" data-action="sms-test-layout">Criar layout com esta mensagem</button></div>`, '#smsText');
}

/* ================= toast ================= */
let toastTimer;
function toast(msg, undo) {
  $('#toastMsg').textContent = msg; $('#toastBtn').hidden = !undo; $('#toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('show'), undo ? 4500 : 2600);
}
$('#toastBtn').addEventListener('click', () => {
  if (lastDeleted) { const d = lastDeleted; state.smsIgnored = state.smsIgnored.filter((x) => !(x.smsHash === d.smsHash && x.smsTs === d.smsTs)); state.exps.push(d); lastDeleted = null; save(); render(); }
  $('#toast').classList.remove('show');
});

/* ================= dados de exemplo ================= */
function loadSample() {
  const cur = thisMonth(); const exps = []; const recs = []; const overrides = {};
  const items = [['Supermercado Extra', 'alimentacao', 'supermercado', 620, 8], ['Padaria Bella', 'alimentacao', 'padaria', 85, 15], ['iFood', 'alimentacao', 'delivery', 140, 19], ['Outback', 'alimentacao', 'restaurante', 190, 24],
    ['Posto Shell', 'carro', 'combustivel', 260, 3], ['Estapar', 'carro', 'estacionamento', 40, 11], ['Uber', 'transporte', 'uber-99', 70, 17], ['Cinemark', 'lazer', 'cinema-e-shows', 60, 13],
    ['Drogasil', 'saude', 'farmacia', 90, 16], ['Renner', 'vestuario', 'roupas', 230, 21], ['Udemy', 'educacao', 'cursos', 45, 9], ['Petz', 'familia', 'pets', 120, 22]];
  for (let off = 5; off >= 0; off--) {
    const ym = shiftMonth(cur, -off); const last = off === 0 ? new Date().getDate() : daysIn(ym);
    items.forEach(([d, c, s, v, day], i) => {
      if (day > last || (off > 0 && (i + off) % 4 === 0)) return;
      exps.push({ id: `s${off}-${i}`, type: 'despesa', desc: d, catId: c, subId: `${c}.${s}`, value: r2(v * (0.8 + ((i * 7 + off * 13) % 9) / 20)), date: `${ym}-${pad(day)}` });
    });
  }
  const R = (id, type, desc, value, catId, sub, day, startOff, mode = 'fixa', parcels = 0, total = null) => recs.push({ id, type, desc, value, catId, subId: `${catId}.${sub}`, day, startYm: shiftMonth(cur, startOff), mode, parcels, total, endYm: null });
  R('rx-aluguel', 'despesa', 'Aluguel', 1800, 'moradia', 'aluguel', 5, -6);
  R('rx-cond', 'despesa', 'Condomínio', 450, 'moradia', 'condominio', 10, -6);
  R('rx-net', 'despesa', 'Internet fibra', 110, 'moradia', 'internet', 12, -6);
  R('rx-netflix', 'despesa', 'Netflix', 45, 'lazer', 'streaming', 7, -6);
  R('rx-acad', 'despesa', 'Academia', 120, 'saude', 'academia', 2, -6);
  R('rx-plano', 'despesa', 'Plano de saúde', 380, 'saude', 'plano-de-saude', 15, -6);
  R('rx-note', 'despesa', 'Notebook', 360, 'trabalho', 'equipamentos', 20, -3, 'parcelada', 10, 3600);
  R('rx-sal', 'receita', 'Salário', 6500, 'salario', 'salario', 5, -6);
  R('rx-free', 'receita', 'Freelance', 900, 'renda-extra', 'freelance', 25, -2);
  recs.forEach((r) => { for (let off = 6; off >= 0; off--) { const ym = shiftMonth(cur, -off); if (ym < cur || (ym === cur && r.day <= new Date().getDate())) overrides[`${r.id}|${ym}`] = { paid: true }; } });
  state.exps = exps; state.recs = recs; state.overrides = overrides;
}

function download(name, content, type) {
  if (NATIVE && Android.saveFile) { const ok = Android.saveFile(name, content, type); toast(ok ? `${name} salvo em Downloads` : 'Não foi possível salvar o arquivo'); return; }
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
  toast('Arquivo exportado');
}
const fbErr = (m) => { const el = $('#fbErr'); if (el) el.textContent = m; else toast(m); };

/* ================= ações ================= */
const actions = {
  go: (t) => go(t.dataset.tab),
  'goto-sub': (t) => go(t.dataset.tab),
  back: () => go('mais'),
  prev: () => { ui.ym = shiftMonth(ui.ym, -1); render(); },
  next: () => { ui.ym = shiftMonth(ui.ym, 1); render(); },
  'set-month': (t) => { ui.ym = t.dataset.ym; buzz(); render(); },
  add: () => { buzz(); openEntrySheet(); },
  'new-fixa': () => openEntrySheet({ mode: 'fixa', type: ui.tab === 'fixas' ? ui.fixType : 'despesa' }),
  'see-all': () => { ui.filter = 'all'; go('extrato'); },
  'filter-cat': (t) => { ui.filter = t.dataset.id; go('extrato'); },
  'filter-type': (t) => { ui.filter = 't:' + t.dataset.v; go('extrato'); },
  chip: (t) => { ui.filter = t.dataset.id; document.querySelectorAll('#chips .chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.id === ui.filter)); renderTxList(); },
  'fix-type': (t) => { ui.fixType = t.dataset.v; render(); },
  'cat-type': (t) => { ui.catType = t.dataset.v; render(); },
  'toggle-cat': (t) => { ui.openCat = ui.openCat === t.dataset.id ? null : t.dataset.id; render(); },
  'export-enc': () => openBackupPassword('encrypt'),
  'bk-go': async () => {
    const c = sheetCtx; if (!c || c.type !== 'bkpw') return;
    const err = $('#bkErr'), btn = $('#bkGo'), pw = $('#bkPw').value;
    err.textContent = '';
    if (c.mode === 'encrypt') {
      if (pw.length < 8) return (err.textContent = 'Use ao menos 8 caracteres.');
      if (pw !== $('#bkPw2').value) return (err.textContent = 'As senhas não são iguais.');
    } else if (!pw) return (err.textContent = 'Digite a senha.');
    btn.disabled = true; btn.textContent = 'Processando…';
    try {
      if (c.mode === 'encrypt') {
        const obj = await Features.encryptBackup(JSON.stringify(state), pw);
        closeSheet();
        download(`minhas-despesas-backup-${today()}.mdbackup`, JSON.stringify(obj), 'application/json');
      } else {
        const plain = await Features.decryptBackup(c.payload, pw);
        let s = null; try { s = JSON.parse(plain); } catch (e) {}
        closeSheet();
        restoreFromObject(s);
      }
    } catch (e) { btn.disabled = false; btn.textContent = c.mode === 'encrypt' ? 'Exportar' : 'Abrir backup'; err.textContent = e.message || 'Não foi possível processar o backup.'; }
  },
  'import-stmt': () => $('#stmtFile').click(),
  'import-go': () => {
    const c = sheetCtx; if (!c || c.type !== 'stmt') return;
    const skip = new Set([...document.querySelectorAll('.imp-chk')].filter((x) => !x.checked).map((x) => +x.dataset.i));
    let n = 0, last = '';
    c.rows.forEach((t, i) => {
      if (i < c.shownCount && skip.has(i)) return;
      const k = statementCat(t), key = merchantKey(t.desc), m = key && state.merchants[key];
      state.exps.push({ id: uid(), type: t.type, desc: (m && m.alias) || cleanName(t.desc) || t.desc, value: t.value, date: t.date, catId: k.catId, subId: k.subId, source: 'import', mkey: key || '', catAuto: true, ofxId: t.id || '', reviewed: true });
      if (t.date > last) last = t.date; n++;
    });
    if (!n) { toast('Nada selecionado'); return; }
    save(); closeSheet(); ui.ym = last.slice(0, 7); go('extrato'); toast(`${n} lançamento${n > 1 ? 's' : ''} importado${n > 1 ? 's' : ''}`);
  },
  review: () => openReview(),
  'review-ok': (t) => { const e = state.exps.find((x) => x.id === t.dataset.id); if (e) { e.reviewed = true; save(); } openReview(); },
  'review-all': () => { const n = pendingReview().length; pendingReview().forEach((e) => { e.reviewed = true; }); save(); closeSheet(); render(); toast(`${n} lançamento${n > 1 ? 's' : ''} confirmado${n > 1 ? 's' : ''}`); },
  'sub-add': (t) => {
    const x = detectedSubs().find((y) => y.key === t.dataset.key); if (!x) return;
    state.recs.push({ id: uid(), endYm: null, type: 'despesa', desc: x.desc, catId: x.catId, subId: x.subId, day: x.day, startYm: shiftMonth(x.lastDate.slice(0, 7), 1), mode: 'fixa', parcels: 0, value: x.value, total: null });
    save(); render(); toast(`${x.desc} cadastrada como despesa fixa`);
  },
  'sub-ignore': (t) => { const k = new Set(String(state.settings.subsIgnored || '').split('|').filter(Boolean)); k.add(t.dataset.key); state.settings.subsIgnored = [...k].join('|'); save(); render(); },
  'edit-exp': (t) => { if (t.dataset.id) openEntrySheet({ id: t.dataset.id }); },
  'open-occ': (t) => { if (t.dataset.id) openOcc(t.dataset.id); },
  'open-rec': (t) => openEntrySheet({ recId: t.dataset.id }),
  'open-merch': (t) => openMerchant(t.dataset.id),
  'toggle-generic': () => { state.settings.generic = state.settings.generic === false; save(); render(); },
  'new-layout': () => openLayoutSheet(),
  'edit-layout': (t) => openLayoutSheet(t.dataset.id),
  'toggle-layout': (t) => { const l = state.layouts.find((x) => x.id === t.dataset.id); if (!l) return; l.active = l.active === false; save(); render(); },
  'duplicate-layout': (t) => { const l = state.layouts.find((x) => x.id === t.dataset.id); if (!l) return; state.layouts.push({ ...l, id: uid(), name: `${l.name || l.bank} (cópia)`, active: true, hits: 0, seeded: false }); save(); render(); toast('Layout duplicado'); },
  'del-layout': (t) => { if (!confirm('Excluir este layout de SMS?')) return; state.layouts = state.layouts.filter((x) => x.id !== t.dataset.id); save(); render(); toast('Layout excluído'); },
  'l-ph': (t) => { const el = $('#lPattern'); if (!el) return; const marker = t.dataset.marker || ''; const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? a; el.setRangeText(marker, a, b, 'end'); el.focus(); runLayoutTest(); },
  'l-autogen': () => autoTemplate(),
  'save-layout': () => {
    const l = layoutFromForm();
    if (!l.name.trim()) return toast('Dê um nome ao layout');
    if (!l.pattern.trim()) return toast('Informe o padrão do layout');
    const unsafe = unsafePatternReason(l.pattern, l.kind === 'regex' ? 'regex' : 'template');
    if (unsafe) return toast(unsafe);
    if (l.kind === 'regex') { try { new RegExp(l.pattern, 'iu'); } catch (e) { return toast('A expressão regular tem um erro'); } }
    const draftId = sheetCtx.draft.id, reparseId = sheetCtx.reparseId, retryFailId = sheetCtx.retryFailId;
    if (draftId) { const i = state.layouts.findIndex((x) => x.id === draftId); if (i >= 0) state.layouts[i] = l; else state.layouts.push(l); } else state.layouts.push(l);
    save(); closeSheet();
    const corrected = reparseId ? reparseExpense(reparseId) : false;
    const retried = retryFailId ? retryFailed(retryFailId) : false;
    render(); toast(corrected ? 'Layout salvo e lançamento corrigido' : retried ? 'Layout salvo e SMS reconhecido' : 'Layout salvo');
  },
  'fix-layout': (t) => { const e = state.exps.find((x) => x.id === t.dataset.id); if (!e) return; closeSheet(); openLayoutSheet(e.layoutId && e.layoutId !== 'generic' ? e.layoutId : null, { sample: e.raw || '', bank: e.bank || guessBank(`${e.from || ''} ${e.raw || ''}`) || 'Geral', reparseId: e.id }); },
  'open-fail': (t) => openFail(t.dataset.id),
  'fail-layout': (t) => { const f = state.smsFailed.find((x) => x.id === t.dataset.id); if (!f) return; closeSheet(); openLayoutSheet(null, { sample: f.body, bank: f.bank || guessBank(`${f.from || ''} ${f.body}`) || 'Geral', retryFailId: f.id }); },
  'retry-failed': (t) => { const id = t.dataset.id || sheetCtx?.id; closeSheet(); const ok = retryFailed(id); render(); toast(ok ? 'SMS processado' : 'Ainda não reconhecido; revise o layout'); },
  'fail-manual': (t) => { const f = state.smsFailed.find((x) => x.id === t.dataset.id); if (!f) return; const p = parseSms(f.body, f.smsTs); const prefill = p || { desc: 'Compra pelo SMS', date: toISO(new Date(f.smsTs)) }; closeSheet(); openEntrySheet({ prefill, fromFailId: f.id }); },
  'fail-ignore': (t) => { const f = state.smsFailed.find((x) => x.id === t.dataset.id || x.id === sheetCtx?.id); if (!f) return; state.smsIgnored.push({ smsHash: f.smsHash, smsTs: f.smsTs }); state.smsFailed = state.smsFailed.filter((x) => x.id !== f.id); save(); closeSheet(); render(); toast('SMS descartado; não será importado novamente'); },
  'sms-test-layout': () => { const body = $('#smsText')?.value.trim(); if (!body) return toast('Cole uma mensagem primeiro'); const bank = guessBank(`${$('#smsFrom')?.value || ''} ${body}`) || 'Geral'; closeSheet(); openLayoutSheet(null, { sample: body, bank }); },
  etype: (t) => {
    sheetCtx.etype = t.dataset.v;
    document.querySelectorAll('#typeSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === sheetCtx.etype));
    $('#amtWrap').classList.toggle('inc', sheetCtx.etype === 'receita');
    if ((catById(sheetCtx.catId).type || 'despesa') !== sheetCtx.etype) { sheetCtx.catId = catsOf(sheetCtx.etype)[0]?.id; sheetCtx.subId = ''; }
    refreshPickers(); renderRepExtra();
  },
  'pick-cat': (t) => { if (sheetCtx.catId !== t.dataset.id) sheetCtx.subId = ''; sheetCtx.catId = t.dataset.id; buzz(); refreshPickers(); },
  'pick-sub': (t) => { sheetCtx.subId = t.dataset.id; document.querySelectorAll('#subChips .chip').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === sheetCtx.subId)); },
  rep: (t) => { sheetCtx.mode = t.dataset.v; document.querySelectorAll('#repSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === sheetCtx.mode)); renderRepExtra(); },
  parc: (t) => { sheetCtx.parcels = Math.max(2, Math.min(72, sheetCtx.parcels + +t.dataset.d)); renderRepExtra(); },
  'save-entry': () => {
    const err = $('#fErr'); const date = $('#fDate').value; const c = sheetCtx;
    if (!c.cents) return (err.textContent = 'Informe um valor maior que zero.');
    if (!c.catId) return (err.textContent = 'Escolha uma categoria.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return (err.textContent = 'Informe uma data válida.');
    const value = c.cents / 100;
    const desc = $('#fDesc').value.trim() || subName(c.catId, c.subId) || catById(c.catId).name;
    if (c.recId || c.mode !== 'none') {
      const n = c.parcels;
      const data = { type: c.etype, desc, catId: c.catId, subId: c.subId, day: +date.slice(8), startYm: date.slice(0, 7), mode: c.mode, parcels: c.mode === 'parcelada' ? n : 0, value: c.mode === 'parcelada' ? r2(value / n) : value, total: c.mode === 'parcelada' ? value : null };
      if (c.recId) Object.assign(state.recs.find((x) => x.id === c.recId), data);
      else state.recs.push({ id: uid(), endYm: null, ...data });
      save(); closeSheet(); render();
      return toast(c.mode === 'parcelada' ? `Parcelado em ${n}x de ${brl(data.value)}` : c.recId ? 'Recorrência atualizada' : `${c.etype === 'receita' ? 'Receita' : 'Despesa'} fixa cadastrada`);
    }
    const data = { type: c.etype, desc, value, catId: c.catId, subId: c.subId, date };
    if (c.fromFailId) {
      const f = state.smsFailed.find((x) => x.id === c.fromFailId);
      if (f) Object.assign(data, { source: f.source || 'sms', bank: f.bank || '', smsHash: f.smsHash, smsTs: f.smsTs, raw: String(f.body || '').slice(0, 400), from: f.from || '', catAuto: false });
      state.smsFailed = state.smsFailed.filter((x) => x.id !== c.fromFailId);
    }
    if (c.id) data.reviewed = true;
    let msg = c.id ? 'Lançamento atualizado' : 'Lançamento adicionado';
    let note = '';
    if (c.id) {
      const ex = state.exps.find((x) => x.id === c.id);
      if (ex.mkey && (ex.catId !== data.catId || ex.subId !== data.subId || ex.desc !== data.desc)) {
        const m = state.merchants[ex.mkey] || { key: ex.mkey, name: ex.desc, count: 1 };
        m.catId = data.catId; m.subId = data.subId; if (ex.desc !== data.desc) m.alias = data.desc; m.confirmed = true;
        state.merchants[ex.mkey] = m;
        Object.assign(ex, data, { catAuto: true });
        const n = applyMerchant(ex.mkey, ex.id);
        msg = `Aprendi: ${m.alias || m.name} → ${catLabel(m.catId, m.subId)}${n ? ` · +${n} atualizado${n > 1 ? 's' : ''}` : ''}`;
      } else Object.assign(ex, data, ex.catId !== data.catId ? { catAuto: false } : {});
    } else {
      state.exps.push({ id: uid(), ...data });
      if (data.type === 'despesa') note = budgetNote(data.catId, date.slice(0, 7), value);
    }
    save(); buzz();
    const moved = date.slice(0, 7) !== ui.ym; ui.ym = date.slice(0, 7);
    closeSheet(); render(); toast(note || (moved && !c.id ? `Salvo em ${monthName(ui.ym).toLowerCase()}` : msg));
  },
  'del-exp': () => {
    const i = state.exps.findIndex((x) => x.id === sheetCtx.id); if (i < 0) return;
    lastDeleted = state.exps.splice(i, 1)[0];
    if (lastDeleted.source === 'sms' || lastDeleted.source === 'push') state.smsIgnored.push({ smsHash: lastDeleted.smsHash, smsTs: lastDeleted.smsTs });
    save(); closeSheet(); render(); toast('Lançamento excluído', true);
  },
  'del-rec': () => {
    if (!confirm('Excluir esta recorrência de todos os meses?')) return;
    const id = sheetCtx.recId; state.recs = state.recs.filter((r) => r.id !== id);
    Object.keys(state.overrides).forEach((k) => { if (k.startsWith(id + '|')) delete state.overrides[k]; });
    save(); closeSheet(); render(); toast('Recorrência excluída');
  },
  'toggle-paid': (t) => {
    const key = t.dataset.id.slice(2); const o = state.overrides[key] || {};
    o.paid = !o.paid; state.overrides[key] = o; buzz(); save(); render();
  },
  'occ-paid': () => { const key = `${sheetCtx.recId}|${sheetCtx.ym}`; const o = state.overrides[key] || {}; o.paid = !o.paid; state.overrides[key] = o; save(); closeSheet(); render(); toast(o.paid ? 'Marcado como pago' : 'Pagamento desmarcado'); },
  'occ-save': () => { if (!sheetCtx.cents) return; const ym = sheetCtx.ym; const key = `${sheetCtx.recId}|${ym}`; state.overrides[key] = { ...(state.overrides[key] || {}), value: sheetCtx.cents / 100 }; save(); closeSheet(); render(); toast(`Valor de ${monthName(ym).toLowerCase()} atualizado`); },
  'occ-del': () => { const key = `${sheetCtx.recId}|${sheetCtx.ym}`; state.overrides[key] = { ...(state.overrides[key] || {}), deleted: true }; save(); closeSheet(); render(); toast('Removido deste mês'); },
  'occ-end': () => {
    const r = state.recs.find((x) => x.id === sheetCtx.recId); const ym = sheetCtx.ym;
    if (!confirm(`Encerrar “${r.desc}” a partir de ${monthLabel(ym)}?`)) return;
    if (ym <= r.startYm) { state.recs = state.recs.filter((x) => x.id !== r.id); }
    else if (r.mode === 'parcelada') { r.parcels = monthsBetween(r.startYm, ym); r.total = null; }
    else r.endYm = shiftMonth(ym, -1);
    save(); closeSheet(); render(); toast('Recorrência encerrada');
  },
  'new-cat': () => openCatSheet(),
  'edit-cat': (t) => openCatSheet(t.dataset.id),
  'pick-emoji': (t) => { sheetCtx.icon = t.dataset.v; document.querySelectorAll('#emojiGrid button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === sheetCtx.icon)); },
  'pick-color': (t) => { sheetCtx.color = t.dataset.v; document.querySelectorAll('#colorRow button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === sheetCtx.color)); },
  'add-sub': () => {
    const inp = $('#newSub'); const name = inp.value.trim(); if (!name) return;
    syncSubNames();
    if (sheetCtx.subs.some((s) => s.name.toLowerCase() === name.toLowerCase())) { toast('Essa subcategoria já existe'); return; }
    const base = sheetCtx.id || slug($('#cName').value) || 'nova';
    let id = `${base}.${slug(name)}`; while (sheetCtx.subs.some((s) => s.id === id)) id += '-2';
    sheetCtx.subs.push({ id, name }); inp.value = ''; renderSubList(); inp.focus();
  },
  'del-sub': (t) => { syncSubNames(); sheetCtx.subs = sheetCtx.subs.filter((s) => s.id !== t.dataset.id); renderSubList(); },
  'save-cat': () => {
    syncSubNames();
    const name = $('#cName').value.trim(); const err = $('#cErr');
    if (!name) return (err.textContent = 'Informe o nome da categoria.');
    if (state.cats.some((c) => c.id !== sheetCtx.id && c.name.toLowerCase() === name.toLowerCase())) return (err.textContent = 'Já existe uma categoria com esse nome.');
    const subs = sheetCtx.subs.map((s) => ({ id: s.id, name: s.name.trim() })).filter((s) => s.name);
    const data = { name, icon: sheetCtx.icon, color: sheetCtx.color, type: sheetCtx.ctype, budget: sheetCtx.ctype === 'despesa' ? sheetCtx.cents / 100 : 0, subs };
    const editing = !!sheetCtx.id;
    if (editing) Object.assign(state.cats.find((c) => c.id === sheetCtx.id), data);
    else { let id = slug(name) || uid(); while (state.cats.some((c) => c.id === id)) id += '-' + uid().slice(-3); state.cats.push({ id, ...data }); }
    save(); closeSheet(); render(); toast(editing ? 'Categoria atualizada' : 'Categoria salva');
  },
  'del-cat': () => { state.cats = state.cats.filter((c) => c.id !== sheetCtx.id); if (ui.filter === sheetCtx.id) ui.filter = 'all'; save(); closeSheet(); render(); toast('Categoria excluída'); },
  'save-merch': () => {
    const m = state.merchants[sheetCtx.key]; if (!m) return;
    m.alias = $('#mAlias').value.trim(); m.catId = sheetCtx.catId; m.subId = sheetCtx.subId; m.confirmed = true;
    let n = 0;
    if ($('#mApply') && $('#mApply').checked) state.exps.forEach((e) => { if (e.mkey === m.key) { e.catId = m.catId; e.subId = m.subId; e.desc = m.alias || m.name; e.catAuto = true; n++; } });
    save(); closeSheet(); render(); toast(n ? `Salvo · ${n} lançamento${n > 1 ? 's' : ''} atualizado${n > 1 ? 's' : ''}` : 'Estabelecimento salvo');
  },
  'del-merch': () => { delete state.merchants[sheetCtx.key]; state.exps.forEach((e) => { if (e.mkey === sheetCtx.key) e.mkey = ''; }); save(); closeSheet(); render(); toast('Estabelecimento esquecido'); },
  settings: () => openSettings(),
  'close-sheet': () => closeSheet(),
  export: () => download(`minhas-despesas-backup-${today()}.json`, JSON.stringify(state, null, 2), 'application/json'),
  'export-csv': () => {
    const rows = [['Data', 'Tipo', 'Descrição', 'Categoria', 'Subcategoria', 'Valor', 'Origem', 'Situação']].concat(
      entries(ui.ym).sort((a, b) => a.date.localeCompare(b.date)).map((e) => [dmy(e.date), e.type === 'receita' ? 'Receita' : 'Despesa', e.desc, catById(e.catId).name, subName(e.catId, e.subId), e.value.toFixed(2).replace('.', ','), e.kind === 'rec' ? (e.mode === 'parcelada' ? 'Parcela' : 'Fixa') : e.source === 'push' ? 'Push' : e.source === 'sms' ? 'SMS' : 'Manual', e.kind === 'rec' ? (e.paid ? 'Pago' : 'Pendente') : '']));
    download(`lancamentos-${ui.ym}.csv`, '\uFEFF' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n'), 'text/csv;charset=utf-8');
  },
  import: () => $('#importFile').click(),
  sample: () => { if ((state.exps.length || state.recs.length) && !confirm('Substituir lançamentos e recorrências pelos dados de exemplo?')) return; loadSample(); save(); closeSheet(); ui.ym = thisMonth(); go('home'); toast('Dados de exemplo carregados'); },
  wipe: () => { if (!confirm('Apagar TODOS os dados (também na nuvem, se conectado)? Não pode ser desfeito.')) return; state = emptyState(); save(); closeSheet(); ui.filter = 'all'; go('home'); toast('Dados apagados'); },
  install: async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; closeSheet(); },
  'sms-enable': () => { if (NATIVE && smsSupported()) Android.requestSmsPermission(); else toast('Disponível apenas na versão direta Android'); },
  'toggle-lock': () => { if (!NATIVE || !Android.setLockEnabled) return; Android.setLockEnabled(!Android.isLockEnabled()); toast(Android.isLockEnabled() ? 'Bloqueio ativado' : 'Bloqueio desativado'); openSettings(); },
  'toggle-alert': (t) => { const k = t.dataset.v; if (!NATIVE || !Android.setAlertPref) return; Android.setAlertPref(k, !Android.getAlertPref(k)); openSettings(); },
  'notif-disclosure': () => openNotifDisclosure(),
  'notif-enable': () => { closeSheet(); if (NATIVE && Android.requestNotificationAccess) Android.requestNotificationAccess(); else toast('Disponível apenas no app Android'); },
  'post-notif-enable': () => { if (NATIVE && Android.requestPostNotifications) Android.requestPostNotifications(); },
  'open-privacy': () => {
    const url = 'https://minhas-despesas-582a6.web.app/privacidade.html';
    if (NATIVE && Android.openUrl) Android.openUrl(url);
    else window.open(url, '_blank');
  },
  'push-apps': () => openPushAppsSheet(),
  'push-scan': () => {
    if (!NATIVE || !Android.scanActiveNotifications) return toast('Disponível apenas no app Android');
    toast('Lendo notificações…'); setTimeout(() => { toast(Android.scanActiveNotifications()); setTimeout(pullPending, 400); }, 60);
  },
  'push-diag': () => {
    if (!NATIVE || !Android.getPushDiagnostics) return toast('Disponível apenas no app Android');
    let list = []; try { list = JSON.parse(Android.getPushDiagnostics() || '[]'); } catch (e) {}
    openSheet(`<h3>Notificações ignoradas</h3><p class="note">Notificações com valor que não viraram compra, e o motivo. Guardadas só neste aparelho (as últimas 25).</p>
      ${list.length ? list.map((i) => `<div class="raw"><b>${esc(i.pkg)}</b>${esc(i.text)}<br><i>Motivo: ${esc(i.reason)}</i></div>`).join('') : '<div class="empty"><p>Nada ignorado até agora.</p></div>'}
      <div class="stack">${list.length ? '<button class="btn btn-soft" data-action="push-diag-clear">Limpar lista</button>' : ''}<button class="btn btn-primary" data-action="close-sheet">Fechar</button></div>`);
    sheetCtx = { type: 'diag' };
  },
  'push-diag-clear': () => { if (Android.clearPushDiagnostics) Android.clearPushDiagnostics(); closeSheet(); toast('Lista limpa'); },
  'toggle-push-app': (t) => {
    const pkg = t.dataset.pkg; if (!pkg || !NATIVE || !Android.setPushAppBlocked) return;
    const blocked = !!t.checked;
    Android.setPushAppBlocked(pkg, blocked);
    const item = sheetCtx?.apps?.find((x) => x.pkg === pkg);
    if (item) item.blocked = blocked;
    toast(blocked ? 'App ignorado no Push' : 'App monitorado no Push');
  },
  'block-exp-app': (t) => {
    const pkg = t.dataset.pkg, name = t.dataset.name || pkg;
    if (!pkg || !NATIVE || !Android.setPushAppBlocked) return;
    if (!confirm(`Ignorar futuras notificações de “${name}”?`)) return;
    Android.setPushAppBlocked(pkg, true);
    toast(`${name} adicionado aos apps ignorados`);
  },
  'sms-import': () => {
    let list = []; try { list = JSON.parse(Android.readInbox(60) || '[]'); } catch (e) {}
    const before = state.smsFailed.length, n = addFromSms(list).added, failAdded = state.smsFailed.length - before; closeSheet(); render();
    toast(n ? `${n} despesa${n > 1 ? 's' : ''} importada${n > 1 ? 's' : ''}${failAdded ? ` · ${failAdded} para revisar` : ''}` : failAdded ? `${failAdded} SMS para revisar em Layouts` : 'Nenhuma compra nova encontrada');
  },
  'sms-test': () => openSmsTest(),
  'sms-test-run': () => {
    const body = $('#smsText').value.trim(), from = $('#smsFrom')?.value.trim() || '', out = $('#smsOut');
    if (!body) { out.innerHTML = '<p class="err">Cole uma mensagem primeiro.</p>'; return; }
    const result = parseMessage({ body, from, ts: Date.now() });
    sheetCtx.parsed = result.status === 'parsed' ? { body, from, ts: Date.now() } : null;
    if (result.status === 'ignored') { out.innerHTML = '<p class="note">Esta mensagem será ignorada (por exemplo, estorno, fatura ou código).</p>'; return; }
    if (result.status !== 'parsed') { out.innerHTML = `<p class="err">${esc(result.reason || 'Não reconheci uma compra nesta mensagem.')}</p><button class="btn btn-soft" data-action="sms-test-layout">Criar layout para este SMS</button>`; return; }
    const p = result.parsed, resolved = resolveMerchant(p, 'dry'), known = resolved.key && state.merchants[resolved.key];
    const cat = known ? validCat(known.catId, known.subId) : resolved.cat;
    out.innerHTML = `<div class="parsed">${txHTML({ id: '', kind: 'exp', type: 'despesa', desc: known && known.alias ? known.alias : resolved.desc, value: p.value, date: p.date, catId: cat.catId, subId: cat.subId })}
      <div class="parsed-meta"><span>${p.kind === 'pix' ? 'Pix' : p.kind === 'saque' ? 'Saque' : 'Compra'}</span>${p.bank ? `<span>${esc(p.bank)}</span>` : ''}${p.card ? `<span>Final ${esc(p.card)}</span>` : ''}<span>${dmy(p.date)}</span><span>${p.layoutId === 'generic' ? 'Leitor genérico' : 'Layout: ' + esc(state.layouts.find((l) => l.id === p.layoutId)?.name || 'personalizado')}</span>${p.installments ? `<span>Parcela ${p.installments.current}/${p.installments.total}</span>` : ''}</div></div>
      <div class="stack" style="margin-bottom:10px"><button class="btn btn-primary" data-action="sms-test-add">Adicionar como despesa</button></div>`;
  },
  'sms-test-add': () => { if (!sheetCtx.parsed) return; const n = addFromSms([sheetCtx.parsed]).added; closeSheet(); render(); toast(n ? 'Despesa adicionada' : 'Essa mensagem já foi lançada ou não reconhecida'); },
    'fb-save-cfg': () => {
    const c = cleanFbConfig(parseFbConfig($('#fbCfg').value));
    if (!c) return fbErr('Não consegui ler a configuração. Cole o bloco firebaseConfig completo do seu projeto (apiKey, authDomain, projectId e appId).');
    const cur = getFbConfig();
    if (!cur || cur.projectId !== c.projectId) {
      const diff = FIREBASE_CONFIG && FIREBASE_CONFIG.projectId !== c.projectId ? '\n\nAtenção: ele é diferente do projeto que vem configurado no app.' : '';
      if (!confirm(`Seus lançamentos, categorias e o texto dos SMS e notificações capturados serão enviados para o projeto Firebase "${c.projectId}". Quem administra esse projeto consegue ler todos esses dados.\n\nSó continue se o projeto for seu. Nunca cole uma configuração enviada por outra pessoa.${diff}`)) return;
    }
    localStorage.setItem('md-fbcfg', JSON.stringify(c)); cloud.msg = ''; initFirebase(); render();
  },
  'fb-clear': () => {
    if (!confirm('Remover a configuração do Firebase deste aparelho? Seus dados locais são mantidos.')) return;
    localStorage.removeItem('md-fbcfg');
    if (cloud.fb && cloud.user) cloud.fb.Au.signOut(cloud.fb.auth).catch(() => {});
    location.reload();
  },
  'fb-retry': () => { cloud.fb = null; cloud.msg = ''; initFirebase(); },
  'fb-google': async () => {
    try {
      fbErr('Abrindo o Google…');
      const id = await googleClientId();
      if (!id) return fbErr('Ative o login com Google no Firebase (Authentication › Sign-in method › Google) e tente de novo.');
      Android.googleSignIn(id);
    } catch (e) { fbErr(fbMsg(e)); }
  },
  'fb-login': async () => {
    const email = $('#fbEmail').value.trim(), pass = $('#fbPass').value;
    if (!email || !pass) return fbErr('Informe e-mail e senha.');
    try { cloud.msg = ''; fbErr('Entrando…'); await cloud.fb.Au.signInWithEmailAndPassword(cloud.fb.auth, email, pass); toast('Conectado à nuvem'); } catch (e) { fbErr(fbMsg(e)); }
  },
  'fb-signup': async () => {
    const email = $('#fbEmail').value.trim(), pass = $('#fbPass').value;
    if (!email || !pass) return fbErr('Informe e-mail e uma senha (mínimo 6 caracteres).');
    try { cloud.msg = ''; fbErr('Criando conta…'); await cloud.fb.Au.createUserWithEmailAndPassword(cloud.fb.auth, email, pass); toast('Conta criada e conectada'); } catch (e) { fbErr(fbMsg(e)); }
  },
  'fb-reset': async () => {
    const email = $('#fbEmail').value.trim(); if (!email) return fbErr('Digite seu e-mail acima.');
    try { await cloud.fb.Au.sendPasswordResetEmail(cloud.fb.auth, email); fbErr(''); toast('Enviamos um e-mail para redefinir a senha'); } catch (e) { fbErr(fbMsg(e)); }
  },
  'fb-sync': () => { cloud.msg = ''; pushChanges(); toast('Sincronizando…'); },
  'fb-logout': async () => { if (!confirm('Sair da conta? Os dados continuam neste aparelho.')) return; await cloud.fb.Au.signOut(cloud.fb.auth); toast('Você saiu da conta'); },
  'fb-delete-account': async () => {
    if (!cloud.user || !cloud.fb) return;
    if (!confirm('Excluir permanentemente sua conta e TODOS os dados sincronizados na nuvem? Esta ação não pode ser desfeita.')) return;
    try {
      const { F, Au, db } = cloud.fb;
      const uidv = cloud.user.uid;
      toast('Excluindo dados na nuvem…');
      for (const col of Object.values(COLS)) {
        const snap = await F.getDocs(F.collection(db, 'users', uidv, col));
        const docs = snap.docs;
        for (let i = 0; i < docs.length; i += 400) {
          const b = F.writeBatch(db);
          docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
          await b.commit();
        }
      }
      await F.deleteDoc(F.doc(db, 'users', uidv, 'meta', 'estado')).catch(() => {});
      await Au.deleteUser(cloud.user);
      localStorage.removeItem('md-sync-' + uidv);
      try { if (NATIVE && Android.clearFirebaseAuth) Android.clearFirebaseAuth(); } catch (e) {}
      toast('Conta e dados na nuvem excluídos');
    } catch (e) {
      if (e && e.code === 'auth/requires-recent-login') {
        alert('Por segurança, saia e entre novamente na sua conta antes de excluí-la.');
      } else {
        fbErr(fbMsg(e));
      }
    }
  },
};

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action]');
  if (!t || !actions[t.dataset.action]) return;
  actions[t.dataset.action](t, e);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#sheetWrap').classList.contains('open')) closeSheet(); });
// Confere a estrutura do backup antes de tocar nos dados atuais. Retorna o problema encontrado, ou ''.
function backupProblem(s) {
  if (!isObj(s) || !Array.isArray(s.cats) || !s.cats.length) return 'Arquivo de backup inválido';
  if (!s.cats.every(isObj)) return 'Backup inválido: categorias com formato errado';
  for (const k of ['exps', 'recs', 'layouts', 'smsFailed', 'smsIgnored']) {
    if (s[k] == null) continue;
    if (!Array.isArray(s[k]) || !s[k].every(isObj)) return 'Backup inválido: dados com formato errado';
    if (s[k].length > 100000) return 'Backup grande demais';
  }
  for (const k of ['merchants', 'overrides', 'settings']) if (s[k] != null && !isObj(s[k])) return 'Backup inválido: dados com formato errado';
  return '';
}
function restoreFromObject(s) {
  const problem = backupProblem(s);
  if (problem) { toast(problem); return; }
  let next;
  try { next = migrate(s); } catch (err) { toast('Arquivo de backup inválido'); return; }
  const cloudNote = cloud.user ? '\n\nA nuvem também será atualizada: o que não estiver no backup será apagado dela.' : '';
  if (!confirm(`Substituir todos os dados deste aparelho pelos do backup?\n\nAtual: ${state.exps.length} lançamentos e ${state.recs.length} fixas/parcelas.\nBackup: ${next.exps.length} lançamentos e ${next.recs.length} fixas/parcelas.${cloudNote}\n\nSe quiser guardar os dados atuais, cancele e exporte um backup antes.`)) return;
  state = next; save(); closeSheet(); render(); toast('Backup restaurado');
}
$('#importFile').addEventListener('change', (e) => {
  const f = e.target.files[0]; if (!f) return;
  if (f.size > 20 * 1024 * 1024) { toast('Arquivo grande demais para ser um backup'); e.target.value = ''; return; }
  const rd = new FileReader();
  rd.onload = () => {
    e.target.value = '';
    let s = null;
    try { s = JSON.parse(rd.result); } catch (err) {}
    if (Features.isEncryptedBackup(s)) { openBackupPassword('decrypt', s); return; }
    restoreFromObject(s);
  };
  rd.readAsText(f);
});
(() => {
  const sh = $('#sheet'); let y0 = null, dy = 0;
  sh.addEventListener('touchstart', (e) => { if (sh.scrollTop > 0 || e.target.closest('input,textarea')) return; y0 = e.touches[0].clientY; dy = 0; sh.style.transition = 'none'; }, { passive: true });
  sh.addEventListener('touchmove', (e) => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); if (dy > 0) sh.style.transform = `translate(-50%, ${dy}px)`; }, { passive: true });
  sh.addEventListener('touchend', () => { if (y0 === null) return; sh.style.transition = ''; if (dy > 110) closeSheet(); else sh.style.transform = ''; y0 = null; });
})();
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });

/* Atalho "+" do widget: abre direto a tela de novo lançamento. */
function checkLaunchAction() { try { if (NATIVE && Android.takeLaunchAction && Android.takeLaunchAction() === 'add') openEntrySheet(); } catch (e) {} }
window.onLaunchAction = checkLaunchAction;
saveLocal();
render(true);
pullPending();
checkLaunchAction();
initFirebase();
