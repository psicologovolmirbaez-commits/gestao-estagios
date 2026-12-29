// Depois do encerramento: a ficha mais leve, o prazo de acesso, o que o aluno ainda vê e faz, a planilha com as horas e a lista da supervisão.
import { readFileSync } from 'node:fs';
import { celular, iniciar } from './apoio.js';

const t = await iniciar('acesso', 'apagar-dados.sql'),
  { ok, cadastro, texto, calma, foto, sql } = t,
  ate = id => sql(`select ate from acessos where estagiario='${id}'`);
sql(`insert into registros (colecao,id,dados) values
('estagiarios','e5','{"nome":"Zilda Básica","email":"zilda@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f1"}'),
('estagiarios','e6','{"nome":"Ana Básica","email":"anab@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f1"}'),
('horas','h2','{"estagiario":"e2","data":"2026-12-01","horas":2.5,"atividade":"Supervisão e reuniões"}'),
('estudos','m1','{"titulo":"Livro do Curso","formato":"Livro","abordagem":"TCC","para":"Todos","assunto":"Outro"}');
insert into acessos values ('e1','2027-01-05')`);
const a = await t.abre('adm', 'estagiarios', { cel: celular }),
  abre = async id => {
    await a.click(`#v [data-ver=estagiarios][data-id=${id}]`);
    await calma(a);
  },
  situ = () => texto(a, '#dlg .situ');

// Planilha.
if (!celular) {
  const [d] = await Promise.all([a.waitForEvent('download'), a.click('#csv')]),
    l = readFileSync(await d.path(), 'utf8')
      .trim()
      .split(/\r?\n/);
  ok('a planilha tem as horas separadas', /Horas cumpridas.*Atendimentos da agenda.*Supervisão e reuniões.*Estudo e relatórios/.test(l[0]), l[0]);
  ok('com os valores de cada um', /80 h.*80 h/.test(l.find(x => /Larissa/.test(x))) && /2 h 30/.test(l.find(x => /Bruno/.test(x))), l);
}

// Lista da supervisão.
await t.vai(a, 'supervisoes');
await a.click('[data-novo=supervisoes]');
const grupos = () => a.$$eval('#c_estagiario optgroup', g => g.map(x => x.label + ':' + [...x.children].map(o => o.text).join(',')).join('|'));
const certo = 'Estágio específico:Bruno Alves|Estágio básico:Ana Básica,Zilda Básica';
ok('específicos antes, depois os básicos', (await grupos()) === certo, await grupos());
await a.selectOption('#c_estagiario', 'e6');
await a.selectOption('#c_clinica', 'Canoas');
ok('ao mudar a clínica, a ordem e a escolha ficam', (await grupos()) === certo && (await a.inputValue('#c_estagiario')) === 'e6');
await foto(a, 'supervisao');
await a.selectOption('#c_clinica', 'Cachoeirinha');
ok('sem ninguém, sem títulos', (await grupos()) === '');
await a.click('#dlg [data-fecha]');

// Quem já saiu.
await t.vai(a, 'estagiarios');
await abre('e1');
ok('a ficha encerrada abre pela situação', /Concluído em 11\/12\/2026[\s\S]*Reabrir[\s\S]*Até 05\/01\/2027[\s\S]*Mudar data/.test(await situ()), await situ());
ok('no rodapé, só três botões', (await a.locator('#dlg .act button').count()) === 3);
ok('dados pessoais ficam recolhidos', !(await a.isVisible('#dlg [data-apagadados]')) && !/Marta/.test(await texto(a, '#dlg')));
await a.click('#dlg [data-acesso]');
await a.fill('#dlg2 [name=ate]', '2027-01-10');
await foto(a, 'mudar-data');
await a.click('#dlg2 .pri');
await calma(a);
ok('mudou a data', ate('e1') === '2027-01-10' && /Até 10\/01\/2027[\s\S]*Mudar data/.test(await situ()));
// Editar a ficha não mexe no prazo.
await a.click('#dlg [data-edit]');
await a.fill('#c_obs', 'anotado');
await a.click('#dlg .act .pri');
await calma(a);
ok('editar a ficha encerrada funciona', cadastro('estagiarios', 'e1').obs === 'anotado' && !('acesso' in cadastro('estagiarios', 'e1')));
await abre('e1');
ok('e a data continua na ficha', /Até 10\/01\/2027/.test(await situ()));
ok('sem rolagem lateral', (await t.sobra(a)) <= 0);
await foto(a, 'ficha-encerrada');
await a.click('#dlg .pes summary');
ok('ao abrir, mostra os dados e o apagar', /Marta/.test(await texto(a, '#dlg')) && (await a.isVisible('#dlg [data-apagadados]')));
await foto(a, 'ficha-pessoais');
await a.click('#dlg .act [data-fecha]');

// Aluno com a tela aberta, antes e depois.
const e = await t.abre('bruno', '', { cel: celular });
ok('ativo tem agenda e nenhum aviso', /Minha agenda/.test(await texto(e, '#ti')) && !(await e.isVisible('#faixa')));
await abre('e2');
ok('ficha ativa', /Ativo[\s\S]*Encerrar/.test(await situ()) && !/Acesso do aluno/.test(await situ()));
await foto(a, 'ficha-ativa');
await a.click('#dlg [data-encerra]');
await calma(a);
ok('o encerramento diz até quando ele entra', /até 18\/01\/2027/.test(await texto(a, '#ateq')));
await a.fill('#dlg2 [name=data]', '2026-12-20');
await foto(a, 'encerrar');
await a.click('#dlg2 .act .pri');
await calma(a);
ok('três semanas a partir de hoje, não do término', ate('e2') === '2027-01-18');
await abre('e2');
ok('a data aparece sem recarregar', /Até 18\/01\/2027/.test(await situ()));
await a.click('#dlg .act [data-fecha]');

await t.recarrega(e);
ok('sem agenda, abre nos relatórios', /Meus relatórios/.test(await texto(e, '#ti')) && !(await e.locator('a[href="#agenda"]').count()));
ok('a faixa diz a data', /terminou em 20\/12\/2026.*até 18\/01\/2027/.test(await texto(e, '#faixa')) && !(await e.isVisible('#sair')));
ok('pode enviar relatório', await e.isVisible('[data-rel=novo]'));
await foto(e, 'aluno-relatorios');
await t.vai(e, 'agenda');
ok('a agenda não abre pelo endereço', /Meus relatórios/.test(await texto(e, '#ti')));
await t.vai(e, 'estudos');
ok('materiais continuam', /Livro do Curso/.test(await texto(e)));
await t.vai(e, 'dados');
const d = await texto(e);
ok('os dados são só para ver', /Bruno Alves/.test(d) && /\(51\) 98888-0003/.test(d) && !(await e.locator('#v input, #v button').count()), d);
await foto(e, 'aluno-dados', true);
await t.vai(e, 'horas');
await e.click('[data-hora=novo]');
ok('as horas vão até o término', (await e.getAttribute('[name=data]', 'max')) === '2026-12-20' && (await e.inputValue('[name=data]')) === '2026-12-20');
await e.fill('[name=horas]', '3');
await e.selectOption('[name=atividade]', 'Grupo de atendimento');
await foto(e, 'aluno-horas');
await e.click('#dlg .act .pri');
await calma(e);
ok('e são gravadas', sql(`select count(*) from registros where colecao='horas' and dados->>'estagiario'='e2'`) === '2');
ok('aluno sem rolagem lateral', (await t.sobra(e)) <= 0);

// O prazo acaba.
sql(`update acessos set ate='2026-12-27' where estagiario='e2'`);
await t.recarrega(e);
ok('vencido, não entra', !(await e.isVisible('#app')));
await t.recarrega(a);
await abre('e2');
ok('a ficha diz que terminou', /Terminou em 27\/12\/2026/.test(await situ()));
await a.click('#dlg [data-reabre]');
await calma(a);
await a.click('#dlg2 .act .pri');
await calma(a);
ok('reabrir tira o prazo', ate('e2') === '' && cadastro('estagiarios', 'e2').status === 'Ativo');
await t.recarrega(e);
ok('e a agenda volta', (await e.locator('a[href="#agenda"]').count()) > 0 && !(await e.isVisible('#faixa')));
await t.vai(a, 'historico');
const h = await texto(a, '#hlista');
ok('o histórico registra a mudança da data', /Acesso depois do estágio/.test(h) && /27\/12\/2026/.test(h), h.slice(0, 600));
await foto(a, 'historico');

// Dados apagados cortam o acesso.
await t.vai(a, 'estagiarios');
await abre('e1');
await a.click('#dlg .pes summary');
await a.click('#dlg [data-apagadados]');
await a.click('#dlg2 .perigo');
await calma(a);
ok('apagar os dados corta o acesso', ate('e1') === '' && !/Acesso do aluno/.test(await situ()));
await t.termina();
