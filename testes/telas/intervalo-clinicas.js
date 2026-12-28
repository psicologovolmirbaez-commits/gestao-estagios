// Uma hora entre atendimentos em clínicas diferentes.
import { iniciar, celular as CEL } from './apoio.js';

const t = await iniciar('intervalo-clinicas' + (CEL ? '-celular' : ''), 'supervisoes.sql');
const { sql, psql, rpc, ok, calma: esp, foto, texto: txt, sobra: larga, vai } = t,
  entra = (papel, tela, cel) => t.abre(papel, tela, CEL ? { cel: true } : { w: 1347, h: 616 });
const a = await entra('adm', 'atendimentos', CEL);
const set = (k, v) =>
  a.evaluate(
    ([k, v]) => {
      const e = document.getElementById('c_' + k);
      e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    },
    [k, v],
  );
const novo = async (cli, pac, hora) => {
  await a.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await a.click('[data-novo=atendimentos]');
  await esp(a, 300);
  for (const [k, v] of [
    ['clinica', cli],
    ['paciente', pac],
    ['estagiario', ''],
    ['data', '2040-05-08'],
    ['hora', hora],
    ['duracao', '50'],
    ['psicologo', 'Volmir Baez'],
  ])
    await set(k, v);
  await a.locator('#dlg #ok').click();
  await esp(a, 1200);
  return a.evaluate(() => (document.getElementById('dlg').open ? document.getElementById('ferro').textContent || 'aberto' : 'salvo'));
};
let r = await novo('Cachoeirinha', 'p4', '12:00');
ok('primeiro atendimento', r === 'salvo', r);
r = await novo('Canoas', 'p1', '13:49');
ok('59 minutos: recusa com o texto novo', /Intervalo curto entre as clínicas.*deixe pelo menos 60 minutos/.test(r), r);
await foto(a, 'intervalo');
r = await novo('Canoas', 'p1', '13:50');
ok('60 minutos: aceita', r === 'salvo', r);

await t.termina();
