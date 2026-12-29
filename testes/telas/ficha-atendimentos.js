// Atendimentos na ficha: os mais próximos de hoje, e a tela Atendimentos só com os daquela pessoa.
import { iniciar, celular as CEL } from './apoio.js';

const t = await iniciar('ficha-atendimentos' + (CEL ? '-celular' : ''), 'pendencias.sql');
const { ok, calma, foto, texto, sobra, sql, vai } = t;
// Toda semana até maio, para a Larissa e um paciente só; o último é na outra clínica.
sql(`insert into registros(colecao,id,dados) select 'atendimentos','z'||i,(select dados from registros where id='a0_7')||jsonb_build_object('data',(date '2027-01-05'+7*i)::text,'hora','18:00','clinica',case when i=20 then 'Cachoeirinha' else 'Canoas' end) from generate_series(0,20) i;
insert into registros(colecao,id,dados) values('pacientes','px','{"nome":"A. A.","clinica":"Canoas","status":"Em tratamento","inicio":"2026-08-10"}')`);
const total = +sql("select count(*) from registros where colecao='atendimentos' and dados->>'estagiario'='e1'"),
  doPaciente = +sql("select count(*) from registros where colecao='atendimentos' and dados->>'paciente'='p6'");
const p = await t.abre('adm', 'estagiarios', { cel: CEL, w: 1366, h: 768 });
const abreFicha = async (c, id) => {
    await vai(p, c);
    await p.locator(`#v table [data-ver=${c}][data-id=${id}]`).click();
    await calma(p);
  },
  datas = n =>
    p.$$eval(`#dlg .cols section:nth-child(${n}) .link`, l =>
      l.map(x =>
        x.textContent
          .match(/(\d\d)\/(\d\d)\/(\d{4})/)
          .slice(1)
          .reverse()
          .join('-'),
      ),
    ),
  hash = () => new URL(p.url()).hash;
await abreFicha('estagiarios', 'e1');
const vem = await datas(1),
  foi = await datas(2);
ok('5 próximos, do mais perto ao mais longe', vem.length === 5 && vem.every((d, i) => d >= '2026-12-28' && (!i || d >= vem[i - 1])), vem);
ok('5 últimos, do mais novo ao mais antigo', foi.length === 5 && foi.every((d, i) => d <= '2026-12-28' && (!i || d <= foi[i - 1])), foi);
ok('ficha cabe na largura', await p.evaluate(() => document.querySelector('#dlg').scrollWidth <= innerWidth));
await p.locator('[data-todos]').scrollIntoViewIfNeeded();
await foto(p, '1-ficha');
await p.click('[data-todos]');
await calma(p);
const todos = async () => +(await texto(p, '.chips [data-fase=""] small'));
ok('abre os atendimentos só dela, em Todos', hash() === '#atendimentos/estagiarios/e1' && (await todos()) === total, await todos());
ok(
  'com a ficha fechada, o nome na faixa e "Todos" marcado',
  !(await p.locator('#dlg[open]').count()) &&
    /Atendimentos de Larissa Prado/.test(await texto(p, '.cfg')) &&
    /Todos/.test(await texto(p, '.chips [aria-pressed=true]')),
);
ok('a faixa fica à vista', await p.evaluate(() => (r => r.top >= 0 && r.bottom <= innerHeight)(document.querySelector('#v .cfg').getBoundingClientRect())));
ok('sem escolher clínica: mostra as duas', !(await p.isVisible('#clin')) && /Cachoeirinha/.test(await texto(p, '#v table')));
ok('cabe na largura', (await sobra(p)) <= 0);
await foto(p, '2-lista');
await p.click('[data-pag="1"]');
await calma(p);
ok('mudar de página mantém o filtro', /Página 2/.test(await texto(p, '.pag')) && /Larissa Prado/.test(await texto(p, '.cfg')));
await p.click('[data-fase=antes]');
await calma(p);
ok('os períodos valem dentro do filtro', (await todos()) === total && !/2027/.test(await texto(p, '#v table')));
await p.reload();
await calma(p);
ok('recarregar mantém o filtro', (await todos()) === total && /Larissa Prado/.test(await texto(p, '.cfg')));
await p.click('[data-aficha]');
await calma(p);
ok('volta à ficha, na lista de estagiários', hash() === '#estagiarios' && /Larissa Prado/.test(await texto(p, '#dlg h2')));
await p.click('#dlg [data-fecha]');
ok('a lista de estagiários está inteira', (await p.locator('#v tbody tr').count()) === 7);
await p.goBack();
await calma(p);
ok('o voltar do navegador reabre os atendimentos dela', (await todos()) === total);
await p.click('.cfg [data-ir=atendimentos]');
await calma(p);
ok(
  'mostrar de todos tira o filtro e volta ao que vem pela frente',
  hash() === '#atendimentos' &&
    !(await p.locator('#v .cfg').count()) &&
    (await todos()) > total &&
    /A partir de hoje/.test(await texto(p, '.chips [aria-pressed=true]')),
);
await abreFicha('pacientes', 'p6');
await p.click('[data-todos]');
await calma(p);
ok(
  'pela ficha do paciente também',
  hash() === '#atendimentos/pacientes/p6' && (await todos()) === doPaciente && /Atendimentos de F\. T\./.test(await texto(p, '.cfg')),
);
await abreFicha('pacientes', 'px');
ok('sem atendimentos, sem link', /Nada registrado ainda/.test(await texto(p, '#dlg')) && !(await p.locator('[data-todos]').count()));
await p.click('#dlg [data-fecha]');
await p.goto(p.url().split('#')[0] + '#atendimentos/pacientes/nao-existe');
await calma(p);
ok('ficha que não existe mais: sem voltar', /Nenhum atendimento nesta ficha/.test(await texto(p)) && !(await p.locator('[data-aficha]').count()));
await t.termina();
