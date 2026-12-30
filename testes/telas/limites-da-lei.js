// Avisos da lei do estágio: mais de dois anos no quadro de conferência, e dez ativos ao convidar e ao abrir outro estágio. Nenhum impede.
import { iniciar, celular as CEL } from './apoio.js';

const t = await iniciar('limites-da-lei' + (CEL ? '-celular' : ''), 'novo-estagio.sql');
const { ok, calma, foto, sobra, sql, vai } = t,
  tela = { cel: CEL, w: 1366, h: 768 };
sql(`update registros set dados=dados||'{"status":"Concluído","inicio":"2024-01-08","fim":"2025-12-19","encerrado":"2025-12-19"}' where colecao='estagiarios' and id='e3'`);
sql(`update registros set dados=dados||'{"inicio":"2026-03-02","fim":"2028-06-10","meta":240,"semanal":12,"conferido":""}' where colecao='estagiarios' and id='e1'`);
const a = await t.abre('adm', 'estagiarios', tela);
const abre = async id => {
  await a.locator(`#v [data-ver=estagiarios][data-id=${id}]`).first().click();
  await calma(a);
};
await abre('e1');
const quadro = await a.innerText('.cf');
ok('avisa mais de dois anos', /Com este término, são 2 anos e 3 meses de estágio\. A lei permite até 2 anos/.test(quadro), quadro);
await a.locator('.cf .guarda').last().scrollIntoViewIfNeeded();
await foto(a, '1-ficha');
await a.click('[data-confere]');
await calma(a);
ok('e não impede de conferir', !!sql("select dados->>'conferido' from registros where colecao='estagiarios' and id='e1'").trim());
await a.keyboard.press('Escape');
const convite = async () => {
  await vai(a, 'convites');
  await a.click('[data-convite]');
  await calma(a);
  const x = await a.innerText('#dlg');
  return x;
};
ok('com poucos ativos, o convite não avisa', !/estagiários ativos/.test(await convite()));
await a.keyboard.press('Escape');
sql(`insert into registros (colecao,id,dados) select 'pessoas','z'||n,dados||jsonb_build_object('nome','Pessoa '||n,'email','z'||n||'@x.com') from registros, generate_series(1,8) n where colecao='pessoas' and id='e2'`);
sql(`insert into registros (colecao,id,dados) select 'estagiarios','z'||n,dados||jsonb_build_object('pessoa','z'||n) from registros, generate_series(1,8) n where colecao='estagiarios' and id='e2'`);
await a.reload();
await calma(a);
ok('com dez ativos, o convite avisa', /Já há 10 estagiários ativos\. A lei permite até 10 por supervisor\./.test(await convite()));
ok('e continua liberado', await a.locator('#dlg form .pri').isEnabled());
await foto(a, '2-convite');
ok('cabe na largura', (await sobra(a)) <= 0);
await a.keyboard.press('Escape');
await vai(a, 'estagiarios');
await abre('e3');
await a.click('[data-novoest]');
await calma(a);
ok('novo estágio também avisa', /Já há 10 estagiários ativos/.test(await a.innerText('#dlg2')) && (await a.locator('#fnovo .pri').isEnabled()));
await foto(a, '3-novo-estagio');
await t.termina();
