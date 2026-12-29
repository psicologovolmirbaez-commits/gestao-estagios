// A saudação usa o nome de quem entrou; os avisos e textos de contato, o do psicólogo responsável. Aqui são duas pessoas, com nomes que o código não conhece.
import { iniciar } from './apoio.js';

const t = await iniciar('nomes', 'supervisoes.sql');
const { sql, ok, abre, vai, foto, texto } = t,
  RESP = 'Paula <i>Souza';
sql(`update privado.administradores set nome='Rita Lima', responsavel=false;insert into privado.administradores values ('resp@x.com','${RESP}',true);
insert into registros(colecao,id,dados) values('horas','h1','{"estagiario":"e1","data":"2026-12-01","horas":2,"atividade":"Observação da rotina","conferido":"2026-12-02"}'),
('estagiarios','e3','{"nome":"Nova","email":"e3@x.com","status":"Aguardando autorização","clinica":"Canoas","tipo":"Estágio básico"}')`);

const a = await abre('adm', 'semana');
ok('saúda quem entrou, só pelo primeiro nome', /^(Bom dia|Boa tarde|Boa noite), Rita$/m.test(await texto(a, '#ti')), await texto(a, '#ti'));
await foto(a, 'saudacao');
await a.click('#acao [data-novo], #acao [data-novodia]');
ok('atendimento novo já vem com o responsável', (await a.inputValue('#c_psicologo')) === RESP);
await a.click('#dlg [data-fecha]');

const e = await abre('e1', 'agenda'),
  diz = async (n, q = 'body') => ok(n, (await texto(e, q)).includes(RESP), await texto(e, q));
await diz('agenda: com quem falar sobre horários', '#v');
await foto(e, 'agenda');
await e.click('[data-sup]');
await t.calma(e);
await diz('pedido de supervisão', '#dlg');
await foto(e, 'supervisao');
await e.click('#dlg [data-fecha]');
await vai(e, 'horas');
await diz('horas conferidas', '#v');
await vai(e, 'dados');
await diz('meus dados', '#v');
await foto(e, 'dados');
await vai(e, 'estudos');
await diz('portal de estudos', '#sub');

const n = await abre('e3');
ok('cadastro à espera', (await texto(n, '#porta')).includes('autorização de ' + RESP), await texto(n, '#porta'));
for (const p of [a, e, n]) ok('nome sem virar código', !(await p.evaluate(() => [...document.querySelectorAll('i')].some(x => /Souza/.test(x.textContent)))));
await t.termina();
