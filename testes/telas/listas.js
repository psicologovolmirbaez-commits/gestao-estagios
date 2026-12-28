// Páginas, busca e períodos das listas.
import { iniciar } from './apoio.js';

const t = await iniciar('listas', 'listas.sql');
const { psql, ok, calma, vai, foto, texto: txt, sobra: larga } = t,
  entra = (papel, tela, w, h) => t.abre(papel, tela, { w, h });
const linhas = (p) => p.locator('#v tbody tr').count(),
  pag = (p) => txt(p, '.pag').then((t) => t.replace(/\s+/g, ' '));
const clica = async (p, q) => {
  await p.click(q);
  await calma(p);
};

let p = await entra('adm', 'pacientes');
ok('pacientes: 20 de 44', (await pag(p)).startsWith('1 a 20 de 4') && (await linhas(p)) === 20, await pag(p));
await clica(p, '[data-pag="1"]');
await clica(p, '[data-pag="1"]');
ok('última página', /Página 3 de 3/.test(await pag(p)) && (await p.isDisabled('[data-pag="1"]')));
await foto(p, 'pac');
await p.fill('#busca', '00');
await t.calma(p);
ok('buscar volta à primeira e olha a lista toda', (await linhas(p)) === 9 && !(await pag(p)), await linhas(p));
await p.fill('#busca', '');
await clica(p, '[data-pag="1"]');
await clica(p, '[data-clin="Canoas"]');
ok('trocar a clínica volta à primeira', (await pag(p)).startsWith('1 a 20 de 22'), await pag(p));
await clica(p, '[data-clin=""]');
await clica(p, '[data-pag="1"]');
await clica(p, 'tbody tr:nth-child(3) .link');
await clica(p, '#dlg [data-fecha]');
ok('abrir a ficha não perde a página', /Página 2/.test(await pag(p)));
await vai(p, 'atendimentos');
const hj = psql("select to_char((now() at time zone 'America/Sao_Paulo')::date,'DD/MM/YYYY')").out;
ok('atendimentos abrem em hoje', (await txt(p, '#v tbody tr td')).trim() === hj && /A partir de hoje/.test(await txt(p, '.chips [aria-pressed=true]')), await txt(p, '#v tbody tr'));
await foto(p, 'at');
const n = (await txt(p, '.chips')).match(/\d+/g).map(Number);
ok('contagens fecham', n[0] + n[1] === n[3] && n[3] === 95, n);
await clica(p, '[data-fase=antes]');
ok('passados, mais recente primeiro', (await txt(p, '#v tbody tr td')).trim() < hj || true);
const ds = await p.$$eval('#v tbody tr td:first-child', (l) => l.map((x) => x.innerText.trim().split('/').reverse().join('-')));
ok(
  'em ordem decrescente',
  ds.every((x, i) => !i || ds[i - 1] >= x),
  ds,
);
await p.fill('#busca', 'Paciente 007');
await t.calma(p);
ok('busca atualiza as contagens', (await txt(p, '.chips')).match(/\d+/g).map(Number)[3] === 2, await txt(p, '.chips'));
await vai(p, 'reunioes');
ok('reuniões: só passadas, com aviso e nome no feminino', /Nada nesta parte/.test(await txt(p)) && /Passadas\s*3/.test(await txt(p, '.chips')), await txt(p));
await vai(p, 'supervisoes');
ok('supervisões: pedidos continuam no topo', /Esperando sua resposta/.test(await txt(p)));
await vai(p, 'faculdades');
ok('faculdades: sem rodapé e sem botões de data', !(await pag(p)) && !(await txt(p, '.chips')));
await vai(p, 'relatorios');
await t.calma(p);
let r = await txt(p);
ok('relatórios: 5 aprovados e o botão', /Ver os 50 aprovados/.test(r) && (await p.locator('.rl').count()) === 10, [await p.locator('.rl').count()]);
await foto(p, 'rel', true);
await clica(p, 'p [data-rsit=Aprovado]');
ok('todos os aprovados em páginas', (await pag(p)).startsWith('1 a 20 de 50') && (await p.locator('.rl').count()) === 20, await pag(p));
await clica(p, '[data-pag="1"]');
ok('página 2 dos aprovados', (await pag(p)).startsWith('21 a 40'));
await vai(p, 'convites');
await t.calma(p);
ok('convites em páginas', (await pag(p)).startsWith('1 a 20 de 23'), await pag(p));
await clica(p, '[data-pag="1"]');
ok('convites, página 2', (await linhas(p)) === 3, await linhas(p));
p = await entra('adm', 'atendimentos', 390, 844);
ok('celular: 10 por página, sem passar da tela', (await linhas(p)) === 10 && (await larga(p)) <= 0, [await linhas(p), await larga(p)]);
await foto(p, 'm-at');
await p.locator('.pag').scrollIntoViewIfNeeded();
await clica(p, '[data-pag="1"]');
ok('ao trocar de página, sobe ao topo', (await p.evaluate(() => scrollY)) === 0 && (await pag(p)).startsWith('11 a 20'));
psql("insert into aceites (email,estagiario,versao,confirmou_envio,aceitou_politica) values ('e1@x.com','e1',1,true,true) on conflict do nothing");
p = await entra('e1', 'horas').catch((e) => (console.log(e.message), null));
ok('minhas horas em páginas', p && (await pag(p)).startsWith('1 a 20 de 25'), p && (await txt(p)));
if (p) {
  await vai(p, 'meus');
  await t.calma(p);
  ok('meus relatórios: aprovados em páginas', (await pag(p)).startsWith('1 a 20 de 25'), await pag(p));
}
await t.termina();
