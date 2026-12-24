/**
 * Guarda e entrega os arquivos do sistema no Google Drive e envia os convites por e-mail.
 * Só atende pedidos com a chave secreta, que fica no servidor do Supabase. Não tem página.
 *
 * Instalação: veja o README. Execute "configurar" uma vez; a chave aparece no registro de execução.
 * O acesso ao Drive é só aos arquivos criados por este script (escopo drive.file).
 */
const RAIZ = 'Gestão de Estágios';
const PREFIXO_CONVITE = 'https://psicologovolmirbaez-commits.github.io/gestao-estagios/#convite=';
const PASTA = 'application/vnd.google-apps.folder';

function configurar() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('CHAVE')) p.setProperty('CHAVE', gerarChave_());
  pasta_(['Relatórios']); pasta_(['Materiais de estudo']); pasta_(['Cópias de segurança']);
  console.log('Chave secreta (cole só no painel do Supabase): ' + p.getProperty('CHAVE'));
}

/** Execute para trocar a chave. A anterior deixa de funcionar na hora. */
function trocarChave() {
  const c = gerarChave_();
  PropertiesService.getScriptProperties().setProperty('CHAVE', c);
  console.log('Chave secreta nova: ' + c);
}
function gerarChave_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function doPost(e) {
  const responder = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  try {
    const d = JSON.parse(e.postData.contents);
    if (!confere_(d.chave)) return responder({ ok: false, erro: 'recusado' });
    if (d.acao === 'guardar') return responder({ ok: true, id: guardar_(d) });
    if (d.acao === 'ler') return responder({ ok: true, dados: ler_(d.id) });
    if (d.acao === 'lixeira') { d.ids.forEach(id => Drive.Files.update({ trashed: true }, id)); return responder({ ok: true }); }
    if (d.acao === 'email') { convite_(d.para, d.link); return responder({ ok: true }); }
    if (d.acao === 'situacao') return responder({ ok: true });
    return responder({ ok: false, erro: 'pedido' });
  } catch (err) {
    console.error(err);
    return responder({ ok: false, erro: 'falha' });
  }
}

// Compara resumos, para o tempo de resposta não dar pistas da chave.
function confere_(chave) {
  const certa = PropertiesService.getScriptProperties().getProperty('CHAVE');
  if (!certa || typeof chave !== 'string') return false;
  const r = s => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s), a = r(chave), b = r(certa);
  let dif = 0;
  for (let i = 0; i < b.length; i++) dif |= a[i] ^ b[i];
  return dif === 0;
}

function guardar_(d) {
  const mae = pasta_(d.caminho);
  const blob = Utilities.newBlob(Utilities.base64Decode(d.dados), d.mime, d.nome);
  return Drive.Files.create({ name: d.nome, parents: [mae] }, blob, { fields: 'id' }).id;
}

function ler_(id) {
  if (!/^[\w-]{10,200}$/.test(id)) throw new Error('id');
  const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '?alt=media',
    { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
  return Utilities.base64Encode(r.getContent());
}

/** Acha a pasta do caminho dentro da raiz e cria o que faltar. */
function pasta_(caminho) {
  const p = PropertiesService.getScriptProperties(), trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    let mae = null, chave = 'P';
    [RAIZ].concat(caminho).forEach(nome => {
      chave += '/' + nome;
      const curta = 'P_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, chave, Utilities.Charset.UTF_8));
      let id = p.getProperty(curta);
      if (id) {
        try { if (Drive.Files.get(id, { fields: 'trashed' }).trashed) id = null; } catch (e) { id = null; }
      }
      if (!id) {
        const nova = { name: nome, mimeType: PASTA };
        if (mae) nova.parents = [mae];
        id = Drive.Files.create(nova, null, { fields: 'id' }).id;
        p.setProperty(curta, id);
      }
      mae = id;
    });
    return mae;
  } finally {
    trava.releaseLock();
  }
}

function convite_(para, link) {
  if (typeof link !== 'string' || link.indexOf(PREFIXO_CONVITE) !== 0 || !/^[0-9a-f]{64}$/.test(link.slice(PREFIXO_CONVITE.length))) throw new Error('link');
  if (!/^[^\s@<>",;]+@[^\s@<>",;]+$/.test(para)) throw new Error('email');
  const texto = 'Olá!\n\nVocê foi convidado para o sistema de Gestão de Estágios do psicólogo Volmir Baez.\n\n' +
    'Abra o link e entre com esta conta Google (' + para + ') para fazer seu cadastro:\n' + link + '\n\n' +
    'O link vale 7 dias e só pode ser usado uma vez. Não encaminhe esta mensagem.\n\nSe você não esperava este convite, ignore este e-mail.';
  MailApp.sendEmail({ to: para, subject: 'Convite para o sistema de Gestão de Estágios', body: texto, name: 'Gestão de Estágios' });
}
