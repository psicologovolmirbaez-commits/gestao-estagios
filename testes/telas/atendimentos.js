// Atendimentos, pedidos de supervisão e fichas: gravação, choque de horário, tela desatualizada, exclusão e recuperação.
import { iniciar } from './apoio.js';

const t = await iniciar('atendimentos', 'cadastros.sql');
const { url, psql, sql, rpc, ok, calma, abre, recarrega, foto } = t,
  dado = t.cadastro;
const p = await abre('adm', 'atendimentos'),
  T = x => p.locator(x),
  esp = () => calma(p),
  erro = () => T('#ferro').textContent(),
  vai = tela => t.vai(p, tela);
const novo = async o => {
  await p.click('#acao button');
  for (const [k, v] of Object.entries(o)) await (['clinica', 'paciente', 'estagiario'].includes(k) ? p.selectOption('#c_' + k, v) : p.fill('#c_' + k, v));
  await p.click('#ok');
  await esp();
};
await novo({ clinica: 'Canoas', paciente: 'p1', estagiario: 'e1', data: '2040-01-10', hora: '10:00' });
ok('grava pelo serviço', sql("select dados->>'hora' from registros where colecao='atendimentos'") === '10:00' && !(await T('#dlg').isVisible()));
ok('aparece na lista', (await T('tbody tr').count()) === 1);
await novo({ clinica: 'Canoas', paciente: 'p2', estagiario: 'e1', data: '2040-01-10', hora: '10:20' });
ok('tela avisa o choque antes', /Conflito de horário: Um já/.test(await erro()));
await p.click('.x');
// outro aparelho ocupa o horário: a tela não sabe, o banco recusa
psql(
  `insert into registros(colecao,id,dados) values('atendimentos','fora','{"clinica":"Canoas","paciente":"p2","estagiario":"e2","data":"2040-01-11","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":true,"situacao":"Agendado","obs":""}')`,
);
await novo({ clinica: 'Canoas', paciente: 'p1', estagiario: 'e1', data: '2040-01-11', hora: '10:20' });
ok('banco recusa o choque que a tela não viu', /Conflito de horário: Volmir Baez já/.test(await erro()));
await p.click('.x');
ok('lista atualizada depois da recusa', (await T('tbody tr').count()) === 2);
// edição, situação, exclusão e desfazer
const id = sql("select id from registros where colecao='atendimentos' and id<>'fora'");
let quando = '10/01/2040';
const edita = async () => {
  await p.click(`tbody tr:has-text("${quando}")`);
  await t.calma(p);
};
await edita();
await p.click('[data-edit]');
await p.fill('#c_obs', 'um');
await p.click('#ok');
await esp();
ok('edita', sql(`select dados->>'obs' from registros where id='${id}'`) === 'um');
await edita();
await p.click('[data-edit]');
await p.fill('#c_obs', 'dois');
await p.click('#ok');
await esp();
ok('edita de novo, com a versão nova', sql(`select dados->>'obs' from registros where id='${id}'`) === 'dois');
await edita();
await p.click('[data-edit]');
psql(`update registros set dados=dados||'{"obs":"outro"}',atualizado_em=clock_timestamp() where id='${id}'`);
await p.fill('#c_obs', 'antigo');
await p.click('#ok');
await esp();
ok('edição desatualizada é recusada', /mudou depois/.test(await erro()));
await p.click('#ok');
await esp();
ok('insistir também não grava', sql(`select dados->>'obs' from registros where id='${id}'`) === 'outro');
await p.click('.x');
await edita();
ok('não oferece "Faltou" antes da hora', (await T('[data-sit] option').allInnerTexts()).join() === 'Agendado,Cancelado');
await p.click('.x');
psql(`update registros set dados=dados||'{"data":"2026-12-21"}',atualizado_em=clock_timestamp() where id='${id}'`);
quando = '21/12/2026';
await recarrega(p);
if (!(await T(`tbody tr:has-text("${quando}")`).count())) await T('.chips [data-fase]').last().click();
await edita();
await p.selectOption('[data-sit]', 'Faltou');
await esp();
ok('muda a situação', /atualizada/.test(await erro()) && sql(`select dados->>'situacao'||(dados->>'obs') from registros where id='${id}'`) === 'Faltououtro');
await p.click('[data-edit]');
await p.fill('#c_obs', 'tres');
await p.click('#ok');
await esp();
ok('edita depois de mudar a situação', sql(`select dados->>'obs' from registros where id='${id}'`) === 'tres');
await edita();
await p.click('[data-edit]');
await p.click('#exc');
await p.click('#exc');
await esp();
ok('exclui', sql(`select count(*) from registros where id='${id}'`) === '0');
await p.click('#toast button');
await esp();
ok('desfaz a exclusão', sql(`select dados->>'obs' from registros where id='${id}'`) === 'tres');
await edita();
await p.click('[data-edit]');
await p.click('#exc');
await p.click('#exc');
await esp();
await p.evaluate(() => {
  location.hash = 'historico';
});
await esp();
await p.locator('[data-recupera]').first().click();
await esp();
console.log('   ', await T('#toast').textContent());
ok('recupera pelo histórico', sql(`select count(*) from registros where id='${id}'`) === '1');
// supervisão: estagiário cancela com a tela aberta
psql(
  `insert into registros(colecao,id,dados) select 'supervisoes',i,jsonb_build_object('clinica','Canoas','estagiario','e1','data','2040-02-10','hora',h,'duracao',50,'forma','Presencial','situacao','Pedida','obs','','resposta','') from (values('s1','10:00'),('s2','15:00')) x(i,h)`,
);
await p.goto(url + '/index.html#supervisoes');
await t.recarrega(p);
await p.click('tbody tr:has-text("10/02/2040, 10:00"), tbody tr:has-text("10:00")');
await t.calma(p);
const c = rpc('e1@x.com', 'supervisao_cancelar', { p_id: 's1', p_versao: sql("select atualizado_em from registros where id='s1'") });
ok('estagiário cancela', !c.error);
await p.click('#fresp [value=Confirmada]');
await esp();
ok(
  'confirmação é recusada com aviso',
  /Os dados mudaram depois que você abriu/.test(await T('#toast').textContent()) && /Cancelada/.test(await T('#dlg').innerText()),
);
ok('continua cancelada', sql("select dados->>'situacao' from registros where id='s1'") === 'Cancelada');
await p.click('.x');
await p.click('tbody tr:has-text("15:00")');
await p.fill('#fresp textarea', 'até lá');
await p.click('#fresp [value=Confirmada]');
await esp();
ok('confirma o outro pedido', sql("select dados->>'situacao'||(dados->>'resposta') from registros where id='s2'") === 'Confirmadaaté lá');
// ficha com e-mail repetido
await p.evaluate(() => {
  location.hash = 'estagiarios';
});
await esp();
await p.click('tbody tr:has-text("Dois")');
await p.click('[data-edit]');
await p.fill('#c_email', 'E1@x.com');
await p.evaluate(() => {
  document.querySelector('#form').noValidate = true;
});
await p.click('#ok');
await esp();
ok('tela avisa o e-mail repetido', /já está na ficha de Um/.test(await erro()));
psql(`insert into registros(colecao,id,dados) values('estagiarios','e7','{"nome":"Sete","email":"e7@x.com","status":"Ativo","clinica":"Canoas"}')`);
await p.fill('#c_email', 'e7@x.com');
await p.click('#ok');
await esp();
await p.click('#ok');
await esp();
ok('banco avisa o que a tela não viu', /Já existe uma ficha/.test(await erro()));
await foto(p, 'email');
// excluir paciente ainda desmarca
await p.click('.x');
await p.evaluate(() => {
  location.hash = 'pacientes';
});
await esp();
await p.click('tbody tr:has-text("Pdois")');
await p.click('[data-edit]');
await p.click('#exc');
await p.click('#exc');
await esp();
ok('excluir paciente cancela o atendimento', sql("select dados->>'situacao' from registros where id='fora'") === 'Cancelado');
await p.click('#toast button');
await esp();
ok('e desfazer devolve', sql("select dados->>'situacao' from registros where id='fora'") === 'Agendado');
const e = await abre('e1', 'agenda');
ok('agenda do estagiário abre', (await e.locator('.agb').count()) === 1);
await t.termina();
