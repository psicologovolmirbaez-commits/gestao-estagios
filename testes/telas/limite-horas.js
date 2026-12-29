// Limite de horas do estágio, com e sem a liberação do psicólogo.
import { iniciar } from './apoio.js';

const t = await iniciar('limite-horas', 'novo-estagio.sql');
const { psql, ok, foto } = t,
  entra = (papel, w, h, escala) => t.abre(papel, '', { w, h, escala });
psql(`select t_muda('e1','{"inicio":"2026-11-30","fim":"2026-12-04","meta":120,"semanal":6,"dias":["Segunda"]}')`);
psql("insert into aceites (email,estagiario,versao,confirmou_envio,aceitou_politica) values ('b@x.com','e1',1,true,true) on conflict do nothing");
psql("delete from registros where id='h3'");
let p = await entra('b', 900, 1000);
await p.evaluate(() => {
  location.hash = 'horas';
});
await t.calma(p);
const reg = async (h, data) => {
  if (!(await p.locator('#dlg[open]').count())) await p.click('[data-hora=novo]');
  await p.fill('#dlg [name=data]', data);
  await p.fill('#dlg [name=horas]', h);
  await p.selectOption('#dlg [name=atividade]', 'Grupo de atendimento');
  await p.click('#dlg .pri');
  await t.calma(p);
  return (await p.locator('#dlg[open]').count()) ? await p.locator('#dlg .err').innerText() : '';
};
await p.click('[data-hora=novo]');
ok('o formulário diz o limite', /Cada registro vai até 6 h\. Se você fez mais no dia/.test(await p.innerText('#dlg')));
await p.fill('#dlg [name=horas]', '7');
await p.selectOption('#dlg [name=atividade]', 'Grupo de atendimento');
await p.click('#dlg .pri');
await t.calma(p);
ok('7 h não passa no campo', (await p.locator('#dlg[open]').count()) === 1 && (await p.$eval('#dlg [name=horas]', x => x.validity.rangeOverflow)));
let m = await reg('5', '2026-12-01');
ok('5 h grava', !m, m);
const exc = () => p.evaluate(() => (x => (x.hidden ? '' : x.textContent))(document.querySelector('#horaexc')));
await p.click('[data-hora=novo]');
await p.fill('#dlg [name=data]', '2026-12-01');
await p.fill('#dlg [name=horas]', '1');
ok('no limite, sem aviso', (await exc()) === '', await exc());
await p.fill('#dlg [name=horas]', '3');
ok(
  'acima do dia, avisa',
  /^Com este registro, o dia chega a 8 h, e o limite da lei é de 6 h\. Registre só o que você fez\. .* verá este excesso ao conferir\.$/.test(await exc()),
  await exc(),
);
await foto(p, '1-dia-com-aviso');
m = await reg('3', '2026-12-01');
ok('e aceita', !m, m);
for (const d of ['02', '03', '04']) await reg('6', '2026-12-' + d);
await reg('6', '2026-12-05');
await p.click('[data-hora=novo]');
await p.fill('#dlg [name=data]', '2026-11-30');
await p.fill('#dlg [name=horas]', '2');
ok('semana acima, avisa', /a semana de 30\/11\/2026 chega a 34 h, e o limite da lei é de 30 h/.test(await exc()), await exc());
await foto(p, '1c-semana-com-aviso');
// O começo e o fim do estágio.
const naData = async data => {
  await p.fill('#dlg [name=data]', data);
  return p.$eval('#dlg [name=data]', x => x.validationMessage);
};
m = await naData('2026-11-29');
ok('antes do início, o campo recusa e diz por quê', /anterior ao início do estágio, 30\/11\/2026/.test(m), m);
await p.click('#dlg .pri');
ok(
  'e não salva',
  (await p.locator('#dlg[open]').count()) === 1 && psql("select count(*) from registros where colecao='horas' and dados->>'data'='2026-11-29'").out === '0',
);
ok('no início e no término, sem aviso', !(await naData('2026-11-30')) && !(await naData('2026-12-04')) && !(await p.isVisible('#horafim')));
m = await naData('2026-12-05');
ok('depois do término, só avisa', !m && /passa do término previsto do estágio, 04\/12\/2026/.test(await p.innerText('#horafim')), m);
await foto(p, '1b-depois-do-termino');
await p.click('#dlg [data-fecha]');
await p.click('[data-hora=novo]');
ok('o formulário já abre com o aviso', await p.isVisible('#horafim'));
await p.click('#dlg [data-fecha]');
m = await reg('1', '2026-12-07');
ok('e aceita salvar', !m && psql("select count(*) from registros where colecao='horas' and dados->>'data'='2026-12-07'").out === '1', m);
psql("delete from registros where colecao='horas' and dados->>'data'='2026-12-07'");
psql(`select t_muda('e1','{"inicio":"2027-01-06","fim":"2027-04-30"}')`);
await p.goto('about:blank');
p = await entra('b', 900, 1000);
await p.evaluate(() => {
  location.hash = 'dados';
});
await t.calma(p);
await p.fill('#ftempo [name=semanal]', '14');
await p.check('#ftempo [value=Quinta]');
await p.click('#ftempo .pri');
await t.calma(p);
m = await p.$eval('#ftempo [name=semanal]', x => x.validationMessage);
ok('14 h em 2 dias', /7 h por dia/.test(m), m);
await p.uncheck('#ftempo [value=Quinta]');
await p.fill('#ftempo [name=semanal]', '5');
await p.click('#ftempo .pri');
await t.calma(p);
m = await p.innerText('dialog[open]');
ok('comparativo conta só as segundas', /16 dias de estágio, que somam 80 h. Faltam 40 h/.test(m), m);
await foto(p, '2-comparativo');
await p.click('dialog[open] .r');
await p.fill('#ftempo [name=meta]', '80');
await p.click('#ftempo .pri');
await t.calma(p);
m = await p.innerText('dialog[open]');
ok('no ponto exato, sem aviso', !/Confira a carga/.test(m), m);
p = await entra('adm');
await p.evaluate(() => {
  location.hash = 'estagiarios';
});
await t.calma(p);
await p.click('#v [data-ver=estagiarios][data-id=e1]');
await p.click('[data-edit=estagiarios]');
await p.fill('#c_semanal', '40');
await p.click('#ok');
await t.calma(p);
m = await p.innerText('#dlg');
ok('Volmir, em Editar, também tem o limite', /não pode passar de 30 horas. Se o curso se enquadra/.test(m), m);

await p.click('#dlg [data-fecha].x');
const fic = async () => {
  if (await p.locator('#dlg[open]').count()) await p.click('#dlg [data-fecha].x');
  await p.click('#v [data-ver=estagiarios][data-id=e1]');
  await t.calma(p);
};
await fic();
ok('sem liberação, a ficha não fala nisso', !/Liberar/.test(await p.innerText('#dlg')));
await p.click('[data-corrige]');
const x5 = async () => {
  for (const d of ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta']) await p.check(`#t_dias [value=${d}]`);
};
await x5();
await p.fill('#t_meta', '600');
await p.fill('#t_semanal', '40');
await p.click('#fcorrige .pri');
await t.calma(p);
ok('Corrigir recusa 40 e mostra a saída', /marque a liberação/.test(await p.innerText('#ferro2')));
await foto(p, '3-corrigir-recusado');
await p.check('#t_ampliada');
await p.click('#fcorrige .pri');
await t.calma(p);
const D = () => JSON.parse(psql("select dados from registros where id='e1' and colecao='estagiarios'").out);
ok('com a liberação, grava 40', D().semanal === 40 && D().ampliada === true, D());
ok('e a ficha mostra', /Liberar até 8 h por dia e 40 h por semana\s*Sim/.test(await p.innerText('#dlg')));
await fic();
await p.click('[data-edit=estagiarios]');
ok('Editar traz marcado', await p.isChecked('#c_ampliada'));
await p.uncheck('#c_ampliada');
await p.click('#ok');
await t.calma(p);
ok('desmarcar com 40 na ficha é recusado', /30 horas/.test(await p.innerText('#dlg')) && D().ampliada === true);
await p.click('#dlg [data-fecha].x').catch(() => {});
await p.evaluate(() => {
  location.hash = 'historico';
});
await t.calma(p);
ok('o histórico diz', /Liberar até 8 h/.test(await p.textContent('#v')));
p = await entra('b', 900, 1100);
await p.evaluate(() => {
  location.hash = 'dados';
});
await t.calma(p);
m = await p.innerText('#ftempo');
ok('o aluno vê o limite dele', /até 8 h por dia e 40 h por semana/.test(m) && /até 40 e/.test(m), m);
ok('e não tem a caixa', !(await p.locator('[name=ampliada]').count()));
psql(`select t_muda('e1','{"inicio":"2026-11-30"}')`);
await p.evaluate(() => {
  location.hash = 'horas';
});
await t.calma(p);
m = await reg('8', '2026-12-08');
ok('registra 8 h', !m, m);
m = await reg('1', '2026-12-08');
ok('e mais 1 h em outro registro', !m, m);
p = await entra('adm', 1100, 860);
await p.evaluate(() => {
  location.hash = 'estagiarios';
});
await t.calma(p);
await p.click('#v [data-ver=estagiarios][data-id=e1]');
await t.calma(p);
m = await p.innerText('#fhexc');
ok(
  'Volmir vê o excesso ao conferir, pelo limite do estágio',
  /^Acima do limite da lei: dia 08\/12\/2026, com 9 h de 8 h\. Você pode conferir assim mesmo\.$/.test(m),
  m,
);
await p.locator('#fhexc').scrollIntoViewIfNeeded();
await foto(p, '4-conferencia');
await p.click('[data-confereh]');
await t.calma(p);
ok(
  'confere, e o aviso sai',
  !(await p.locator('#fhexc').count()) &&
    psql("select count(*) from registros where colecao='horas' and dados->>'data'='2026-12-08' and dados->>'conferido'<>''").out === '2',
);
p = await entra('b', 390, 844, 2);
await p.evaluate(() => {
  location.hash = 'dados';
});
await t.calma(p);
ok('celular sem rolagem lateral', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await p.locator('.limite').scrollIntoViewIfNeeded();
await foto(p, '5-aluno-celular');
await t.termina();
