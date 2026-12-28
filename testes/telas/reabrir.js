// Reabrir um estágio encerrado por engano.
import { iniciar } from './apoio.js';

const t = await iniciar('reabrir', 'cadastros.sql');
const { url, psql, sql, rpc, ok, calma, abre, recarrega, foto } = t,
  dado = t.cadastro;
const p = await abre('adm', 'pacientes'),
  T = x => p.locator(x),
  esp = () => calma(p),
  erro = () => T('#ferro').textContent(),
  vai = tela => t.vai(p, tela);
psql(`insert into registros(colecao,id,dados) values
('pacientes','p3','{"nome":"Marina Costa","clinica":"Canoas","status":"Em tratamento","inicio":"2026-01-01"}'),
('estagiarios','s1','{"nome":"Larissa Prado","email":"s1@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico","faculdade":"f1"}'),
('estagiarios','s2','{"nome":"Sem Agenda","email":"s2@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f1"}'),
('reunioes','r1','{"tipo":"Semanal","clinica":"Canoas","data":"2041-01-13","hora":"09:00","pauta":"x","presentes":["s1","s2"]}'),
('supervisoes','v1','{"clinica":"Canoas","estagiario":"s1","data":"2041-01-09","hora":"16:00","duracao":50,"forma":"Presencial","situacao":"Confirmada","obs":"","resposta":""}')`);
const at = (id, e, d, part, pac = 'p1', psi = 'Volmir Baez') =>
  psql(
    `insert into registros(colecao,id,dados) values('atendimentos','${id}','{"clinica":"Canoas","paciente":"${pac}","estagiario":"${e}","data":"${d}","hora":"10:00","duracao":50,"psicologo":"${psi}","participa":${part},"situacao":"Agendado","obs":""}')`,
  );
at('a1', 's1', '2041-01-10', true);
at('a2', 's1', '2041-01-11', false, 'p3');
at('a3', 's1', '2041-01-12', false, 'p2');
at('a4', 's1', '2041-01-08', false);
const est = id => dado('estagiarios', id),
  S = id => dado('atendimentos', id),
  t2 = () => T('#dlg2').innerText(),
  abreF = async n => {
    await vai('estagiarios');
    await p.click(`tbody tr:has-text("${n}")`);
  };
await t.recarrega(p);
await abreF('Larissa Prado');
ok('ativo não tem Reabrir', (await T('#dlg [data-reabre]').count()) === 0);
await p.click('#dlg [data-encerra]');
await esp();
await p.click('#dlg2 button.pri');
await esp();
ok('encerra', est('s1').status !== 'Ativo' && S('a2').situacao === 'Cancelado');
await p.click('#toast button');
await esp();
let m = await t2();
ok('Desfazer do aviso abre a conferência, sem mudar nada', /Reabrir estágio/.test(m) && /Podem voltar \(6\)/.test(m) && est('s1').status !== 'Ativo');
const datas = await T('#dlg2 li span')
  .allTextContents()
  .then(l => l.map(x => x.slice(6, 10) + x.slice(3, 5) + x.slice(0, 2)));
ok('lista em ordem de data', datas.length === 6 && datas.join() === [...datas].sort().join());
await p.click('#dlg2 .x');
at('novo', 'e2', '2041-01-12', false, 'p2');
psql(`update registros set dados=dados||'{"hora":"15:00"}',atualizado_em=clock_timestamp() where id='a4'`);
await t.recarrega(p);
await abreF('Larissa Prado');
await foto(p, 'r1');
await p.click('#dlg [data-reabre]');
await esp();
m = await t2();
console.log(m);
ok(
  'separa o que pode e o que não pode',
  /Podem voltar \(4\)/.test(m) && /Não podem voltar \(2\)/.test(m) && /Conflito de horário/.test(m) && /alterado depois/.test(m),
);
ok('tudo marcado e contado no botão', (await T('#reabre').textContent()) === 'Reabrir e devolver 4');
await foto(p, 'r2');
await p.setViewportSize({ width: 390, height: 844 });
ok(
  'no celular, nada passa da largura',
  await p.evaluate(() => {
    const d = document.getElementById('dlg2');
    return d.scrollWidth <= d.clientWidth && [...d.querySelectorAll('li label')].every(l => l.getBoundingClientRect().right <= innerWidth);
  }),
);
await foto(p, 'r3');
await p.setViewportSize({ width: 1440, height: 900 });
await p.uncheck('#dlg2 [value="supervisoes/v1"]');
ok('desmarcar muda o botão', (await T('#reabre').textContent()) === 'Reabrir e devolver 3');
psql(`update registros set dados=dados||'{"obs":"m"}',atualizado_em=clock_timestamp() where id='a2'`);
await p.click('#reabre');
await esp();
ok(
  'agenda mudou: pede para conferir e mantém o desmarcado',
  /Confira de novo/.test(await T('#ferro2').textContent()) &&
    !(await T('#dlg2 [value="supervisoes/v1"]').isChecked()) &&
    (await T('#reabre').textContent()) === 'Reabrir e devolver 2' &&
    est('s1').status !== 'Ativo',
);
await p.click('#reabre');
await esp();
ok(
  'reabre e devolve o escolhido',
  est('s1').status === 'Ativo' &&
    est('s1').encerrado === '' &&
    S('a1').estagiario === 's1' &&
    dado('reunioes', 'r1').presentes.includes('s1') &&
    dado('supervisoes', 'v1').situacao === 'Cancelada' &&
    S('a3').situacao === 'Cancelado' &&
    /2 compromissos voltaram/.test(await T('#toast').textContent()),
);
await vai('semana/2041-01-10');
ok('a agenda da tela já mostra o que voltou', /Larissa/.test(await T('#v').innerText()));
await abreF('Sem Agenda');
await p.click('#dlg [data-encerra]');
await esp();
await p.click('#dlg2 button.pri');
await esp();
await vai('historico');
await t.calma(p);
ok('no Histórico, só o encerramento em vigor tem o botão', (await T('#hlista [data-reabre]').count()) === 1);
await foto(p, 'r4');
await p.click('#hlista [data-reabre]');
await esp();
await p.click('#reabre');
await esp();
ok('reabre pelo Histórico', est('s2').status === 'Ativo');
await t.calma(p);
ok('e o botão some', (await T('#hlista [data-reabre]').count()) === 0);
await abreF('Sem Agenda');
await p.click('#dlg [data-encerra]');
await esp();
await p.click('#dlg2 button.pri');
await esp();
psql(
  `insert into registros(colecao,id,dados) values('estagiarios','s2b','{"pessoa":"s2","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f1"}')`,
);
await p.click('#toast button');
await esp();
ok('com outro estágio aberto, explica e não oferece', /outro estágio em aberto/.test(await t2()) && (await T('#reabre').count()) === 0);
await t.termina();
