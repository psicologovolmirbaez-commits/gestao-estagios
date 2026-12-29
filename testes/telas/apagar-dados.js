// Apagar os dados pessoais de quem saiu e apagar de vez um cadastro excluído.
import { readFileSync } from 'node:fs';
import { celular, iniciar } from './apoio.js';

const t = await iniciar('apagar-dados', 'apagar-dados.sql'),
  { ok, cadastro, texto, calma, foto } = t;
const p = await t.abre('adm', 'estagiarios', { cel: celular }),
  abre = async id => {
    await t.vai(p, 'estagiarios');
    await p.click(`#v [data-ver=estagiarios][data-id=${id}]`);
    await calma(p);
  };
await t.vai(p, 'historico');
const [d] = await Promise.all([p.waitForEvent('download'), p.click('#copiar')]),
  copia = await d.path();
ok('a cópia tem os dados', /Marta Prado/.test(readFileSync(copia, 'utf8')));
await abre('e2');
ok('estágio ativo não tem o botão', !(await p.locator('[data-apagadados]').count()));
await p.click('#dlg .act [data-fecha]');
await abre('e1');
await p.click('#dlg .pes summary');
await p.click('[data-apagadados]');
const m = await texto(p, '#dlg2');
ok('diz o que sai, o que fica e até quando', /Larissa Prado/.test(m) && /Contato de emergência/.test(m) && /guardado até 11\/12\/2031/.test(m));
ok('sem rolagem lateral', (await t.sobra(p)) <= 0);
await foto(p, 'modal');
await p.click('#dlg2 [data-volta]');
ok('voltar não apaga', cadastro('pessoas', 'e1').cidade === 'Canoas');
await p.click('[data-apagadados]');
await p.click('#dlg2 .perigo');
await calma(p);
const e = cadastro('pessoas', 'e1');
ok('apagou no banco', e.nome === 'Larissa Prado' && e.email === 'larissa@x.com' && !e.telefone && !e.urgNome && !e.nascimento);
const f = await texto(p, '#dlg');
ok('a ficha volta sem os dados e sem o botão', /80 h/.test(f) && !/Marta|98888/.test(f) && !(await p.locator('[data-apagadados]').count()));
await foto(p, 'ficha');
await p.click('#dlg .act [data-fecha]');

t.rpc('adm@x.com', 'estagiario_recusar', { p_id: 'e3' });
await t.recarrega(p);
await t.vai(p, 'historico');
ok('o histórico mostra que foi apagado', /Apagou os dados pessoais/.test(await texto(p, '#hlista')));
await foto(p, 'historico');
await p.click('[data-apagavez=e3]');
ok('o modal traz o nome', /Carla Nunes/.test(await texto(p, '#dlg2')));
await foto(p, 'de-vez');
await p.click('#dlg2 .perigo');
await calma(p);
const h = await texto(p, '#hlista');
ok(
  'saiu do histórico',
  !/Carla/.test(h) && /Cadastro apagado/.test(h) && t.sql("select count(*) from historico h where h::text ~ 'Carla|carla|51988880005'") === '0',
);
await foto(p, 'historico-depois');
await p.fill('#hbusca', 'apagou');
await calma(p, 600);
ok('busca por "apagou"', /2 alterações/.test(await texto(p, '#hlista')));

await p.setInputFiles('#arqcopia', { name: 'copia.json', mimeType: 'application/json', buffer: readFileSync(copia) });
await calma(p);
await p.click('#restaura');
await calma(p);
ok('a cópia antiga não traz de volta', cadastro('pessoas', 'e1').urgNome === '' && !cadastro('pessoas', 'e3') && !cadastro('estagiarios', 'e3'));
await t.termina();
