// Os dados de exemplo ficam só na memória.
import { iniciar } from './apoio.js';

const t = await iniciar('exemplo', 'cadastros.sql');
const { url, psql, sql, rpc, ok, calma, abre, recarrega, foto } = t,
  dado = t.cadastro;
const p = await abre('adm', 'pacientes'),
  T = (x) => p.locator(x),
  esp = () => calma(p),
  erro = () => T('#ferro').textContent(),
  vai = (tela) => t.vai(p, tela);
// exemplo continua só na memória
psql('delete from registros');
const n0 = sql('select count(*) from historico');
await p.goto(url + '/index.html#semana');
await t.recarrega(p);
const dm = T('[data-demo]');
if (await dm.count()) {
  await dm.first().click();
  await esp();
  await vai('pacientes');
  await p.locator('tbody tr').first().click();
  const nn = await T('#dt').textContent();
  await p.click('[data-edit]');
  await p.click('#exc');
  await p.click('#exc');
  await esp();
  ok('exemplo: exclui na memória', (await p.locator('tbody tr', { hasText: nn }).count()) === 0);
  await p.click('#toast button');
  await esp();
  ok('exemplo: desfaz', (await p.locator('tbody tr', { hasText: nn }).count()) === 1);
  ok('exemplo não grava no banco', sql('select count(*) from historico') === n0);
} else ok('exemplo disponível', false);
await t.termina();
