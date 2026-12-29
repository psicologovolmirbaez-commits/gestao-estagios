// Atendimentos semanais: marcar com conflito e término, mudar, cancelar e excluir a série; dias do estágio, limite de horas e alta do paciente.
import { celular, iniciar } from './apoio.js';

const t = await iniciar('repetir', 'cadastros.sql');
const { sql, ok, calma, foto } = t;
sql(`update registros set dados=dados||'{"dias":["Segunda"],"inicio":"2026-08-03","fim":"2027-02-26"}' where colecao='estagiarios' and id='e1';
update registros set dados=dados||'{"dias":["Terça","Quinta"]}' where colecao='estagiarios' and id='e2';
insert into registros(colecao,id,dados) values('atendimentos','fora','{"clinica":"Canoas","paciente":"p2","estagiario":"e1","data":"2027-01-18","hora":"15:00","duracao":50,"psicologo":"Volmir Baez","participa":false,"situacao":"Agendado","obs":"","serie":""}')`);
const p = await t.abre('adm', 'atendimentos', { cel: celular, w: 1366, h: 900 }),
  T = x => p.locator(x),
  lista = () =>
    sql(
      "select string_agg(right(dados->>'data',5)||' '||(dados->>'hora')||' '||left(dados->>'situacao',1),',' order by dados->>'data') from registros where colecao='atendimentos' and dados->>'serie'<>''",
    ),
  salva = async () => {
    await p.click('#ok');
    await calma(p);
  };
await p.click('#acao button');
await p.selectOption('#c_clinica', 'Canoas');
await p.selectOption('#c_paciente', 'p1');
await p.fill('#c_data', '2027-01-04');
await p.fill('#c_hora', '15:00');
await p.selectOption('#c_estagiario', 'e2');
ok('avisa quem é de outro dia', (await T('.avd').textContent()) === 'Dois tem estágio às terças e quintas. Este dia é segunda.');
ok(
  'primeiro quem tem estágio no dia',
  (await p.evaluate(() => [...document.querySelectorAll('#c_estagiario optgroup')].map(g => g.label + ':' + g.children[0].value).join())) ===
    'Estágio na segunda:e1,Outros dias:e2',
);
await p.selectOption('#c_estagiario', 'e1');
ok('sem aviso para quem é do dia', !(await T('.avd').count()));
ok('sem repetir, tem Situação e não tem Até', (await T('#c_situacao').isVisible()) && !(await T('#r_ate').isVisible()));
await foto(p, 'nao');
await p.selectOption('#r_rep', '7');
ok('ao repetir, Até entra no lugar de Situação', !(await T('#c_situacao').isVisible()) && (await T('#r_ate').inputValue()) === '2027-02-22');
ok('sugere 8 datas e deixa o conflito de fora', (await T('[data-data]').count()) === 8 && (await T('#ok').textContent()) === 'Marcar 7 atendimentos');
await p.fill('#r_ate', '2027-03-01');
await T('#r_ate').dispatchEvent('change');
const fora = await T('#r_fora').innerText();
ok(
  'explica as duas',
  /^2 datas não serão marcadas\s+18\/01: Um já está no atendimento de Pdois, das 15:00 às 15:50, em Canoas\.\s+01\/03: o estágio de Um termina antes, em 26\/02\./.test(
    fora,
  ),
  fora,
);
await foto(p, 'sim');
if (celular) {
  await T('#r_datas').scrollIntoViewIfNeeded();
  await foto(p, 'datas');
}
const larg = await p.evaluate(() => [...new Set([...document.querySelectorAll('#r_datas .datas label')].map(l => Math.round(l.getBoundingClientRect().width)))]);
ok('dias do mesmo tamanho', larg.length === 1, larg);
ok(
  'sem rolagem para o lado',
  (await t.sobra(p)) <= 0 && (await p.evaluate(() => document.querySelector('#dlg').scrollWidth <= document.querySelector('#dlg').clientWidth)),
);
await p.check('[data-data="2027-03-01"]');
ok('depois do término, dá para marcar', (await T('#ok').textContent()) === 'Marcar 8 atendimentos' && /^1 data não/.test(await T('#r_fora').innerText()));
await p.uncheck('[data-data="2027-02-08"]');
await p.uncheck('[data-data="2027-03-01"]');
await p.fill('#c_hora', '15:30');
await T('#c_hora').dispatchEvent('change');
ok('mudar o horário guarda as escolhas', (await T('#ok').textContent()) === 'Marcar 6 atendimentos');
await p.fill('#c_hora', '15:00');
await T('#c_hora').dispatchEvent('change');
// outro aparelho ocupa uma das datas
sql(`insert into registros(colecao,id,dados) select 'atendimentos','fora2',dados||'{"data":"2027-01-25"}' from registros where id='fora'`);
await salva();
ok('conflito que a tela não viu recusa tudo', /25\/01\/2027/.test(await T('#ferro').textContent()) && lista() === '');
ok('o botão volta com o número', /^Marcar 6/.test(await T('#ok').textContent()));
await p.uncheck('[data-data="2027-01-25"]').catch(() => {});
await T('#c_obs').dispatchEvent('change');
await salva();
ok('marca as outras', lista() === '01-04 15:00 A,01-11 15:00 A,02-01 15:00 A,02-15 15:00 A,02-22 15:00 A', lista());
ok('diz quantos marcou', /5 atendimentos marcados/.test(await T('#toast').textContent()));

const id = d => sql(`select id from registros where dados->>'serie'<>'' and dados->>'data'='${d}'`);
const abre = async (d, edita = true) => {
  await p.evaluate(
    async ([i, e]) => {
      const v = document.querySelector('script[src^="app.js"]').getAttribute('src').split('?')[1];
      if (e) (await import('/telas/formulario.js?' + v)).abreFormulario('atendimentos', i);
      else (await import('/telas/ficha.js?' + v)).abreFicha('atendimentos', i);
    },
    [id(d), edita],
  );
  await calma(p);
};
await abre('2027-01-11');
ok('começa em Só este', (await T('[data-toda=""]').getAttribute('aria-pressed')) === 'true' && (await T('#ok').textContent()) === 'Salvar');
await p.fill('#c_obs', 'só este');
await salva();
ok('muda só um', sql("select count(*) from registros where dados->>'obs'='só este'") === '1');
await abre('2027-01-11');
await p.click('[data-toda="1"]');
ok('diz quantos muda', (await T('#ok').textContent()) === 'Salvar 4 atendimentos' && /Este e os 3 seguintes/.test(await T('.serie').textContent()));
await foto(p, 'editar');
await p.fill('#c_hora', '16:00');
await salva();
ok('muda este e os seguintes', lista() === '01-04 15:00 A,01-11 16:00 A,02-01 16:00 A,02-15 16:00 A,02-22 16:00 A', lista());
await abre('2027-02-01');
await p.click('[data-toda="1"]');
await p.fill('#c_data', '2027-02-08');
await salva();
ok('empurra uma semana sem esbarrar na própria série', /02-08 16:00 A,02-22 16:00 A,03-01 16:00 A$/.test(lista()), lista());
await abre('2027-03-01');
ok('o último não pergunta', !(await T('.serie').count()));
await p.click('.x');
await abre('2027-02-08');
await p.click('[data-toda="1"]');
await p.click('#exc');
ok('explica a exclusão', /3 no total/.test(await T('#ferro').textContent()));
await p.click('#exc');
await calma(p);
ok('exclui este e os seguintes', lista() === '01-04 15:00 A,01-11 16:00 A', lista());
await p.click('#toast button');
await calma(p);
ok('desfaz', lista().split(',').length === 5, lista());
await abre('2027-02-08', false);
await p.selectOption('[data-sit]', 'Cancelado');
ok('na ficha, pergunta antes de cancelar', (await T('#sitq').isVisible()) && !lista().includes('C'));
await foto(p, 'ficha');
await p.click('[data-cancela="1"]');
await calma(p);
ok(
  'cancela este e os seguintes',
  /02-08 16:00 C,02-22 16:00 C,03-01 16:00 C$/.test(lista()) && /3 atendimentos cancelados/.test(await T('#ferro').textContent()),
  lista(),
);
await p.click('.x');
// limite de horas
sql(
  `insert into registros(colecao,id,dados) select 'atendimentos','h'||g,dados||jsonb_build_object('data','2027-05-03','duracao',60,'hora',(7+g)||':00') from registros, generate_series(3,8) g where id='fora'`,
);
await t.recarrega(p);
await p.click('#acao button');
await p.selectOption('#c_clinica', 'Canoas');
await p.selectOption('#c_estagiario', 'e1');
await p.fill('#c_data', '2027-05-03');
await T('#c_data').dispatchEvent('change');
ok(
  'avisa o limite de horas, sem impedir',
  /^Um passa do limite de 6 h por dia em 03\/05\.$/.test(await T('#r_limite').textContent()) && (await T('#ok').isEnabled()),
);
ok('e o término, em um atendimento só', /passa do término previsto/.test(await T('.avd').textContent()));
await p.click('.x');
// alta do paciente
await p.evaluate(async () =>
  (await import('/telas/formulario.js?' + document.querySelector('script[src^="app.js"]').getAttribute('src').split('?')[1])).abreFormulario('pacientes', 'p1'),
);
await p.selectOption('#c_status', 'Alta');
if (!(await T('#c_psicologo').inputValue())) await p.fill('#c_psicologo', 'Volmir Baez');
await salva();
ok(
  'a alta pede confirmação',
  /Os 2 atendimentos que ainda não aconteceram serão cancelados/.test(await T('#ferro').textContent()) &&
    sql("select dados->>'status' from registros where id='p1'") === 'Em tratamento',
);
await salva();
ok('confirmada, cancela os futuros', sql("select dados->>'status' from registros where id='p1'") === 'Alta' && !lista().includes('A'), lista());
await t.termina();
