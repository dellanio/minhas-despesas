'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../app/src/main/assets/features.js');

/* ---------------- orçamento ---------------- */
test('crossedLevel: cruza 80% e 100% uma única vez', () => {
  assert.equal(F.crossedLevel(70, 85, 100), 80);
  assert.equal(F.crossedLevel(85, 95, 100), 0);
  assert.equal(F.crossedLevel(95, 105, 100), 100);
  assert.equal(F.crossedLevel(105, 120, 100), 0);
  assert.equal(F.crossedLevel(10, 150, 100), 100, 'pulo direto para >100% avisa só o nível mais alto');
  assert.equal(F.crossedLevel(0, 50, 0), 0, 'sem orçamento não avisa');
});
test('budgetStatus: só categorias de despesa com orçamento a partir de 80%', () => {
  const cats = [
    { id: 'a', name: 'A', budget: 100, type: 'despesa' }, { id: 'b', name: 'B', budget: 100, type: 'despesa' },
    { id: 'c', name: 'C', budget: 0, type: 'despesa' }, { id: 'd', name: 'D', budget: 50, type: 'receita' },
  ];
  const r = F.budgetStatus(cats, { a: 90, b: 120, c: 999, d: 999 });
  assert.deepEqual(r.map((x) => [x.id, x.level]), [['b', 100], ['a', 80]]);
});

/* ---------------- assinaturas ---------------- */
const mk = (desc, value, date, extra = {}) => ({ id: desc + date, type: 'despesa', desc, value, date, catId: 'lazer', ...extra });
test('detectSubscriptions: acha cobrança mensal parecida', () => {
  const exps = [mk('Netflix', 39.9, '2026-09-12'), mk('Netflix', 39.9, '2026-10-12'), mk('Netflix', 44.9, '2026-11-12'), mk('Netflix', 44.9, '2026-12-12')];
  const r = F.detectSubscriptions(exps, [], '2026-12-20');
  assert.equal(r.length, 1);
  assert.equal(r[0].desc, 'Netflix'); assert.equal(r[0].value, 44.9); assert.equal(r[0].day, 12); assert.equal(r[0].months, 4);
  assert.equal(r[0].yearly, 538.8);
});
test('detectSubscriptions: ignora hábito (várias compras por mês), pouco histórico e valores muito variáveis', () => {
  const padaria = []; for (const m of ['09', '10', '11', '12']) for (const d of ['03', '10', '17']) padaria.push(mk('Padaria Zé', 12, `2026-${m}-${d}`));
  assert.equal(F.detectSubscriptions(padaria, [], '2026-12-20').length, 0);
  assert.equal(F.detectSubscriptions([mk('Spotify', 21.9, '2026-11-05'), mk('Spotify', 21.9, '2026-12-05')], [], '2026-12-20').length, 0);
  const var_ = [mk('Mercado X', 80, '2026-09-05'), mk('Mercado X', 310, '2026-10-05'), mk('Mercado X', 40, '2026-11-05'), mk('Mercado X', 500, '2026-12-05')];
  assert.equal(F.detectSubscriptions(var_, [], '2026-12-20').length, 0);
});
test('detectSubscriptions: ignora as já cadastradas como fixa e as que pararam de cobrar', () => {
  const exps = [mk('Netflix', 39.9, '2026-09-12'), mk('Netflix', 39.9, '2026-10-12'), mk('Netflix', 39.9, '2026-11-12')];
  assert.equal(F.detectSubscriptions(exps, [{ type: 'despesa', desc: 'NETFLIX.COM' }], '2026-12-20').length, 0);
  const old = [mk('Gympass', 90, '2026-02-10'), mk('Gympass', 90, '2026-03-10'), mk('Gympass', 90, '2026-04-10')];
  assert.equal(F.detectSubscriptions(old, [], '2026-12-20').length, 0, 'última cobrança há mais de 2 meses = cancelada');
});

/* ---------------- números e datas ---------------- */
test('parseAmount: formatos brasileiro e americano, sinais e parênteses', () => {
  const c = [['1.234,56', 1234.56], ['-1.234,56', -1234.56], ['R$ 12,30', 12.3], ['12,30', 12.3], ['1,234.56', 1234.56], ['-45.9', -45.9], ['(80,00)', -80], ['100', 100], ['12,5-', -12.5]];
  for (const [i, o] of c) assert.equal(F.parseAmount(i), o, i);
  assert.ok(Number.isNaN(F.parseAmount('abc'))); assert.ok(Number.isNaN(F.parseAmount('')));
});
test('parseDate: iso, ofx, dd/mm/aaaa e dd-mm-aa; recusa data impossível', () => {
  assert.equal(F.parseDate('2026-12-09'), '2026-12-09');
  assert.equal(F.parseDate('20261209120000[-3:BRT]'), '2026-12-09');
  assert.equal(F.parseDate('09/12/2026'), '2026-12-09');
  assert.equal(F.parseDate('9-1-26'), '2026-01-09');
  assert.equal(F.parseDate('31/02/2026'), '');
  assert.equal(F.parseDate('ontem'), '');
});

/* ---------------- OFX ---------------- */
const OFX_SGML = `OFXHEADER:100
DATA:OFXSGML
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261203120000[-3:BRT]
<TRNAMT>-45.90
<FITID>20261203001
<MEMO>COMPRA CARTAO PADARIA DO ZE
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261205
<TRNAMT>3500.00
<FITID>20261205002
<NAME>SALARIO EMPRESA
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261206
<TRNAMT>-1.234,56
<FITID>20261206003
<MEMO>ALUGUEL
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261207
<TRNAMT>0.00
<FITID>zero
<MEMO>TARIFA ZERADA
</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
test('parseOFX: SGML sem tags de fechamento, despesa x receita, ignora valor zero', () => {
  const r = F.parseOFX(OFX_SGML);
  assert.equal(r.length, 3);
  assert.deepEqual(r[0], { id: '20261203001', date: '2026-12-03', desc: 'COMPRA CARTAO PADARIA DO ZE', value: 45.9, type: 'despesa' });
  assert.equal(r[1].type, 'receita'); assert.equal(r[1].value, 3500); assert.equal(r[1].desc, 'SALARIO EMPRESA');
  assert.equal(r[2].value, 1234.56);
});
test('parseOFX: XML (2.x) e arquivo sem transações', () => {
  const xml = '<OFX><STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261001</DTPOSTED><TRNAMT>-10.00</TRNAMT><FITID>x1</FITID><MEMO>Cafe</MEMO></STMTTRN></OFX>';
  assert.equal(F.parseOFX(xml)[0].desc, 'Cafe');
  assert.deepEqual(F.parseOFX('texto qualquer'), []);
});

/* ---------------- CSV ---------------- */
test('parseCSV: extrato de banco (negativo = despesa) com ; e aspas', () => {
  const csv = 'Data;Histórico;Valor\n03/12/2026;"PIX ENVIADO; JOAO";-120,00\n05/12/2026;SALARIO;3.500,00\n';
  const r = F.parseCSV(csv);
  assert.equal(r.items.length, 2);
  assert.deepEqual(r.items.map((x) => [x.date, x.type, x.value]), [['2026-12-03', 'despesa', 120], ['2026-12-05', 'receita', 3500]]);
  assert.equal(r.items[0].desc, 'PIX ENVIADO; JOAO');
});
test('parseCSV: fatura de cartão (tudo positivo) vira só despesa; cabeçalho Nubank', () => {
  const csv = 'date,category,title,amount\n2026-12-01,restaurante,Ifood *Pizza,59.90\n2026-12-02,transporte,Uber *Trip,23.50\n';
  const r = F.parseCSV(csv);
  assert.equal(r.allExpense, true);
  assert.deepEqual(r.items.map((x) => [x.desc, x.type, x.value]), [['Ifood *Pizza', 'despesa', 59.9], ['Uber *Trip', 'despesa', 23.5]]);
});
test('parseCSV: erros claros', () => {
  assert.match(F.parseCSV('a;b\n1;2').error, /colunas de data e valor/);
  assert.match(F.parseCSV('Data;Valor').error, /sem lançamentos/i);
  assert.equal(F.parseCSV('Data;Valor;Descrição\nxx;yy;zz').items.length, 0, 'linhas inválidas são puladas');
});

/* ---------------- duplicados ---------------- */
test('splitDuplicates: por FITID e por data+valor+nome, inclusive dentro do próprio arquivo', () => {
  const existing = [{ date: '2026-12-03', value: 45.9, desc: 'Padaria do Zé', ofxId: '' }, { date: '2026-12-09', value: 10, desc: 'X', ofxId: 'F9' }];
  const items = [
    { id: '1', date: '2026-12-03', desc: 'COMPRA PADARIA DO ZE', value: 45.9, type: 'despesa' },
    { id: 'F9', date: '2026-12-10', desc: 'Outro nome', value: 77, type: 'despesa' },
    { id: '', date: '2026-12-11', desc: 'Farmácia', value: 20, type: 'despesa' },
    { id: '', date: '2026-12-11', desc: 'Farmácia', value: 20, type: 'despesa' },
  ];
  const r = F.splitDuplicates(items, existing);
  assert.equal(F.normName('COMPRA PADARIA DO ZE'), F.normName('Padaria do Zé'));
  assert.deepEqual(r.fresh.map((x) => x.desc), ['Farmácia']);
  assert.equal(r.dup.length, 3);
});

/* ---------------- backup criptografado ---------------- */
test('backup: ida e volta, senha errada e adulteração', async () => {
  const plain = JSON.stringify({ v: 3, cats: [{ id: 'a' }], exps: [{ desc: 'Padaria ção' }] });
  const enc = await F.encryptBackup(plain, 'senha-forte-123');
  assert.ok(F.isEncryptedBackup(enc)); assert.ok(!enc.data.includes('Padaria'));
  assert.equal(await F.decryptBackup(enc, 'senha-forte-123'), plain);
  await assert.rejects(F.decryptBackup(enc, 'senha-errada-999'), /incorreta/);
  const tam = { ...enc, data: enc.data.slice(0, -4) + (enc.data.endsWith('AAAA') ? 'BBBB' : 'AAAA') };
  await assert.rejects(F.decryptBackup(tam, 'senha-forte-123'), /incorreta|corrompido/);
  await assert.rejects(F.encryptBackup('x', 'curta'), /8 caracteres/);
  await assert.rejects(F.decryptBackup({ ...enc, iter: 1 }, 'senha-forte-123'), /inválido/);
  const e2 = await F.encryptBackup(plain, 'senha-forte-123');
  assert.notEqual(e2.salt, enc.salt, 'sal e iv são aleatórios a cada exportação');
});
