// Aviso de supervisão depois do término previsto.
import { iniciar, celular as CEL } from './apoio.js';

const t = await iniciar('termino-supervisao' + (CEL ? '-celular' : ''), 'supervisoes.sql');
const { sql, psql, rpc, ok, calma: esp, foto, texto: txt, sobra: larga, vai } = t,
  entra = (papel, tela, cel) => t.abre(papel, tela, { cel });
const vis = (p, q) =>
  p.evaluate(q => {
    const e = document.querySelector(q);
    return e && !e.hidden ? e.textContent : '';
  }, q);
const e = await entra('e1', 'agenda', CEL);
await e.click('[data-sup]');
await e.waitForSelector('#supdias input:not([disabled])', { state: 'attached' });
await esp(e);
const escolhe = async f => {
  const v = await e.$$eval('#supdias input:not([disabled])', l => l.map(x => x.value));
  const d = v.find(f);
  await e.locator(`#supdias label:has(input[value="${d}"])`).click();
  await esp(e, 200);
  return d;
};
ok('sem data, sem aviso', !(await vis(e, '#supfim')));
await escolhe(d => d <= '2026-12-31');
ok('antes do término, sem aviso', !(await vis(e, '#supfim')));
const d = await escolhe(d => d > '2027-01-01');
ok('depois do término, avisa', /término previsto do estágio, 31\/12\/2026/.test(await vis(e, '#supfim')), await vis(e, '#supfim'));
await e.locator('#supfim').scrollIntoViewIfNeeded();
ok('cabe na tela', (await larga(e)) <= 0, await larga(e));
await foto(e, 'estagiario');
await e.locator('input[name=forma][value="On-line"]').click();
await esp(e);
ok('troca de forma limpa o aviso', !(await vis(e, '#supfim')));
await e.waitForSelector('#supdias input:not([disabled])', { state: 'attached' });
await escolhe(x => x === d);
await e.locator('#suphoras label').first().click();
await e.click('#dlg #ok');
await esp(e, 1200);
ok(
  'pedido aceito mesmo assim',
  sql("select count(*) from registros where colecao='supervisoes' and dados->>'situacao'='Pedida' and dados->>'data'='" + d + "'") === '1',
  await txt(e, 'body'),
);
const a = await entra('adm', 'supervisoes', CEL);
ok('lista de pedidos avisa', /passa do término previsto/.test(await txt(a, '.lis')), await txt(a));
await foto(a, 'lista');
await a.click('.lis [data-ver]');
await esp(a, 300);
ok('ficha avisa', /passa do término previsto/.test(await txt(a, '#dlg')));
await foto(a, 'ficha');
await a.click('#fresp button[value=Confirmada]');
await esp(a, 1200);
ok(
  'confirma mesmo assim',
  sql("select dados->>'situacao' from registros where colecao='supervisoes' and dados->>'data'='" + d + "'") === 'Confirmada',
  await txt(a, '#dlg'),
);
await a.click('[data-novo=supervisoes]');
await esp(a, 300);
const cli = sql("select dados->>'clinica' from registros where colecao='estagiarios' and id='e1'");
await a.selectOption('#c_clinica', cli);
await a.selectOption('#c_estagiario', 'e1');
await a.fill('#c_data', '2026-12-30');
await a.dispatchEvent('#c_data', 'change');
ok('formulário sem aviso antes', !(await vis(a, '#c_termino')));
await a.fill('#c_data', '2027-01-20');
await a.dispatchEvent('#c_data', 'change');
ok('formulário avisa depois', /passa do término previsto/.test(await vis(a, '#c_termino')));
await a.locator('#c_termino').scrollIntoViewIfNeeded();
await foto(a, 'formulario');
await a.selectOption('#c_situacao', 'Cancelada');
ok('cancelada, sem aviso', !(await vis(a, '#c_termino')));
await a.click('#dlg [data-fecha]');
await a.click('[data-novo=supervisoes]');
await a.click('#dlg [data-fecha]');
await a.evaluate(() => {
  location.hash = 'estagiarios';
});
await esp(a);
await a.click('[data-ver=estagiarios]');
await esp(a, 300);
ok('ficha do estagiário abre', /Fechar/.test(await txt(a, '#dlg')));
const s2 = await entra('e1', 'agenda', CEL);
await s2.route('**/bd', r => (/meus_dados/.test(r.request().postData() || '') ? r.abort() : r.continue()));
await s2.click('[data-sup]');
await s2.waitForSelector('#supdias input:not([disabled])', { state: 'attached' });
ok('sem a data de término, o formulário segue', await s2.locator('#ok').isEnabled());

await t.termina();
