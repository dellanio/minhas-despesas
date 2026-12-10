/* =====================================================================
   Lógica pura das funcionalidades novas (sem DOM, sem estado global).
   Carregada antes do app.js; também importável no Node para os testes (tests/features.test.js).
   ===================================================================== */
(function (root) {
  'use strict';

  const r2 = (v) => Math.round(v * 100) / 100;
  const pad = (n) => String(n).padStart(2, '0');
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const monthIdx = (ym) => { const [y, m] = ym.split('-').map(Number); return y * 12 + (m - 1); };
  const ymOf = (iso) => iso.slice(0, 7);
  const isIso = (s) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
  };

  /* ---------- nome normalizado de estabelecimento (usado para agrupar e deduplicar) ---------- */
  const STOP = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'em', 'no', 'na', 'ltda', 'me', 'sa', 'br', 'com', 'www', 'pix', 'compra', 'cartao', 'debito', 'credito', 'pagamento', 'pgto']);
  function normName(s) {
    return fold(s).replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w)).slice(0, 3).join(' ');
  }

  /* ---------- alertas de orçamento ---------- */
  /** Retorna 100 ou 80 quando o gasto cruza esse limite do orçamento; 0 caso contrário. */
  function crossedLevel(prevSpent, nextSpent, budget) {
    if (!(budget > 0)) return 0;
    const a = (prevSpent / budget) * 100, b = (nextSpent / budget) * 100;
    if (a < 100 && b >= 100) return 100;
    if (a < 80 && b >= 80) return 80;
    return 0;
  }
  /** Categorias de despesa que estão a partir de 80% do orçamento. */
  function budgetStatus(cats, totals) {
    return cats
      .filter((c) => (c.type || 'despesa') === 'despesa' && +c.budget > 0)
      .map((c) => { const spent = totals[c.id] || 0; const pct = (spent / c.budget) * 100; return { id: c.id, name: c.name, spent: r2(spent), budget: +c.budget, pct, level: pct >= 100 ? 100 : pct >= 80 ? 80 : 0 }; })
      .filter((x) => x.level > 0)
      .sort((a, b) => b.pct - a.pct);
  }

  /* ---------- assinaturas / recorrências escondidas ---------- */
  /**
   * Procura cobranças que se repetem todo mês (valor parecido) e ainda não viraram despesa fixa.
   * exps: lançamentos avulsos; recs: recorrências já cadastradas; now: 'YYYY-MM-DD'.
   */
  function detectSubscriptions(exps, recs, now) {
    const nowIdx = monthIdx(ymOf(now));
    const covered = new Set((recs || []).filter((r) => (r.type || 'despesa') === 'despesa').map((r) => normName(r.desc)));
    const groups = new Map();
    for (const e of exps || []) {
      if ((e.type || 'despesa') !== 'despesa' || !(e.value > 0) || !isIso(e.date || '')) continue;
      const idx = monthIdx(ymOf(e.date));
      if (idx > nowIdx || nowIdx - idx > 12) continue;
      const key = e.mkey || normName(e.desc);
      if (!key || covered.has(key) || covered.has(normName(e.desc))) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    }
    const out = [];
    for (const [key, list] of groups) {
      const months = [...new Set(list.map((e) => ymOf(e.date)))].sort();
      if (months.length < 3) continue;
      // muitas compras no mesmo mês = hábito (padaria, mercado), não assinatura
      if (list.length / months.length > 1.3) continue;
      // sem buracos grandes entre os meses e ainda ativa (última cobrança nos últimos 2 meses)
      const idxs = months.map(monthIdx);
      let gap = 0; for (let i = 1; i < idxs.length; i++) gap = Math.max(gap, idxs[i] - idxs[i - 1]);
      if (gap > 2 || nowIdx - idxs[idxs.length - 1] > 2) continue;
      const m = median(list.map((e) => e.value));
      const near = list.filter((e) => Math.abs(e.value - m) <= m * 0.12);
      if (near.length < list.length - 1) continue; // no máximo 1 valor fora do padrão
      const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
      const last = sorted[sorted.length - 1];
      const day = Math.round(median(list.map((e) => +e.date.slice(8))));
      out.push({
        key, desc: last.desc, value: r2(last.value), day: Math.min(Math.max(day, 1), 28), months: months.length,
        lastDate: last.date, catId: last.catId, subId: last.subId || '', yearly: r2(last.value * 12),
      });
    }
    return out.sort((a, b) => b.value - a.value);
  }

  /* ---------- importação de extratos (OFX e CSV) ---------- */
  function parseAmount(raw) {
    let s = String(raw == null ? '' : raw).trim();
    if (!s) return NaN;
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    s = s.replace(/R\$|\s/gi, '');
    if (s.startsWith('-')) { neg = !neg; s = s.slice(1); } else if (s.startsWith('+')) s = s.slice(1);
    if (s.endsWith('-')) { neg = !neg; s = s.slice(0, -1); }
    if (/^\d{1,3}(\.\d{3})*(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');      // 1.234,56
    else if (/^\d{1,3}(,\d{3})*(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');                    // 1,234.56
    else if (/^\d+,\d+$/.test(s)) s = s.replace(',', '.');                                      // 12,30
    else if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
    const v = parseFloat(s);
    return Number.isFinite(v) ? (neg ? -v : v) : NaN;
  }
  function parseDate(raw) {
    const s = String(raw || '').trim();
    let m;
    if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return isIso(`${m[1]}-${m[2]}-${m[3]}`) ? `${m[1]}-${m[2]}-${m[3]}` : '';
    if ((m = s.match(/^(\d{4})(\d{2})(\d{2})/))) return isIso(`${m[1]}-${m[2]}-${m[3]}`) ? `${m[1]}-${m[2]}-${m[3]}` : '';
    if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})(?!\d)/))) {
      const y = m[3].length === 2 ? '20' + m[3] : m[3];
      const iso = `${y}-${pad(m[2])}-${pad(m[1])}`;
      return isIso(iso) ? iso : '';
    }
    return '';
  }
  const cleanDesc = (s) => String(s || '').replace(/\s+/g, ' ').replace(/^[\s\-–:]+|[\s\-–:.,;]+$/g, '').slice(0, 60);

  /** OFX 1.x (SGML, sem tags de fechamento) e 2.x (XML). Valor negativo = despesa. */
  function parseOFX(text) {
    const src = String(text || '');
    const blocks = src.split(/<STMTTRN>/i).slice(1);
    const tag = (blk, name) => { const m = blk.match(new RegExp('<' + name + '>([^<\\r\\n]*)', 'i')); return m ? m[1].trim() : ''; };
    const out = [];
    for (const b of blocks) {
      const amt = parseAmount(tag(b, 'TRNAMT'));
      const date = parseDate(tag(b, 'DTPOSTED'));
      if (!Number.isFinite(amt) || amt === 0 || !date) continue;
      const desc = cleanDesc(tag(b, 'MEMO') || tag(b, 'NAME')) || 'Lançamento importado';
      out.push({ id: tag(b, 'FITID'), date, desc, value: r2(Math.abs(amt)), type: amt < 0 ? 'despesa' : 'receita' });
    }
    return out;
  }

  function splitCSV(text, delim) {
    const rows = []; let row = [], cur = '', q = false;
    const s = String(text).replace(/^﻿/, '');
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((c) => c.trim())) rows.push(row); row = []; }
      else cur += ch;
    }
    row.push(cur); if (row.some((c) => c.trim())) rows.push(row);
    return rows;
  }
  /**
   * CSV de banco/cartão. Acha as colunas pelo cabeçalho (data/descrição/valor).
   * Se houver algum valor negativo, negativo = despesa; se todos forem positivos (fatura de cartão), tudo é despesa.
   */
  function parseCSV(text) {
    const first = String(text).replace(/^﻿/, '').split(/\r?\n/).find((l) => l.trim()) || '';
    const counts = { ';': 0, ',': 0, '\t': 0 };
    for (const d of Object.keys(counts)) counts[d] = splitCSV(first, d)[0]?.length || 0;
    const delim = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    const rows = splitCSV(text, delim);
    if (rows.length < 2) return { items: [], error: 'Arquivo sem lançamentos.' };
    const head = rows[0].map((h) => fold(h).trim());
    const find = (re) => head.findIndex((h) => re.test(h));
    const iDate = find(/^(data|date|dt)/), iVal = find(/(valor|value|amount|quantia)/);
    let iDesc = find(/(descri|historico|estabelec|lancamento|memo|title|nome|detalhe)/);
    if (iDate < 0 || iVal < 0) return { items: [], error: 'Não encontrei as colunas de data e valor no cabeçalho.' };
    if (iDesc < 0) iDesc = head.findIndex((_, i) => i !== iDate && i !== iVal);
    const raw = [];
    for (const r of rows.slice(1)) {
      const date = parseDate(r[iDate]), amt = parseAmount(r[iVal]);
      if (!date || !Number.isFinite(amt) || amt === 0) continue;
      raw.push({ date, amt, desc: cleanDesc(r[iDesc]) || 'Lançamento importado' });
    }
    const hasNeg = raw.some((x) => x.amt < 0);
    const items = raw.map((x) => ({
      id: '', date: x.date, desc: x.desc, value: r2(Math.abs(x.amt)),
      type: hasNeg ? (x.amt < 0 ? 'despesa' : 'receita') : 'despesa',
    }));
    return { items, error: '', allExpense: !hasNeg };
  }

  /** Chave para não importar duas vezes o mesmo lançamento (data + centavos + nome). */
  const importKey = (t) => `${t.date}|${Math.round(t.value * 100)}|${normName(t.desc)}`;
  /** Separa o que é novo do que já existe (por FITID do OFX ou pela chave data+valor+nome). */
  function splitDuplicates(items, existing) {
    const ids = new Set(), keys = new Set();
    for (const e of existing || []) { if (e.ofxId) ids.add(e.ofxId); keys.add(importKey({ date: e.date, value: e.value, desc: e.desc })); }
    const fresh = [], dup = [], seen = new Set();
    for (const t of items) {
      const k = importKey(t);
      const isDup = (t.id && ids.has(t.id)) || keys.has(k) || (!t.id && seen.has(k));
      (isDup ? dup : fresh).push(t); seen.add(k);
    }
    return { fresh, dup };
  }

  /* ---------- backup criptografado (PBKDF2-SHA256 + AES-GCM) ---------- */
  const B64 = {
    enc: (buf) => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); },
    dec: (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0)),
  };
  const KDF_ITER = 310000;
  async function deriveKey(password, salt, iter) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const isEncryptedBackup = (o) => !!o && typeof o === 'object' && o.mdBackup === 1 && typeof o.data === 'string' && typeof o.salt === 'string' && typeof o.iv === 'string';
  async function encryptBackup(plainText, password) {
    if (String(password || '').length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt, KDF_ITER);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plainText));
    return { mdBackup: 1, kdf: 'PBKDF2-SHA256', iter: KDF_ITER, salt: B64.enc(salt), iv: B64.enc(iv), data: B64.enc(ct) };
  }
  async function decryptBackup(obj, password) {
    if (!isEncryptedBackup(obj)) throw new Error('Arquivo de backup criptografado inválido.');
    const iter = Number(obj.iter);
    if (!Number.isInteger(iter) || iter < 100000 || iter > 2000000) throw new Error('Arquivo de backup criptografado inválido.');
    try {
      const key = await deriveKey(String(password || ''), B64.dec(obj.salt), iter);
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: B64.dec(obj.iv) }, key, B64.dec(obj.data));
      return new TextDecoder().decode(pt);
    } catch (e) {
      throw new Error('Senha incorreta ou arquivo corrompido.');
    }
  }

  const api = {
    normName, crossedLevel, budgetStatus, detectSubscriptions,
    parseAmount, parseDate, parseOFX, parseCSV, importKey, splitDuplicates,
    isEncryptedBackup, encryptBackup, decryptBackup,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Features = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
