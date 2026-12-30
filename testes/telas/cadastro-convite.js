// Cadastro por convite, do link até a primeira entrada.
import { iniciar, celular as CEL } from './apoio.js';

const t = await iniciar('cadastro-convite' + (CEL ? '-celular' : ''), 'convite.sql');
const { sql, psql, rpc, ok, calma: esp, foto, texto: txt, sobra: larga, vai } = t,
  entra = (papel, tela, cel) => t.abre(papel, tela, { cel });
const pdf = n => ({ name: n + '.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ' + n) });
const conv = em => rpc('adm@x.com', 'convite_criar', { p_email: em }).data.token,
  conta = t => sql(`select count(*) from registros where colecao='${t}'`);
const tk = conv('novo@x.com'),
  n0 = [conta('estagiarios'), conta('pessoas')];
// Conta errada e link inválido
const x1 = await entra('fora', 'convite=' + tk, CEL);
ok('outra conta não usa o convite por e-mail', /Convite não aceito/.test(await txt(x1, '#porta')), await txt(x1, '#porta'));
await x1.context().close();
const x2 = await entra('novo', 'convite=' + '0'.repeat(64), CEL);
ok('link inventado é recusado', /Convite não aceito/.test(await txt(x2, '#porta')));
await x2.context().close();
const p = await entra('novo', 'convite=' + tk, CEL);
ok('formulário abre na etapa 1', /Cadastro de estagiário/.test(await txt(p, '#porta')) && /Etapa 1 de 3/.test(await txt(p, '.etapa')), await txt(p, '#porta'));
ok('o código some do endereço', !p.url().includes('convite='), p.url().slice(0, 60));
ok('mostra a conta', /novo@x\.com/.test(await txt(p, '#porta')));
await p.route('**/viacep.com.br/**', r =>
  r.fulfill({ json: { logradouro: 'Rua Teste', bairro: 'Centro', localidade: 'Canoas', uf: 'RS' }, headers: { 'access-control-allow-origin': '*' } }),
);
const F = k => `#porta [name=${k}]`,
  et = () => txt(p, '.etapa'),
  segue = async () => {
    await p.click('#porta form .act .pri');
    await esp(p, 250);
  };
const aviso = () =>
  p.evaluate(() => [...document.querySelectorAll('#porta section:not([hidden]) :is(input,select)')].find(x => x.validationMessage)?.validationMessage || '');
const data = async (i, d) => {
  const c = p.locator('#porta section:not([hidden]) .data').nth(i).locator('[data-n]');
  for (let j = 0; j < 3; j++) await c.nth(j).fill(d.split('/')[j]);
};
const pula = await larga(p);
ok('etapa 1 cabe na tela', pula <= 0, pula);
await foto(p, '1', true);
await segue();
ok('vazio não avança', /Etapa 1/.test(await et()) && !!(await aviso()));
await p.fill(F('nome'), 'Dora <b>Teste</b>');
await data(0, '31/02/2000');
await p.fill(F('telefone'), '51988887777');
await p.fill(F('cep'), '92010000');
await esp(p, 600);
ok('CEP preenche o endereço', (await p.inputValue(F('endereco'))) === 'Rua Teste' && (await p.inputValue(F('cidade'))) === 'Canoas');
await p.fill(F('numero'), '10');
await p.fill(F('complemento'), 'casa');
await p.fill(F('urgNome'), 'Mãe da Dora');
await p.selectOption(F('urgPar'), 'Mãe');
await p.fill(F('urgTel'), '5134701234');
await segue();
ok('31/02 é recusado', /Etapa 1/.test(await et()) && /não existe/.test(await aviso()), await aviso());
await data(0, '10/10/2015');
await segue();
ok('menor de 18 é recusado', /18 anos/.test(await aviso()), await aviso());
await data(0, '10/10/2000');
await p.fill(F('telefone'), '988887777');
await segue();
ok('telefone sem DDD é recusado', /Etapa 1/.test(await et()) && /DDD/.test(await aviso()), await aviso());
await p.fill(F('telefone'), '51988887777');
await segue();
ok('etapa 2', /Etapa 2/.test(await et()), await aviso());
await foto(p, '2', true);
ok('etapa 2 cabe na tela', (await larga(p)) <= 0);
await p.goBack();
await esp(p, 300);
ok('voltar do navegador mantém os dados', /Etapa 1/.test(await et()) && (await p.inputValue(F('numero'))) === '10');
await p.goForward();
await esp(p, 300);
await p.selectOption(F('faculdade'), 'f1');
await p.selectOption(F('semestre'), '8º');
await p.selectOption(F('modalidade'), 'Presencial');
await p.selectOption(F('clinica'), 'Canoas');
await p.selectOption(F('tipo'), 'Estágio específico');
await data(0, '10/03/2027');
await data(1, '01/03/2027');
await p.fill(F('meta'), '100');
await p.fill(F('semanal'), '10');
await segue();
ok('término antes do início é recusado', /Etapa 2/.test(await et()) && !!(await aviso()), await aviso());
await data(1, '30/06/2027');
await p.fill(F('semanal'), '31');
await segue();
ok('mais de 30 h por semana é recusado', /Etapa 2/.test(await et()) && /30 horas/.test(await aviso()), await aviso());
await p.fill(F('semanal'), '6');
await p.check(F('dias') + '[value=Segunda]');
await segue();
ok('resumo de datas e horas aparece', /Confira datas e horas/.test(await txt(p, 'dialog[open]')));
await foto(p, 'cad-resumo');
await p.click('dialog[open] .pri');
await esp(p, 300);
ok('etapa 3', /Etapa 3/.test(await et()));
await foto(p, '3', true);
ok('etapa 3 cabe na tela', (await larga(p)) <= 0);
await p.selectOption(F('supDia'), 'Segunda');
await p.selectOption(F('supDia2'), 'Segunda');
await p.selectOption(F('supHora2'), '10:00');
await p.selectOption(F('supForma'), 'Presencial');
await p.locator('#porta [name=docs]').first().check();
await segue();
ok('dia sem horário é recusado', /horário deste dia/.test(await aviso()), await aviso());
await p.selectOption(F('supHora'), { index: 3 });
await segue();
ok('segundo dia igual ao primeiro é recusado', /diferente/.test(await aviso()), await aviso());
await p.selectOption(F('supDia2'), '');
await p.selectOption(F('supHora2'), '');
await segue();
ok('sem os aceites não conclui', conta('estagiarios') === n0[0] && !!(await aviso()));
await p.focus('[data-ler=politica]'); // no Firefox, o balão do campo obrigatório cobre o botão até perder o foco
await p.click('[data-ler=politica]');
await esp(p, 300);
ok('política abre', await p.locator('[data-doc=politica]').isVisible());
await p.click('[data-doc=politica] .pri');
await esp(p, 300);
ok('volta da leitura sem perder nada', /Etapa 3/.test(await et()) && (await p.inputValue(F('supDia'))) === 'Segunda');
await p.check(F('aceita'));
await p.check(F('manual'));
// Falha de rede ao concluir
await p.route('**/bd', r => r.abort());
await segue();
await esp(p, 500);
ok(
  'sem internet: avisa, mantém o preenchido e não cadastra',
  /tente de novo/i.test(await txt(p, '#porta form')) && conta('estagiarios') === n0[0] && (await p.isChecked(F('aceita'))),
  await txt(p, '#porta form .err'),
);
await p.unroute('**/bd');
await p.click('#porta form .act .pri');
await esp(p, 2500);
ok('conclui e entra na agenda', /Minha agenda/.test(await txt(p, 'body')), (await txt(p, 'body')).slice(0, 300));
const f = JSON.parse(
  sql(
    "select row_to_json(x) from (select p.dados p,e.dados e from registros p join registros e on e.colecao='estagiarios' and e.dados->>'pessoa'=p.id where p.colecao='pessoas' and p.dados->>'email'='novo@x.com') x",
  ) || 'null',
);
ok('uma pessoa e um estágio novos', +conta('estagiarios') === +n0[0] + 1 && +conta('pessoas') === +n0[1] + 1);
ok(
  'dados pessoais certos',
  f &&
    f.p.nome === 'Dora <b>Teste</b>' &&
    f.p.nascimento === '2000-10-10' &&
    f.p.telefone === '51988887777' &&
    f.p.cep === '92010000' &&
    f.p.urgTel === '5134701234' &&
    f.p.cidade === 'Canoas',
  f?.p,
);
ok(
  'dados do estágio certos',
  f &&
    f.e.status === 'Ativo' &&
    f.e.tipo === 'Estágio específico' &&
    f.e.clinica === 'Canoas' &&
    f.e.meta === 100 &&
    f.e.semanal === 6 &&
    f.e.inicio === '2027-03-10' &&
    f.e.fim === '2027-06-30' &&
    !f.e.conferido,
  f?.e,
);
ok('aceite gravado', sql("select count(*) from aceites where email='novo@x.com'") === '1');
const a = await entra('adm', 'estagiarios');
ok('aparece para o administrador, com o texto sem virar código', /Dora <b>Teste<\/b>/.test(await txt(a)), (await txt(a)).slice(0, 300));
await vai(a, 'convites');
ok('convite aparece como concluído', /novo@x\.com[\s\S]{0,60}Conclu/.test(await txt(a)), (await txt(a)).slice(0, 700));
ok('convite não serve de novo', !!rpc('novo@x.com', 'convite_ver', { p_token: tk }).data?.erro || !!rpc('novo@x.com', 'convite_ver', { p_token: tk }).error);
// Já logado, o link antigo não atrapalha
await p.goto(`${t.url}/?r=1#convite=${tk}`);
await esp(p, 1800);
ok('abrir o link de novo só entra no sistema', /Minha agenda/.test(await txt(p, 'body')));
// Injeção de campos que o formulário não tem
const t2 = conv('mau@x.com');
const base = { ...f.p, ...f.e, docs: ['Seguro'] };
for (const k of ['email', 'pessoa', 'conferido', 'mudou', 'encerrado', 'obs', 'status', 'novoInicio', 'novoFim', 'novoMeta', 'novoSemanal', 'novoDias'])
  delete base[k];
const r2 = rpc('mau@x.com', 'convite_concluir', {
  p_token: t2,
  p_dados: { ...base, nome: 'Mau', status: 'Concluído', email: 'adm@x.com', pessoa: 'e1', conferido: '2026-12-28' },
  p_versao: 1,
  p_confirma: true,
  p_aceita: true,
  p_manual: '2026-12-01',
});
const m = JSON.parse(
  sql(
    "select coalesce((select row_to_json(x) from (select p.dados->>'email' email,e.dados->>'status' status,e.dados->>'conferido' conf,e.dados->>'pessoa' pessoa from registros p join registros e on e.colecao='estagiarios' and e.dados->>'pessoa'=p.id where p.dados->>'nome'='Mau') x)::text,'null')",
  ),
);
ok('campos forçados por fora não valem', !m || (m.email === 'mau@x.com' && m.status === 'Ativo' && !m.conf && m.pessoa !== 'e1'), [r2, m]);
// Convite por link: espera autorização
const l = rpc('adm@x.com', 'convite_criar', { p_email: null }).data.token,
  q = rpc('viaLink@x.com'.toLowerCase(), 'convite_concluir', {
    p_token: l,
    p_dados: { ...base, nome: 'Via Link' },
    p_versao: 1,
    p_confirma: true,
    p_aceita: true,
    p_manual: '2026-12-01',
  });
ok(
  'por link copiado, o acesso espera autorização',
  sql(
    "select e.dados->>'status' from registros p join registros e on e.colecao='estagiarios' and e.dados->>'pessoa'=p.id where p.dados->>'nome'='Via Link'",
  ) !== 'Ativo',
  [q, sql("select e.dados->>'status' from registros e where e.colecao='estagiarios'")],
);

await t.termina();
