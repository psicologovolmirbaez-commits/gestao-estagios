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
await e.click('#dlg2 .perigo');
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
ok('arquivo falso recusado', /não é um PDF, .docx ou .odt válido/.test(await txt(e, '#dlg')), await txt(e, '#dlg'));
// Um ZIP sem compactação basta: a função confere só o começo e os nomes das partes.
const zip = (...partes) =>
    Buffer.concat(
      partes.map(([nome, dados]) => {
        const c = Buffer.alloc(30);
        c.writeUInt32LE(0x04034b50, 0);
        c.writeUInt16LE(nome.length, 26);
        return Buffer.concat([c, Buffer.from(nome + dados)]);
      }),
    ),
  ODT = ['mimetype', 'application/vnd.oasis.opendocument.text'],
  tenta = async (name, buffer) => {
    await e.setInputFiles('#dlg [name=arquivo]', { name, mimeType: '', buffer });
    await e.click('#dlg #ok');
    await esp(e, 700);
    return txt(e, '#dlg');
  };
ok('.doc antigo recusado, com a saída', /Salve como .docx ou PDF/.test(await tenta('a.doc', Buffer.from('d0cf11e0a1b11ae1', 'hex'))));
ok('.odt com macro recusado', /tem macros/.test(await tenta('a.odt', zip(ODT, ['content.xml', 'x'], ['Basic/Standard/Module1.xml', 'x']))));
ok('.odt com script recusado', /tem macros/.test(await tenta('a.odt', zip(ODT, ['content.xml', 'x'], ['Scripts/python/a.py', 'x']))));
ok('.docx com macro recusado', /tem macros/.test(await tenta('a.docx', zip(['word/document.xml', 'x'], ['word/vbaProject.bin', 'x']))));
ok(
  'planilha com nome de .odt recusada',
  /não é um PDF/.test(await tenta('a.odt', zip(['mimetype', 'application/vnd.oasis.opendocument.spreadsheet'], ['content.xml', 'x']))),
);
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
const ultima = () => sql('select id from relatorio_versoes order by numero desc limit 1');
const av = (sit, nota, com) =>
  rpc('adm@x.com', 'relatorio_avaliar', {
    p_id: id,
    p_versao: ultima(),
    p_situacao: sit,
    p_nota: nota,
    p_comentario: com,
    p_avaliado: sql(`select avaliado_em from relatorios where id='${id}'`) || null,
  });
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
await e.setInputFiles('#dlg [name=arquivo]', { name: 'v2.odt', mimeType: '', buffer: zip(ODT, ['content.xml', 'v2']) });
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
ok('dono abre o arquivo certo', /opendocument\.text.*content\.xmlv2$/s.test((await abre('e1'))[1]));
for (const q of ['e2b', 'fora']) {
  const r = await abre(q);
  ok(`${q} não abre o arquivo do colega`, r[0] >= 400 && !r[1].includes('content.xml'), r);
}
ok('Volmir abre', /content\.xmlv2$/.test((await abre('adm'))[1]));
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
const falhas = () => sql("select string_agg(registro, ' ' order by id) from historico where acao = 'falhou'");
ok('as duas falhas ficam no Histórico', falhas() === 'drive email', falhas());
const c4 = await fetch(t.servidor.url + '/servidor/abrir', { method: 'POST', headers: { authorization: 'Bearer a.e1.c' }, body: 'null' });
ok('pedido malfeito é recusa, não falha', c4.status === 404 && falhas() === 'drive email', [c4.status, falhas()]);
await a.reload();
await vai(a, 'historico');
await a.fill('#hbusca', 'falhou');
await a.waitForFunction(() => /2 alterações encontradas/.test(document.querySelector('#hlista').innerText));
ok(
  'com o que falhou, sem dizer quem usava',
  /E-mail\s+Falha do sistema\s+Falhou: um e-mail não foi enviado/.test(await txt(a, '#hlista')) && !/@/.test(await txt(a, '#hlista')),
  await txt(a, '#hlista'),
);
await foto(a, 'falhas');
for (const t of ['agenda', 'meus', 'horas', 'estudos', 'dados', 'manual']) {
  await vai(e, t);
  ok('sem rolagem lateral: ' + t, (await larga(e)) <= 0, await larga(e));
}

await t.termina();
