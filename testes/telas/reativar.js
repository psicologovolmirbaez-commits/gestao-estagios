// Compromisso cancelado de quem já saiu, supervisões do aluno do básico e a dica da ficha que espera autorização.
import { iniciar, celular } from './apoio.js';

const t = await iniciar('reativar' + (celular ? '-celular' : ''), 'supervisoes.sql'),
  { sql, rpc, ok, calma, foto, texto, sobra, cadastro } = t;
sql(`insert into registros(colecao,id,dados) values
('atendimentos','a1','{"clinica":"Canoas","paciente":"p1","estagiario":"e1","data":"2027-02-10","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":false,"situacao":"Cancelado","obs":"","serie":""}'),
('supervisoes','i5','{"estagiario":"e2","clinica":"Canoas","data":"2026-12-30","hora":"14:00","duracao":50,"forma":"Presencial","situacao":"Confirmada","obs":"","resposta":""}'),
('supervisoes','i6','{"estagiario":"e2","clinica":"Canoas","data":"2026-12-30","hora":"16:00","duracao":50,"forma":"Presencial","situacao":"Confirmada","obs":"","resposta":""}');
update registros set dados=dados||'{"status":"Alta"}' where id='p1';
update registros set dados=dados||'{"tipo":"Estágio básico"}' where colecao='estagiarios' and id='e2';
insert into registros(colecao,id,dados) select 'pessoas','px',dados||'{"nome":"Carla Nova","email":"c9@x.com"}' from registros where colecao='pessoas' limit 1;
insert into registros(colecao,id,dados) select 'estagiarios','e9',dados||'{"status":"Aguardando autorização","pessoa":"px"}' from registros where colecao='estagiarios' and id='e2';`);

const a = await t.abre('adm', 'atendimentos', { cel: celular });
await a.click('[data-fase=""]');
await a.locator('[data-ver=atendimentos]').first().click();
await a.selectOption('[data-sit]', 'Agendado');
await calma(a);
ok('a ficha diz por que não volta', /não está mais em tratamento/.test(await texto(a, '#ferro')), await texto(a, '#ferro'));
ok('continua cancelado', cadastro('atendimentos', 'a1').situacao === 'Cancelado' && (await a.inputValue('[data-sit]')) === 'Cancelado');
await foto(a, 'cancelado');
await a.evaluate(() => document.querySelector('#dlg').close());
await t.vai(a, 'estagiarios');
await a.locator('[data-ver=estagiarios][data-id=e9]').first().click();
await a.click('#dlg [data-edit]');
const dica = await a.$eval('#c_status', s => s.closest('label').innerText);
ok('a dica leva a Convites', /Convites/.test(dica) && !/Encerrar/.test(dica), dica);

const e = await t.abre('e2b', 'agenda', { cel: celular });
ok('o básico vê as supervisões dele', (await texto(e, '#acao')) === 'Minhas supervisões', await texto(e, '#acao'));
await e.click('#acao [data-sup]');
ok('sem formulário de pedido', !/Novo pedido|horários livres/.test(await texto(e, '#dlg')) && /14:00/.test(await texto(e, '#dlg')));
ok('cabe na tela', (await sobra(e)) <= 0);
await foto(e, 'basico');
await e.click('[data-supcanc=i5]');
await e.click('[data-supcanc=i5]');
await calma(e);
ok('o básico cancela', cadastro('supervisoes', 'i5').situacao === 'Cancelada');
const v = JSON.parse(sql("select json_build_object('d',dados,'v',atualizado_em) from registros where id='i6'"));
rpc('adm@x.com', 'supervisao_salvar', { p_id: 'i6', p_dados: { ...v.d, situacao: 'Cancelada' }, p_versao: v.v });
await t.recarrega(e);
await e.click('[data-supaviso]');
const d = await texto(e, '#dlg');
ok('o aviso não oferece outro horário', !/Pedir/.test(d) && /Minhas supervisões/.test(d), d);
await foto(e, 'aviso');
await e.click('#dlg [data-entendi]');
await e.click('#acao [data-sup]');
ok('o aviso fica em Minhas supervisões', /Canceladas/.test(await texto(e, '#dlg')) && /16:00/.test(await texto(e, '#dlg')));
await t.termina();
