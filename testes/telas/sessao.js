// Saída automática por falta de uso: aviso com 55 minutos e saída com 1 hora, em todas as abas.
import { iniciar } from './apoio.js';

const t = await iniciar('sessao', 'supervisoes.sql');
const { ok, calma, url } = t,
  MIN = 60000;
const estado = p =>
  p.evaluate(() => ({
    porta: document.querySelector('#porta')?.innerText || '',
    aviso: document.querySelector('#aviso')?.open ? document.querySelector('#aviso').innerText : '',
    titulo: document.title,
    falta: localStorage.uso ? Math.round((JSON.parse(localStorage.uso).ate - Date.now()) / 6e4) : null,
  }));
const passa = async (p, min) => {
  await p.clock.fastForward(min * MIN);
  await calma(p);
};
const entra = async (papel = 'adm', tela = 'semana', o) => t.abre(papel, tela, o);

let p = await entra(),
  e = await estado(p);
ok('entra com 60 minutos', e.falta === 60 && !e.porta, e);
await passa(p, 54);
ok('54 minutos sem aviso', !(await estado(p)).aviso);
await passa(p, 1.1);
e = await estado(p);
ok('55 minutos com aviso', /ainda está aí/.test(e.aviso) && /Desconecta em 5/.test(e.titulo), e);
await p.mouse.move(300, 300);
await calma(p);
e = await estado(p);
ok('mexer o mouse renova, e o aviso espera o clique', e.falta === 60 && /continua conectado/.test(e.aviso), e);
await p.click('#aviso button');
e = await estado(p);
ok('o botão fecha o aviso', !e.aviso && e.titulo === 'Gestão de Estágios', e);
await p.click('[data-novo]');
await passa(p, 56);
ok('avisa por cima do formulário', /formulário aberto/.test((await estado(p)).aviso));
await p.click('#aviso button');
ok('o formulário continua aberto', await p.evaluate(() => document.querySelector('#dlg').open));
await passa(p, 60.2);
e = await estado(p);
ok('60 minutos: sai', /1 hora de inatividade/.test(e.porta) && e.falta === null, e);
await p.context().close();

// Computador suspenso: o primeiro movimento do mouse não pode reviver a sessão.
p = await entra();
await p.evaluate(() => {
  const agora = Date.now;
  Date.now = () => agora() + 3 * 36e5;
  dispatchEvent(new PointerEvent('pointermove', { screenX: 9, screenY: 9 }));
});
await calma(p);
ok('suspenso por 3 horas: sai', /1 hora de inatividade/.test((await estado(p)).porta));
await p.context().close();

// Duas abas
p = await entra();
const q = await t.pagina(p.context());
await q.goto(url + '/');
await calma(q);
await passa(q, 56);
ok('as duas abas avisam', !!(await estado(p)).aviso && !!(await estado(q)).aviso);
await q.keyboard.press('Enter');
await calma(q, 1300);
ok('continuar em uma fecha na outra', !(await estado(p)).aviso && !(await estado(q)).aviso);
await q.evaluate(() => document.querySelector('#sairConta').click());
await calma(q, 1500);
await calma(p);
ok('desconectar vale para as duas', /Entre com a conta/.test((await estado(p)).porta) && /Entre com a conta/.test((await estado(q)).porta), [
  await estado(p),
  await estado(q),
]);
await t.termina();
