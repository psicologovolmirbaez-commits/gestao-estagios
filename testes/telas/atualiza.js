// A página se atualiza sozinha: ao voltar para a aba e a cada 10 minutos, sem mexer no que está aberto. E continua tentando quando não consegue ler.
import { iniciar } from './apoio.js';

const t = await iniciar('atualiza', 'pendencias.sql'),
  { ok, sql, calma, texto } = t,
  MIN = 60000;
const passa = async (p, ms) => {
  await p.clock.fastForward(ms);
  await calma(p);
};
const visivel = async (p, sim) => {
  await p.evaluate(sim => {
    Object.defineProperty(document, 'hidden', { value: !sim, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, sim);
  await calma(p);
};
let falha = false;
const comFalha = p =>
  p.route('**/bd', r => {
    if (falha) r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: null, status: 500, error: { code: 'X', message: 'fora' } }) });
    else r.continue();
  });
const titulo = (de, para) => sql(`update relatorios set titulo='${para}' where titulo='${de}'`);

const a = await t.abre('adm', 'relatorios');
await comFalha(a);
titulo('Atendimentos de dezembro', 'Título um');
await passa(a, 5 * MIN);
ok('antes de 10 minutos, nada muda', !/Título um/.test(await texto(a)));
await passa(a, 5.2 * MIN);
ok('depois de 10 minutos, os relatórios chegam', /Título um/.test(await texto(a)));
titulo('Título um', 'Título dois');
await visivel(a, false);
await passa(a, 11 * MIN);
ok('com a aba escondida, não lê', !/Título dois/.test(await texto(a)));
await visivel(a, true);
ok('ao voltar para a aba, lê', /Título dois/.test(await texto(a)));
await a.locator('#v [data-aval]').first().click();
await calma(a);
await a.fill('#dlg [name=comentario]', 'Escrevendo');
titulo('Título dois', 'Título três');
await passa(a, 11 * MIN);
ok('com a janela aberta, não mexe em nada', (await a.inputValue('#dlg [name=comentario]')) === 'Escrevendo' && !/Título três/.test(await texto(a)));
falha = true;
await a.click('#dlg [data-fecha]');
await passa(a, 0.3 * MIN);
ok('se a leitura falha, a lista fica como estava', /Título dois/.test(await texto(a)), await texto(a));
falha = false;
await passa(a, 10.3 * MIN);
ok('e a próxima traz o que mudou', /Título três/.test(await texto(a)));
const falta = () => a.evaluate(() => Math.round((JSON.parse(localStorage.uso).ate - Date.now()) / 6e4));
const antes = await falta();
await passa(a, 10.3 * MIN);
ok('atualizar não conta como uso', (await falta()) <= antes - 10, [antes, await falta()]);

// Cadastros: um atendimento incluído em outro aparelho aparece no calendário.
await t.vai(a, 'pacientes');
sql(`insert into registros(colecao,id,dados) values ('pacientes','novo','{"nome":"Zeca Novo","clinica":"Canoas","status":"Em tratamento","inicio":"2026-08-10"}')`);
await a.mouse.move(200, 200);
await passa(a, 10.3 * MIN);
ok('cadastros também chegam', /Zeca Novo/.test(await a.evaluate(() => import(document.querySelector('[href^="base/estado.js"]').href).then(m => m.estado.dados.pacientes.map(p => p.nome).join()))));

// Só os dados mudam: a busca, o cursor, a semana aberta e a rolagem ficam.
const foco = () => a.evaluate(() => [document.activeElement.id, document.activeElement.value, document.activeElement.selectionStart].join());
await a.fill('#busca', 'zeca');
await a.locator('#busca').press('ArrowLeft');
sql(`update registros set dados=dados||'{"nome":"Zeca Outro"}' where id='novo'`);
await passa(a, 10.3 * MIN);
ok('lista: a busca e o cursor ficam, e o dado muda', (await foco()) === 'busca,zeca,3' && /Zeca Outro/.test(await texto(a)) && !/A\. S\./.test(await texto(a)), await foco());
await t.vai(a, 'relatorios');
await a.fill('#rbusca', 'titulo');
await a.locator('#rbusca').press('ArrowLeft');
titulo('Título três', 'Título quatro');
await passa(a, 10.3 * MIN);
ok('relatórios: a busca e o cursor ficam', (await foco()) === 'rbusca,titulo,5' && /Título quatro/.test(await texto(a)) && !/caso A\. S\./.test(await texto(a)), await foco());
await t.vai(a, 'semana');
await a.locator('[data-sem="1"]').click();
await calma(a);
const onde = () => a.evaluate(() => [document.querySelector('#v h2')?.innerText, ...[...document.querySelectorAll('[data-rola]')].map(e => e.scrollTop), scrollY].join('|'));
await a.evaluate(() => {
  for (const e of document.querySelectorAll('[data-rola]')) e.scrollTop = 60;
  scrollTo(0, 40);
});
const era = await onde();
sql(`update registros set dados=dados||'{"data":"2027-01-06","hora":"10:00"}' where id='s2'`);
await passa(a, 10.3 * MIN);
ok('calendário: continua na outra semana e no mesmo ponto', (await onde()) === era, [era, await onde()]);
await a.keyboard.press('Tab');
await a.mouse.wheel(0, 1);
const lidos = [];
a.on('request', r => r.url().endsWith('/bd') && lidos.push(r));
await a.clock.fastForward(9.95 * MIN);
await a.keyboard.press('Shift');
await a.clock.fastForward(4000);
await calma(a);
ok('espera quem acabou de clicar ou digitar', !lidos.length, lidos.length);
await passa(a, 0.5 * MIN);
ok('e lê logo depois', lidos.length > 0);

// Sem conseguir ler ao abrir, a página avisa e tenta de novo sozinha.
const b = await t.pagina(await t.contexto('adm'));
let fora = true;
await b.route('**/bd', async r => {
  if (fora && /"t":"registros"/.test(r.request().postData()))
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: null, status: 500, error: { code: 'X', message: 'fora' } }) });
  else await r.continue();
});
await b.goto(t.url + '/index.html#pacientes');
await calma(b);
ok('avisa que continua tentando', /a página continua tentando/.test(await texto(b)), await texto(b));
fora = false;
await passa(b, 0.7 * MIN);
ok('e abre quando a conexão volta', /A\. S\./.test(await texto(b)), await texto(b));

// Aluno: "Meus dados" é um formulário na página, e o que está digitado fica.
const e = await t.abre('e1', 'dados');
await e.locator('#md input[name=cidade]').fill('Digitando');
await passa(e, 11 * MIN);
ok('o formulário do aluno não se refaz', (await e.inputValue('#md input[name=cidade]')) === 'Digitando');
await t.termina();
