// Avisos que não impedem: mudar a clínica com compromissos marcados na antiga, e registros ou atendimento antes do início do estágio.
import { celular, iniciar } from './apoio.js';

const t = await iniciar('mudancas-estagio', 'pendencias.sql'),
  { ok, sql, calma, vai, foto } = t;
sql(`insert into registros(colecao,id,dados) values
 ('atendimentos','v1','{"clinica":"Canoas","paciente":"p6","estagiario":"e1","data":"2027-01-05","hora":"14:00","duracao":50,"psicologo":"Volmir Baez","participa":false,"situacao":"Agendado","obs":""}')`);
sql(`update registros set dados=dados||'{"data":"2027-01-07"}' where id='s1'`);
const a = await t.abre('adm', 'estagiarios', { cel: celular }),
  aviso = async (q, janela = '#dlg') => ((await a.locator(`${janela} .f:has(${q}) > .avd`).count()) ? a.innerText(`${janela} .f:has(${q}) > .avd`) : '');
const ficha = async () => {
  await a.evaluate(async () => (await import(document.querySelector('[href^="telas/ficha.js"]').href)).abreFicha('estagiarios', 'e1'));
  await calma(a);
};
await ficha();
await a.click('#dlg [data-edit]');
ok('sem mudança, sem aviso', !(await aviso('#c_clinica')) && !(await aviso('#c_inicio')));
await a.selectOption('#c_clinica', 'Cachoeirinha');
const m = await aviso('#c_clinica');
ok('a clínica nova avisa do que ficou na antiga', /1 supervisão em Canoas de hoje em diante\. O próximo é em \d\d\/\d\d\/\d{4}\. Continuam lá/.test(m), m);
await a.fill('#c_inicio', '2026-12-20');
await a.locator('#c_inicio').dispatchEvent('change');
const n = await aviso('#c_inicio');
ok('o início novo avisa dos registros anteriores', /^Há \d+ registros de horas e \d+ atendimentos realizados antes desta data\. O primeiro é de /.test(n), n);
await a.locator('#c_clinica').scrollIntoViewIfNeeded();
await foto(a, '1-ficha');
await a.click('#ok');
await calma(a);
ok('e salva assim mesmo', sql(`select dados->>'clinica'||(dados->>'inicio') from privado.fichas where id='e1'`) === 'Cachoeirinha2026-12-20');

// O aluno informa um início depois do que já registrou: o aviso aparece para quem confere.
sql(`select t_muda('e1','{"novoInicio":"2026-12-22","novoFim":"2027-06-30","novoMeta":120,"novoSemanal":12,"novoDias":["Terça","Quinta"],"mudou":"2026-12-28"}')`);
await t.recarrega(a);
await ficha();
ok('a conferência avisa', /Registros antes do início\. Há /.test(await a.innerText('#dlg .cf')), await a.innerText('#dlg'));
await foto(a, '2-conferencia');
await a.click('#dlg [data-corrige]');
ok('"Corrigir" também', /^Há /.test(await aviso('#t_inicio', '#dlg2')));
await foto(a, '3-corrigir');
await a.fill('#t_inicio', '2026-08-03');
await a.locator('#t_inicio').dispatchEvent('change');
ok('e o aviso sai com a data certa', !(await aviso('#t_inicio', '#dlg2')));
await a.click('#dlg2 .act [data-volta]');
await a.click('#dlg .x');

await vai(a, 'atendimentos');
await a.click('#acao button');
await a.selectOption('#c_clinica', 'Cachoeirinha');
await a.selectOption('#c_estagiario', 'e1');
await a.fill('#c_data', '2026-12-15');
await a.locator('#c_data').dispatchEvent('change');
ok('atendimento antes do início avisa', /anterior ao início do estágio, 20\/12\/2026/.test(await aviso('#c_estagiario')), await aviso('#c_estagiario'));
await foto(a, '4-atendimento');
await t.termina();
