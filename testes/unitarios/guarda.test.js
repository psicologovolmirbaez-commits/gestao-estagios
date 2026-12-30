import assert from 'node:assert/strict';
import test from 'node:test';
import { cincoAnos, guardaDoPaciente } from '../../regras/guarda.js';

const at = (paciente, data, situacao) => ({ paciente, data, hora: '10:00', duracao: 50, situacao });
test('cinco anos depois da data', () => {
  assert.equal(cincoAnos('2021-06-01'), '2026-06-01');
  assert.equal(cincoAnos('2024-02-29'), '2029-02-28');
  assert.equal(cincoAnos(''), '');
});
test('conta do último atendimento realizado ou com falta', () => {
  const l = [at('p', '2021-06-01', 'Realizado'), at('p', '2021-07-01', 'Faltou'), at('p', '2021-08-01', 'Cancelado'), at('q', '2022-01-01', 'Realizado')];
  assert.equal(guardaDoPaciente(l, 'p', '2020-01-06'), '2026-07-01');
});
test('sem atendimento, conta do início do tratamento', () => {
  assert.equal(guardaDoPaciente([at('p', '2021-08-01', 'Cancelado')], 'p', '2020-01-06'), '2025-01-06');
});
