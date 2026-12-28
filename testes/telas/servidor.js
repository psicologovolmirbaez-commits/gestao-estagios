// Relatórios, supervisão, horas e convites passando pela função "servidor" de verdade, com um Drive imitado.
import { iniciar, celular as CEL } from './apoio.js';

const t = await iniciar('servidor' + (CEL ? '-celular' : ''), 'fluxo.sql', { comServidor: true });
const { drive, emails } = t.servidor;
const { sql, psql, rpc, ok, calma: esp, foto, texto: txt, sobra: larga, vai } = t,
  entra = (papel, tela, cel) => t.abre(papel, tela, { cel });
const pdf = n => ({ name: n + '.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ' + n) });
const e = await entra('e1', 'agenda', CEL);
await foto(e, 'agenda');
ok('agenda abre', /Pedir supervisão/.test(await txt(e, 'body')), await txt(e));
// Supervisão
const pede = async p => {
  await p.click('[data-sup]');
  await p.waitForSelector('#supdias input:not([disabled])', { state: 'attached' });
  await p.locator('#supdias label:not(.nao)').last().click();
  const d = await p.locator('#supdias input:checked').getAttribute('value');
  await p.locator('#suphoras label').first().click();
  const h = await p.locator('#suphoras input:checked').getAttribute('value');
  return [d, h];
};
const [d1, h1] = await pede(e);
ok('formulário cabe na tela', (await larga(e)) <= 0, await larga(e));
await foto(e, 'supervisao');
await e.fill('#dlg textarea', 'Revisar M. S.');
await e.click('#dlg #ok');
await esp(e);
ok(
  'pedido enviado',
  /Pedido enviado/.test(await txt(e, '#toast')) &&
    sql(`select dados->>'situacao' from registros where colecao='supervisoes' and dados->>'data'='${d1}' and dados->>'hora'='${h1}'`) === 'Pedida',
  await txt(e, '#dlg'),
);
const o = await entra('e2b', 'agenda', CEL);
await o.click('[data-sup]');
await o.waitForSelector('#supdias input:not([disabled])', { state: 'attached' });
await o.locator(`#supdias label:has(input[value="${d1}"])`).click();
ok('outro estagiário não vê o horário pedido', !(await o.locator(`#suphoras input[value="${h1}"]`).count()));
await o.context().close();
const a = await entra('adm', 'supervisoes');
ok('pedido chega ao Volmir', /Esperando sua resposta/.test(await txt(a)));
await e.click('[data-sup]');
await e.waitForSelector('[data-supcanc]');
await e.click('[data-supcanc]');
await esp(e, 400);
await e.click('[data-supcanc]');
await esp(e);
ok(
  'cancelar o pedido',
  sql(`select dados->>'situacao' from registros where colecao='supervisoes' and dados->>'data'='${d1}' and dados->>'hora'='${h1}'`) === 'Cancelada',
  [await txt(e, 'dialog[open]')],
);
await e.reload();
await esp(e, 1500);
// Horas
await vai(e, 'horas');
await e.click('[data-hora=novo]');
await e.click('#dlg #ok');
await esp(e, 300);
ok('horas: pede a atividade ou o tempo', (await e.locator('#dlg[open]').count()) === 1);
await e.fill('#dlg [name=horas]', '2');
await e.selectOption('#dlg [name=minutos]', '30');
await e.selectOption('#dlg [name=atividade]', 'Observação da rotina');
await foto(e, 'horas');
await e.click('#dlg #ok');
await esp(e);
ok(
  'horas lançadas',
  /Horas salvas/.test(await txt(e, '#toast')) &&
    sql("select sum((dados->>'horas')::numeric) from registros where colecao='horas' and dados->>'estagiario'='e1'") * 1 === 2.5,
  sql("select dados from registros where colecao='horas'"),
);
ok('horas cabem na tela', (await larga(e)) <= 0);
await e.click('#v [data-hora]:not([data-hora=novo])');
await e.fill('#dlg [name=horas]', '3');
await e.click('#dlg #ok');
await esp(e);
ok('horas editadas', sql("select dados->>'horas' from registros where colecao='horas' and dados->>'estagiario'='e1'") * 1 === 3.5);
await e.click('#v [data-hora]:not([data-hora=novo])');
await e.click('[data-horaexc]');
await esp(e, 400);
if (await e.locator('#dlg2[open] .bad, #dlg2[open] .pri').count()) await e.locator('#dlg2[open] .bad, #dlg2[open] .pri').first().click();
else if (await e.locator('[data-horaexc]').count()) await e.click('[data-horaexc]');
await esp(e);
ok('horas excluídas', sql("select count(*) from registros where colecao='horas' and dados->>'estagiario'='e1'") === '0', await txt(e, 'dialog[open]'));
// Relatório: envio, devolução, nova versão, aprovação
await vai(e, 'meus');
const botao = e.locator('button:visible', { hasText: /^Enviar/ }).first();
await botao.click();
await e.fill('#dlg [name=periodo]', 'dezembro de 2026');
await e.fill('#dlg [name=titulo]', 'Teste do fluxo');
await e.setInputFiles('#dlg [name=arquivo]', { name: 'falso.pdf', mimeType: 'application/pdf', buffer: Buffer.from('não sou pdf') });
await e.check('#dlg [name=sem_pacientes]');
await e.click('#dlg #ok');
await esp(e, 1500);
ok('arquivo falso recusado', /não é um PDF ou Word válido/.test(await txt(e, '#dlg')), await txt(e, '#dlg'));
t.servidor.fora = true;
await e.setInputFiles('#dlg [name=arquivo]', pdf('v1'));
await e.click('#dlg #ok');
await esp(e, 1500);
ok(
  'Drive fora do ar: avisa e não deixa resto',
  /Google Drive não respondeu/.test(await txt(e, '#dlg')) &&
    sql('select count(*) from relatorio_versoes') === '0' &&
    sql('select count(*) from relatorios') === '0',
  [await txt(e, '#dlg'), sql('select count(*) from relatorio_versoes')],
);
t.servidor.fora = false;
await foto(e, 'envio');
await e.click('#dlg #ok');
await esp(e, 1800);
ok('relatório enviado', /Relatório enviado/.test(await txt(e, '#toast')) && Object.keys(drive).length === 1, [await txt(e, '#dlg'), Object.keys(drive)]);
const id = sql('select id from relatorios');
const av = (sit, nota, com) => rpc('adm@x.com', 'relatorio_avaliar', { p_id: id, p_situacao: sit, p_nota: nota, p_comentario: com });
await a.reload();
await esp(a, 1500);
await vai(a, 'relatorios');
ok('chega para o Volmir avaliar', /Teste do fluxo/.test(await txt(a)));
ok('sem comentário não devolve', !!av('Devolvido', null, '').error || !!av('Devolvido', null, '').data?.erro);
const dv = av('Devolvido', null, 'Falta a conclusão');
ok('devolvido', sql(`select situacao from relatorios`) === 'Devolvido', dv);
await e.reload();
await esp(e, 1500);
await vai(e, 'meus');
ok('aluno vê o motivo', /Falta a conclusão/.test(await txt(e)), await txt(e));
await foto(e, 'devolvido');
await e
  .locator('button:visible', { hasText: /Enviar correção/ })
  .first()
  .click();
await e.setInputFiles('#dlg [name=arquivo]', pdf('v2'));
await e.check('#dlg [name=sem_pacientes]');
await e.click('#dlg #ok');
await esp(e, 1800);
ok(
  'nova versão enviada',
  sql('select count(*) from relatorio_versoes where drive_id is not null') === '2' && sql('select situacao from relatorios') !== 'Devolvido',
  [await txt(e, '#dlg'), sql('select situacao from relatorios')],
);
av('Aprovado', 9, 'Bom');
await e.reload();
await esp(e, 1500);
await vai(e, 'meus');
ok('aprovado com nota', /Aprovado/.test(await txt(e)) && /9/.test(await txt(e)));
ok('relatórios cabem na tela', (await larga(e)) <= 0);
await foto(e, 'aprovado');
// Arquivo: dono abre, outro não
const vz = sql('select id from relatorio_versoes where numero=2'),
  abre = q =>
    fetch(t.servidor.url + '/servidor/abrir', {
      method: 'POST',
      headers: { authorization: `Bearer a.${q}.c`, 'content-type': 'application/json' },
      body: JSON.stringify({ versao: vz }),
    }).then(async r => [r.status, await r.text()]);
ok('dono abre o arquivo certo', (await abre('e1'))[1] === '%PDF-1.4 v2');
for (const q of ['e2b', 'fora']) {
  const r = await abre(q);
  ok(`${q} não abre o arquivo do colega`, r[0] >= 400 && !r[1].includes('%PDF'), r);
}
ok('Volmir abre', (await abre('adm'))[1] === '%PDF-1.4 v2');
// Convite por e-mail
await vai(a, 'convites');
const cv = (q, c) =>
  fetch(t.servidor.url + '/servidor/convidar', {
    method: 'POST',
    headers: { authorization: `Bearer a.${q}.c`, 'content-type': 'application/json' },
    body: JSON.stringify(c),
  }).then(async r => [r.status, await r.json()]);
const c1 = await cv('adm', { email: 'novo@x.com' });
ok('convite: e-mail sai com o link', c1[1].enviado === true && emails.length === 1 && emails[0].para === 'novo@x.com' && /#convite=/.test(emails[0].link), c1);
const c2 = await cv('e1', { email: 'x@x.com' });
ok('estagiário não convida', c2[0] >= 400 && emails.length === 1, c2);
t.servidor.fora = true;
const c3 = await cv('adm', { email: 'novo2@x.com' });
ok('e-mail fora do ar: devolve o link para copiar', c3[1].enviado === false && !!c3[1].link, c3);
t.servidor.fora = false;
for (const t of ['agenda', 'meus', 'horas', 'estudos', 'dados', 'manual']) {
  await vai(e, t);
  ok('sem rolagem lateral: ' + t, (await larga(e)) <= 0, await larga(e));
}

await t.termina();
