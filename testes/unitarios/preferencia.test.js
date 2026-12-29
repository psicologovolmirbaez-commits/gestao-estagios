// Preferência de supervisão: o que confere e a frase que o psicólogo lê.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conferePreferencia, lePreferencia } from '../../regras/preferencia.js';

const e = x => ({ tipo: 'Estágio específico', supDia: '', supHora: '', supDia2: '', supHora2: '', supForma: '', ...x });

test('cada dia com o seu horário, e tudo opcional', () => {
  const k = x => conferePreferencia(e(x))?.k;
  assert.equal(k({}), undefined);
  assert.equal(k({ supForma: 'Presencial' }), undefined);
  assert.equal(k({ supDia: 'Terça', supHora: '14:00' }), undefined);
  assert.equal(k({ supDia: 'Terça' }), 'supHora');
  assert.equal(k({ supHora: '14:00' }), 'supDia');
  assert.equal(k({ supDia2: 'Terça', supHora2: '14:00' }), 'supDia');
  assert.equal(k({ supDia: 'Terça', supHora: '14:00', supDia2: 'Quinta' }), 'supHora2');
  assert.equal(k({ supDia: 'Terça', supHora: '14:00', supHora2: '10:00' }), 'supDia2');
  assert.equal(k({ supDia: 'Terça', supHora: '14:00', supDia2: 'Terça', supHora2: '10:00' }), 'supDia2');
});
test('frase da preferência', () => {
  const t = x => lePreferencia(e(x))?.frase ?? '';
  const um = { supDia: 'Segunda', supHora: '16:00' };
  assert.equal(t({ ...um, supDia2: 'Sexta', supHora2: '10:00', supForma: 'Presencial' }), 'Prefere segunda às 16:00 ou sexta às 10:00, presencial.');
  assert.equal(t(um), 'Prefere segunda às 16:00.');
  assert.equal(t({ ...um, supForma: 'Indiferente' }), 'Prefere segunda às 16:00, presencial ou on-line.');
  assert.equal(t({ supForma: 'On-line' }), 'Prefere supervisão on-line.');
  assert.equal(t({ supForma: 'Indiferente' }), '');
  assert.equal(t({}), '');
  assert.equal(t({ ...um, tipo: 'Estágio básico' }), '');
  assert.equal(lePreferencia(undefined), null);
  assert.deepEqual(lePreferencia(e({ ...um, supDia2: 'Sexta', supHora2: '10:00', supForma: 'Presencial' })).linhas, [
    'Segunda às 16:00 ou sexta às 10:00',
    'Presencial',
  ]);
});
