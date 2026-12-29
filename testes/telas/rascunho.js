// Rascunho do cadastro por convite.
import { iniciar } from './apoio.js';

const t = await iniciar('rascunho', 'novo-estagio.sql');
const { url, psql, ok, calma, foto, recarrega } = t,
  conv = e => t.rpc('adm@x.com', 'convite_criar', { p_email: e || null }).data.token;
const ctx = async (papel, w, h) => {
  const c = await t.contexto(papel, { w, h });
  await c.route(/viacep/, r =>
    r.fulfill({ json: { logradouro: 'Rua do CEP', bairro: 'Bairro do CEP', localidade: 'Canoas', uf: 'RS' }, headers: { 'access-control-allow-origin': '*' } }),
  );
  return c;
};
const abre = async (c, t2) => {
  const p = await t.pagina(c);
  await p.goto(url + '/index.html' + (t2 ? '#convite=' + t2 : ''));
  await calma(p);
  return p;
};
const v = (p, k) => p.inputValue(`#porta [name=${k}]`),
  etapa = p => p.innerText('.etapa'),
  ls = p => p.evaluate(() => localStorage.rascunho || '');
let p;
{
  // principal
  const t1 = conv(),
    c1 = await ctx('novato');
  p = await abre(c1, t1);
  ok('começa vazio, com o aviso', /guardado neste navegador/.test(await p.innerText('.rasc')) && !/Recuperamos/.test(await p.innerText('.rasc')));
  ok('nada guardado antes de digitar', !(await ls(p)));
  await foto(p, '0-inicio');
  await p.fill('[name=nome]', 'Marina Teste');
  await p.fill('[aria-label=Dia]', '12');
  await p.fill('[aria-label="Mês"]', '04');
  await p.fill('[aria-label=Ano]', '2003');
  await p.fill('[name=telefone]', '51988880001');
  await p.fill('[name=cep]', '92310000');
  await t.calma(p);
  await recarrega(p);
  ok(
    'CEP: endereço veio no rascunho',
    (await v(p, 'endereco')) === 'Rua do CEP' && (await v(p, 'cidade')) === 'Canoas' && (await v(p, 'cep')) === '92310-000',
    await v(p, 'endereco'),
  );
  ok(
    'recarregar na etapa 1 devolve tudo',
    (await v(p, 'nome')) === 'Marina Teste' &&
      (await v(p, 'nascimento')) === '2003-04-12' &&
      (await p.inputValue('[aria-label=Ano]')) === '2003' &&
      /Recuperamos/.test(await p.innerText('.rasc')),
  );
  await foto(p, '1-recuperado');
  const cru = await ls(p);
  ok('texto guardado não mostra os dados nem o convite', !/Marina|9888|2003/.test(cru) && !cru.includes(t1) && !/novato/.test(cru));
  await p.click('[name=cidade]');
  await p.fill('[name=cidade]', 'esteio');
  await p.locator('#li_cidade [role=option]').first().click();
  await p.fill('[name=numero]', '10');
  await p.fill('[name=complemento]', 'Casa');
  await p.fill('[name=urgNome]', 'Mãe');
  await p.selectOption('[name=urgPar]', 'Mãe');
  await p.fill('[name=urgTel]', '5133330001');
  await p.click('#porta form .pri');
  ok('etapa 2', /Etapa 2/.test(await etapa(p)));
  await recarrega(p);
  ok('recarregar na etapa 2 continua nela', /Etapa 2/.test(await etapa(p)) && (await v(p, 'cidade')) === 'Esteio');
  await p.click('#porta .volta');
  await t.calma(p);
  ok('Voltar funciona depois de recarregar', /Etapa 1/.test(await etapa(p)));
  await p.click('#porta form .pri');
  await p.selectOption('[name=faculdade]', 'f1');
  await p.selectOption('[name=semestre]', '7º');
  await p.selectOption('[name=modalidade]', 'EAD');
  await p.selectOption('[name=clinica]', 'Canoas');
  await p.selectOption('[name=tipo]', 'Estágio básico');
  const g = p.locator('#porta form section:not([hidden]) .data');
  for (const [i, d] of [
    [0, ['04', '01', '2027']],
    [1, ['30', '06', '2027']],
  ])
    for (const j of [0, 1, 2]) await g.nth(i).locator('[data-n]').nth(j).fill(d[j]);
  await p.fill('[name=meta]', '120');
  await p.fill('[name=semanal]', '6');
  await p.check('[name=dias][value=Quinta]');
  await p.click('#porta form .pri');
  await p.click('dialog[open] .pri');
  await t.calma(p);
  ok('etapa 3', /Etapa 3/.test(await etapa(p)));
  ok('no básico, sem preferência de supervisão', !(await p.locator('[name=supDia]').isVisible()) && /Documentos$/.test(await etapa(p)));
  await p.click('#porta .volta');
  await t.calma(p);
  await p.selectOption('[name=tipo]', 'Estágio específico');
  await p.click('#porta form .pri');
  await t.calma(p);
  ok('no específico, aparece', (await p.locator('[name=supDia]').isVisible()) && /Supervisão e documentos/.test(await etapa(p)));
  await p.selectOption('[name=supDia]', 'Sexta');
  await p.selectOption('[name=supHora]', '14:00');
  await p.selectOption('[name=supForma]', 'Presencial');
  await p.check('[name=docs][value=Seguro]');
  await p.fill('[name=info]', 'Só à tarde');
  await p.check('[name=aceita]');
  await p.check('[name=manual]');
  await t.calma(p);
  await p.click('[data-ler=politica]');
  await t.calma(p);
  await recarrega(p);
  ok('recarregar lendo a política', await p.locator('.pagpol[data-doc=politica]').isVisible());
  await p.click('.pagpol[data-doc=politica] .pri');
  await t.calma(p);
  ok('volta ao cadastro', /Etapa 3/.test(await etapa(p)));
  // fecha a aba e abre o link de novo
  await p.close();
  p = await abre(c1);
  ok('sem o link, a página não mostra cadastro', /Acesso não liberado/.test(await p.innerText('#porta')) && !/Marina/.test(await p.content()));
  await p.close();
  p = await abre(c1, t1);
  ok('fechar e abrir pelo link: etapa 3', /Etapa 3/.test(await etapa(p)));
  ok(
    'listas, dias e texto voltam',
    (await v(p, 'supHora')) === '14:00' &&
      (await p.isChecked('[name=docs][value=Seguro]')) &&
      (await p.isChecked('[name=dias][value=Quinta]')) &&
      !(await p.isChecked('[name=dias][value=Terça]')) &&
      (await v(p, 'info')) === 'Só à tarde' &&
      (await v(p, 'faculdade')) === 'f1',
  );
  ok('aceites voltam desmarcados', !(await p.isChecked('[name=aceita]')) && !(await p.isChecked('[name=manual]')));
  await p.click('#porta .volta');
  await t.calma(p);
  await p.click('#porta .volta');
  await t.calma(p);
  ok('Voltar percorre as etapas sem sair do site', /Etapa 1/.test(await etapa(p)));
  await p.click('#porta form .pri');
  await t.calma(p);
  // saída por falta de uso
  await p.evaluate(() => {
    const u = JSON.parse(localStorage.uso);
    u.ate = Date.now() + 200000;
    localStorage.uso = JSON.stringify(u);
  });
  await calma(p, 1500); // o aviso confere a hora a cada segundo
  const av = await p.innerText('#avisop');
  ok('aviso de inatividade diz que ficou guardado', /fica guardado/.test(av) && !/perdido/.test(av), av);
  await foto(p, '2-aviso');
  await p.evaluate(() => {
    const u = JSON.parse(localStorage.uso);
    u.ate = Date.now() - 1;
    localStorage.uso = JSON.stringify(u);
  });
  await calma(p, 1500);
  ok('sai por falta de uso', /1 hora de inatividade/.test(await p.innerText('#porta')));
  await p.evaluate(() => delete localStorage.testeSaiu); // entra de novo com a mesma conta
  await recarrega(p);
  ok('depois da saída automática, entrar de novo recupera', (await v(p, 'nome')) === 'Marina Teste');
  // outra conta e outro convite não abrem
  const t2 = conv();
  let p2 = await abre(c1, t2);
  ok('outro convite não abre o rascunho', (await v(p2, 'nome')) === '' && !/Recuperamos/.test(await p2.innerText('.rasc')));
  await p2.close();
  await p.evaluate(() => {
    localStorage.testePapel = 'outro';
  });
  p2 = await abre(c1, t1);
  ok('outra conta não abre o rascunho', (await v(p2, 'nome')) === '');
  await p2.evaluate(() => {
    delete localStorage.testePapel;
  });
  await p2.close();
  p2 = await abre(c1, t1);
  ok('só abrir outra conta não apagou', (await v(p2, 'nome')) === 'Marina Teste');
  await p.close();
  p = p2;
  // conclui
  for (let i = 0; i < 6 && !/Etapa 3/.test(await etapa(p)); i++) {
    await p.click('#porta form .pri');
    await t.calma(p);
    if (await p.locator('dialog[open]').count()) await p.click('dialog[open] .pri');
    await t.calma(p);
  }
  await p.click('#porta form .pri');
  await t.calma(p);
  ok('sem marcar os aceites, não conclui', !!(await ls(p)) && /Etapa 3/.test(await etapa(p)));
  await p.check('[name=aceita]');
  await p.check('[name=manual]');
  await p.click('#porta form .pri');
  await t.calma(p);
  if (await p.locator('dialog[open]').count()) await p.click('dialog[open] .pri');
  await t.calma(p);
  ok('concluído', /Cadastro recebido/.test(await p.innerText('#porta')), await p.innerText('#porta').then(x => x.slice(0, 200)));
  ok('concluir apaga o rascunho', !(await ls(p)));
  const d = JSON.parse(t.sql("select dados from privado.fichas where dados->>'nome'='Marina Teste'") || 'null');
  ok(
    'gravou o que foi recuperado',
    d && d.telefone === '51988880001' && d.cidade === 'Esteio' && d.dias.join() === 'Quinta' && d.meta === 120 && d.info === 'Só à tarde',
  );
}
// Sair apaga; vencido some
{
  // saida
  const t3 = conv(),
    c2 = await ctx('terceiro', 390, 844);
  p = await abre(c2, t3);
  await p.fill('[name=nome]', 'Zeca');
  await t.calma(p);
  await foto(p, '3-celular');
  ok('guardou', !!(await ls(p)));
  ok('sem rolagem lateral no celular', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.click('.sairc');
  await t.calma(p);
  ok('Sair apaga', !(await ls(p)));
  await p.evaluate(() => delete localStorage.testeSaiu);
  await p.goto('about:blank');
  p = await abre(c2, t3);
  ok('e o cadastro volta vazio', (await v(p, 'nome')) === '');
  await p.fill('[name=nome]', 'Zeca');
  await t.calma(p);
  await p.evaluate(() => {
    const r = JSON.parse(localStorage.rascunho);
    r.ate = Date.now() - 1;
    localStorage.rascunho = JSON.stringify(r);
  });
  await recarrega(p);
  ok('vencido é apagado', !(await ls(p)) && (await v(p, 'nome')) === '');
  await p.evaluate(() => {
    localStorage.rascunho = 'lixo{';
  });
  await recarrega(p);
  ok('texto estragado não impede o cadastro', (await p.locator('#porta form').isVisible()) && !(await ls(p)));
  // navegador que não deixa guardar
  const c3 = await ctx('quarto');
  await c3.addInitScript(() => {
    const f = Storage.prototype.setItem;
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('bloqueado');
      },
    });
  });
  p = await abre(c3, conv());
  await p.fill('[name=nome]', 'Ana');
  await t.calma(p);
  ok('sem armazenamento, o cadastro segue', (await v(p, 'nome')) === 'Ana' && !(await p.locator('.rasc,form[data-guardado]').count()));
}
// novo estágio de quem
{
  // novo

  psql(
    `begin;select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","email":"adm@x.com","app_metadata":{"providers":["google"]}}',true);set local role authenticated;select estagiario_novo_estagio('e3','n9','Estágio específico','Cachoeirinha');commit;`,
  );
  const c4 = await ctx('larissa'),
    t4 = conv('larissa@x.com');
  p = await abre(c4, t4);
  const tem = /Seu novo estágio/.test(await p.innerText('#porta h1').catch(() => ''));
  ok('novo estágio abre pelo link', tem, await p.innerText('#porta').then(x => x.slice(0, 200)));
  if (tem) {
    ok('vem com os dados do banco', (await v(p, 'nome')) === 'Larissa Prado');
    await p.fill('[name=telefone]', '');
    await p.fill('[name=bairro]', 'Novo');
    await t.calma(p);
    await recarrega(p);
    ok(
      'novo estágio: mudança e campo apagado voltam',
      (await v(p, 'bairro')) === 'Novo' && (await v(p, 'telefone')) === '' && (await v(p, 'nome')) === 'Larissa Prado',
    );
    ok('tipo e clínica vêm do banco', (await v(p, 'tipo')) === 'Estágio específico' && (await p.isDisabled('[name=clinica]')));
  }
}
await t.termina();
