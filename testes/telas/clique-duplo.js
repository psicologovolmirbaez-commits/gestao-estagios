// Clique duplo não confirma o que não tem volta, e o erro aparece por cima da janela aberta. Também a busca sem acento e a conta da semana.
import { celular, iniciar } from './apoio.js';

const t = await iniciar('clique-duplo', 'pendencias.sql'),
  { ok, sql, texto, calma, vai, foto } = t,
  tela = { cel: celular };
sql(`insert into registros(colecao,id,dados) values
 ('pacientes','pj','{"nome":"João Ávila","clinica":"Canoas","status":"Em tratamento","inicio":"2026-08-10"}'),
 ('estudos','xa','{"titulo":"Ética e prevenção","formato":"Livro","abordagem":"TCC","para":"Todos","assunto":"Outro"}')`);
const a = await t.abre('adm', 'relatorios', tela);
const conta = q => +sql('select count(*) from ' + q);
// Dois cliques no mesmo lugar, sem esperar o botão, como o dedo faz.
const duplo = async (p, q) => {
  await p.locator(q).scrollIntoViewIfNeeded();
  await p.evaluate(async q => {
    const b = document.querySelector(q);
    b.click();
    await new Promise(f => setTimeout(f, 80));
    b.click();
  }, q);
  await calma(p);
};
// O que está desenhado no centro do aviso. Fora da janela o clique não chega, então ela não serve para perguntar com elementFromPoint.
const naFrente = p =>
  p.evaluate(() => {
    const o = document.querySelector('#toast');
    return !o.hidden && o.matches(':popover-open') && o.checkVisibility();
  });

// Relatório: não tem volta, e a confirmação vem em outra janela.
let pedidos = 0;
a.on('request', r => {
  if (r.url().includes('/servidor/excluir')) pedidos++;
});
await a.locator('#v [data-aval]').first().click();
await calma(a);
await duplo(a, '#dlg [data-relexc]');
ok('relatório: o clique duplo só abre a confirmação', !pedidos && /Excluir relatório/.test(await texto(a, '#dlg2')));
await a.click('#dlg2 .perigo');
await calma(a);
ok('relatório: a confirmação exclui, e o erro fica à vista', pedidos === 1 && /Não foi possível/.test(await texto(a, '#dlg2 #ferro2')), pedidos);
await a.click('#dlg2 .act [data-volta]');

// Aviso de erro por cima da janela aberta: o arquivo não abre, porque aqui não há servidor.
await a.locator('#dlg [data-abre]').first().click();
await calma(a);
ok('o erro aparece por cima da janela', (await a.isVisible('#dlg')) && /Não foi possível/.test(await texto(a, '#toast')) && (await naFrente(a)));
await foto(a, 'erro');
await a.click('#dlg [data-fecha]');

// Cadastro com volta: a janela fecha e o "Desfazer" funciona.
await vai(a, 'pacientes');
const busca = async q => {
  if (!(await a.isVisible('#busca'))) await a.click('#filtra');
  await a.fill('#busca', q);
  await calma(a);
  return texto(a);
};
for (const q of ['joao', 'JOÃO', 'avila']) ok('busca por ' + q, /João Ávila/.test(await busca(q)) && (await a.locator('#v tbody tr').count()) === 1);
await a.click('#v [data-ver=pacientes][data-id=pj]');
await calma(a);
await a.locator('#dlg button', { hasText: 'Editar' }).first().click();
await calma(a);
await duplo(a, '#exc');
ok('cadastro: o clique duplo não exclui', conta("registros where id='pj'") === 1 && /Confirmar exclusão/.test(await texto(a, '#exc')));
await a.click('#exc');
await calma(a);
ok('cadastro: o clique seguinte exclui', conta("registros where id='pj'") === 0);
await a.click('#toast button');
await calma(a);
ok('desfazer continua funcionando', conta("registros where id='pj'") === 1);

// Troca do e-mail do aluno: salvar duas vezes seguidas também não confirma.
await vai(a, 'estagiarios');
await a.click('#v [data-ver=estagiarios][data-id=e1]');
await calma(a);
await a.locator('#dlg button', { hasText: 'Editar' }).first().click();
await calma(a);
await a.evaluate(() => document.querySelectorAll('#dlg details').forEach(d => (d.open = true)));
await a.fill('#c_email', 'nova@x.com');
await duplo(a, '#ok');
const email = () => sql("select dados->>'email' from registros where colecao='pessoas' and id='e1'");
ok('e-mail: o clique duplo não confirma a troca', email() === 'e1@x.com' && /Confirmar troca/.test(await texto(a, '#ok')), [email(), await texto(a, '#dlg')]);
await a.click('#ok');
await calma(a);
ok('e-mail: o clique seguinte confirma', email() === 'nova@x.com');

// Semana: cancelado sai da conta, e a falta continua, como na visão do dia.
if (!celular) {
  await vai(a, 'semana');
  const n = async () =>
    (await texto(a))
      .match(/(\d+) atendimentos?, (\d+) realizados?/)
      ?.slice(1)
      .map(Number);
  const antes = await n();
  sql(`update registros set dados=dados||'{"situacao":"Cancelado"}' where id in ('a0_1','a0_20')`);
  sql(`update registros set dados=dados||'{"situacao":"Faltou"}' where id='a0_2'`);
  await t.recarrega(a);
  const depois = await n();
  ok('semana: cancelados saem do total', depois[0] === antes[0] - 2 && depois[1] === antes[1] - 2, [antes, depois]);
}

// Aluno: registro de horas não tem volta.
const e = await t.abre('e2', 'horas', tela),
  horas = () => conta("registros where colecao='horas' and dados->>'estagiario'='e2'"),
  havia = horas();
await e.locator('#v [data-hora]:not([data-hora=novo])').first().click();
await calma(e);
await duplo(e, '#dlg [data-horaexc]');
ok('horas: o clique duplo só abre a confirmação', horas() === havia && /Observação da rotina/.test(await texto(e, '#dlg2')));
await foto(e, 'horas');
await e.click('#dlg2 .perigo');
await calma(e);
ok('horas: a confirmação exclui', horas() === havia - 1);
await vai(e, 'estudos');
if (!(await e.isVisible('#busca'))) await e.click('#filtra');
await e.fill('#busca', 'prevencao');
await calma(e);
ok('estudos: busca sem acento', /Ética e prevenção/.test(await texto(e)));
await t.termina();
