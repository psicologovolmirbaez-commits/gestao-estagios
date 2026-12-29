// Regras do estagiário: estágios da pessoa, horas, nomes e e-mail.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  avisoDepoisDoTermino,
  contaEstudo,
  emailRepetido,
  estagiosDe,
  horasDe,
  horasPorAtividade,
  nomeCurto,
  ordemDe,
  papel,
  podeNovo,
} from '../../regras/estagio.js';

const e = (id, x = {}) => ({ id, pessoa: 'p' + id, nome: 'Ana Souza', status: 'Ativo', inicio: '2026-03-02', email: id + '@x.com', faculdade: 'f1', ...x });

test('papel no atendimento', () => {
  assert.equal(papel({ tipo: 'Estágio básico' }), 'acompanha');
  assert.equal(papel({ tipo: 'Estágio específico' }), 'atende');
  assert.equal(papel(undefined), 'atende');
});
test('estágios da mesma pessoa, do mais antigo para o mais novo', () => {
  const l = [e('b', { pessoa: 'p', inicio: '' }), e('a', { pessoa: 'p' }), e('c')];
  assert.deepEqual(
    estagiosDe(l, l[0]).map(x => x.id),
    ['a', 'b'],
  );
  assert.equal(ordemDe(l, l[0]), '2º estágio');
  assert.equal(ordemDe(l, l[2]), '');
});
test('novo estágio só para quem já saiu de todos', () => {
  const l = [e('a', { pessoa: 'p', status: 'Concluído' }), e('b', { pessoa: 'p', status: 'Afastado' })];
  assert.equal(podeNovo(l, l[0]), true);
  assert.equal(podeNovo([...l, e('c', { pessoa: 'p', status: 'Aguardando o aluno' })], l[0]), false);
  assert.equal(podeNovo([e('d')], e('d')), false);
});
test('registros depois do término real', () => {
  const h = (data, x = {}) => ({ estagiario: 'a', data, horas: 2, ...x }),
    at = (data, situacao, x = {}) => ({ estagiario: 'a', data, situacao, ...x });
  const aviso = (horas, atendimentos, data = '2026-12-01') => avisoDepoisDoTermino({ horas, atendimentos }, 'a', data);
  assert.equal(aviso([h('2026-12-01')], [at('2026-12-01', 'Realizado')]), '', 'no próprio dia vale');
  assert.equal(aviso([h('2026-12-05', { estagiario: 'b' })], [at('2026-12-05', 'Agendado'), at('2026-12-05', 'Cancelado'), at('2026-12-05', 'Faltou')]), '');
  assert.equal(aviso([h('2026-12-05')], [], ''), '', 'sem data');
  assert.match(aviso([h('2026-12-05')], []), /^Há 1 registro de horas depois desta data\. É de 05\/12\/2026\. Continua /);
  assert.match(
    aviso([h('2026-12-05'), h('2026-12-20')], [at('2026-12-10', 'Realizado')]),
    /^Há 2 registros de horas e 1 atendimento realizado depois desta data\. O último é de 20\/12\/2026\. Continuam /,
  );
});
test('horas cumpridas', () => {
  const dados = estudo => ({
    estagiarios: [e('a')],
    faculdades: [{ id: 'f1', estudo }],
    horas: [
      { estagiario: 'a', data: '2026-12-01', horas: 2, atividade: 'Observação da rotina' },
      { estagiario: 'a', data: '2026-12-02', horas: 3, atividade: 'Estudo e relatórios' },
      { estagiario: 'z', data: '2026-12-02', horas: 9, atividade: 'Observação da rotina' },
    ],
    atendimentos: [
      { estagiario: 'a', data: '2026-12-02', duracao: 90, situacao: 'Realizado' },
      { estagiario: 'a', data: '2026-12-02', duracao: 60, situacao: 'Faltou' },
    ],
  });
  assert.equal(horasDe(dados(true), 'a'), 6.5);
  assert.equal(horasDe(dados(false), 'a'), 3.5, 'a faculdade não aceita estudo');
  assert.equal(horasDe(dados(true), 'a', '2026-12-02'), 4.5);
  assert.equal(contaEstudo(dados(false), 'a'), false);
});
test('nome curto cresce só o necessário para não repetir', () => {
  const a = e('a', { nome: 'Ana Souza' });
  assert.equal(nomeCurto([a], a), 'Ana');
  assert.equal(nomeCurto([a, e('b', { nome: 'Ana Lima' })], a), 'Ana Souza');
  assert.equal(nomeCurto([a, e('b', { nome: 'Ana Maria Souza' })], a), 'Ana Souza');
  assert.equal(nomeCurto([a, e('b', { nome: 'Ana Maria Souza' })], e('b', { nome: 'Ana Maria Souza' })), 'Ana Maria Souza');
  assert.equal(nomeCurto([a, e('b', { nome: 'Ana Lima', status: 'Concluído' })], a), 'Ana');
  assert.equal(nomeCurto([a, e('b', { pessoa: a.pessoa })], a), 'Ana', 'outro estágio da mesma pessoa não conta');
});
test('e-mail em uma pessoa só', () => {
  const l = [e('a', { email: 'Ana@X.com ' }), e('b', { pessoa: 'pa' })];
  assert.match(emailRepetido(l, null, { email: 'ana@x.com' }).m, /ficha de Ana Souza/);
  assert.equal(emailRepetido(l, 'a', { email: 'ana@x.com', pessoa: 'pa' }), null);
  assert.equal(emailRepetido(l, 'b', { email: 'ana@x.com', pessoa: 'pa' }), null, 'mesma pessoa');
  assert.equal(emailRepetido(l, null, { email: '' }), null);
});
test('horas por atividade somam o total', () => {
  const dados = estudo => ({
    estagiarios: [e('a')],
    faculdades: [{ id: 'f1', estudo }],
    horas: [
      { estagiario: 'a', horas: 2, atividade: 'Grupo de atendimento' },
      { estagiario: 'a', horas: 1.5, atividade: 'Estudo e relatórios' },
      { estagiario: 'b', horas: 9, atividade: 'Grupo de atendimento' },
    ],
    atendimentos: [
      { estagiario: 'a', situacao: 'Realizado', duracao: 60 },
      { estagiario: 'a', situacao: 'Faltou', duracao: 60 },
    ],
  });
  for (const estudo of [true, false]) {
    const l = horasPorAtividade(dados(estudo), 'a');
    assert.deepEqual(
      l.map(x => x[1]),
      [1, 2, 0, 0, 1.5],
    );
    assert.equal(
      l.filter(x => x[2]).reduce((s, x) => s + x[1], 0),
      horasDe(dados(estudo), 'a'),
    );
  }
});
