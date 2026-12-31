// Avisos e limites da carga horária, com a data parada em 28/12/2026.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import {
  antesDoInicio,
  avisoExcesso,
  avisoInicioDistante,
  avisoTempo,
  avisoPeriodo,
  avisoTermino,
  confereLimite,
  confereTempo,
  diasDoEstagio,
  excessos,
  fh,
  informado,
  porConferir,
  textoExcessos,
} from '../../regras/tempo.js';

mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-28T12:00:00-03:00') });
const ok = (nome, veio, esperado) => test(nome, () => (esperado === '' ? assert.equal(veio, '') : assert.match(veio, esperado)));

const S = ['Segunda', 'Terça', 'Quarta', 'Quinta'],
  t = { inicio: '2026-08-03', fim: '2027-04-30', meta: 480, semanal: 16, dias: S },
  A = (x, h, j = 0) => avisoTempo({ ...t, ...x }, h === undefined ? undefined : { total: h, hoje: j });
ok('cadastro: período inteiro, passa da folga', A({}), /156 dias de estágio, que somam 624 h\. São 144 h a mais/);
ok('cadastro: período inteiro, dentro da folga', A({ meta: 530 }), '');
ok('em andamento, com hoje', A({}, 160), /160 h cumpridas e mais 288 h nos 72 dias que restam\. Faltam 32 h/);
ok('hoje completo não conta duas vezes', A({}, 164, 4), /164 h cumpridas e mais 284 h nos 71 dias que restam\. Faltam 32 h/);
ok('hoje pela metade: soma igual', A({}, 162, 2), /162 h cumpridas e mais 286 h nos 72 dias.*Faltam 32 h/);
ok('hoje acima do previsto conta o extra', A({}, 166, 6), /166 h cumpridas e mais 284 h nos 71.*Faltam 30 h/);
ok('hoje fora dos dias marcados', A({ dias: S.slice(1), semanal: 12 }, 163, 3), /163 h cumpridas e mais 216 h nos 54 dias/);
ok('reduziu os dias depois de cumprir quase tudo: sem aviso', A({ dias: ['Segunda'], semanal: 4, meta: 300 }, 260), '');
ok('ponto exato', A({ meta: 448 }, 160), '');
ok('começa hoje: como antes', A({ inicio: '2026-12-28' }, 0), /O período tem 72 dias de estágio, que somam 288 h/);
ok('ainda não começou', A({ inicio: '2027-01-04' }, 0), /O período tem/);
ok('termina hoje, sem horas hoje', A({ fim: '2026-12-28' }, 470), /mais 4 h no dia que resta\. Faltam 6 h/);
ok('termina hoje, dia feito', A({ fim: '2026-12-28' }, 474, 4), /474 h cumpridas, e não restam dias/);
ok('já terminou', A({ fim: '2026-12-20' }, 470), /não restam dias.*Faltam 10 h/);
ok('já terminou com tudo', A({ fim: '2026-12-20' }, 480), '');
ok('zero horas registradas', A({}, 0), /São 0 h cumpridas/);
ok('sem dias', A({ dias: [] }, 100), /mais cerca de 283 h até o término\. Faltam cerca de 97 h.*Marque os dias/);
ok('excesso em andamento', A({ meta: 200 }, 160), /160 h cumpridas e mais 288 h nos 72 dias que restam\. São 248 h a mais que a carga total de 200 h/);
ok('excesso antes do início', A({ meta: 100, inicio: '2027-01-04' }), /somam 272 h\. São 172 h a mais/);
ok('excesso já cumprido e terminado', A({ meta: 200, fim: '2026-12-20' }, 410), /não restam dias de estágio até o término\. São 210 h a mais/);
ok('excesso sem dias', A({ meta: 100, dias: [] }, 100), /cerca de 283 h até o término\. São cerca de 283 h a mais/);
ok('80 h: 30 a mais, sem aviso', A({ meta: 80, fim: '2026-12-20' }, 110), '');
ok('80 h: 31 a mais avisa', A({ meta: 80, fim: '2026-12-20' }, 111), /São 31 h a mais/);
ok('150 h: 30 sem aviso', A({ meta: 150, fim: '2026-12-20' }, 180), '');
ok('300 h: 60 sem aviso', A({ meta: 300, fim: '2026-12-20' }, 360), '');
ok('300 h: 61 avisa', A({ meta: 300, fim: '2026-12-20' }, 361), /São 61 h a mais/);
ok('480 h: 96 sem aviso', A({ meta: 480, fim: '2026-12-20' }, 576), '');
ok('480 h: 97 avisa', A({ meta: '480', fim: '2026-12-20' }, 577), /São 97 h a mais/);
ok('sem meta', A({ meta: '' }, 160), '');
ok(
  'caso do João',
  A({ inicio: '2026-12-01', fim: '2027-04-30', meta: 120, semanal: 10, dias: ['Segunda', 'Quarta'] }, 17 / 3),
  /São 6 h cumpridas e mais 180 h nos 36 dias que restam\. São 66 h a mais que a carga total de 120 h\. Veja/,
);

test('o texto não repete "ao todo"', () => {
  for (const dias of [S, []]) for (const meta of [100, 200]) for (const h of [0, 100, 300]) assert.doesNotMatch(A({ meta, dias }, h), /ao todo/);
});
test('horas por extenso', () => {
  assert.equal(fh(1.5), '1 h 30 min');
  assert.equal(fh(0), '0 h');
  assert.equal(fh(0.25), '15 min');
  assert.equal(fh(1200), '1.200 h');
});
test('dias do estágio contam o primeiro e o último', () => {
  assert.equal(diasDoEstagio('2026-12-28', '2026-12-28', ['Segunda']), 1);
  assert.equal(diasDoEstagio('2026-12-28', '2027-01-04', ['Segunda']), 2);
  assert.equal(diasDoEstagio('2026-12-29', '2027-01-03', ['Segunda']), 0);
});
const base = { inicio: '2026-03-02', fim: '2026-07-10', meta: 300, semanal: 30, dias: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'], ampliada: false };
test('limites de 6 h por dia e 30 h por semana', () => {
  assert.equal(confereTempo(base), null);
  assert.equal(confereTempo({ ...base, fim: base.inicio }).k, 'fim');
  assert.match(confereTempo({ ...base, semanal: 31 }).m, /30 horas/);
  assert.match(confereTempo({ ...base, dias: ['Segunda'], semanal: 7 }).m, /limite é de 6 h/);
  assert.match(confereTempo({ ...base, meta: 20 }).m, /maior que a total/);
});
test('com a liberação, 8 h e 40 h', () => {
  assert.equal(confereTempo({ ...base, semanal: 40, ampliada: true }), null);
  assert.match(confereTempo({ ...base, semanal: 41, ampliada: true }).m, /40 horas/);
  assert.match(confereLimite({ ...base, semanal: 40 }).m, /marque a liberação/);
  assert.doesNotMatch(confereLimite({ ...base, semanal: 41 }).m, /marque a liberação/);
});
test('término previsto', () => {
  assert.equal(avisoTermino('2026-12-31', '2026-12-31'), '');
  assert.equal(avisoTermino('', '2026-12-31'), '');
  assert.match(avisoTermino('2026-12-31', '2027-01-01'), /31\/12\/2026/);
  const e = { inicio: '2026-12-10', fim: '2026-12-31' };
  assert.match(avisoPeriodo(e, '2026-12-09'), /anterior ao início do estágio, 10\/12\/2026/);
  assert.equal(avisoPeriodo(e, '2026-12-10'), '');
  assert.match(avisoPeriodo(e, '2027-01-01'), /término previsto/);
  assert.equal(avisoPeriodo(undefined, '2027-01-01'), '');
});
test('horas só a partir do início', () => {
  assert.equal(antesDoInicio('2026-08-03', '2026-08-03'), '');
  assert.equal(antesDoInicio('', '2020-01-01'), '');
  assert.equal(antesDoInicio('2026-08-03', ''), '');
  assert.match(antesDoInicio('2026-08-03', '2026-08-02'), /03\/08\/2026/);
});
test('o que falta conferir', () => {
  assert.equal(porConferir({ status: 'Ativo', conferido: '', novoInicio: '' }), true);
  assert.equal(porConferir({ status: 'Ativo', conferido: '2026-12-01', novoInicio: '' }), false);
  assert.equal(porConferir({ status: 'Ativo', conferido: '2026-12-01', novoInicio: '2026-01-01' }), true);
  assert.equal(porConferir({ status: 'Concluído', conferido: '' }), false);
  const x = { ...base, novoInicio: '2026-04-01', novoFim: '2026-08-01', novoMeta: 100, novoSemanal: 10, novoDias: ['Sexta'] };
  assert.deepEqual(informado(x), { inicio: '2026-04-01', fim: '2026-08-01', meta: 100, semanal: 10, dias: ['Sexta'] });
  assert.equal(informado({ ...x, novoInicio: '' }).meta, 300);
});

// 14/12/2026 é segunda; 20/12, domingo.
const H = [14, 15, 16, 17, 20].map(d => ({ data: '2026-12-' + d, minutos: 360 })),
  mais = (data, minutos) => [...H, { data, minutos }];
ok('30 h na semana, sem aviso', avisoExcesso(H, '2026-12-20', false, 'V'), '');
ok(
  'semana acima, contando o domingo',
  avisoExcesso(mais('2026-12-18', 120), '2026-12-18', false, 'V'),
  /^Com este registro, a semana de 14\/12\/2026 chega a 32 h, e o limite da lei é de 30 h\. .*V verá/,
);
ok(
  'dia e semana',
  avisoExcesso(mais('2026-12-17', 30), '2026-12-17', false, 'V'),
  /o dia chega a 6 h 30 min, com limite de 6 h, e a semana de 14\/12\/2026 chega a 30 h 30 min, com limite de 30 h\./,
);
ok('liberado, sem aviso', avisoExcesso(mais('2026-12-17', 120), '2026-12-17', true, 'V'), '');
ok('segunda seguinte é outra semana', avisoExcesso(mais('2026-12-21', 360), '2026-12-21', false, 'V'), '');
ok(
  'três registros de 20 min não passam por arredondamento',
  avisoExcesso(
    [1, 2, 3].map(() => ({ data: '2026-12-14', minutos: (1 / 3) * 60 * 6 })),
    '2026-12-14',
    false,
    'V',
  ),
  '',
);
ok(
  'para o psicólogo',
  textoExcessos(excessos(mais('2026-12-17', 120), ['2026-12-17', '2026-12-14'], false)),
  /^semana de 14\/12\/2026, com 32 h de 30 h; dia 17\/12\/2026, com 8 h de 6 h$/,
);
ok('nada acima', textoExcessos(excessos(H, ['2026-12-14'], false)), '');
const longe = /mais de 3 meses/;
ok('3 meses exatos não avisam', avisoInicioDistante('2027-03-28', '2026-12-28'), '');
ok('um dia a mais avisa', avisoInicioDistante('2027-03-29', '2026-12-28'), longe);
ok('30 de novembro vai até 2 de março', avisoInicioDistante('2027-03-02', '2026-11-30'), '');
ok('e avisa no dia 3', avisoInicioDistante('2027-03-03', '2026-11-30'), longe);
ok('início passado', avisoInicioDistante('2020-01-01', '2026-12-28'), '');
ok('início vazio', avisoInicioDistante('', '2026-12-28'), '');
