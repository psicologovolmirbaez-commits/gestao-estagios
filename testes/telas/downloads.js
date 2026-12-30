// Registro de quem baixou cópia e planilha, e o lembrete depois de três meses sem cópia.
import { iniciar } from './apoio.js';

const t = await iniciar('downloads', 'pendencias.sql'),
  { ok, calma, foto, sql, vai } = t,
  tela = { w: 1366, h: 768 },
  itens = p => p.locator('.pend button').allInnerTexts();
sql("update historico set quando=quando-interval '89 days' where colecao='copia'");
let a = await t.abre('adm', 'semana', tela);
ok('antes de três meses, sem lembrete', !(await itens(a)).join().includes('Cópia'), await itens(a));
sql("update historico set quando=quando-interval '40 days' where colecao='copia'");
await a.reload();
await calma(a);
ok('depois, uma linha em "Para resolver"', (await itens(a)).at(-1) === 'Cópia de segurança (há 4 meses)', await itens(a));
await foto(a, '1-lembrete');
await a.locator('.pend button').last().click();
await calma(a);
ok('leva ao Histórico, com a data', /Última cópia em \d\d\/08\/2026\./.test(await a.innerText('.copia')), await a.innerText('.copia'));
await Promise.all([a.waitForEvent('download'), a.click('#copiar')]);
await calma(a);
ok('a data muda na hora', /Última cópia em 28\/12\/2026/.test(await a.innerText('.copia')));
ok('e a linha entra na lista', /Cópia de segurança\s+Com [\d.]+ cadastros\s+Baixou/.test(await a.locator('.htab tbody tr').first().innerText()), await a.locator('.htab tbody tr').first().innerText());
await vai(a, 'semana');
ok('o lembrete some', !(await itens(a)).join().includes('Cópia'));
await vai(a, 'estagiarios');
await Promise.all([a.waitForEvent('download'), a.click('#csv')]);
sql("insert into historico (quem,acao,colecao,registro,depois) select 'adm@x.com','abriu','relatorios',id::text,jsonb_build_object('estagiario',estagiario,'titulo',titulo) from relatorios limit 1");
await vai(a, 'historico');
await calma(a);
await foto(a, '2-historico');
await a.fill('#hbusca', 'baixou planilha');
await a.waitForFunction(() => /1 alteração encontrada/.test(document.querySelector('#hlista').innerText));
ok('a busca acha a planilha', /Planilha de Estagiários/.test(await a.innerText('#hlista')));
await a.fill('#hbusca', 'abriu');
await a.waitForFunction(() => /Abriu o arquivo/.test(document.querySelector('#hlista').innerText));
ok('e o relatório aberto', /Relatórios, de /.test(await a.innerText('#hlista')));
await t.termina();
