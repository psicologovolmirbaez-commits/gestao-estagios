// Pesquisa no histórico.
import { iniciar } from './apoio.js';

const t = await iniciar('historico', 'listas.sql');
const { psql, ok, calma, vai, foto, texto: txt, sobra: larga } = t,
  entra = (papel, tela, w, h) => t.abre(papel, tela, { w, h });
const linhas = (p) => p.locator('#v tbody tr').count(),
  pag = (p) => txt(p, '.pag').then((t) => t.replace(/\s+/g, ' '));
const clica = async (p, q) => {
  await p.click(q);
  await calma(p);
};
const busca = async (p, q) => {
    await p.fill('#hbusca', q);
    await t.calma(p, 600);
    return txt(p, '#hlista');
  },
  achou = (t) => +(t.match(/([\d.]+) alteraç/)?.[1].replace('.', '') || 0);

let p = await entra('adm', 'historico');
const total = +psql('select count(*) from historico').out;
ok('abre com 20 linhas e o total', (await linhas(p)) === 20 && (await pag(p)).startsWith(`1 a 20 de ${total}`), await pag(p));
await foto(p, 'hist');
await clica(p, '[data-pag="1"]');
ok('página 2', (await pag(p)).startsWith('21 a 40 de'), await pag(p));
ok('o foco fica no botão', await p.evaluate(() => document.activeElement?.dataset?.pag === '1'));
psql("insert into historico (quem,acao,colecao,registro,depois) values ('adm@x.com','incluiu','estudos','zz','{\"titulo\":\"Recém chegado\"}')");
await clica(p, '[data-pag="1"]');
ok('registro novo não desloca', (await pag(p)).startsWith(`41 a 60 de ${total}`), await pag(p));
let r = await busca(p, 'larissa telefone');
ok('larissa telefone: 2 linhas', achou(r) === 2, r);
ok('volta à primeira página', !(await pag(p)));
ok(
  'destaca nome, campo e texto',
  await p.evaluate(() => {
    const m = [...document.querySelectorAll('#hlista mark')].map((x) => x.textContent);
    return m.includes('Larissa') && m.includes('Telefone') && m.includes('telefone');
  }),
);
ok('texto longo cortado em volta da palavra, com o inteiro à mão', /…/.test(r) && /Ver texto inteiro/.test(r));
ok('mais de três campos ficam recolhidos', /Mais [12] campos? alterado/.test(r), r);
ok('o cursor continua na busca', await p.evaluate(() => document.activeElement.id === 'hbusca'));
await foto(p, 'hist-busca', true);
await clica(p, '#hlista details summary');
await p.evaluate(() => dispatchEvent(new Event('hashchange')));
for (const [q, n] of [
  ['(51) 97777-0123', 1],
  ['51 97777 0123', 1],
  ['excluiu paciente', 1],
  ['97777', 1],
  ['paciente 045', null],
  ['bruno', null],
  ['porto alegre', 1],
  ['xyzw', 0],
]) {
  r = await busca(p, q);
  ok(`"${q}"` + (n === null ? ' acha algo' : ': ' + n), n === null ? achou(r) > 0 : achou(r) === n && (n || /Nenhuma/.test(r)), r.slice(0, 200));
}
r = await busca(p, 'excluiu paciente');
ok('paciente excluído mostra o nome e Recuperar', /Paciente 045/.test(r) && /Recuperar/.test(r));
r = await busca(p, '<b>Oi');
ok('texto com HTML aparece como texto', achou(r) === 4 && (await p.evaluate(() => ![...document.querySelectorAll('#hlista b')].some((x) => x.textContent === 'Oi'))), r);
const d = psql("select to_char(current_date-58,'DD/MM/YYYY')").out;
r = await busca(p, d);
ok('data como a pessoa escreve', achou(r) > 0 && r.includes(d), r.slice(0, 300));
await p.selectOption('#hper', '7');
await t.calma(p);
ok('período', /neste período/.test(await txt(p, '#hlista')));
await clica(p, '[data-hist=limpar]');
ok('limpar volta tudo', (await pag(p)).startsWith('1 a 20 de') && (await p.inputValue('#hbusca')) === '' && (await p.inputValue('#hper')) === '');
r = await busca(p, 'excluiu paciente');
await clica(p, '[data-recupera]');
await t.calma(p);
ok('recupera', psql("select count(*) from registros where id='p45'").out === '1', await txt(p, '#toast'));
await vai(p, 'pacientes');
await vai(p, 'historico');
await t.calma(p);
ok('volta limpo ao entrar de novo', (await p.inputValue('#hbusca')) === '' && (await pag(p)).startsWith('1 a 20'));
p = await entra('adm', 'historico', 390, 844);
ok('celular: 10 por página, sem passar da tela', (await linhas(p)) === 10 && (await larga(p)) <= 0, [await linhas(p), await larga(p)]);
await foto(p, 'm-hist');
await busca(p, 'larissa telefone');
await foto(p, 'm-hist-busca');
await t.termina();
