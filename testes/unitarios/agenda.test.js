// Situação do atendimento e conflitos da agenda. A comparação com o banco, por sorteio, fica em testes/regras.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { opcoesDeSituacao, pedidaPeloAluno, situacao, supervisaoVale } from '../../regras/atendimento.js';
import { confereAgenda, conflito } from '../../regras/conflito.js';

mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-28T12:00:00-03:00') });
const a = (id, x = {}) => ({
  id,
  clinica: 'Canoas',
  data: '2027-01-11',
  hora: '10:00',
  duracao: 50,
  estagiario: 'e1',
  paciente: 'p1',
  psicologo: 'Volmir Baez',
  participa: false,
  situacao: 'Agendado',
  ...x,
});
const s = (id, x = {}) => ({
  id,
  clinica: 'Canoas',
  data: '2027-01-11',
  hora: '10:00',
  duracao: 50,
  estagiario: 'e2',
  forma: 'Presencial',
  situacao: 'Confirmada',
  ...x,
});
const agenda = (atendimentos = [], supervisoes = [], reunioes = []) => ({
  dados: {
    atendimentos,
    supervisoes,
    reunioes,
    pacientes: [
      { id: 'p1', nome: 'P1', inicio: '2027-01-05' },
      { id: 'p2', nome: 'P2', inicio: '' },
    ],
  },
  nome: (c, i) => i,
  responsavel: 'Volmir Baez',
});

test('vira Realizado quando o horário termina, em São Paulo', () => {
  const x = { data: '2026-12-28', duracao: 60, situacao: '' };
  assert.equal(situacao({ ...x, hora: '11:00' }), 'Realizado');
  assert.equal(situacao({ ...x, hora: '11:01' }), 'Agendado');
  assert.equal(situacao({ ...x, hora: '08:00', situacao: 'Faltou' }), 'Faltou');
  assert.deepEqual(opcoesDeSituacao({ ...x, hora: '15:00', situacao: 'Faltou' }), ['Agendado', 'Faltou', 'Cancelado']);
});
test('supervisões', () => {
  assert.equal(supervisaoVale({ situacao: 'Pedida' }), true);
  assert.equal(supervisaoVale({ situacao: 'Recusada' }), false);
  assert.equal(pedidaPeloAluno('s0f8fad5b-d9cb-469f-a165-70867728950e'), true);
  assert.equal(pedidaPeloAluno('i0f8fad5b-d9cb-469f-a165-70867728950e'), false);
});
test('mesma pessoa no mesmo horário', () => {
  const l = agenda([a('a1')]);
  assert.match(
    conflito(l, null, a('x', { paciente: 'p2', hora: '10:49' })).m,
    /^Conflito de horário: e1 já está no atendimento de p1 em 11\/01\/2027, das 10:00 às 10:50, em Canoas\.$/,
  );
  assert.equal(conflito(l, null, a('x', { paciente: 'p2', hora: '10:50' })), undefined, 'colado, na mesma clínica');
  assert.equal(conflito(l, 'a1', a('a1')), undefined, 'o próprio');
  assert.equal(conflito(l, null, a('x', { situacao: 'Cancelado' })), undefined);
  assert.match(conflito(l, null, a('x', { estagiario: 'e9' })).m, /p1 já tem atendimento com e1/);
});
test('uma hora entre as clínicas', () => {
  const l = agenda([a('a1')]),
    x = h => conflito(l, null, a('x', { paciente: 'p2', clinica: 'Cachoeirinha', hora: h }));
  assert.match(x('11:49').m, /^Intervalo curto entre as clínicas.*pelo menos 60 minutos/);
  assert.equal(x('11:50'), undefined);
});
test('supervisão ocupa o Volmir, on-line não exige deslocamento', () => {
  assert.match(conflito(agenda([a('a1', { participa: true })]), null, s('x'), 'supervisoes').m, /Volmir Baez já está/);
  assert.equal(conflito(agenda([a('a1')]), null, s('x'), 'supervisoes'), undefined, 'sem o psicólogo no atendimento');
  const on = agenda([], [s('s1', { forma: 'On-line' })]);
  assert.equal(conflito(on, null, a('x', { estagiario: 'e2', clinica: 'Cachoeirinha', hora: '10:50' })), undefined);
  assert.equal(conflito(agenda([], [s('s1')]), null, s('x', { situacao: 'Pedida' }), 'supervisoes'), undefined, 'pedido não ocupa');
});
test('reunião conta uma hora, só para a supervisão', () => {
  const l = agenda([], [], [{ id: 'r', tipo: 'Semanal', clinica: 'Canoas', data: '2027-01-11', hora: '10:00', presentes: ['e2'] }]);
  assert.match(conflito(l, null, s('x', { hora: '10:59' }), 'supervisoes').m, /na reunião semanal/);
  assert.equal(conflito(l, null, s('x', { hora: '11:00' }), 'supervisoes'), undefined);
  assert.equal(conflito(l, null, a('x', { estagiario: 'e2' })), undefined);
});
test('duração e início do tratamento', () => {
  assert.match(conflito(agenda(), null, a('x', { duracao: 0 })).m, /maior que zero/);
  const c = (k, id, x, l = []) => confereAgenda(agenda(l), k, id, x)?.m || '';
  assert.match(c('atendimentos', null, a('x', { data: '2027-01-04' })), /05\/01\/2027/);
  assert.equal(c('atendimentos', null, a('x', { data: '2027-01-05' })), '');
  assert.match(c('atendimentos', null, a('x', { paciente: 'p2' })), /Preencha o início/);
  assert.match(c('pacientes', 'p1', { inicio: '2027-01-12' }, [a('a1')]), /O primeiro é de 11\/01\/2027/);
  assert.equal(c('pacientes', 'p1', { inicio: '2027-01-11' }, [a('a1')]), '');
});
