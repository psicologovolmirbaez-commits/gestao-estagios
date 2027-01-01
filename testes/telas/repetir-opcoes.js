// Outras repetições: a cada duas semanas, todo mês e vários dias por semana, com e sem estagiário.
import { celular, iniciar } from './apoio.js';

const t = await iniciar('repetir-opcoes', 'cadastros.sql');
const { sql, ok, calma, foto } = t;
sql(`update registros set dados=dados||'{"dias":["Segunda","Quarta","Sexta"],"inicio":"2026-08-03","fim":"2027-06-30"}' where colecao='estagiarios' and id='e1';
insert into registros(colecao,id,dados) values('atendimentos','fora','{"clinica":"Canoas","paciente":"p2","estagiario":"e1","data":"2027-01-18","hora":"15:00","duracao":50,"psicologo":"Volmir Baez","participa":false,"situacao":"Agendado","obs":"","serie":""}')`);
const p = await t.abre('adm', 'atendimentos', { cel: celular, w: 1366, h: 900 }),
  T = x => p.locator(x),
  texto = async x => (await T(x).textContent()).trim(),
  datas = () => p.evaluate(() => [...document.querySelectorAll('[data-data]')].map(i => i.closest('label').innerText.trim()).join()),
  dias = () => p.evaluate(() => [...document.querySelectorAll('[data-dia]:checked')].map(i => i.dataset.dia).join()),
  serie = x =>
    sql(
      `select string_agg(right(dados->>'data',5)||' '||(dados->>'hora'),',' order by dados->>'data') from registros where colecao='atendimentos' and dados->>'serie' like '${x}%'`,
    ),
  sobra = async nome =>
    ok(
      'sem rolagem para o lado: ' + nome,
      (await t.sobra(p)) <= 0 &&
        (await p.evaluate(() => document.querySelector('#dlg').scrollWidth <= document.querySelector('#dlg').clientWidth)) &&
        (await p.evaluate(() => [...document.querySelectorAll('.datas label')].every(l => l.scrollWidth <= l.clientWidth))),
    ),
  retrato = async nome => {
    if (celular) await T('#r_datas').scrollIntoViewIfNeeded();
    await foto(p, nome);
  },
  salva = async () => {
    await p.click('#ok');
    await calma(p);
  },
  novo = async hora => {
    await p.click('#acao button');
    await p.selectOption('#c_clinica', 'Canoas');
    await p.selectOption('#c_paciente', 'p1');
    await p.fill('#c_hora', hora);
  };
await novo('15:00');
await p.fill('#c_data', '');
await p.selectOption('#r_rep', 'dias');
ok('sem data, nenhum dia vem marcado', (await dias()) === '' && !(await T('#r_datas').isVisible()));
await p.fill('#c_data', '2027-01-04');
await p.selectOption('#c_estagiario', 'e1');
await p.selectOption('#r_rep', '14');
ok('quinzenal: 7 datas', (await datas()) === '04/01,18/01,01/02,15/02,01/03,15/03,29/03', await datas());
ok('título e conflito', (await texto('#r_tit')) === 'Segundas-feiras alternadas, às 15:00' && (await texto('#ok')) === 'Marcar 6 atendimentos');
ok('sem a escolha dos dias', !(await T('#r_dias').isVisible()));
await sobra('quinzenal');
await retrato('quinzenal');
await p.selectOption('#r_rep', 'mes');
ok('mensal: a posição no mês', (await datas()) === '04/01,01/02,01/03,05/04,03/05,07/06' && (await T('#r_ate').inputValue()) === '2027-07-04', await datas());
ok(
  'diz qual é',
  (await texto('#r_rep [value=mes]')) === 'Todo mês, na primeira segunda' && (await texto('#r_tit')) === 'Primeira segunda de cada mês, às 15:00',
);
await sobra('mensal');
await retrato('mensal');
await p.selectOption('#r_rep', 'dias');
ok('vários dias: vêm os do estágio', (await dias()) === 'Segunda,Quarta,Sexta' && (await texto('#r_dias em')) === 'Já vêm marcados os dias de estágio de Um.');
ok(
  '4 semanas, com o dia em cada data',
  (await T('[data-data]').count()) === 12 && /^seg 04\/01,qua 06\/01,sex 08\/01/.test(await datas()) && (await texto('#ok')) === 'Marcar 11 atendimentos',
);
ok('título e prazo de 2 meses', (await texto('#r_tit')) === 'Segundas, quartas e sextas, às 15:00' && (await T('#r_ate').getAttribute('max')) === '2027-03-04');
await sobra('vários dias');
await retrato('dias');
await p.check('[data-dia="Terça"]');
ok('avisa o dia que não é de estágio', (await texto('#r_dias .avd')) === 'Um tem estágio às segundas, quartas e sextas.' && !(await T('.fcol .avd').count()));
await p.uncheck('[data-dia="Terça"]');
await p.uncheck('[data-dia="Quarta"]');
await p.fill('#r_ate', '2027-01-15');
await T('#r_ate').dispatchEvent('change');
await salva();
ok('marca com o próprio código', serie('d') === '01-04 15:00,01-08 15:00,01-11 15:00,01-15 15:00', serie('d'));
// mudar este e os seguintes
await p.evaluate(async id => {
  const v = document.querySelector('script[src^="app.js"]').getAttribute('src').split('?')[1];
  (await import('/telas/formulario.js?' + v)).abreFormulario('atendimentos', id);
}, sql("select id from registros where dados->>'serie' like 'd%' and dados->>'data'='2027-01-08'"));
await calma(p);
ok('explica que a data é só deste', /A data só muda em “Só este”/.test(await texto('.serie')) && (await T('#c_data').isEnabled()));
await p.fill('#c_data', '2027-01-07');
await p.click('[data-toda="1"]');
ok(
  'para os seguintes, a data trava e volta',
  (await T('#c_data').isDisabled()) && (await T('#c_data').inputValue()) === '2027-01-08' && !(await T('.fcol .avd').count()),
);
await foto(p, 'editar');
await p.fill('#c_hora', '16:00');
await salva();
ok('o horário muda nos seguintes', serie('d') === '01-04 15:00,01-08 16:00,01-11 16:00,01-15 16:00', serie('d'));
// só o psicólogo
await novo('09:00');
await p.fill('#c_data', '2027-02-02');
await p.selectOption('#r_rep', 'dias');
ok(
  'sem estagiário, vem o dia da data e a pessoa marca os outros',
  (await dias()) === 'Terça' && /Marque os dias/.test(await texto('#r_dias em')) && !(await T('#r_dias .avd').count()),
);
await p.uncheck('[data-dia="Terça"]');
ok('sem dias, nada a marcar', !(await T('#r_datas').isVisible()) && (await T('#ok').isDisabled()));
await p.check('[data-dia="Segunda"]');
await p.check('[data-dia="Quinta"]');
ok('começa no primeiro dia escolhido', /^qui 04\/02,seg 08\/02/.test(await datas()) && (await texto('#ok')) === 'Marcar 8 atendimentos', await datas());
await retrato('psicologo');
await p.uncheck('[data-dia="Segunda"]');
await p.fill('#r_ate', '2027-02-11');
await T('#r_ate').dispatchEvent('change');
await salva();
ok('um dia só é repetição comum', serie('r') === '02-04 09:00,02-11 09:00', serie('r'));
// mover para trás: o que já teria acontecido vira Realizado, com um aviso antes
const abre = async (x, data) => {
  await p.evaluate(
    async id => {
      const v = document.querySelector('script[src^="app.js"]').getAttribute('src').split('?')[1];
      (await import('/telas/formulario.js?' + v)).abreFormulario('atendimentos', id);
    },
    sql(`select id from registros where colecao='atendimentos' and dados->>'data'='${x}' and dados->>'serie' like 'r%'`),
  );
  await calma(p);
  await p.click('[data-toda="1"]');
  await p.fill('#c_data', data);
  await T('#c_data').dispatchEvent('change');
};
await abre('2027-02-04', '2026-12-24');
await salva();
ok(
  'um só, sem aluno',
  (await texto('#ferro')) === '1 atendimento passará a Realizado.' && (await texto('#ok')) === 'Confirmar e salvar',
  await texto('#ferro'),
);
ok('nada foi salvo ainda', serie('r') === '02-04 09:00,02-11 09:00');
await salva();
ok('a confirmação salva', serie('r') === '12-24 09:00,12-31 09:00', serie('r'));
sql("delete from registros where colecao='atendimentos' and dados->>'serie' like 'r%'");
await t.recarrega(p);
await novo('11:00');
await p.fill('#c_data', '2027-01-11');
await p.selectOption('#c_estagiario', 'e1');
await p.selectOption('#r_rep', '7');
await p.fill('#r_ate', '2027-02-01');
await T('#r_ate').dispatchEvent('change');
await salva();
await abre('2027-01-11', '2026-12-14');
ok('antes de salvar, o botão é o de sempre', (await texto('#ok')) === 'Salvar 4 atendimentos');
await salva();
ok('conta só os que já passaram', (await texto('#ferro')) === '3 atendimentos passarão a Realizado e contarão nas horas do aluno.', await texto('#ferro'));
await foto(p, 'passado');
await sobra('aviso de Realizado');
await p.fill('#c_data', '2027-01-04');
await T('#c_data').dispatchEvent('change');
ok('mudar a data desfaz o pedido', (await texto('#ok')) === 'Salvar 4 atendimentos' && !(await T('#ferro').isVisible()));
await p.fill('#c_data', '2026-12-14');
await T('#c_data').dispatchEvent('change');
await salva();
ok('e volta a pedir', (await texto('#ok')) === 'Confirmar e salvar' && serie('r').startsWith('01-11'), serie('r'));
await salva();
ok('salva os quatro', serie('r') === '12-14 11:00,12-21 11:00,12-28 11:00,01-04 11:00', serie('r'));
await t.termina();
