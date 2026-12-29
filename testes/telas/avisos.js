// Avisos que não impedem: reunião no mesmo horário, cadastro com o mesmo nome e horas repetidas.
import { iniciar, celular as CEL } from './apoio.js';

const t = await iniciar('avisos' + (CEL ? '-celular' : ''), 'pendencias.sql');
const { ok, calma, foto, texto, sobra, sql, vai } = t,
  tela = { cel: CEL, w: 1100, h: 860 };
const aviso = p => p.evaluate(() => (x => (x && !x.hidden ? x.textContent : ''))(document.querySelector('#c_aviso')));
const conta = (c, f) => +sql(`select count(*) from registros where colecao='${c}' and ${f}`);
sql(
  `insert into registros(colecao,id,dados) values('reunioes','r2','{"tipo":"Semanal","clinica":"Canoas","data":"2027-01-06","hora":"16:30","pauta":"x","presentes":[]}')`,
);
const a = await t.abre('adm', 'atendimentos', tela);

// Atendimento no horário da reunião de quarta, 30/12, 16h30, sem duração.
await a.click('#acao button');
await a.selectOption('#c_clinica', 'Canoas');
await a.selectOption('#c_paciente', { label: 'B. M.' });
await a.selectOption('#c_estagiario', 'e1');
await a.fill('#c_data', '2026-12-30');
await a.fill('#c_hora', '15:00');
ok('sem aviso fora do horário', (await aviso(a)) === '', await aviso(a));
await a.fill('#c_hora', '17:00');
ok(
  'atendimento avisa a reunião',
  (await aviso(a)) === 'Larissa Prado e Volmir Baez têm reunião semanal neste dia às 16:30, em Canoas, sem duração informada. Você pode salvar assim mesmo.',
  await aviso(a),
);
ok('cabe na largura', (await sobra(a)) <= 0);
await a.locator('#c_aviso').scrollIntoViewIfNeeded();
await foto(a, '1-atendimento');
await a.selectOption('#r_rep', '7');
await a.fill('#r_ate', '2027-01-13');
ok('na repetição, diz em quais datas', /^Há reunião no horário de 2 dos atendimentos: 30\/12, 06\/01\./.test(await aviso(a)), await aviso(a));
await a.selectOption('#r_rep', '');
await a.click('#ok');
await calma(a);
ok('e salva', conta('atendimentos', "dados->>'data'='2026-12-30' and dados->>'hora'='17:00'") === 1);

// Reunião nova, com duração, por cima de dois atendimentos.
await vai(a, 'reunioes');
await a.click('#acao button');
await a.selectOption('#c_clinica', 'Canoas');
await a.fill('#c_data', '2026-12-30');
await a.fill('#c_hora', '14:30');
await a.fill('#c_pauta', 'Urgente');
ok('duração é opcional', !(await a.evaluate(() => document.querySelector('#c_duracao').required)));
await a.fill('#c_duracao', '60');
ok('reunião avisa os compromissos', /^Já há .*neste horário.*Volmir Baez.*14:00/.test(await aviso(a)), await aviso(a));
await a.locator('#c_aviso').scrollIntoViewIfNeeded();
await foto(a, '2-reuniao');
await a.click('#ok');
await calma(a);
ok('e salva com a duração', conta('reunioes', "dados->'duracao'='60'") === 1);

// Pedido de supervisão no horário da reunião: avisa na lista e na resposta, e deixa confirmar.
sql(`update registros set dados=dados||'{"data":"2026-12-30","hora":"16:40"}' where id='s2'`);
sql(`delete from registros where colecao='atendimentos' and dados->>'data'='2026-12-30'`);
await t.recarrega(a);
await vai(a, 'supervisoes');
ok('pedido avisa na lista', /têm reunião semanal.*Você pode confirmar assim mesmo/.test(await texto(a, '.lis')), await texto(a, '.lis'));
await foto(a, '3-pedido');
await a.locator('.lis [data-id=s2]').click();
await calma(a);
ok('e na resposta', /têm reunião semanal/.test(await texto(a, '#dlg')));
await a.click('#fresp [value=Confirmada]');
await calma(a);
ok('confirma', conta('supervisoes', "id='s2' and dados->>'situacao'='Confirmada'") === 1);

// Nomes repetidos.
sql(`update registros set dados=dados||'{"status":"Alta"}' where id='p5'`);
await t.recarrega(a);
await vai(a, 'pacientes');
await a.click('#acao button');
await a.locator('#c_nome').pressSequentially('e.  p.');
ok('paciente da outra clínica, com alta', /^Já há paciente com este nome: E\. P\., em Cachoeirinha \(Alta\)\./.test(await aviso(a)), await aviso(a));
await a.selectOption('#c_clinica', 'Canoas');
await a.locator('#c_aviso').scrollIntoViewIfNeeded();
await foto(a, '4-paciente');
await a.fill('#c_inicio', '2026-12-28');
await a.click('#ok');
await calma(a);
ok('e salva', conta('pacientes', "dados->>'nome' ilike 'e.%p.'") === 2, sql("select json_agg(dados->>'nome') from registros where colecao='pacientes'"));
await a
  .locator('#v tbody tr', { hasText: 'e.  p.' })
  .or(a.locator('#v tbody tr', { hasText: 'e. p.' }))
  .first()
  .click();
await a.click('[data-edit]');
ok('editar sem mudar o nome não avisa', (await aviso(a)) === '', await aviso(a));
await a.keyboard.press('Escape');
await vai(a, 'faculdades');
await a.click('#acao button');
await a.fill('#c_nome', 'universidade  EXEMPLO');
ok('faculdade', (await aviso(a)) === 'Já há uma faculdade com este nome: Universidade Exemplo. Se não for a mesma, pode salvar assim mesmo.', await aviso(a));
ok('à vista, junto do nome', await a.evaluate(() => document.querySelector('#c_aviso').getBoundingClientRect().bottom < innerHeight / 2));
await foto(a, '5-faculdade');

// Horas repetidas, na tela do aluno.
const e = await t.abre('e1', 'horas', tela),
  rep = () => e.evaluate(() => (x => (x.hidden ? '' : x.textContent))(document.querySelector('#horarep')));
await e.click('[data-hora=novo]');
await calma(e);
await e.fill('#dlg [name=data]', '2026-12-24');
await e.fill('#dlg [name=horas]', '2');
ok('sem atividade, sem aviso', (await rep()) === '');
await e.selectOption('#dlg [name=atividade]', 'Observação da rotina');
ok('horas repetidas', /^Você já registrou 2 h de “Observação da rotina” neste dia\./.test(await rep()), await rep());
await foto(e, '6-horas');
ok('cabe na largura do aluno', (await sobra(e)) <= 0);
await e.click('#dlg .act .pri');
await calma(e);
ok('e salva', conta('horas', "dados->>'estagiario'='e1' and dados->>'data'='2026-12-24'") === 2);
await t.termina();
