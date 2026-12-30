// Encerrar e excluir estagiário, com o que muda na agenda.
import { iniciar } from './apoio.js';

const t = await iniciar('saida', 'cadastros.sql');
const { url, psql, sql, rpc, ok, calma, abre, recarrega, foto } = t,
  dado = t.cadastro;
const p = await abre('adm', 'pacientes'),
  T = x => p.locator(x),
  esp = () => calma(p),
  erro = () => T('#ferro').textContent(),
  vai = tela => t.vai(p, tela);
psql(`insert into registros(colecao,id,dados) values('faculdades','f','{"nome":"Fac"}'),
('estagiarios','s1','{"nome":"Sai Um","email":"s1@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico","faculdade":"f"}'),
('estagiarios','s2','{"nome":"Tem Hist","email":"s2@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico","faculdade":"f"}'),
('estagiarios','s3','{"nome":"Vazia","email":"s3@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico","faculdade":"f"}'),
('reunioes','r1','{"tipo":"Semanal","clinica":"Canoas","data":"2041-03-01","hora":"14:00","pauta":"x","presentes":["s1"]}'),
('supervisoes','v1','{"clinica":"Canoas","estagiario":"s1","data":"2041-02-10","hora":"10:00","duracao":50,"forma":"Presencial","situacao":"Confirmada","obs":"","resposta":""}')`);
const at = (id, e, d, part) =>
  psql(
    `insert into registros(colecao,id,dados) values('atendimentos','${id}','{"clinica":"Canoas","paciente":"p1","estagiario":"${e}","data":"${d}","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":${part},"situacao":"Agendado","obs":""}')`,
  );
at('a1', 's1', '2041-01-10', true);
at('a2', 's1', '2041-01-11', true);
at('a3', 's1', '2041-01-12', false);
at('b1', 's2', '2026-01-10', true);
at('b2', 's2', '2041-01-20', false);
const S = id => dado('atendimentos', id),
  abre2 = async n => {
    await vai('estagiarios');
    await p.click(`tbody tr:has-text("${n}")`);
    await p.click('[data-edit]');
  },
  txt = () => T('#saida').innerText();
await t.recarrega(p);
const t2 = () => T('#dlg2').innerText(),
  vis = x => T(x).isVisible(),
  ex = '#dlg2 .act button.bad',
  en = '#dlg2 button.pri';
await abre2('Sai Um');
await p.fill('#c_obs', 'rascunho');
await p.click('#exc');
await esp();
const m = await t2();
console.log(m);
ok(
  'modal próprio, só com Voltar e Excluir',
  await T('#dlg2 .act button')
    .allTextContents()
    .then(l => l.join() === 'Voltar,Excluir'),
);
ok(
  'mostra os três atendimentos, a supervisão e a reunião',
  /psicólogo \(2\)/.test(m) && /Será cancelado \(1\)/.test(m) && /Supervisão cancelada \(1\)/.test(m) && /nome sai \(1\)/.test(m),
);
ok('nada mudou ainda', !!dado('estagiarios', 's1') && S('a3').situacao === 'Agendado');
await foto(p, 'saida');
await p.click('#dlg2 [data-volta]:not(.x)');
ok('voltar mantém a edição aberta', !(await vis('#dlg2')) && (await T('#c_obs').inputValue()) === 'rascunho');
await p.click('#exc');
await esp();
await p.keyboard.press('Escape');
ok('Esc fecha só o segundo modal', !(await vis('#dlg2')) && (await vis('#dlg')));
await p.click('#exc');
await esp();
psql(`update registros set dados=dados||'{"obs":"m"}',atualizado_em=clock_timestamp() where id='a1'`);
await p.click(ex);
await esp();
ok('agenda mudou: pede para conferir de novo', /Confira de novo/.test(await T('#ferro2').textContent()) && !!dado('estagiarios', 's1'));
await p.check('#dlg2 input[value=a2]');
await p.click(ex);
await esp();
ok(
  'exclui confirmado',
  !dado('estagiarios', 's1') &&
    S('a1').estagiario === '' &&
    S('a1').situacao === 'Agendado' &&
    S('a2').situacao === 'Cancelado' &&
    S('a3').situacao === 'Cancelado' &&
    dado('supervisoes', 'v1').situacao === 'Cancelada' &&
    !dado('reunioes', 'r1').presentes.length &&
    !(await vis('#dlg')),
);
await p.click('#toast button');
await esp();
ok(
  'desfaz tudo',
  !!dado('estagiarios', 's1') &&
    S('a1').estagiario === 's1' &&
    S('a2').situacao === 'Agendado' &&
    S('a3').situacao === 'Agendado' &&
    dado('supervisoes', 'v1').situacao === 'Confirmada' &&
    dado('reunioes', 'r1').presentes[0] === 's1',
);
await abre2('Tem Hist');
ok(
  'na edição, a situação de quem está ativo não muda',
  (await T('#c_status option')
    .allTextContents()
    .then(l => l.join() === 'Escolher,Ativo')) && (await T('#c_encerrado').count()) === 0,
);
await p.click('#exc');
await esp();
ok('com histórico não exclui e leva ao encerramento', /1 atendimento/.test(await t2()) && (await T(ex).count()) === 0);
await foto(p, 'hist');
await p.click('#dlg2 [data-encerra]');
await esp();
ok(
  'abre o encerramento com a data de hoje',
  /Encerrar estágio/.test(await T('#dt2').textContent()) &&
    /^20/.test(await T('#dlg2 [name=data]').inputValue()) &&
    /até \d\d\/\d\d\/\d{4}/.test(await T('#guarda').textContent()),
);
await foto(p, 'encerra');
ok('nada depois de hoje, sem aviso', !(await vis('#depois')));
await p.fill('#dlg2 [name=data]', '2026-01-09');
ok('avisa do atendimento realizado depois do término', /Há 1 atendimento realizado depois desta data\. É de 10\/01\/2026/.test(await T('#depois').innerText()));
await foto(p, 'depois');
await p.fill('#dlg2 [name=data]', '2026-01-10');
ok('no próprio dia, o aviso some', !(await vis('#depois')));
await p.check('#dlg2 [value=Afastado]');
await p.fill('#dlg2 [name=data]', '2026-06-15');
ok('mostra até quando guarda', /15\/06\/2031/.test(await T('#guarda').textContent()));
psql(`update registros set dados=dados||'{"obs":"m"}',atualizado_em=clock_timestamp() where id='b2'`);
await p.click(en);
await esp();
ok(
  'recusa mantém o que foi preenchido',
  /Confira de novo/.test(await T('#ferro2').textContent()) &&
    (await T('#dlg2 [name=data]').inputValue()) === '2026-06-15' &&
    (await T('#dlg2 [value=Afastado]').isChecked()),
);
await p.click(en);
await esp();
ok(
  'encerra, grava a data e cancela o que era só dele',
  dado('estagiarios', 's2').status === 'Afastado' &&
    dado('estagiarios', 's2').encerrado === '2026-06-15' &&
    S('b2').situacao === 'Cancelado' &&
    S('b1').estagiario === 's2' &&
    /1 atendimento cancelado/.test(await T('#toast').textContent()),
);
await abre2('Tem Hist');
ok('quem saiu mostra o término real', (await T('#c_encerrado').inputValue()) === '2026-06-15');
ok('sem aviso com a data certa', !(await vis('#c_termino')));
await p.fill('#c_encerrado', '2026-01-05');
await p.dispatchEvent('#c_encerrado', 'change');
ok('mudar o término real também avisa', /Há 1 atendimento realizado depois/.test(await T('#c_termino').innerText()));
ok(
  'pela ficha não se volta para Ativo',
  await T('#c_status option')
    .allTextContents()
    .then(l => l.join() === 'Escolher,Concluído,Afastado'),
);
await p.click('#dlg [data-fecha]:not(.x)');
await p.click('tbody tr:has-text("Tem Hist")');
await p.click('#dlg [data-reabre]');
await esp();
await p.uncheck('#dlg2 [name=devolver]');
await p.click('#reabre');
await esp();
ok(
  'reabre sem a data e sem devolver o desmarcado',
  dado('estagiarios', 's2').status === 'Ativo' && dado('estagiarios', 's2').encerrado === '' && S('b2').situacao === 'Cancelado',
);
await vai('estagiarios');
await p.click('tbody tr:has-text("Tem Hist")');
await p.click('#dlg [data-encerra]');
await esp();
ok('encerra também pela ficha aberta', await vis('#fsaida'));
await p.click('#dlg2 .x');
await p.click('#dlg [data-fecha]:not(.x)');
await abre2('Vazia');
await p.click('#exc');
await esp();
ok('sem compromissos', /Nada muda na agenda/.test(await t2()));
await p.click(ex);
await esp();
ok('e exclui', !dado('estagiarios', 's3'));
await p.setViewportSize({ width: 390, height: 844 });
await vai('estagiarios');
await p.click('tbody tr:has-text("Sai Um")');
await p.click('#dlg [data-encerra]');
await esp();
ok('no celular, nada passa da largura', await p.evaluate(() => document.getElementById('dlg2').scrollWidth <= innerWidth));
await foto(p, 'saida-cel');
await t.termina();
