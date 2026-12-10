// Testa firestore.rules no emulador: documentos reais do app passam, abusos sao recusados.
// Rodar na raiz do projeto (precisa de Java e do Firebase CLI):
//   npm i --no-save @firebase/rules-unit-testing@4 firebase@11
//   firebase emulators:exec --only firestore --project demo-minhas-despesas "node tests/firestore-rules.test.mjs"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, deleteDoc, collection, getDocs, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';

const env = await initializeTestEnvironment({
  projectId: 'demo-minhas-despesas',
  // host e porta vem de FIRESTORE_EMULATOR_HOST, definido pelo firebase emulators:exec
  firestore: { rules: readFileSync(process.argv[2] || 'firestore.rules', 'utf8') },
});
const me = env.authenticatedContext('u1').firestore();
const other = env.authenticatedContext('u2').firestore();
const anon = env.unauthenticatedContext().firestore();
let pass = 0, fail = 0;
async function check(name, p) { try { await p; pass++; console.log('ok  ', name); } catch (e) { fail++; console.log('FAIL', name, '-', e.message.split('\n')[0]); } }

// ---- documentos reais (gerados pelo app com "dados de exemplo" e pelo pipeline de SMS) ----
const real = {
  lancamentos: {
    's5-0': { id: 's5-0', type: 'despesa', desc: 'Supermercado Extra', catId: 'alimentacao', subId: 'alimentacao.supermercado', value: 558, date: '2026-07-08' },
    'n_t1': { id: 'n_t1', nativeId: 'n_t1', type: 'despesa', desc: 'Padaria Teste', value: 87.9, date: '2026-12-09', catId: 'alimentacao', subId: 'alimentacao.padaria', source: 'sms', bank: 'Nubank', smsHash: '1qq9c1f', smsTs: 1796869895962, raw: 'Compra aprovada de R$ 87,90 em PADARIA TESTE no cartao final 1234', from: 'Nubank', pkg: '', mkey: 'padaria teste', catAuto: true, layoutId: 'nu-compra' },
    // formato gravado pelo FirestoreBgSync.kt (REST)
    'n_mxgxqd99_32b5fc': { id: 'n_mxgxqd99_32b5fc', nativeId: 'n_mxgxqd99_32b5fc', type: 'despesa', desc: 'Padaria Teste', value: 45.6, date: '2026-12-09', catId: 'alimentacao', subId: 'alimentacao.padaria', source: 'push', bank: 'Nubank', layoutId: 'generic', smsHash: 'abc', smsTs: 1796869543581, raw: 'Nubank - Compra aprovada de R$ 45,60 em PADARIA TESTE', from: 'Shell', pkg: 'com.android.shell', mkey: 'padaria teste', catAuto: true },
  },
  categorias: {
    familia: { id: 'familia', name: 'Família', icon: '👨‍👩‍👧', color: '#FF8A5B', type: 'despesa', budget: 0, subs: [{ id: 'familia.filhos', name: 'Filhos' }, { id: 'familia.pets', name: 'Pets' }] },
  },
  recorrentes: {
    'rx-aluguel': { id: 'rx-aluguel', type: 'despesa', desc: 'Aluguel', value: 1800, catId: 'moradia', subId: 'moradia.aluguel', day: 5, startYm: '2026-06', mode: 'fixa', parcels: 0, total: null, endYm: null },
    'rx-note': { id: 'rx-note', type: 'despesa', desc: 'Notebook', value: 360, catId: 'trabalho', subId: 'trabalho.equipamentos', day: 20, startYm: '2026-09', mode: 'parcelada', parcels: 10, total: 3600, endYm: null },
    // parcelada gravada pelo Kotlin
    'n_k2': { id: 'n_k2', nativeId: 'n_k2', type: 'despesa', desc: 'Loja X', value: 50.5, total: 151.5, catId: 'outros', subId: 'outros.diversos', day: 9, startYm: '2026-11', mode: 'parcelada', parcels: 3, endYm: null, source: 'sms', bank: 'Itau', layoutId: 'generic', smsHash: 'h', smsTs: 1796869543581, raw: 'Compra parcelada 3x', from: 'Itau', pkg: '', mkey: 'loja x' },
  },
  estabelecimentos: {
    'padaria teste': { key: 'padaria teste', name: 'Padaria Teste', alias: '', catId: 'alimentacao', subId: 'alimentacao.padaria', count: 1, confirmed: false, lastSeen: 1796869895966 },
    'açaí da esquina & cia': { key: 'açaí da esquina & cia', name: 'Açaí da Esquina & Cia', alias: 'Açaí', catId: 'alimentacao', subId: 'alimentacao.lanches', count: 3, confirmed: true, lastSeen: 1796869895966 },
  },
  layoutsSms: {
    'nu-compra': { id: 'nu-compra', bank: 'Nubank', name: 'Compra Nubank', active: true, kind: 'template', sender: '', required: 'compra', pattern: '{*}Compra{*}de {valor} em {loja}{*}', valueMode: 'parcela', hits: 1, seeded: true },
  },
  smsNaoReconhecidos: {
    f_t1: { id: 'f_t1', nativeId: 'n_t9', smsHash: 'abc123', smsTs: 1796869908987, body: 'Mensagem com R$ 5,00 que nao bateu com layout', from: 'Banco', pkg: 'com.banco', source: 'push', bank: 'Banco', reason: 'Nenhum layout reconheceu o valor' },
  },
};
const overrides = {}; for (let i = 0; i < 400; i++) overrides[`rx-${i}|2026-${String(1 + (i % 12)).padStart(2, '0')}`] = { paid: true, value: 10 };
const meta = { overrides, smsIgnored: Array.from({ length: 300 }, (_, i) => ({ nativeId: 'n' + i, smsHash: 'h' + i, smsTs: 1 })), settings: { generic: true } };

// gravacao em lote como o app faz (writeBatch)
const b = writeBatch(me);
for (const [col, docs] of Object.entries(real)) for (const [id, d] of Object.entries(docs)) b.set(doc(me, 'users', 'u1', col, id), d);
b.set(doc(me, 'users', 'u1', 'meta', 'estado'), meta);
await check('lote com todos os documentos reais do app', assertSucceeds(b.commit()));
for (const [col, docs] of Object.entries(real)) for (const [id, d] of Object.entries(docs)) await check(`grava ${col}/${id}`, assertSucceeds(setDoc(doc(me, 'users', 'u1', col, id), d)));
await check('le a propria colecao', assertSucceeds(getDocs(collection(me, 'users', 'u1', 'lancamentos'))));
await check('le meta/estado', assertSucceeds(getDoc(doc(me, 'users', 'u1', 'meta', 'estado'))));
await check('exclui o proprio lancamento', assertSucceeds(deleteDoc(doc(me, 'users', 'u1', 'lancamentos', 's5-0'))));
await check('exclui meta/estado (excluir conta)', assertSucceeds(deleteDoc(doc(me, 'users', 'u1', 'meta', 'estado'))));

// ---- o que tem de ser recusado ----
const L = (d) => setDoc(doc(me, 'users', 'u1', 'lancamentos', 'x'), { id: 'x', type: 'despesa', desc: 'ok', value: 1, date: '2026-12-01', ...d });
await check('outro usuario nao le', assertFails(getDocs(collection(other, 'users', 'u1', 'lancamentos'))));
await check('outro usuario nao grava', assertFails(setDoc(doc(other, 'users', 'u1', 'lancamentos', 'z'), { value: 1 })));
await check('sem login nao le', assertFails(getDoc(doc(anon, 'users', 'u1', 'meta', 'estado'))));
await check('colecao desconhecida', assertFails(setDoc(doc(me, 'users', 'u1', 'qualquer', 'a'), { value: 1 })));
await check('subcolecao aninhada', assertFails(setDoc(doc(me, 'users', 'u1', 'lancamentos', 'a', 'sub', 'b'), { value: 1 })));
await check('documento na raiz do usuario', assertFails(setDoc(doc(me, 'users', 'u1'), { value: 1 })));
await check('value como texto', assertFails(L({ value: '10' })));
await check('value absurdo', assertFails(L({ value: 1e12 })));
await check('data fora do formato', assertFails(L({ date: '09/12/2026' })));
await check('desc enorme (>300)', assertFails(L({ desc: 'a'.repeat(301) })));
await check('raw enorme (>4000)', assertFails(L({ raw: 'a'.repeat(4001) })));
await check('cor que nao e hex', assertFails(L({ color: 'red;background:url(x)' })));
await check('mais de 60 campos', assertFails(L(Object.fromEntries(Array.from({ length: 61 }, (_, i) => ['f' + i, 1])))));
await check('desc numerico', assertFails(L({ desc: 123 })));
await check('subs nao e lista', assertFails(setDoc(doc(me, 'users', 'u1', 'categorias', 'c'), { id: 'c', name: 'C', subs: 'x' })));
await check('id do documento > 300', assertFails(setDoc(doc(me, 'users', 'u1', 'lancamentos', 'a'.repeat(301)), { value: 1 })));
await check('meta com campo extra', assertFails(setDoc(doc(me, 'users', 'u1', 'meta', 'estado'), { settings: {}, outro: 1 })));
await check('meta com smsIgnored gigante', assertFails(setDoc(doc(me, 'users', 'u1', 'meta', 'estado'), { settings: {}, smsIgnored: Array.from({ length: 501 }, () => ({})) })));
await check('outro doc em meta', assertFails(setDoc(doc(me, 'users', 'u1', 'meta', 'x'), { settings: {} })));

console.log(`\n${pass} ok, ${fail} falhas`);
await env.cleanup();
process.exit(fail ? 1 : 0);
