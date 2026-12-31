// Duas pessoas, ou dois aparelhos, mexendo na mesma coisa: quem salva depois é avisado, nada se perde e a tela mostra como está agora.
import { iniciar } from './apoio.js';

const t = await iniciar('concorrencia', 'pendencias.sql'),
  { ok, sql, texto, calma, foto, vai } = t;
const muda = (id, dados) => sql(`update registros set dados=dados||'${JSON.stringify(dados)}', atualizado_em=clock_timestamp() where id='${id}'`),
  dado = (id, k) => sql(`select dados->>'${k}' from registros where id='${id}'`),
  tenta = async (p, alvo) => {
    await p.click(alvo);
    await calma(p);
  };
const MUDOU = /Este cadastro mudou depois que você abriu, e nada foi salvo\. Agora ele aparece como está\./;

// Atendimento: outro aparelho marcou "Faltou" com a ficha aberta.
const A = 'a0_1';
const a = await t.abre('adm', 'atendimentos');
await tenta(a, `[data-ver=atendimentos][data-id="${A}"] >> nth=0`);
muda(A, { situacao: 'Faltou', obs: 'Avisou na véspera.' });
await a.selectOption('#dlg [data-sit]', 'Cancelado');
await calma(a);
ok('a situação do outro aparelho continua', dado(A, 'situacao') === 'Faltou', dado(A, 'situacao'));
ok('a ficha mostra como está agora', MUDOU.test(await texto(a, '#ferro')) && /Avisou na véspera/.test(await texto(a, '#dlg')), await texto(a, '#dlg'));
await foto(a, '1-atendimento');
await a.selectOption('#dlg [data-sit]', 'Cancelado');
await calma(a);
ok('a segunda tentativa vale', dado(A, 'situacao') === 'Cancelado' && /atualizada/.test(await texto(a, '#ferro')), await texto(a, '#ferro'));
await a.selectOption('#dlg [data-sit]', 'Faltou');
await calma(a);
ok('e a seguinte também, sem reabrir', dado(A, 'situacao') === 'Faltou', await texto(a, '#ferro'));
await a.keyboard.press('Escape');

// Pedido de supervisão: remarcado com a resposta em andamento.
await vai(a, 'supervisoes');
await tenta(a, '[data-ver=supervisoes][data-id=s2] >> nth=0');
await a.fill('#fresp [name=resposta]', 'Traga o relato do caso.');
muda('s2', { hora: '17:00' });
await tenta(a, '#fresp [value=Confirmada]');
ok('não confirma o horário antigo', dado('s2', 'situacao') === 'Pedida');
ok(
  'mostra o horário novo e guarda a resposta',
  MUDOU.test(await texto(a, '#ferro')) && /17:00/.test(await texto(a, '#dlg')) && (await a.inputValue('#fresp [name=resposta]')) === 'Traga o relato do caso.',
  await texto(a, '#dlg'),
);
await foto(a, '2-pedido');
await tenta(a, '#fresp [value=Confirmada]');
ok('confirma o que está na tela', dado('s2', 'situacao') + dado('s2', 'resposta') === 'ConfirmadaTraga o relato do caso.', await texto(a, '#dlg'));

// O aluno cancela uma supervisão que foi remarcada.
const e = await t.abre('e1', 'agenda');
await tenta(e, '[data-sup] >> nth=0');
await e.waitForSelector('[data-supcanc=s1]');
muda('s1', { hora: '16:00' });
await e.click('[data-supcanc=s1]');
await tenta(e, '[data-supcanc=s1]');
ok('a remarcada não é cancelada', dado('s1', 'situacao') === 'Confirmada');
ok(
  'o aluno vê o horário novo e o motivo',
  /16:00/.test(await texto(e, '#dlg')) && /mudou depois que você abriu/.test(await texto(e, 'body')),
  await texto(e, '#dlg'),
);
await foto(e, '3-aluno-cancela');
await e.click('[data-supcanc=s1]');
await tenta(e, '[data-supcanc=s1]');
ok('agora cancela', dado('s1', 'situacao') === 'Cancelada', dado('s1', 'situacao'));
await e.keyboard.press('Escape');

// "Meus dados": o administrador corrige o bairro enquanto o aluno muda o número.
const pessoa = k => sql(`select dados->>'${k}' from registros where colecao='pessoas' and id='e1'`);
sql(`update registros set dados=dados||'{"complemento":"casa"}' where colecao='pessoas' and id='e1'`);
await vai(e, 'dados');
await e.fill('#v [name=numero]', '25');
sql(`update registros set dados=dados||'{"bairro":"Vila Nova","cep":""}', atualizado_em=clock_timestamp() where colecao='pessoas' and id='e1'`);
await tenta(e, '#v form:has([name=bairro]) .pri');
ok('nada foi gravado por cima', pessoa('bairro') + pessoa('numero') === 'Vila Nova1', pessoa('bairro') + pessoa('numero'));
ok(
  'a correção entra no campo e o digitado continua',
  (await e.inputValue('#v [name=bairro]')) + (await e.inputValue('#v [name=cep]')) === 'Vila Nova' &&
    (await e.inputValue('#v [name=numero]')) === '25' &&
    /mudou .*bairro.* enquanto/.test(await texto(e, '#v')),
  await texto(e, '#v'),
);
await foto(e, '4-meus-dados');
await tenta(e, '#v form:has([name=bairro]) .pri');
ok('salva os dois', pessoa('bairro') + pessoa('numero') === 'Vila Nova25', pessoa('bairro') + pessoa('numero'));
await e.fill('#v [name=numero]', '30');
await tenta(e, '#v form:has([name=bairro]) .pri');
ok('e salva de novo, sem recarregar', pessoa('numero') === '30');

// Outra pessoa avalia o relatório que está aberto.
const R = sql("select id from relatorios where titulo='Atendimentos de dezembro'"),
  nota = () => sql(`select concat_ws('|',situacao,nota,comentario) from relatorios where id='${R}'`);
await vai(a, 'relatorios');
await tenta(a, `#v [data-aval="${R}"]`);
await a.fill('#dlg [name=comentario]', 'Faltou a conclusão.');
sql(`update relatorios set situacao='Aprovado', nota=9, comentario='Muito bom.', avaliado_em=clock_timestamp() where id='${R}'`);
await tenta(a, '#dlg [value=Devolvido]');
ok('a avaliação da outra pessoa continua', nota() === 'Aprovado|9|Muito bom.' || /^Aprovado\|9(\.0+)?\|Muito bom\.$/.test(nota()), nota());
ok(
  'a tela avisa e guarda o texto',
  /Outra pessoa já avaliou: Aprovado/.test(await texto(a, '.avr')) && (await a.inputValue('#dlg [name=comentario]')) === 'Faltou a conclusão.',
  await texto(a, '#dlg'),
);
await foto(a, '5-avaliacao');
await a.click('.avr [data-rasc="1"]');
await tenta(a, '#dlg [value=Devolvido]');
ok('depois de ver, pode mudar', /^Devolvido\|.*Faltou a conclusão\.$/.test(nota()), nota());

// Horários de supervisão salvos em dois aparelhos.
await vai(a, 'supervisoes');
await tenta(a, '[data-suph]');
sql(`insert into registros (colecao,id,dados) values ('config','supervisao','{"dias":["Segunda"],"inicio":"09:00","fim":"12:00","duracao":50}')`);
await a.fill('#dlg [name=fim]', '17:00');
await tenta(a, '#ok');
ok(
  'os horários do outro aparelho continuam',
  dado('supervisao', 'fim') === '12:00' && /mudaram|mudou/.test(await texto(a, '#ferro')),
  await texto(a, '#ferro'),
);
await a.keyboard.press('Escape');
await tenta(a, '[data-suph]');
ok('ao reabrir, aparecem os novos', (await a.inputValue('#dlg [name=fim]')) === '12:00');
await a.fill('#dlg [name=fim]', '13:00');
await tenta(a, '#ok');
ok('e aí salva', dado('supervisao', 'fim') === '13:00');

// Convite usado enquanto a lista estava aberta. A própria tela cria os dois.
await vai(a, 'convites');
const link = async () => {
  await a.locator('button:has-text("Convidar")').first().click();
  await a.check('#dlg [value=link]');
  await tenta(a, '#ok');
  const l = await a.inputValue('#dlg input');
  await a.keyboard.press('Escape');
  return l;
};
const l1 = await link();
ok('o link do convite aparece uma vez', /#convite=|convite/.test(l1), l1);
await a.click('[data-refaz] >> nth=0');
await tenta(a, '[data-refaz] >> nth=0');
const l2 = await a.inputValue('#dlg input');
ok('gerar novo link troca o anterior', l2 !== l1 && +sql('select count(*) from convites where cancelado_em is null') === 1, l2);
await a.keyboard.press('Escape');
await a.click('[data-cancela] >> nth=0');
sql('update convites set concluido_em=now()');
await tenta(a, '[data-cancela] >> nth=0');
ok('avisa que já foi usado', /já foi usado e não pode mais ser cancelado/.test(await texto(a, '#toast')), await texto(a, '#toast'));
ok('a lista mostra "Concluído"', !(await a.locator('[data-cancela]').count()) && /Concluído/.test(await texto(a)), await texto(a));
await link();
await a.click('[data-cancela] >> nth=0');
await tenta(a, '[data-cancela] >> nth=0');
ok('o que não foi usado é cancelado', !(await a.locator('[data-cancela]').count()), await texto(a));

const entrada = () => sql("select ligado from privado.ajustes where chave='portal_estagiarios'");
// Entrada dos estagiários: desliga e liga, com o segundo clique.
await a.click('[data-entrada]');
ok('um clique só não desliga', entrada() === 't');
await tenta(a, '[data-entrada]');
ok('desliga a entrada', entrada() === 'f' && /desligada/.test(await texto(a)));
await a.click('[data-entrada]');
await tenta(a, '[data-entrada]');
ok('e liga de novo', entrada() === 't');

// Início do tratamento muito à frente: avisa e salva.
await vai(a, 'pacientes');
sql(`insert into registros (colecao,id,dados) values ('pacientes','p20','{"nome":"Z. Z.","clinica":"Canoas","status":"Em tratamento","inicio":"2026-12-01"}')`);
await t.recarrega(a);
const inicia = async data => {
  await tenta(a, '[data-ver=pacientes][data-id=p20] >> nth=0');
  await a.click('[data-edit]');
  await a.fill('#c_inicio', data);
  await calma(a);
  return (await a.isVisible('#c_aviso')) ? texto(a, '#c_aviso') : '';
};
ok('3 meses exatos não avisam', (await inicia('2027-03-28')) === '', await texto(a, '#c_aviso'));
await tenta(a, '#ok');
ok('e salva', dado('p20', 'inicio') === '2027-03-28');
ok('mais de 3 meses avisa', /mais de 3 meses de hoje/.test(await inicia('2028-01-10')), await texto(a, '#dlg'));
await foto(a, '6-inicio-distante');
await tenta(a, '#ok');
ok('mas não impede', dado('p20', 'inicio') === '2028-01-10', await texto(a, '#dlg'));

// Colegas do relatório semanal e nova versão da política, que não tinham teste de tela.
sql(`insert into relatorios (estagiario,tipo,titulo,periodo,situacao,enviado_em) values ('e3','Semanal','Observações da semana','semana','Enviado',now());
  insert into relatorio_versoes (relatorio,numero,nome,mime,tamanho,drive_id) select id,1,'r.pdf','application/pdf',1000,'d' from relatorios where estagiario='e3'`);
const c = await t.abre('e3', 'meus');
await tenta(c, '#v [data-rver]');
await c.click('[data-colegas]');
await c.fill('#dlg [name=colegas]', 'Ana e Bia');
await tenta(c, '#ok');
ok('salva os colegas do grupo', sql("select colegas from relatorios where estagiario='e3'") === 'Ana e Bia', await texto(c, '#dlg'));

await vai(a, 'convites');
await a.click('[data-politica]');
await tenta(a, '#ok');
ok('política igual não é publicada', /O texto não mudou/.test(await texto(a, '#ferro')) && sql('select max(versao) from politicas') === '1');
await a.fill('#dlg [name=texto]', '# Política\n' + 'Texto novo da política. '.repeat(20) + '[CRP]');
await tenta(a, '#ok');
ok('nem com trecho por preencher', /Preencha antes de publicar: \[CRP\]/.test(await texto(a, '#ferro')));
await a.fill('#dlg [name=texto]', '# Política\n' + 'Texto novo da política. '.repeat(20));
await tenta(a, '#ok');
ok(
  'publica a versão 2',
  sql('select max(versao) from politicas') === '2' && /versão 2/.test(await texto(a)),
  sql('select max(versao) from politicas') + (await texto(a)),
);
await t.recarrega(c);
ok(
  'e o aluno precisa aceitar de novo',
  !/Observações da semana/.test(await texto(c, 'body')) && /polític/i.test(await texto(c, 'body')),
  await texto(c, 'body'),
);
await t.termina();
