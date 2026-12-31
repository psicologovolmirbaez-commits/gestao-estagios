// Avisos por e-mail de ponta a ponta: banco, função "avisos" e script do Google de verdade. O envio é imitado: nenhum e-mail sai.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { iniciar } from './apoio.js';
import { CHAVE } from './servidor-local.js';

const t = await iniciar('avisos-email', 'fluxo.sql', { comServidor: 'avisos' });
const { sql, rpc, ok } = t,
  url = t.servidor.url + '/avisos';
const roda = promisify(execFile);
const script = async o =>
  JSON.parse((await roda('node', [path.join(import.meta.dirname, 'script-google.js'), JSON.stringify({ url, chave: CHAVE, ...o })])).stdout);
const agora = () => sql('update privado.avisos set proxima = now()'); // adianta a nova tentativa
const fila = () => +sql('select count(*) from privado.avisos');
const faz = (quem, n, a) => {
  const r = rpc(quem, n, a);
  if (r.error) throw new Error(n + ': ' + r.error.message);
  return r.data;
};
sql("update privado.ajustes set ligado = true where chave = 'avisos_email'");
const su = o => ({
  clinica: 'Canoas',
  estagiario: 'e1',
  data: '2027-01-05',
  hora: '14:00',
  duracao: 50,
  forma: 'Presencial',
  situacao: 'Confirmada',
  obs: '',
  resposta: '',
  ...o,
});
const marca = (id, o) => faz('adm@x.com', 'supervisao_salvar', { p_id: id, p_dados: su(o), p_versao: null });

let r = await script({});
ok('fila vazia não envia nada', !r.emails.length && !r.erro, r);
marca('s1');
r = await script({});
ok(
  'supervisão confirmada',
  r.emails.length === 1 &&
    r.emails[0].to === 'e1@x.com' &&
    r.emails[0].subject === 'Supervisão confirmada' &&
    r.emails[0].body ===
      'Olá!\n\nSua supervisão está confirmada para terça-feira, 5/1, às 14h.\n\nhttps://psicologovolmirbaez-commits.github.io/gestao-estagios/#agenda\n\nEsta é uma mensagem automática.',
  r,
);
ok('enviado sai da fila', fila() === 0);

sql(
  `insert into registros (colecao,id,dados) values ('pacientes','p1','{"nome":"Paciente Segredo","clinica":"Canoas","status":"Em tratamento","inicio":"2026-01-01"}')`,
);
for (const [id, hora] of [
  ['a1', '08:00'],
  ['a2', '10:00'],
])
  faz('adm@x.com', 'atendimento_salvar', {
    p_id: id,
    p_dados: {
      clinica: 'Canoas',
      paciente: 'p1',
      estagiario: 'e1',
      data: '2027-01-06',
      hora,
      duracao: 50,
      psicologo: 'Volmir Baez',
      participa: true,
      situacao: 'Agendado',
      obs: '',
    },
    p_versao: null,
  });
faz('e1@x.com', 'supervisao_cancelar', { p_id: 's1', p_versao: sql("select atualizado_em from registros where colecao='supervisoes' and id='s1'") });
faz('e2b@x.com', 'exclusao_pedir', {});
r = await script({});
ok(
  'cada pessoa recebe o seu, e os dois atendimentos viram um e-mail',
  r.emails
    .map(m => m.to + ' ' + m.subject)
    .sort()
    .join('|') === 'adm@x.com Pedido de saída do estágio|adm@x.com Supervisão cancelada pelo estagiário|e1@x.com Mudança na sua agenda',
  r,
);
ok('sem paciente, data ou horário no de atendimento', !/Segredo|p1|\d\/\d|\dh/.test(r.emails.find(m => /agenda/.test(m.subject)).body), r);

marca('s2', { hora: '15:30' });
marca('s3', { estagiario: 'e2', clinica: 'Cachoeirinha', data: '2027-01-07' });
r = await script({ falhaEnvio: 'e1@x.com' });
ok(
  'um envio que falha não impede o outro e fica na fila',
  r.emails.length === 1 && r.emails[0].to === 'e2b@x.com' && r.avisos.length === 1 && !/@/.test(r.avisos[0]) && fila() === 1,
  r,
);
ok('não tenta de novo na hora', !(await script({})).emails.length);
agora();
r = await script({});
ok('na próxima vez, envia', r.emails.length === 1 && /às 15h30\./.test(r.emails[0].body) && fila() === 0, r);

rpc(null, 'falha_registrar', { p_tipo: 'drive' });
r = await script({});
ok('falha do sistema avisa o psicólogo', r.emails.length === 1 && r.emails[0].to === 'adm@x.com' && /#historico/.test(r.emails[0].body), r);

marca('s4', { data: '2027-01-08' });
r = await script({ falhaBaixa: true });
ok('enviou, mas a baixa falhou', r.emails.length === 1 && !!r.erro && fila() === 1, r);
agora();
r = await script({ cache: r.cache });
ok('não envia o mesmo e-mail duas vezes', !r.emails.length && fila() === 0, r);

marca('s5', { data: '2027-01-11' });
r = await script({ quota: 20 });
ok('guarda os últimos envios do dia para os convites', !r.emails.length && fila() === 1, r);
r = await script({ chave: 'errada' });
ok('sem a chave certa, nada é entregue', !r.emails.length && /403/.test(r.erro), r);
for (const enviados of ['1', [1.5], ["1'"]]) {
  const x = await fetch(url, { method: 'POST', headers: { 'X-Script-Chave': CHAVE }, body: JSON.stringify({ enviados }) });
  ok('baixa inválida recusada: ' + JSON.stringify(enviados), x.status === 400, x.status);
}

// Depois do encerramento: o prazo de acesso, em três semanas (28/12 + 21).
await script({});
faz('adm@x.com', 'estagiario_encerrar', {
  p_id: 'e2',
  p_versao: sql("select atualizado_em from privado.fichas where id = 'e2'"),
  p_situacao: 'Concluído',
  p_data: '2026-12-28',
  p_marca: rpc('adm@x.com', 'estagiario_saida', { p_id: 'e2' }).data.marca,
  p_cancelar: [],
  p_apagar: false,
});
r = await script({});
const enc = r.emails.find(m => /encerrado/.test(m.subject));
ok('ao encerrar, diz até quando', enc?.to === 'e2b@x.com' && /Até segunda-feira, 18\/1, você ainda pode/.test(enc.body) && /#meus/.test(enc.body), r);
faz('adm@x.com', 'acesso_salvar', { p_id: 'e2', p_ate: '2027-02-10' });
r = await script({});
ok('a nova data também', r.emails.length === 1 && /agora vai até quarta-feira, 10\/2\./.test(r.emails[0].body), r);
sql("update acessos set ate = '2027-01-02', lembrado = null; delete from privado.avisos");
r = await script({});
ok(
  'na última semana, lembra',
  r.emails.length === 1 && /vai até sábado, 2\/1\. Se ainda faltar/.test(r.emails[0].body) && !(await script({})).emails.length,
  r,
);

// O link do e-mail abre a tela dele, mesmo para quem ainda precisa entrar.
const c = await t.contexto('e1'),
  p = await t.pagina(c);
await p.goto(t.url + '/index.html');
await t.calma(p);
await p.evaluate(() => (localStorage.testeSaiu = 1));
await p.goto('about:blank');
await p.goto(t.url + '/index.html#meus');
await t.calma(p);
ok('sem login, pede para entrar', /Entre com a conta Google/.test(await t.texto(p, '#porta')));
await p.evaluate(() => delete localStorage.testeSaiu);
await p.goto(t.url + '/index.html?code=x'); // a volta do Google vem sem a tela
await t.calma(p);
ok('depois do login, abre a tela do link', p.url().endsWith('/index.html#meus') && /Meus relatórios/.test(await t.texto(p, 'body')), p.url());
await p.goto(t.url + '/index.html?x');
await t.calma(p);
ok('só uma vez', !p.url().includes('#meus'), p.url());
await t.termina();
