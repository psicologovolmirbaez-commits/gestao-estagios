// Atendimentos semanais, dias do estágio e limite de horas ao marcar.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { conflito } from '../../regras/conflito.js';
import { ateSugerido, avisoDeLimite, avisoDoDia, datasSemanais, limiteRepetir, mudancaDaSerie, seguintes, temEstagioEm } from '../../regras/repeticao.js';

mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-28T12:00:00-03:00') });
const a = (id, x = {}) => ({ id, data: '2027-01-04', hora: '15:00', duracao: 50, estagiario: 'e1', serie: 'r1', situacao: 'Agendado', ...x });

test('datas da repetição', () => {
  assert.equal(datasSemanais('2027-01-04', ateSugerido('2027-01-04')).length, 8);
  assert.deepEqual(datasSemanais('2027-01-04', '2027-01-17'), ['2027-01-04', '2027-01-11']);
  assert.deepEqual(datasSemanais('2027-01-04', '2027-01-01'), []);
  assert.equal(datasSemanais('2027-01-04', '2030-01-01').length, 26);
});
test('seis meses, sem passar do fim do mês', () => {
  assert.equal(limiteRepetir('2027-01-04'), '2027-07-04');
  assert.equal(limiteRepetir('2026-08-31'), '2027-02-28');
  assert.equal(limiteRepetir('2027-12-31'), '2028-06-30');
});
test('seguintes: só os da série, depois deste e ainda por acontecer', () => {
  const l = [
    a('1'),
    a('2', { data: '2027-01-11' }),
    a('3', { data: '2027-01-18', situacao: 'Cancelado' }),
    a('4', { data: '2027-01-25', serie: '' }),
    a('5', { data: '2026-12-21' }),
  ];
  assert.deepEqual(
    seguintes(l, l[0]).map(x => x.id),
    ['2'],
  );
  assert.deepEqual(seguintes(l, l[3]), []);
});
test('a mudança passa adiante só o que mudou', () => {
  const m = mudancaDaSerie(a('1'), a('1', { data: '2027-01-05', hora: '16:00' }));
  assert.deepEqual(m(a('2', { data: '2027-01-11', duracao: 30 })), a('2', { data: '2027-01-12', hora: '16:00', duracao: 30 }));
  assert.equal(mudancaDaSerie(a('1'), a('1', { situacao: 'Cancelado' }))(a('2')).situacao, 'Cancelado');
  assert.equal(mudancaDaSerie(a('1'), a('1', { situacao: 'Faltou' }))(a('2')).situacao, 'Agendado');
});
test('dias do estágio', () => {
  const e = { nome: 'Larissa', dias: ['Terça', 'Quinta'], inicio: '2026-08-01', fim: '2027-01-10' };
  assert.equal(temEstagioEm(e, '2027-01-05'), true);
  assert.equal(temEstagioEm(e, '2027-01-12'), false, 'depois do término');
  assert.equal(avisoDoDia(e, '2027-01-04'), 'Larissa tem estágio às terças e quintas. Este dia é segunda.');
  assert.equal(avisoDoDia({ nome: 'L', dias: ['Segunda', 'Sábado'] }, '2027-01-05'), 'L tem estágio às segundas e aos sábados. Este dia é terça.');
  assert.equal(avisoDoDia(e, '2027-01-12'), '');
  assert.equal(avisoDoDia({ nome: 'L', dias: [] }, '2027-01-04'), '');
});
test('limite de horas do estagiário', () => {
  const e = { id: 'e1', nome: 'Diego', ampliada: false },
    dados = (n, horas = []) => ({ horas, atendimentos: Array.from({ length: n }, (_, i) => a('x' + i, { duracao: 60 })) });
  assert.equal(avisoDeLimite(dados(5), e, ['2027-01-04'], 60), '');
  assert.equal(avisoDeLimite(dados(6), e, ['2027-01-04', '2027-01-11'], 60), 'Diego passa do limite de 6 h por dia em 04/01.');
  assert.equal(avisoDeLimite(dados(6), { ...e, ampliada: true }, ['2027-01-04'], 60), '');
  assert.equal(avisoDeLimite(dados(6), e, ['2027-01-04'], 60, ['x0']), '', 'o que será trocado não conta');
  const h = ['05', '06', '07', '08', '09'].map(d => ({ estagiario: 'e1', data: '2027-01-' + d, horas: 6 }));
  assert.equal(avisoDeLimite(dados(0, h), e, ['2027-01-04'], 60), 'Diego passa do limite de 30 h por semana na semana de 04/01.');
});
test('o motivo da data que fica de fora não repete a data', () => {
  const x = { clinica: 'Canoas', paciente: 'p1', psicologo: 'V', participa: false },
    agenda = { dados: { atendimentos: [a('1', { ...x, paciente: 'p2' })], supervisoes: [], reunioes: [] }, nome: (_, i) => i, responsavel: 'V' };
  assert.equal(conflito(agenda, null, a('n', x)).curto, 'e1 já está no atendimento de p2, das 15:00 às 15:50, em Canoas.');
});
