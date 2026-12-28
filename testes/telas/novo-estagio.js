// Novo estágio da mesma pessoa, conferência de datas e horas e "Meus dados".
import { iniciar } from './apoio.js';

const t = await iniciar('novo-estagio', 'novo-estagio.sql');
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
let l = await entra('larissa');
ok('quem saiu não entra', /Acesso não liberado/.test(await l.innerText('#porta')));
const a = await entra('adm');
const abre = async (p, id) => {
  await p.evaluate(() => {
    location.hash = 'estagiarios';
  });
  await t.calma(p);
  await p.click(`#v [data-ver=estagiarios][data-id="${id}"]`);
  await t.calma(p);
};
await abre(a, 'e1');
ok('ativo não tem "Novo estágio"', !(await a.locator('[data-novoest]').count()));
await a.click('#dlg [data-fecha].x');
await abre(a, 'e3');
ok('sem lista com um estágio só', !(await a.locator('.eps').count()));
await a.click('[data-novoest]');
await a.click('#fnovo .pri');
ok('exige tipo e clínica', await a.locator('#dlg2').evaluate(d => d.open));
await a.selectOption('#fnovo [name=tipo]', 'Estágio específico');
await a.selectOption('#fnovo [name=clinica]', 'Cachoeirinha');
await foto(a, '1-abrir');
await a.click('#fnovo .pri');
await esp(a);
ok(
  'estágio aberto e convite enviado',
  /Larissa recebeu o convite/.test(await a.innerText('#toast')) && convites.length === 1 && /larissa@x.com/.test(convites[0][1]),
);
ok('lista mostra os dois', /2º estágio/.test(await a.innerText('#v')) && /Aguardando o aluno/.test(await a.innerText('#v')));
await foto(a, '2-lista');
await abre(a, 'e3');
ok('não abre outro', !(await a.locator('[data-novoest]').count()) && (await a.locator('.eps>div').count()) === 2);
await a.click('#dlg [data-fecha].x');
for (const [w, h, n] of [
  [390, 844, 'celular'],
  [1440, 1000, 'computador'],
]) {
  l = await entra('larissa', w, h);
  ok('aluno cai no novo estágio, ' + n, /Seu novo estágio/.test(await l.innerText('#porta h1')));
  await foto(l, '3-etapa1-' + n, 1);
}
const v = k => l.inputValue(`#porta [name=${k}]`);
ok('dados preenchidos', (await v('nome')) === 'Larissa Prado' && (await v('semestre')) === '5º' && (await v('faculdade')) === 'f1');
ok('sem observações na página', !(await l.content()).includes('SEGREDO'));
await l.click('#porta form .pri');
ok('falta contato: fica na etapa 1', /Etapa 1/.test(await l.innerText('.etapa')));
const p1 = { telefone: '51988880001', endereco: 'Rua A', numero: '1', complemento: 'Casa', bairro: 'Centro', urgNome: 'Mãe da Larissa', urgTel: '51988880002' };
await l.fill('[aria-label=Dia]', '12');
await l.fill('[aria-label="Mês"]', '04');
await l.fill('[aria-label=Ano]', '2003');
for (const k in p1) await l.fill(`[name=${k}]`, p1[k]);
await l.selectOption('[name=urgPar]', 'Mãe');
await l.click('#porta form .pri');
ok('etapa 2', /Etapa 2/.test(await l.innerText('.etapa')));
ok('tipo e clínica travados', (await l.isDisabled('[name=tipo]')) && (await l.isDisabled('[name=clinica]')) && (await v('tipo')) === 'Estágio específico');
await l.selectOption('[name=semestre]', '7º');
const g = l.locator('#porta form section:not([hidden]) .data');
for (const [i, d] of [
  [0, ['04', '01', '2027']],
  [1, ['30', '06', '2027']],
])
  for (const j of [0, 1, 2]) await g.nth(i).locator('[data-n]').nth(j).fill(d[j]);
await l.fill('[name=meta]', '120');
await l.fill('[name=semanal]', '12');
await foto(l, '4-etapa2', 1);
await l.fill('[name=meta]', '1200');
await l.click('#porta form .pri');
ok('resumo com aviso', /Faltam .*para a carga total de 1.200 h/.test(await l.innerText('dialog[open]')));
await foto(l, '9-resumo');
await l.click('dialog[open] .r');
await t.calma(l);
ok('corrigir volta à etapa', /Etapa 2/.test(await l.innerText('.etapa')));
await l.fill('[name=meta]', '300');
await l.click('#porta form .pri');
ok('sem aviso quando a conta fecha', !/Confira a carga/.test(await l.innerText('dialog[open]')));
await l.click('dialog[open] .pri');
await t.calma(l);
await l.click('#porta .volta');
await t.calma(l);
await l.fill('[name=meta]', '120');
await l.click('#porta form .pri');
ok('mudou, confirma de novo', (await l.locator('dialog[open]').count()) === 1);
await l.click('dialog[open] .pri');
await t.calma(l);
ok('etapa 3', /Etapa 3/.test(await l.innerText('.etapa')) && (await l.innerText('#porta form .pri')) === 'Confirmar e entrar');
await l.selectOption('[name=supDia]', 'Sexta');
await l.selectOption('[name=supHora]', '14:00');
await l.selectOption('[name=supForma]', 'Presencial');
await l.check('[name=docs][value=Seguro]');
await l.check('[name=aceita]');
await l.check('[name=manual]');
await foto(l, '5-etapa3', 1);
await l.click('#porta form .pri');
await t.calma(l);
ok('entra direto na agenda', (await l.isVisible('#app')) && /Minha agenda/.test(await l.innerText('#ti')));
let d = dado("select dados from privado.fichas where id<>'e3' and dados->>'pessoa'='e3'");
ok(
  'ficha ativa e completa',
  d.status === 'Ativo' && d.semestre === '7º' && d.tipo === 'Estágio específico' && d.telefone === '51988880001' && d.inicio === '2027-01-04',
);
await l.evaluate(() => {
  location.hash = 'dados';
});
await esp(l);
ok(
  'Meus dados abre',
  /Contato de emergência/.test(await l.innerText('#v')) &&
    /Universidade Exemplo/.test(await l.innerText('#v')) &&
    (await l.inputValue('#ftempo [name=meta]')) === '120' &&
    /A conferir/.test(await l.innerText('.sit')),
);
ok('convite marcado como usado', dado("select count(*) from convites where concluido_em is not null and email='larissa@x.com'") === 1);
await foto(l, '6-dados', 1);
ok('menu marcado', (await l.locator('#nav a[href="#dados"][aria-current]').count()) === 1);
await l.fill('[name=telefone]', '123');
await l.click('#md form:first-child .pri');
ok('telefone inválido não vai', dado("select dados->'telefone' from privado.fichas where id='e3'") === '51988880001');
await l.fill('[name=telefone]', '51 97777 0001');
await l.click('#md form:first-child .pri');
await esp(l);
ok(
  'contato salvo uma vez, na pessoa',
  dado("select count(*) from registros where dados->>'telefone'='51977770001'") === 1 && /Dados salvos/.test(await l.innerText('#toast')),
);
await l.fill('[name=numero]', '99');
await l.evaluate(() => {
  const t = document.querySelector('#tema');
  t.click();
  t.click();
});
await t.calma(l);
ok('o digitado fica', (await l.inputValue('[name=numero]')) === '99');
await l.evaluate(() => {
  location.hash = 'manual';
});
await t.calma(l);
await l.evaluate(() => {
  location.hash = 'dados';
});
await esp(l);
ok('volta com o que está salvo', (await l.inputValue('[name=numero]')) === '1');
{
  const m = await entra('larissa', 390, 844);
  await m.evaluate(() => {
    location.hash = 'dados';
  });
  await esp(m);
  await foto(m, '6-dados-celular', 1);
  ok('sem rolagem lateral no celular', await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
await a.reload();
await t.calma(a);
const novo = dado("select to_json(id) from registros where id<>'e3' and dados->>'pessoa'='e3'");
ok(
  'aviso na lista',
  /Datas e horas para conferir em 3 fichas/.test(
    await (async () => {
      await a.evaluate(() => {
        location.hash = 'estagiarios';
      });
      await t.calma(a);
      return a.innerText('#v');
    })(),
  ),
);
await foto(a, '7-lista');
await abre(a, novo);
await foto(a, '7-ficha');
const D = () => dado(`select dados from registros where id='${novo}'`);
await a.click('[data-confere]');
await esp(a);
ok('conferido some da ficha', !!D().conferido && !(await a.locator('.cf [data-confere]').count()));
// O aluno muda depois da conferência
const abreDados = async p => {
  await p.evaluate(() => {
    location.hash = 'manual';
  });
  await t.calma(p);
  await p.evaluate(() => {
    location.hash = 'dados';
  });
  await esp(p);
};
await abreDados(l);
ok('aluno vê que foi conferido', /Conferido/.test(await l.innerText('.sit')));
await l.click('#ftempo .pri');
await t.calma(l);
ok('nada mudou', /Nada mudou/.test(await l.innerText('#ftempo .err')));
await l.fill('#ftempo [name=meta]', '140');
await l.fill('#ftempo [name=semanal]', '6');
await l.check('#ftempo [value=Quinta]');
await l.click('#ftempo .pri');
await t.calma(l);
const cx = await l.innerText('dialog[open]');
ok('antes e depois', /120 horas/.test(cx) && /140 horas/.test(cx) && !/Início/.test(cx));
await foto(l, '10-mudanca');
await l.click('dialog[open] .r');
await t.calma(l);
ok('voltar não grava', D().novoMeta === '');
await l.click('#ftempo .pri');
await l.click('dialog[open] .pri');
await esp(l);
ok(
  'mudança espera e o conferido vale',
  D().meta === 120 && D().novoMeta === 140 && /Aguardando conferência/.test(await l.innerText('.sit')) && /total: 120 horas/.test(await l.innerText('.sit')),
);
await l.locator('#ftempo').scrollIntoViewIfNeeded();
await foto(l, '11-dados', 1);
// Horas do aluno
psql(
  `insert into registros(colecao,id,dados) values('horas','n1','{"data":"2026-12-15","horas":3,"atividade":"Grupo de atendimento","obs":"","estagiario":"${novo}"}'),('horas','n2','{"data":"2026-12-17","horas":2,"atividade":"Observação da rotina","obs":"sala 2","estagiario":"${novo}"}')`,
);
await a.reload();
await t.calma(a);
await abre(a, novo);
await foto(a, '12-conferir');
await a.click('[data-corrige]');
ok(
  'corrigir traz o que o aluno informou',
  (await a.inputValue('#t_meta')) === '140' && (await a.locator('#fcorrige .f').count()) === 6 && (await a.isChecked('#t_dias [value=Quinta]')),
);
await foto(a, '13-corrigir');
await a.fill('#t_semanal', '50');
await a.click('#fcorrige .pri');
await t.calma(a);
ok('correção com erro avisa', /30 horas/.test(await a.innerText('#ferro2')));
await a.fill('#t_semanal', '5');
await a.fill('#t_meta', '130');
await a.click('#fcorrige .pri');
await esp(a);
ok('corrigir grava e confere', D().meta === 130 && D().semanal === 5 && D().novoMeta === '' && !(await a.locator('[data-confere]').count()));
await a.locator('[data-confereh]').scrollIntoViewIfNeeded();
await foto(a, '14-horas');
psql(`update registros set dados=dados||'{"horas":9}',atualizado_em=clock_timestamp() where id='n1'`);
await a.click('[data-confereh]');
await esp(a);
ok(
  'registro que mudou não é conferido',
  /mudaram/.test(await a.innerText('#fhmsg')) && dado("select count(*) from registros where colecao='horas' and dados->>'conferido'<>''") === 0,
);
await abre(a, novo).catch(async () => {
  await a.click('#dlg [data-fecha].x');
  await abre(a, novo);
});
await a.click('[data-confereh]');
await esp(a);
ok(
  'confere os dois registros',
  dado("select count(*) from registros where colecao='horas' and dados->>'conferido'<>''") === 2 && !(await a.locator('[data-confereh]').count()),
);
await l.evaluate(() => {
  location.hash = 'horas';
});
await esp(l);
ok('aluno não edita o conferido', (await l.locator('#v [data-hora]:not([data-hora=novo])').count()) === 0 && /já conferidos/.test(await l.innerText('#v')));
await foto(l, '15-minhas-horas');
for (const [h, n] of [
  ['dados', '16-dados-celular'],
  ['horas', '17-horas-celular'],
]) {
  const m = await entra('larissa', 390, 844);
  await m.evaluate(h => {
    location.hash = h;
  }, h);
  await esp(m);
  await foto(m, n, 1);
  ok('sem rolagem lateral, ' + h, await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
await a.click('#dlg summary');
await a.locator('[data-libera=n2]').click();
await esp(a);
ok('liberar devolve ao aluno', dado("select dados->'conferido' from registros where id='n2'") === '' && (await a.locator('[data-confereh]').count()) === 1);
await a.click('#dlg [data-encerra]');
await t.calma(a);
ok('encerrar avisa o que falta conferir', /Ainda sem conferência: 1 registro/.test(await a.innerText('#dlg2')));
await a.click('#dlg2 [data-volta].r');
await a.click('#dlg [data-fecha].x');
await a.evaluate(() => {
  location.hash = 'historico';
});
await esp(a);
ok('histórico mostra a mudança pedida', /Carga horária total, a conferir/.test(await a.locator('#v').evaluate(v => v.textContent)));
await abre(a, novo);

await a.click('#dlg [data-edit]');
await a.fill('#c_email', 'nova.larissa@x.com');
await a.click('#ok');
await t.calma(a);
ok(
  'troca de e-mail pede confirmação',
  /Confirmar troca/.test(await a.innerText('#ok')) && dado("select count(*) from registros where dados->>'email'='nova.larissa@x.com'") === 0,
);
await foto(a, '8-email');
await a.fill('#c_email', 'outra@x.com');
await a.click('#ok');
await t.calma(a);
ok('outro endereço pede de novo', dado("select count(*) from registros where colecao='pessoas' and dados->>'email'='outra@x.com'") === 0);
await a.click('#ok');
await esp(a);
ok('confirmada, vale nas duas', dado("select count(*) from registros where colecao='pessoas' and dados->>'email'='outra@x.com'") === 1);
await abre(a, 'e3');
await a.click('#dlg [data-edit]');
await a.fill('#c_obs', 'nova obs');
await a.click('#ok');
await esp(a);
ok('ficha antiga continua editável, sem confirmação', dado("select dados->'obs' from privado.fichas where id='e3'") === 'nova obs');
await abre(a, 'e2');
await a.click('#dlg [data-edit]');
await a.fill('#c_telefone', '51966660001');
await a.click('#ok');
await esp(a);
ok('ficha comum salva direto', dado("select dados->'telefone' from privado.fichas where id='e2'") === '51966660001');
await abre(a, 'e1');
await a.click('#dlg [data-encerra]');
await t.calma(a);
await a.click('#fsaida .pri');
await esp(a);
ok('encerrar segue funcionando', !!dado("select dados->'encerrado' from privado.fichas where id='e1'"));
await abre(a, 'e1');
ok('e aí aparece "Novo estágio"', (await a.locator('[data-novoest]').count()) === 1);
semEmail = true;
await a.click('[data-novoest]');
await a.selectOption('#fnovo [name=tipo]', 'Estágio básico');
await a.selectOption('#fnovo [name=clinica]', 'Canoas');
await a.click('#fnovo .pri');
await esp(a);
ok('sem e-mail, o estágio abre e a tela avisa', /convite não saiu. Avise/.test(await a.innerText('#toast')));
await t.termina();
