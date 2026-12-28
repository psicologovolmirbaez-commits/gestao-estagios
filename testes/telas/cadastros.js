// Pacientes, faculdades, reuniões, estudos, cópia de segurança e exemplo.
import { iniciar } from './apoio.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'copia-')),
  tmp = (n) => path.join(pasta, n);

const t = await iniciar('cadastros', 'cadastros.sql');
const { url, psql, sql, rpc, ok, calma, abre, recarrega, foto } = t,
  dado = t.cadastro;
const p = await abre('adm', 'pacientes'),
  T = (x) => p.locator(x),
  esp = () => calma(p),
  erro = () => T('#ferro').textContent(),
  vai = (tela) => t.vai(p, tela);
// paciente: novo, edição, transferência
await p.click('#acao button');
await p.fill('#c_nome', 'Pnovo');
await p.selectOption('#c_clinica', 'Canoas');
await p.fill('#c_inicio', '2026-01-01');
await p.click('#ok');
await esp();
const pid = sql("select id from registros where dados->>'nome'='Pnovo'");
ok('inclui paciente', !!pid && dado('pacientes', pid).status === 'Em tratamento');
await p.click('tbody tr:has-text("Pnovo")');
await p.click('[data-transf]');
await p.click('#ftransf #ok');
await esp();
ok('transfere', dado('pacientes', pid).clinica === 'Cachoeirinha' && /Transferências/.test(await T('#dlg').innerText()));
await p.click('[data-edit]');
await p.fill('#c_obs', 'oi');
await p.click('#ok');
await esp();
ok('edita depois de transferir, sem perder a transferência', dado('pacientes', pid).obs === 'oi' && dado('pacientes', pid).transferencias.length === 1);
await p.click('tbody tr:has-text("Pnovo")');
await p.click('[data-edit]');
psql(`update registros set dados=dados||'{"obs":"outro"}',atualizado_em=clock_timestamp() where id='${pid}'`);
await p.click('#exc');
await p.click('#exc');
await esp();
ok('excluir com a tela desatualizada é recusado', !!dado('pacientes', pid) && /mudou depois/.test(await T('#toast').textContent()));
await p.click('.x');
await t.recarrega(p);
await p.click('tbody tr:has-text("Pnovo")');
await p.click('[data-edit]');
await p.click('#exc');
await p.click('#exc');
await esp();
ok('exclui', !dado('pacientes', pid));
await p.click('#toast button');
await esp();
ok('desfaz', dado('pacientes', pid)?.obs === 'outro' && (await T('tbody tr:has-text("Pnovo")').count()) === 1);
// faculdade, reunião, estudos
await vai('faculdades');
await p.click('#acao button');
await p.fill('#c_nome', 'Fac');
await p.click('#ok');
await esp();
ok('inclui faculdade', sql("select count(*) from registros where colecao='faculdades' and id<>'f1'") === '1');
await vai('reunioes');
await p.click('#acao button');
await p.selectOption('#c_clinica', 'Canoas');
await p.fill('#c_data', '2040-01-05');
await p.fill('#c_pauta', 'x');
await p.locator('#c_presentes input').first().check();
await p.click('#ok');
await esp();
ok('inclui reunião com presente', sql("select jsonb_array_length(dados->'presentes') from registros where colecao='reunioes'") === '1');
await vai('estudos');
const sg = T('[data-sug]');
if (await sg.count()) {
  await sg.first().click();
  await esp();
  await esp();
}
ok('sugestões de estudo', sql("select count(*) from registros where colecao='estudos'") === '5');
await p.click('#acao button:not(#pv)');
await p.fill('#c_titulo', 'Meu');
await p.click('#ok');
await esp();
ok('inclui material', sql("select count(*) from registros where colecao='estudos'") === '6');
// estagiário: ficha, autorização e recusa
await vai('estagiarios');
await p.click('tbody tr:has-text("Dois")');
await p.click('[data-edit]');
await p.selectOption('#c_faculdade', { label: 'Fac' });
await p.click('#ok');
await esp();
ok('edita ficha', !!dado('estagiarios', 'e2').faculdade);
await p.click('tbody tr:has-text("Dois")');
await p.click('[data-edit]');
await p.selectOption('#c_faculdade', '');
await p.click('#ok');
await esp();
ok('ficha sem faculdade não é salva', (await T('#c_faculdade').count()) === 1 && !!dado('estagiarios', 'e2').faculdade);
await p.click('.x');
await vai('faculdades');
await p.click('tbody tr:has-text("Fac")');
await p.click('[data-edit]');
await p.click('#exc');
await p.click('#exc');
await esp();
{
  const m = await T('#toast').textContent();
  ok('faculdade em uso não é excluída', sql("select count(*) from registros where colecao='faculdades' and id<>'f1'") === '1' && /tem 1 estagiário/.test(m));
}
await p.click('.x');
psql(
  `insert into registros(colecao,id,dados) select 'estagiarios',i,jsonb_build_object('nome',n,'email',i||'@x.com','status','Aguardando autorização','clinica','Canoas','tipo','Estágio básico') from (values('w1','Wum'),('w2','Wdois')) x(i,n)`,
);
await p.goto(url + '/index.html#convites');
await t.recarrega(p);
await p.click('[data-autoriza=w1]');
await esp();
ok('autoriza', dado('estagiarios', 'w1').status === 'Ativo');
await p.click('[data-recusa=w2]');
await t.calma(p);
if (dado('estagiarios', 'w2')) await p.click('[data-recusa=w2]');
await esp();
ok('recusa', !dado('estagiarios', 'w2'));
// horários de supervisão
await vai('supervisoes');
await p.click('[data-suph]');
await esp();
await p.fill('[name=fim]', '12:00');
await p.click('#dlg button.pri');
await esp();
ok('horários de supervisão', dado('config', 'supervisao')?.fim === '12:00');
// histórico e cópia
await vai('historico');
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#copiar')]);
await dl.saveAs(tmp('copia.json'));
ok('baixa a cópia', true);
psql(`delete from registros where id='${pid}'`);
psql(`update registros set dados=dados||'{"nome":"Trocado"}' where id='p1'`);
await p.setInputFiles('#arqcopia', tmp('copia.json'));
await esp();
await p.click('#restaura');
await esp();
await esp();
ok('restaura a cópia', !!dado('pacientes', pid) && dado('pacientes', 'p1').nome === 'Pum');
const j = JSON.parse(fs.readFileSync(tmp('copia.json')));
j.registros.find((r) => r.id === 'p1').dados.inicio = 'ontem';
j.registros.find((r) => r.id === 'p2').dados.nome = 'Não pode';
fs.writeFileSync(tmp('ruim.json'), JSON.stringify(j));
await p.setInputFiles('#arqcopia', tmp('ruim.json'));
await esp();
await p.click('#restaura');
await esp();
ok('cópia com erro não muda nada', dado('pacientes', 'p2').nome === 'Pdois' && /Nada foi restaurado/.test(await T('#toast').textContent()));
await p.keyboard.press('Escape');
// exemplo continua só na memória
psql('delete from registros');
const n0 = sql('select count(*) from historico');
await p.goto(url + '/index.html#semana');
await t.recarrega(p);
const dm = T('[data-demo]');
if (await dm.count()) {
  await dm.first().click();
  await esp();
  await vai('pacientes');
  await p.locator('tbody tr').first().click();
  const nn = await T('#dt').textContent();
  await p.click('[data-edit]');
  await p.click('#exc');
  await p.click('#exc');
  await esp();
  ok('exemplo: exclui na memória', (await p.locator('tbody tr', { hasText: nn }).count()) === 0);
  await p.click('#toast button');
  await esp();
  ok('exemplo: desfaz', (await p.locator('tbody tr', { hasText: nn }).count()) === 1);
  ok('exemplo não grava no banco', sql('select count(*) from historico') === n0);
} else ok('exemplo disponível', false);
await t.termina();
