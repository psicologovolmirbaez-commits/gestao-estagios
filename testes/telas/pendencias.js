// O que espera alguém: a linha "Para resolver" do administrador, os avisos do aluno e o que ele precisa ver sem procurar.
import { iniciar, celular as CEL } from './apoio.js';

const t = await iniciar('pendencias' + (CEL ? '-celular' : ''), 'pendencias.sql');
const { ok, calma, foto, texto, sobra, sql, vai } = t,
  tela = { cel: CEL, w: 1366, h: 768 },
  topo = (p, q) => p.evaluate(q => document.querySelector(q).getBoundingClientRect().top, q),
  janela = p => p.evaluate(() => innerHeight);
const itens = p => p.locator('.pend button').allInnerTexts();

// Administrador
const a = await t.abre('adm', 'semana', tela);
ok('junta as pendências', (await itens(a)).join() === '2 supervisões,2 relatórios,Horas de 6 estagiários,1 cadastro', await itens(a));
ok('calendário cabe na largura', (await sobra(a)) <= 0);
await foto(a, '1-calendario');
await a.click('[data-clin=Cachoeirinha]');
ok('segue a clínica escolhida', (await itens(a)).join() === '1 supervisão,1 relatório,Horas de 3 estagiários', await itens(a));
await a.click('[data-clin=""]');
for (const [n, h] of [
  [0, 'supervisoes'],
  [1, 'relatorios'],
  [2, 'estagiarios'],
  [3, 'convites'],
]) {
  await vai(a, 'semana');
  await a.locator('.pend button').nth(n).click();
  await calma(a);
  ok('leva a ' + h, new URL(a.url()).hash === '#' + h, a.url());
}
// O que não tem volta se confirma em outra janela, com o vermelho cheio só nela.
await vai(a, 'relatorios');
await a.locator('#v [data-aval]').first().click();
await calma(a);
ok('excluir relatório começa só com o texto vermelho', (await a.getAttribute('#dlg [data-relexc]', 'class')) === 'bad');
await a.click('#dlg [data-relexc]');
ok('e a outra janela confirma', /não pode ser recuperado/.test(await texto(a, '#dlg2')) && (await a.innerText('#dlg2 .perigo')) === 'Excluir relatório');
await foto(a, 'relatorio-excluir');
await a.click('#dlg2 [data-volta]');
await a.click('#dlg [data-fecha]');
await vai(a, 'estagiarios');
await a.locator('#v table [data-ver=estagiarios][data-id=e1]').click();
await calma(a);
ok('horas a conferir antes dos dados de contato', (await topo(a, '[data-confereh]')) < (await topo(a, '.ficha dl')));
await foto(a, '2-ficha');
await a.click('[data-confereh]');
await calma(a);
await a.click('.ficha [data-confere]');
await calma(a);
await a.keyboard.press('Escape');
await vai(a, 'semana');
ok('conferido sai da conta', (await itens(a)).includes('Horas de 5 estagiários'), await itens(a));
// Um pedido que venceu sem resposta continua esperando. O relógio está em 28/12/2026, 12h.
sql(`insert into registros(colecao,id,dados) values
 ('supervisoes','s8','{"estagiario":"e4","clinica":"Canoas","data":"2026-12-21","hora":"16:00","duracao":50,"forma":"Presencial","situacao":"Pedida"}'),
 ('supervisoes','s9','{"estagiario":"e5","clinica":"Cachoeirinha","data":"2026-12-28","hora":"11:00","duracao":50,"forma":"On-line","situacao":"Pedida"}')`);
await t.recarrega(a);
ok('pedido vencido continua em "Para resolver"', (await itens(a)).includes('4 supervisões'), await itens(a));
await vai(a, 'supervisoes');
const cartoes = await a.locator('.lis article').allInnerTexts();
ok(
  'os vencidos vêm primeiro e avisam, também o de hoje cedo',
  cartoes.length === 4 && cartoes.map(x => /horário deste pedido já passou/.test(x)).join() === 'true,true,false,false',
  cartoes,
);
ok('lista cabe na largura', (await sobra(a)) <= 0);
await foto(a, '3-vencidos');
await a.locator('.lis [data-ver]').first().click();
await calma(a);
ok('a resposta também avisa', /já passou\. Confirme só se a supervisão aconteceu/.test(await texto(a, '#dlg')));
await foto(a, '3-vencido-resposta');
await a.click('#fresp [value=Recusada]');
await calma(a);
await a.locator('.lis [data-ver]').first().click();
await calma(a);
await a.click('#fresp [value=Confirmada]');
await calma(a);
ok(
  'dá para recusar ou confirmar',
  sql("select string_agg(dados->>'situacao', ',' order by id) from registros where id in ('s8','s9')") === 'Recusada,Confirmada' &&
    (await a.locator('.lis article').count()) === 2,
);
await vai(a, 'semana');
sql(`update registros set dados=dados||'{"conferido":"2026-12-20"}' where colecao='horas' or (colecao='estagiarios' and dados->>'status'='Ativo')`);
sql(`update registros set dados=dados||'{"conferido":""}' where id='h2_1'`);
await t.recarrega(a);
ok('um só, no singular', (await itens(a)).includes('Horas de 1 estagiário'), await itens(a));
await vai(a, 'estagiarios');
ok('a lista diz quem registrou horas', /Bruno Alves registrou horas do estágio/.test(await texto(a)));
sql(
  `update registros set dados=dados||'{"conferido":"2026-12-20"}' where id='h2_1'; update registros set dados=dados||'{"situacao":"Confirmada"}' where colecao='supervisoes'`,
);
sql(
  `update registros set dados=dados||'{"status":"Ativo","conferido":"2026-12-20"}' where colecao='estagiarios' and id='e7'; update relatorios set situacao='Aprovado' where situacao='Enviado'`,
);
await vai(a, 'semana');
await t.recarrega(a);
ok('sem pendência, sem linha', !(await a.locator('.pend').count()), await texto(a));

// Estagiário
const e = await t.abre('e1', '', tela);
ok('avisa do relatório devolvido', /Relatório para corrigir: Atendimentos de novembro/.test(await texto(e)));
ok('agenda cabe na largura', (await sobra(e)) <= 0);
await foto(e, '3-agenda');
if (!CEL) {
  const vista = async () =>
    e.evaluate(() => {
      const r = document.querySelector('.agh'),
        fim = r.scrollTop + r.clientHeight >= r.scrollHeight - 2, // não há mais para onde descer
        g = r.getBoundingClientRect(),
        p =
          Math.min(...[...document.querySelectorAll('.agp')].map(x => x.getBoundingClientRect().top)) -
          document.querySelector('.agcab').getBoundingClientRect().bottom;
      return p > 0 && (fim || p < g.height / 3);
    });
  ok('abre perto do primeiro compromisso', await vista());
  await e.evaluate(() => (document.querySelector('.agh').scrollTop = 0));
  await e.click('.avsup.t-ok .link');
  await e.click('#dlg .pri');
  await calma(e);
  ok('repintar não mexe na rolagem', (await e.evaluate(() => document.querySelector('.agh').scrollTop)) === 0);
  await e.click('[aria-label="Próxima semana"]');
  await calma(e);
  await e.click('[aria-label="Semana anterior"]');
  await calma(e);
  ok('outra semana abre no primeiro compromisso', await vista());
  await vai(e, 'meus');
  await vai(e, 'agenda');
  ok('voltar à agenda também', await vista());
  for (const w of [1190, 1280, 1366])
    for (const d of ['2026-12-28', '2027-01-04', '2026-11-30']) {
      await e.setViewportSize({ width: w, height: 768 });
      await vai(e, 'agenda/semana/' + d);
      const y = await e.$$eval('.agb>button,.agb .seg', l => l.map(x => x.getBoundingClientRect().top + x.offsetHeight / 2));
      ok(`botões na mesma linha, ${w}, ${d}`, Math.max(...y) - Math.min(...y) < 8 && (await sobra(e)) <= 0, y);
    }
  ok('semana da virada sem o ano', (await vai(e, 'agenda/semana/2026-12-28'), /28 de dezembro a 2 de janeiro$/m.test(await texto(e, '.agb h2'))));
  ok('outro ano, com o ano', (await vai(e, 'agenda/semana/2027-01-11'), /de 2027$/.test(await texto(e, '.agb h2'))), await texto(e, '.agb h2'));
}
await vai(e, 'agenda');
await e.click('[data-sup]');
await e.waitForSelector('#supdias input:not([disabled])', { state: 'attached' });
await calma(e);
for (const n of [0, 5]) {
  await e.locator('#supdias label').nth(n).click();
  await e.waitForTimeout(700);
  const c = await e.evaluate(
    () => document.querySelector('#suphoras').getBoundingClientRect().bottom - document.querySelector('#dlg .act').getBoundingClientRect().top,
  );
  ok('horários à vista ao escolher o dia ' + n, c <= 0 && (await topo(e, '#suphoras')) > 0, c);
}
await foto(e, '4-horarios');
await e.keyboard.press('Escape');
sql(`update registros set dados=dados||'{"obs":"Acolhimento e organização da sala"}' where id='h1_2'`);
await vai(e, 'horas');
await foto(e, '5-horas');
if (CEL) {
  const h = await e.$$eval('.hs tbody tr', l => l.map(x => x.offsetHeight));
  ok('registro em duas linhas, três com observação', h[0] < 90 && h[1] < 120 && h[1] > h[0], h);
}
ok('horas cabem na largura', (await sobra(e)) <= 0);
sql(`update relatorios set situacao='Enviado' where situacao='Devolvido'`);
await vai(e, 'agenda');
await t.recarrega(e);
ok('corrigido, o aviso some', !/para corrigir/.test(await texto(e)));
await t.termina();
