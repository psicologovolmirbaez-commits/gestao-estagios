// O aluno envia outra versão enquanto o psicólogo avalia: nada é gravado na versão errada, e o que ele escreveu continua.
import { celular, iniciar } from './apoio.js';

const t = await iniciar('avaliacao', 'pendencias.sql'),
  { ok, sql, texto, calma, foto } = t;
const R = '00000000-0000-0000-0000-0000000000a1',
  chega = n =>
    sql(`insert into relatorio_versoes (relatorio,numero,nome,mime,tamanho,drive_id) values ('${R}',${n},'v${n}.pdf','application/pdf',9000,'d${n}');
    update relatorios set situacao='Enviado', enviado_em=now() where id='${R}'`),
  banco = () => sql(`select concat_ws('|', situacao, nota, comentario) from relatorios where id='${R}'`);
sql(
  `insert into relatorios (id,estagiario,tipo,titulo,periodo,situacao,enviado_em) values ('${R}','e1','Relatório','Atendimentos do mês','dezembro de 2026','Enviado',now())`,
);
chega(1);
const a = await t.abre('adm', 'relatorios', { cel: celular }),
  abre = async () => {
    await a.click(`#v [data-aval="${R}"]`);
    await calma(a);
  },
  escrito = () => a.evaluate(() => [document.querySelector('#dlg [name=comentario]').value, document.querySelector('#dlg [name=nota]').value].join('|'));

await abre();
ok('sem aviso ao abrir', !(await a.locator('.avr').count()));
await a.fill('#dlg [name=comentario]', 'Aprofundar a discussão do segundo caso.');
await a.fill('#dlg [name=nota]', '8.5');
await foto(a, '1-escrevendo');
chega(2);
await a.click('#dlg [value=Aprovado]');
await calma(a);
ok('nada foi gravado', banco() === 'Enviado', banco());
ok(
  'reabre com a versão nova e pergunta',
  /enviou a versão 2/.test(await texto(a, '.avr')) && /sobre a versão 1/.test(await texto(a, '.avr')) && /Versão 2/.test(await texto(a, '#dlg')),
  await texto(a, '#dlg'),
);
ok('com o que estava escrito', (await escrito()) === 'Aprofundar a discussão do segundo caso.|8.5');
ok(
  'a pergunta está à vista e cabe na tela',
  (await a.locator('.avr').isVisible()) && (await a.evaluate(() => document.querySelector('#dlg').scrollWidth <= document.querySelector('#dlg').clientWidth)),
);
await foto(a, '2-versao-nova');
await a.click('.avr [data-rasc="1"]');
ok('manter fecha a pergunta e guarda o texto', !(await a.locator('.avr').count()) && /segundo caso/.test(await escrito()));

// Fechar sem salvar e reabrir também pergunta.
await a.keyboard.press('Escape');
await abre();
ok('ao reabrir, pergunta de novo', /Avaliação não terminada/.test(await texto(a, '.avr')) && /segundo caso/.test(await escrito()));
await foto(a, '3-reaberto');
await a.click('.avr [data-rasc=""]');
ok('apagar limpa os campos', (await escrito()) === '|');
await a.keyboard.press('Escape');
await abre();
ok('e não volta a perguntar', !(await a.locator('.avr').count()));

// Sem nada escrito, só avisa.
chega(3);
await a.click('#dlg [value=Aprovado]');
await calma(a);
ok('sem texto, só avisa', /enviou a versão 3/.test(await texto(a, '.avr')) && !(await a.locator('.avr button').count()) && banco() === 'Enviado');
await a.fill('#dlg [name=comentario]', 'Muito bom.');
await a.click('#dlg [value=Aprovado]');
await calma(a);
ok('a versão certa é avaliada', banco() === 'Aprovado|Muito bom.' && !(await a.isVisible('#dlg')), banco());
await a.click('#v [data-rsit=Aprovado]');
await abre();
ok('depois de salvar, não há rascunho', !(await a.locator('.avr').count()) && /Muito bom/.test(await escrito()));
await t.termina();
