// Regras do estagiário: estágios da pessoa, horas, nomes e e-mail.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  avisoAntesDoInicio,
  avisoDepoisDoTermino,
  avisoDezAtivos,
  avisoDoisAnos,
  avisoOutraClinica,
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
test('registros antes do início', () => {
  const dados = {
    horas: [{ estagiario: 'a', data: '2026-12-05', horas: 2 }],
    atendimentos: [{ estagiario: 'a', data: '2026-12-03', situacao: 'Realizado' }],
  };
  assert.equal(avisoAntesDoInicio(dados, 'a', '2026-12-03'), '', 'no próprio dia vale');
  assert.equal(avisoAntesDoInicio(dados, 'a', ''), '');
  assert.match(avisoAntesDoInicio(dados, 'a', '2026-12-10'), /^Há 1 registro de horas e 1 atendimento realizado antes desta data\. O primeiro é de 03\/12\/2026\. Continuam /);
});
test('compromissos na clínica antiga', () => {
  const x = (data, clinica, situacao) => ({ estagiario: 'a', data, hora: '10:00', duracao: 50, clinica, situacao }),
    aviso = (atendimentos, supervisoes, clinica = 'Cachoeirinha') => avisoOutraClinica({ atendimentos, supervisoes }, 'a', clinica);
  assert.equal(aviso([x('2020-01-06', 'Canoas', 'Realizado'), x('2099-01-05', 'Canoas', 'Cancelado')], [x('2099-01-05', 'Canoas', 'Recusada')]), '');
  assert.equal(aviso([x('2099-01-05', 'Canoas', 'Agendado')], [], 'Canoas'), '', 'na mesma clínica');
  assert.match(
    aviso([x('2099-01-12', 'Canoas', 'Agendado'), x('2099-01-05', 'Canoas', 'Agendado')], [x('2099-01-06', 'Canoas', 'Confirmada')]),
    /^Há 2 atendimentos e 1 supervisão em Canoas de hoje em diante\. O próximo é em 05\/01\/2099\. Continuam lá /,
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
test('mais de dois anos de estágio', () => {
  const x = e('a', { pessoa: 'p' }),
    aviso = (inicio, fim, outros = []) => avisoDoisAnos([x, ...outros], x, { inicio, fim }),
    antes = (o = {}) => e('b', { pessoa: 'p', status: 'Concluído', inicio: '2024-01-01', fim: '2024-12-31', encerrado: '2024-12-31', ...o });
  assert.equal(aviso('2026-03-02', '2028-03-01'), '');
  assert.equal(aviso('2026-03-02', '2028-03-02'), '', 'mesmo dia ainda vale');
  assert.match(aviso('2026-03-02', '2028-03-03'), /^Com este término, são 2 anos e 1 dia de estágio\. /);
  assert.match(aviso('2026-03-02', '2028-06-10'), /são 2 anos e 3 meses de estágio\. A lei permite até 2 anos, exceto/);
  assert.match(aviso('2026-03-02', '2029-03-02'), /são 3 anos de estágio/);
  assert.equal(aviso('2024-02-29', '2026-02-28'), '', 'ano bissexto');
  assert.equal(aviso('', '2028-03-03'), '');
  assert.equal(aviso('2026-03-02', ''), '');
  assert.equal(aviso('2026-03-02', '2027-03-01', [antes()]), '', 'um ano e um ano');
  assert.match(aviso('2026-03-02', '2027-06-10', [antes()]), /são 2 anos e 3 meses de estágio, somando os anteriores/);
  assert.equal(aviso('2026-03-02', '2027-06-10', [antes({ encerrado: '2024-03-31' })]), '', 'vale o término real');
  assert.equal(aviso('2026-03-02', '2027-06-10', [antes({ pessoa: 'outra' })]), '', 'só da mesma pessoa');
  assert.equal(aviso('2026-03-02', '2027-06-10', [antes({ inicio: '' })]), '');
});
test('dez estagiários ativos', () => {
  const l = n => Array.from({ length: n }, (_, i) => e('x' + i));
  assert.equal(avisoDezAtivos([...l(9), e('s', { status: 'Concluído' }), e('g', { status: 'Aguardando autorização' })]), '');
  assert.equal(avisoDezAtivos(l(10)), 'Já há 10 estagiários ativos. A lei permite até 10 por supervisor.');
});
