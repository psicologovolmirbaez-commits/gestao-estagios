// A página como ela é no ar: biblioteca de login de verdade e as travas de segurança do navegador ligadas (CSP).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { iniciar } from './apoio.js';

const t = await iniciar('entrar', 'convite.sql');
const c = await t.contexto('adm', { trava: true }),
  p = await t.pagina(c),
  recusas = [];
p.on('console', m => {
  if (/Content Security Policy|Refused|MIME/.test(m.text())) recusas.push(m.text());
});
await c.route('**/vendor/**', r =>
  r.fulfill({ contentType: 'text/javascript', body: readFileSync(path.join(import.meta.dirname, '../..', new URL(r.request().url()).pathname)) }),
);
const pedidos = [];
p.on('request', r => {
  const u = new URL(r.url());
  if (/\.js$/.test(u.pathname) && !u.pathname.includes('/vendor/')) pedidos.push(u.pathname + u.search);
});
await p.goto(t.url + '/index.html');
await t.calma(p);
t.ok('mostra a entrada', /Entre com a conta Google autorizada/.test(await t.texto(p, '#porta')), await t.texto(p, '#porta'));
t.ok('o sistema fica escondido', await p.evaluate(() => document.getElementById('app').hidden));
t.ok(
  'cada arquivo é baixado uma vez, todos na mesma versão',
  new Set(pedidos).size === pedidos.length && new Set(pedidos.map(x => x.split('?')[1])).size === 1 && pedidos.length > 10,
  pedidos,
);
await p.goto(t.url + '/index.html#convite=' + 'a'.repeat(64));
await p.reload();
await t.calma(p);
t.ok('com convite, avisa e tira o código do endereço', /Você recebeu um convite/.test(await t.texto(p, '#porta')) && !p.url().includes('convite='), p.url());
await p.goto(t.url + '/index.html?error=server_error&error_description=x');
await t.calma(p);
t.ok('login recusado: diz que o convite pode ter vencido', /pode ter vencido: peça um novo link/.test(await t.texto(p, '#porta')), await t.texto(p, '#porta'));
t.ok('nada recusado pelo navegador', !recusas.length, recusas);
await t.termina();
