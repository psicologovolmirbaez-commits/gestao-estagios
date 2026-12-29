// Preferência de supervisão: o específico muda em "Meus dados", e só o psicólogo a vê ao marcar.
import { iniciar, celular as CEL } from './apoio.js';

const t = await iniciar('preferencia' + (CEL ? '-celular' : ''), 'supervisoes.sql');
const { sql, ok, calma: esp, foto, texto: txt, sobra: larga } = t,
  entra = (papel, tela) => t.abre(papel, tela, { cel: CEL });
const tipo = sql("select dados->>'tipo' from registros where colecao='estagiarios' and id='e1'"),
  dado = k => sql(`select dados->>'${k}' from registros where colecao='estagiarios' and id='e1'`);
ok('e1 é específico', tipo === 'Estágio específico', tipo);
const linha = p =>
  p.evaluate(() => {
    const e = document.querySelector('#c_pref');
    return e.checkVisibility() ? e.innerText.trim().replace(/\n+/g, '\n') : '';
  });
const abreNova = async p => {
  await p.evaluate(() => {
    document.querySelector('#dlg').close();
  });
  await p.click('[data-novo=supervisoes]');
  await esp(p, 300);
  await p.selectOption('#c_clinica', dado('clinica'));
  await p.selectOption('#c_estagiario', 'e1');
};

let a = await entra('adm', 'supervisoes');
await abreNova(a);
ok('sem preferência, avisa', (await linha(a)) === (CEL ? '' : 'Preferência do estagiário\nNão informada'));

const e = await entra('e1', 'dados');
await e.waitForSelector('#fpref');
ok('nome do responsável no aviso', /Volmir Baez vê esta preferência ao marcar uma supervisão\. Ela não reserva o horário\./.test(await txt(e, '#fpref')));
const salva = async () => {
  await e.click('#fpref .pri');
  await esp(e, 700);
};
await e.selectOption('#fpref [name=supDia]', 'Segunda');
await salva();
ok('dia sem horário não vai', !dado('supDia'));
await e.selectOption('#fpref [name=supHora]', '16:00');
await e.selectOption('#fpref [name=supDia2]', 'Sexta');
await e.selectOption('#fpref [name=supHora2]', '10:00');
await e.selectOption('#fpref [name=supForma]', 'Presencial');
await salva();
ok('salva sem conferência', dado('supDia') === 'Segunda' && dado('supHora2') === '10:00' && /Preferência salva/.test(await txt(e, '#toast')));
await e.locator('#fpref').scrollIntoViewIfNeeded();
await foto(e, 'meus-dados');
ok('cabe na tela', (await larga(e)) <= 0);
await e.reload();
await e.waitForSelector('#fpref');
ok('volta preenchida', (await e.inputValue('#fpref [name=supDia2]')) === 'Sexta');
await e.evaluate(() => {
  location.hash = 'agenda';
});
await e.click('[data-sup]');
await esp(e, 500);
ok('o pedido do aluno não mostra a preferência', !/Prefere/.test(await txt(e, '#dlg')));

a = await entra('adm', 'supervisoes');
await abreNova(a);
ok(
  'o psicólogo lê a preferência',
  (await linha(a)) ===
    (CEL ? 'Prefere segunda às 16:00 ou sexta às 10:00, presencial.' : 'Preferência do estagiário\nSegunda às 16:00 ou sexta às 10:00\nPresencial'),
  await linha(a),
);
ok('nada é preenchido', !(await a.inputValue('#c_hora')));
const topo = () => a.evaluate(() => document.querySelector('#c_hora').getBoundingClientRect().top),
  antes = await topo();
const pos = await a.evaluate(cel => {
  const r = i => document.querySelector(i).getBoundingClientRect(),
    p = r(cel ? '#c_pref .frase' : '#c_pref .lado'),
    e = r('#c_estagiario');
  return { lado: p.left - e.right, topo: p.top - e.top, base: p.bottom - e.bottom, abaixo: p.top - e.bottom };
}, CEL);
ok(
  CEL ? 'fica logo abaixo do estagiário' : 'fica ao lado do estagiário, na altura do campo',
  CEL ? pos.abaixo > 0 && pos.abaixo < 16 : pos.lado > 0 && Math.abs(pos.topo) < 3 && Math.abs(pos.base) < 3,
  JSON.stringify(pos),
);
await foto(a, 'nova-supervisao');
ok('cabe na tela', (await larga(a)) <= 0);
await a.selectOption('#c_estagiario', '');
ok('sem estagiário, pede a escolha', CEL ? !(await linha(a)) : /Escolha o estagiário/.test(await linha(a)));
await foto(a, 'nova-supervisao-vazia');
ok('e nada sai do lugar', CEL || (await topo()) === antes);

sql(`select t_muda('e2','{"tipo":"Estágio básico","supDia":"Terça","supHora":"09:00"}')`);
const b = await entra('e2b', 'dados');
await b.waitForSelector('#ftempo');
ok('no básico, não há a seção', !(await b.locator('#fpref').count()));
await t.termina();
