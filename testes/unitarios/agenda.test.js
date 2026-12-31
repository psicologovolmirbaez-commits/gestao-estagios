// Situação do atendimento e conflitos da agenda. A comparação com o banco, por sorteio, fica em testes/regras.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { opcoesDeSituacao, pedidaPeloAluno, situacao, supervisaoVale } from '../../regras/atendimento.js';
import { avisoReuniao, confereAgenda, conflito } from '../../regras/conflito.js';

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
  assert.deepEqual(opcoesDeSituacao({ ...x, hora: '15:00' }), ['Agendado', 'Cancelado'], 'ninguém falta antes da hora');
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
test('reunião nunca impede, só avisa', () => {
  const l = agenda([], [], [{ id: 'r', tipo: 'Semanal', clinica: 'Canoas', data: '2027-01-11', hora: '10:00', presentes: ['e2'] }]);
  assert.equal(conflito(l, null, s('x'), 'supervisoes'), undefined);
  assert.equal(conflito(l, null, a('x', { estagiario: 'e2' })), undefined);
  const v = (c, x) => avisoReuniao(l, c, null, x);
  assert.equal(v('supervisoes', s('x', { hora: '10:59' })), 'e2 e Volmir Baez têm reunião semanal neste dia às 10:00, em Canoas, sem duração informada.');
  assert.equal(v('supervisoes', s('x', { hora: '11:00' })), '', 'sem duração, conta uma hora');
  assert.match(v('atendimentos', a('x', { estagiario: 'e2' })), /^e2 tem reunião/, 'o psicólogo não participa');
  assert.equal(v('atendimentos', a('x')), '', 'ninguém em comum');
  assert.equal(v('atendimentos', a('x', { estagiario: 'e2', situacao: 'Cancelado' })), '');
  assert.match(v('atendimentos', a('x', { estagiario: 'e2', clinica: 'Cachoeirinha', hora: '11:30' })), /Entre uma clínica e outra, o ideal são 60 minutos\.$/);
  l.dados.reunioes[0].duracao = 90;
  assert.match(v('supervisoes', s('x', { hora: '11:29' })), /das 10:00 às 11:30, em Canoas\.$/);
});
test('reunião no horário de outros compromissos', () => {
  const l = agenda(
      [a('a1', { participa: true, estagiario: '', hora: '14:00' }), a('a2', { estagiario: '', hora: '15:00' })],
      [s('s1', { hora: '15:10', forma: 'On-line' })],
      [{ id: 'r', tipo: 'Mensal', clinica: 'Canoas', data: '2027-01-11', hora: '16:00', presentes: [] }],
    ),
    r = x => avisoReuniao(l, 'reunioes', 'r', { clinica: 'Canoas', data: '2027-01-11', presentes: ['e2'], duracao: '', ...x });
  assert.equal(
    r({ hora: '14:30' }),
    'Já há 3 compromissos neste horário: atendimentos de Volmir Baez às 14:00 e às 15:00, em Canoas; supervisão de e2 e Volmir Baez às 15:10, on-line.',
  );
  assert.match(r({ hora: '13:30', duracao: 60 }), /^Já há um compromisso neste horário: atendimento de Volmir Baez às 14:00/);
  assert.equal(r({ hora: '16:00' }), '', 'não conflita com ela mesma');
  assert.equal(r({ hora: '' }), '');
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
test('cancelado só volta com paciente em tratamento e estagiário ativo', () => {
  const dados = {
      pacientes: [
        { id: 'p1', inicio: '2020-01-01', status: 'Alta' },
        { id: 'p2', inicio: '2020-01-01', status: 'Em tratamento' },
      ],
      estagiarios: [
        { id: 'e1', status: 'Concluído' },
        { id: 'e2', status: 'Ativo' },
      ],
      reunioes: [],
      atendimentos: [a('a1', { situacao: 'Cancelado' }), a('a2', { situacao: 'Realizado', data: '2026-12-18' })],
      supervisoes: [s('s1', { situacao: 'Cancelada' }), s('s2', { situacao: 'Recusada' })],
    },
    c = (k, id, x) => confereAgenda({ dados, nome: (_, i) => i, responsavel: 'Volmir Baez' }, k, id, x)?.m || '';
  assert.match(c('atendimentos', 'a1', a('a1', { estagiario: 'e2' })), /não está mais em tratamento/);
  assert.match(c('atendimentos', 'a1', a('a1', { paciente: 'p2' })), /não está mais ativo/);
  assert.equal(c('atendimentos', 'a1', a('a1', { paciente: 'p2', estagiario: '' })), '');
  assert.equal(c('atendimentos', 'a1', a('a1', { situacao: 'Cancelado' })), '');
  assert.equal(c('atendimentos', 'a1', a('a1', { data: '2026-12-21' })), '', 'o que já passou pode ser corrigido');
  assert.match(c('supervisoes', 's1', s('s1', { estagiario: 'e1' })), /Esta supervisão não pode voltar/);
  assert.equal(c('supervisoes', 's1', s('s1')), '');
  assert.match(c('supervisoes', 's2', s('s2', { estagiario: 'e1' })), /Esta supervisão não pode voltar/);
  // "Realizado" só porque ninguém mudou a tempo: corrige-se livremente, e só não vai para a frente com quem já saiu.
  assert.match(c('atendimentos', 'a2', a('a2')), /não está mais em tratamento/);
  assert.match(c('atendimentos', 'a2', a('a2', { paciente: 'p2' })), /não está mais ativo/);
  assert.equal(c('atendimentos', 'a2', a('a2', { paciente: 'p2', estagiario: 'e2' })), '');
  for (const x of [{ situacao: 'Cancelado' }, { situacao: 'Faltou' }, { data: '2026-12-22' }])
    assert.equal(c('atendimentos', 'a2', a('a2', { data: '2026-12-18', ...x })), '');
});
