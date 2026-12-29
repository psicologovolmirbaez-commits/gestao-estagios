// Máscara, gravação e busca de telefone e CEP.
import { iniciar } from './apoio.js';

const t = await iniciar('telefone-cep', 'telefone-cep.sql');
const { psql, rpc, ok, calma: esp } = t,
  dado = q => JSON.parse(t.sql(q) || 'null'),
  foto = (p, n, inteira) => t.foto(p, n, inteira);
// O servidor de e-mail é imitado: cria o convite no banco e anota o pedido.
let semEmail = false;
const convites = [];
const entra = async (papel, w = 1440, h = 1000) => {
  const c = await t.contexto(papel, { w, h });
  await c.route('**/functions/v1/**', async q => {
    convites.push([q.request().url().split('/').pop(), q.request().postData()]);
    const cab = { 'access-control-allow-origin': '*' };
    if (semEmail) return q.fulfill({ status: 502, json: { erro: 'x' }, headers: cab });
    const r = rpc('adm@x.com', 'convite_criar', { p_email: JSON.parse(q.request().postData()).email });
    return r.error
      ? q.fulfill({ status: 400, json: { erro: r.error.message }, headers: cab })
      : q.fulfill({ json: { ...r.data, enviado: true }, headers: cab });
  });
  const p = await t.pagina(c);
  await p.goto(t.url + '/index.html');
  await esp(p);
  return p;
};
psql(`select t_muda('e1','{"telefone":"51999998888","urgTel":"5134701234","cep":"01310100"}')`);
const a = await entra('adm');
await a.evaluate(() => {
  location.hash = 'estagiarios';
});
await t.calma(a);
for (const q of ['51999', '(51) 99999', '99999-8888', '999998888', '01310-100']) {
  await a.fill('#busca', q);
  await t.calma(a);
  ok('busca ' + q, /Bruno/.test(await a.innerText('#v table')) && !/Carla/.test(await a.innerText('#v table')));
}
await a.fill('#busca', '');
await t.calma(a);
await a.click('#v [data-ver=estagiarios][data-id="e1"]');
await t.calma(a);
await a.click('#dlg .pes summary');
ok(
  'ficha formatada',
  /\(51\) 99999-8888/.test(await a.innerText('#dlg')) && /01310-100/.test(await a.innerText('#dlg')) && /\(51\) 3470-1234/.test(await a.innerText('#dlg')),
);
await a.click('#dlg [data-edit]');
await t.calma(a);
const V = k => a.inputValue('#c_' + k),
  inval = k => a.locator('#c_' + k).evaluate(x => x.validationMessage);
ok('formulário formatado', (await V('telefone')) === '(51) 99999-8888' && (await V('cep')) === '01310-100');
const digita = async (k, t) => {
  await a.fill('#c_' + k, '');
  await a.locator('#c_' + k).pressSequentially(t);
  return V(k);
};
const cola = async (k, t) => {
  await a.fill('#c_' + k, '');
  await a.focus('#c_' + k);
  await a.evaluate(t => {
    const x = document.activeElement;
    x.value = t;
    x.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
  }, t);
  return V(k);
};
ok('digita celular', (await digita('telefone', '51988887777')) === '(51) 98888-7777');
ok('número a mais é ignorado', (await digita('telefone', '559999988881')) === '(55) 99999-8888');
ok('digita fixo', (await digita('urgTel', '5134701234')) === '(51) 3470-1234');
await digita('telefone', '051988887777');
await a.press('#c_telefone', 'Tab');
ok('zero antes do DDD', (await V('telefone')) === '(51) 98888-7777');
await digita('telefone', '+5551988887777');
await a.press('#c_telefone', 'Tab');
ok('+55 digitado', (await V('telefone')) === '(51) 98888-7777');
ok('cola com texto', (await cola('telefone', 'WhatsApp: +55 (51) 98888-7777')) === '(51) 98888-7777');
ok(
  'dois números ficam e avisam',
  (await cola('telefone', '51 98888-7777 / 51 97777-6666')) === '51 98888-7777 / 51 97777-6666' && /DDD/.test(await inval('telefone')),
);
await cola('telefone', '98888-7777');
ok('sem DDD avisa', /DDD/.test(await inval('telefone')));
ok('fixo no estagiário', (await digita('telefone', '5134701234')) === '(51) 3470-1234' && (await inval('telefone')) === '');
ok('oito dígitos, sem o 9', (await digita('telefone', '4792746334')) === '(47) 9274-6334' && (await inval('telefone')) === '');
ok('cola +55 com oito dígitos', (await cola('telefone', '+554792746334')) === '(47) 9274-6334');
await digita('telefone', '51988887777');
await a.evaluate(() => document.querySelector('#c_telefone').setSelectionRange(7, 7));
await a.keyboard.press('Backspace');
await a.keyboard.type('9');
ok('corrige no meio', (await V('telefone')) === '(51) 99888-7777' || (console.log(await V('telefone')), false));
ok('cursor no lugar', (await a.locator('#c_telefone').evaluate(x => x.selectionStart)) < 10);
await digita('telefone', 'abc');
ok('letras não entram', (await V('telefone')) === '');
await digita('telefone', '51988887777');
await digita('cep', '92010000');
ok('CEP', (await V('cep')) === '92010-000');
await a.locator('#c_telefone').scrollIntoViewIfNeeded();
await foto(a, '1-formulario');
await a.click('#ok');
await esp(a);
const d = JSON.parse(psql("select dados from privado.fichas where id='e1'").out);
ok('banco só com números', d.telefone === '51988887777' && d.cep === '92010000' && d.urgTel === '5134701234');
await a.evaluate(() => {
  location.hash = 'faculdades';
});
await t.calma(a);
await a.evaluate(() => {
  const f = document.querySelector('#v [data-ver=faculdades]');
  f.click();
});
await t.calma(a);
await a.click('#dlg [data-edit]');
await t.calma(a);
ok('0800', (await digita('coordTel', '08001234567')) === '0800 123 4567');
await digita('coordRamal', '0123');
await a.locator('#c_coordRamal').scrollIntoViewIfNeeded();
await foto(a, '2-faculdade');
await a.click('#ok');
await esp(a);
const f = JSON.parse(psql("select dados from registros where id='f1'").out);
ok('0800 e ramal gravados', f.coordTel === '08001234567' && f.coordRamal === '0123');
await a.evaluate(() => {
  location.hash = 'historico';
});
await esp(a);
ok('histórico formatado', (await a.locator('#v table').textContent()).includes('(51) 98888-7777'));

await t.termina();
