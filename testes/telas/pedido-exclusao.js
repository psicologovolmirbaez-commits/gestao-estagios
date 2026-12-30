// O estagiário pede a exclusão do cadastro, e o administrador encerra o estágio e apaga os dados pessoais.
import { celular, iniciar } from './apoio.js';

const t = await iniciar('pedido-exclusao', 'apagar-dados.sql'),
  { ok, cadastro, texto, calma, foto } = t,
  pedidos = () => t.sql('select count(*) from pedidos_exclusao');
const e = await t.abre('bruno', 'dados', { cel: celular });
ok('a seção aparece no fim, uma vez', (await e.locator('#mexc').count()) === 1 && /Pedir exclusão/.test(await texto(e, '#mexc')));
await e.fill('[name=cidade]', 'Esteio');
await e.click('[data-excluime=pede]');
const m = await texto(e, '#dlg');
ok('o modal diz o que sai e o que fica', /Contato de emergência/.test(m) && /Relatórios e notas/.test(m) && /Volmir Baez recebe/.test(m));
ok('sem rolagem lateral', (await t.sobra(e)) <= 0);
await foto(e, 'aluno');
await e.click('#dlg .act [data-fecha]');
ok('voltar não pede', pedidos() === '0');
await e.click('[data-excluime=pede]');
ok('pedir a exclusão fica em vermelho cheio', (await e.getAttribute('#ok', 'class')) === 'perigo');
await e.click('#dlg #ok');
await calma(e);
ok('pedido gravado', pedidos() === '1' && /28\/12\/2026/.test(await texto(e, '#mexc')));
ok('o que estava digitado continua', (await e.inputValue('[name=cidade]')) === 'Esteio');
await e.click('[data-excluime=desiste]');
await calma(e);
ok('desistiu', pedidos() === '0' && /Pedir exclusão/.test(await texto(e, '#mexc')));
await e.click('[data-excluime=pede]');
await e.click('#dlg #ok');
await calma(e);
await t.recarrega(e);
ok('continua ao abrir de novo', /Desistir/.test(await texto(e, '#mexc')));
await foto(e, 'aluno-pediu', 1);

const a = await t.abre('adm', '', { cel: celular });
ok('o calendário avisa', /1 pedido de exclusão/.test(await texto(a, '.pend')));
await t.vai(a, 'estagiarios');
ok('a lista avisa', /Bruno Alves pediu a exclusão/.test(await texto(a)));
await foto(a, 'lista');
await a.click('#v table [data-ver=estagiarios][data-id=e2]');
await calma(a);
ok('a ficha avisa', /Pediu a exclusão do cadastro em 28\/12\/2026/.test(await texto(a, '#dlg')));
await a.click('#dlg [data-encerra]');
await calma(a);
ok('vem marcado para apagar', await a.isChecked('#dlg2 [name=apagar]'));
const cor = () => a.getAttribute('#dlg2 .act button:last-child', 'class');
ok('apagando junto, o botão avisa que não tem volta', (await cor()) === 'perigo');
await foto(a, 'encerra');
await a.uncheck('#dlg2 [name=apagar]');
ok('sem apagar, o botão é o comum', (await cor()) === 'pri');
await a.check('#dlg2 [name=apagar]');
await a.click('#dlg2 .perigo');
await calma(a);
const x = cadastro('estagiarios', 'e2'),
  pe = cadastro('pessoas', 'e2');
ok('encerrou e apagou', x.status === 'Afastado' && x.encerrado === '2026-12-28' && pe.nome === 'Bruno Alves' && !pe.telefone);
ok('o atendimento ficou com o psicólogo', cadastro('atendimentos', 'a1').estagiario === '' && pedidos() === '0');
ok('o aviso saiu da lista', !/pediu a exclusão/.test(await texto(a)));
await t.recarrega(e);
ok('o estagiário perdeu o acesso', !(await e.isVisible('#app')));
await t.vai(a, 'historico');
ok(
  'o histórico mostra o pedido',
  /Pedido de exclusão do cadastro/.test(await texto(a, '#hlista')) && /Apagou os dados pessoais/.test(await texto(a, '#hlista')),
);
await foto(a, 'historico');
await t.termina();
