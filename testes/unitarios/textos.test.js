// Telefones, busca, planilha e cópia de segurança.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contem, palavras, simples, trechos } from '../../regras/busca.js';
import { compara, defeitoDaCopia, FORMATO_COPIA, lembreteDaCopia, VERSAO_COPIA } from '../../regras/copia.js';
import { limpaNumero, pontua } from '../../regras/numeros.js';
import { planilha } from '../../regras/planilha.js';

test('telefone, 0800, CEP e ramal', () => {
  assert.equal(limpaNumero('telefone', '+55 (51) 99999-9999'), '51999999999');
  assert.equal(limpaNumero('telefone', '051 3333-3333'), '5133333333');
  assert.equal(limpaNumero('telefone', '99999-9999'), '', 'nunca supõe o DDD');
  assert.equal(limpaNumero('telefone', '0800 123 4567'), '');
  assert.equal(limpaNumero('telefone0800', '0800 123 4567'), '08001234567');
  assert.equal(limpaNumero('cep', '94900-000'), '94900000');
  assert.equal(limpaNumero('cep', '9490'), '');
  assert.equal(limpaNumero('ramal', '1234567'), '');
  assert.equal(pontua('telefone', '51999999999'), '(51) 99999-9999');
  assert.equal(pontua('telefone', '5133333333'), '(51) 3333-3333');
  assert.equal(pontua('telefone0800', '08001234567'), '0800 123 4567');
  assert.equal(pontua('cep', '94900000'), '94900-000');
});
test('busca das listas ignora acentos e maiúsculas', () => {
  for (const [texto, busca] of [
    ['João Ávila', 'joao avila'],
    ['joao', 'JOÃO'],
    ['Antônio Conceição', 'antonio conceicao'],
    ['Lúcia Günther', 'lucia gunther'],
    ['Zoë Muñoz', 'zoe munoz'],
    ['àáâãä èéêë ìíîï òóôõö ùúûü ç ñ ý', 'aaaaa eeee iiii ooooo uuuu c n y'],
    ['Joa\u0303o', 'joao'],
    ['João', 'Joa\u0303o'],
  ])
    assert.ok(contem(texto, busca), texto + ' / ' + busca);
  assert.ok(!contem('João', 'joana'));
  assert.ok(!contem(null, 'x'));
});
test('palavras da busca', () => {
  const dic = { campos: [['estagiarios.telefone', 'Telefone']], colecoes: [['pacientes', 'Pacientes paciente']] };
  const [p] = palavras('excluiu', dic);
  assert.deepEqual(p.acoes, ['excluiu']);
  assert.equal(palavras('28/12/2026', dic)[0].t, '2026-12-28');
  assert.equal(palavras('(51) 99999-9999', dic)[0].n, '51999999999');
  assert.equal(palavras('telefone do paciente', dic).length, 2, 'ligações ficam de fora');
  assert.deepEqual(palavras('telefones', dic)[0].campos, ['estagiarios.telefone']);
});
test('trechos encontrados, sem ligar para acento', () => {
  assert.equal(simples('São João'), 'sao joao');
  assert.deepEqual(trechos('São João', [{ digitado: 'joao', n: '' }]), [[4, 8]]);
  assert.deepEqual(trechos('banana', [{ digitado: 'ana', n: '' }]), [[1, 4]]);
});
test('planilha não deixa passar fórmula', () => {
  assert.equal(
    planilha([
      ['a', 'b"c'],
      ['=1+1', null],
    ]),
    '\ufeff"a";"b""c"\r\n"\'=1+1";""',
  );
});
test('cópia de segurança', () => {
  const r = { colecao: 'pacientes', id: 'p1', dados: { nome: 'A', x: { a: 1, b: [2] } } },
    j = { formato: FORMATO_COPIA, versao: VERSAO_COPIA, registros: [r] };
  assert.equal(defeitoDaCopia(j, ['pacientes']), '');
  assert.equal(defeitoDaCopia({ ...j, versao: 1 }, ['pacientes']), 'versao');
  for (const x of [
    null,
    {},
    { ...j, registros: {} },
    { ...j, registros: [{ ...r, colecao: 'outra' }] },
    { ...j, registros: [{ ...r, id: '../x' }] },
    { ...j, registros: [{ ...r, dados: [] }] },
  ])
    assert.equal(defeitoDaCopia(x, ['pacientes']), 'ruim');
  assert.deepEqual(compara([r], [{ ...r, dados: { x: { b: [2], a: 1 }, nome: 'A' } }]), { novos: [], mudados: [] }, 'a ordem dos campos não importa');
  assert.equal(compara([r], []).novos.length, 1);
  assert.equal(compara([r], [{ ...r, dados: { nome: 'B' } }]).mudados.length, 1);
});
test('lembrete da cópia depois de três meses', () => {
  const em = (ultima, agora) => lembreteDaCopia(ultima, new Date(agora + 'T12:00'));
  assert.equal(em(undefined, '2026-12-29'), '', 'ainda não se sabe');
  assert.equal(em(null, '2026-12-29'), 'Cópia de segurança');
  assert.equal(em('2026-10-01T12:00', '2026-12-31'), '');
  assert.equal(em('2026-10-01T12:00', '2027-01-01'), 'Cópia de segurança (há 3 meses)');
  assert.equal(em('2026-02-10T12:00', '2027-02-09'), 'Cópia de segurança (há 11 meses)');
});
