// Apagar os dados de um paciente depois de cinco anos, pela ficha e pelo histórico.
import { celular, iniciar } from './apoio.js';

const t = await iniciar('apagar-paciente', 'apagar-paciente.sql'),
  { ok, cadastro, texto, calma, foto } = t;
const p = await t.abre('adm', 'pacientes', { cel: celular }),
  abre = async id => {
    await t.vai(p, 'pacientes');
    await p.click(`#v [data-ver=pacientes][data-id=${id}]`);
    await calma(p);
    return texto(p, '#dlg');
  },
  botao = () => p.locator('#dlg [data-apagapac]').count();
ok('em tratamento, nada sobre o prazo', !/cinco anos/.test(await abre('p3')) && !(await botao()));
await p.click('#dlg .act [data-fecha]');
ok('no último dia do prazo, só a data', /guardados até 28\/12\/2026, cinco anos depois do último atendimento/.test(await abre('p2')) && !(await botao()));
await foto(p, 'antes');
await p.click('#dlg .act [data-fecha]');
ok('depois do prazo, a data e o botão', /terminou em 01\/06\/2026/.test(await abre('p1')) && (await botao()) === 1);
await foto(p, 'depois');
await p.click('#dlg [data-apagapac]');
const m = await texto(p, '#dlg2');
ok('diz o que sai e o que fica', /Paciente Um/.test(m) && /Observações dos atendimentos/.test(m) && /Horas que contam/.test(m));
ok('sem rolagem lateral', (await t.sobra(p)) <= 0);
await foto(p, 'modal');
await p.click('#dlg2 [data-volta]');
ok('voltar não apaga', cadastro('pacientes', 'p1').nome === 'Paciente Um');
await p.click('#dlg [data-apagapac]');
await p.click('#dlg2 .perigo');
await calma(p);
ok('apagou no banco', !cadastro('pacientes', 'p1') && cadastro('atendimentos', 'a1').obs === '' && cadastro('atendimentos', 'a1').duracao === 50);
ok('a ficha fecha e a lista não o mostra', !(await p.isVisible('#dlg')) && !/Paciente Um/.test(await texto(p, '#v')));
ok('nada resta no histórico', t.sql("select count(*) from historico h where h::text ~ 'Paciente Um|Recado antigo'") === '0');

t.rpc('adm@x.com', 'cadastro_excluir', { p_colecao: 'pacientes', p_id: 'p4', p_versao: t.sql("select atualizado_em from registros where id = 'p4'") });
t.rpc('adm@x.com', 'cadastro_excluir', { p_colecao: 'pacientes', p_id: 'p2', p_versao: t.sql("select atualizado_em from registros where id = 'p2'") });
await t.recarrega(p);
await t.vai(p, 'historico');
ok('o histórico diz o que foi apagado', /Apagou os dados, depois do prazo de cinco anos/.test(await texto(p, '#hlista')));
ok('só o excluído com prazo vencido tem o botão', (await p.locator('#hlista [data-apagapac]').count()) === 1);
await foto(p, 'historico');
await p.click('#hlista [data-apagapac=p4]');
ok('o modal traz o nome e a data', /Paciente Quatro terminou em 06\/01\/2025/.test(await texto(p, '#dlg2')));
await p.click('#dlg2 .perigo');
await calma(p);
ok(
  'saiu do histórico',
  !/Paciente Quatro/.test(await texto(p, '#hlista')) && t.sql("select count(*) from historico h where h::text ~ 'Paciente Quatro'") === '0',
);
await t.termina();
