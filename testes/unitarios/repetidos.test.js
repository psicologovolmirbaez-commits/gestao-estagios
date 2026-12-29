// Avisos de cadastros que parecem repetidos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avisoHorasRepetidas, avisoNomeRepetido, mesmoNome } from '../../regras/repetidos.js';

test('nome sem acento, maiúscula, ponto nem espaço a mais', () => {
  assert.equal(mesmoNome('  JOSÉ   da Silva '), mesmoNome('jose da silva'));
  assert.equal(mesmoNome('M.S.'), mesmoNome('m. s.'));
  assert.notEqual(mesmoNome('Ana Souza'), mesmoNome('Ana Sousa'));
});
test('paciente nas duas clínicas e em qualquer situação', () => {
  const l = [
    { id: 'p1', nome: 'A. S.', clinica: 'Canoas', status: 'Alta' },
    { id: 'p2', nome: 'a. s.', clinica: 'Cachoeirinha', status: 'Em tratamento' },
  ];
  assert.equal(
    avisoNomeRepetido('pacientes', l, null, 'A.S'),
    'Já há 2 pacientes com este nome: A. S., em Canoas (Alta); a. s., em Cachoeirinha (Em tratamento). Se for a mesma pessoa, use a ficha que já existe. Se não for, pode salvar assim mesmo.',
  );
  assert.match(avisoNomeRepetido('pacientes', l, 'p1', 'A. S.'), /^Já há paciente com este nome: a\. s\./);
  assert.equal(avisoNomeRepetido('pacientes', l, null, 'B. S.'), '');
  assert.equal(avisoNomeRepetido('pacientes', l, null, ' . '), '');
  assert.equal(
    avisoNomeRepetido('faculdades', [{ id: 'f', nome: 'Única' }], null, 'unica'),
    'Já há uma faculdade com este nome: Única. Se não for a mesma, pode salvar assim mesmo.',
  );
});
test('horas com a mesma data, atividade e tempo', () => {
  const l = [{ id: 'h1', data: '2026-12-01', atividade: 'Grupo de atendimento', horas: 1 / 3 }],
    x = { data: '2026-12-01', atividade: 'Grupo de atendimento', minutos: 20 };
  assert.match(avisoHorasRepetidas(l, undefined, x), /^Você já registrou 20 min de “Grupo de atendimento” neste dia\./);
  assert.equal(avisoHorasRepetidas(l, 'h1', x), '', 'o próprio');
  for (const y of [{ minutos: 25 }, { data: '2026-12-02' }, { atividade: 'Observação da rotina' }, { atividade: '' }])
    assert.equal(avisoHorasRepetidas(l, undefined, { ...x, ...y }), '');
});
