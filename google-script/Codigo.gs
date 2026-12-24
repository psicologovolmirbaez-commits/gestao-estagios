/**
 * Envio de trabalhos dos estagiários para o Google Drive.
 * 1. Execute a função "configurar" uma vez. O código da turma aparece no registro de execução.
 * 2. Implante como app da Web: executar como "Eu", acesso "Qualquer pessoa".
 */
const LIMITE_MB = 10;
const MAX_POR_DIA = 100; // proteção contra envios em massa
const CLINICAS = ['Cachoeirinha', 'Canoas'];
const TIPOS = ['Estágio básico', 'Estágio específico'];
const EXTENSOES = ['pdf', 'doc', 'docx', 'odt'];
const COLUNAS = ['Recebido em', 'Clínica', 'Estagiário', 'E-mail', 'Tipo de estágio', 'Título', 'Arquivo', 'Situação', 'Nota', 'Comentários'];

function configurar() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('PASTA')) {
    const pasta = DriveApp.createFolder('Trabalhos de Estágio');
    p.setProperty('PASTA', pasta.getId());
  }
  if (!p.getProperty('PLANILHA')) {
    const ss = SpreadsheetApp.create('Avaliação dos trabalhos');
    const aba = ss.getSheets()[0].setName('Trabalhos');
    aba.appendRow(COLUNAS);
    aba.setFrozenRows(1);
    aba.getRange(1, 1, 1, COLUNAS.length).setFontWeight('bold');
    aba.getRange('H2:H').setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList(['A avaliar', 'Em avaliação', 'Devolvido', 'Avaliado'], true).build());
    DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(p.getProperty('PASTA')));
    p.setProperty('PLANILHA', ss.getId());
  }
  if (!p.getProperty('CODIGO')) novoCodigo();
  mostrarDados();
}

/** Execute para trocar o código da turma. O anterior deixa de funcionar. */
function novoCodigo() {
  const codigo = Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
  PropertiesService.getScriptProperties().setProperty('CODIGO', codigo);
  console.log('Código da turma: ' + codigo);
}

function mostrarDados() {
  const p = PropertiesService.getScriptProperties();
  console.log('Código da turma: ' + p.getProperty('CODIGO'));
  console.log('Pasta: ' + DriveApp.getFolderById(p.getProperty('PASTA')).getUrl());
  console.log('Planilha: ' + SpreadsheetApp.openById(p.getProperty('PLANILHA')).getUrl());
}

function doGet() {
  return HtmlService.createHtmlOutput(PAGINA)
    .setTitle('Enviar trabalho de estágio')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Chamada pela página. Devolve {ok, msg}. */
function receber(f) {
  const erro = msg => ({ ok: false, msg: msg });
  const p = PropertiesService.getScriptProperties();
  const txt = (v, n) => String(v || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  if (!p.getProperty('PASTA') || !p.getProperty('CODIGO')) return erro('O envio ainda não foi configurado. Avise o responsável.');
  if (txt(f.codigo, 20).toUpperCase() !== p.getProperty('CODIGO')) return erro('O código da turma não confere.');
  const nome = txt(f.nome, 80), email = txt(f.email, 120).toLowerCase(), titulo = txt(f.titulo, 120);
  if (!nome || !titulo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro('Preencha nome, e-mail e título.');
  if (CLINICAS.indexOf(f.clinica) < 0 || TIPOS.indexOf(f.tipo) < 0) return erro('Escolha a clínica e o tipo de estágio.');
  const arq = f.arquivo;
  if (!arq || typeof arq.getBytes !== 'function' || !arq.getName()) return erro('Escolha um arquivo.');
  const ext = arq.getName().split('.').pop().toLowerCase();
  if (EXTENSOES.indexOf(ext) < 0) return erro('Envie o arquivo em PDF ou Word.');
  const tam = arq.getBytes().length;
  if (!tam) return erro('O arquivo está vazio.');
  if (tam > LIMITE_MB * 1024 * 1024) return erro('O arquivo passa de ' + LIMITE_MB + ' MB.');

  const trava = LockService.getScriptLock();
  if (!trava.tryLock(20000)) return erro('Muitos envios ao mesmo tempo. Tente de novo em um minuto.');
  try {
    const agora = new Date();
    const dia = Utilities.formatDate(agora, 'America/Sao_Paulo', 'yyyy-MM-dd');
    const conta = (p.getProperty('CONTA') || '').split('|');
    const n = conta[0] === dia ? Number(conta[1]) : 0;
    if (n >= MAX_POR_DIA) return erro('O limite de envios de hoje foi atingido. Tente amanhã.');
    const limpo = s => s.replace(/[\\/:*?"<>|]/g, '-');
    const raiz = DriveApp.getFolderById(p.getProperty('PASTA'));
    const clinica = pasta_(p, 'C_' + f.clinica, raiz, f.clinica);
    const destino = pasta_(p, 'E_' + f.clinica + '_' + email, clinica, limpo(nome) + ' (' + email + ')');
    const file = destino.createFile(arq).setName(dia + ' - ' + limpo(titulo) + '.' + ext);
    // Apóstrofo impede que um texto digitado vire fórmula na planilha.
    const cel = s => /^[=+\-@']/.test(s) ? "'" + s : s;
    SpreadsheetApp.openById(p.getProperty('PLANILHA')).getSheetByName('Trabalhos')
      .appendRow([agora, f.clinica, cel(nome), cel(email), f.tipo, cel(titulo), file.getUrl(), 'A avaliar', '', '']);
    p.setProperty('CONTA', dia + '|' + (n + 1));
    return { ok: true, msg: 'Trabalho recebido. Obrigado, ' + nome.split(' ')[0] + '!' };
  } catch (e) {
    console.error(e);
    return erro('Não foi possível salvar o arquivo. Tente de novo em alguns minutos.');
  } finally {
    trava.releaseLock();
  }
}

function pasta_(p, chave, mae, nome) {
  const id = p.getProperty(chave);
  if (id) {
    try {
      const x = DriveApp.getFolderById(id);
      if (!x.isTrashed()) return x;
    } catch (e) { /* pasta apagada: cria outra */ }
  }
  const nova = mae.createFolder(nome);
  p.setProperty(chave, nova.getId());
  return nova;
}

const opcoes_ = l => '<option value="">Escolher</option>' + l.map(x => '<option>' + x + '</option>').join('');
const PAGINA = `<!DOCTYPE html><html lang="pt-BR"><head><base target="_top"><style>
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#10292f;background:#fff}
header{background:#0d4754;color:#fff;padding:22px 16px}header>*,form{max-width:620px;margin:0 auto}h1{font-size:28px;line-height:1.15}p{margin:4px 0}
form{padding:22px 16px;display:grid;gap:14px}label{font-weight:600}input,select{display:block;width:100%;min-height:46px;margin-top:5px;padding:9px 12px;font:inherit;font-weight:400;border:1px solid #9db3b7;border-radius:9px;background:#fff}
small{font-weight:400;color:#52686e}button{min-height:48px;border:0;border-radius:9px;background:#0d4754;color:#fff;font:inherit;font-weight:700}button:disabled{opacity:.6}
:focus-visible{outline:3px solid #f2a63b;outline-offset:2px}#msg{font-weight:600}.aviso{background:#fde9e0;padding:12px;border-radius:9px}</style></head><body>
<header><h1>Enviar trabalho de estágio</h1><p>PDF ou Word, com até ${LIMITE_MB} MB</p></header>
<form id="f"><p class="aviso">Não escreva nomes nem dados que identifiquem pacientes. Use iniciais fictícias.</p>
<label>Código da turma<input name="codigo" required maxlength="20" autocomplete="off"></label>
<label>Nome completo<input name="nome" required maxlength="80" autocomplete="name"></label>
<label>E-mail<input name="email" type="email" required maxlength="120" autocomplete="email"><small>Use sempre o mesmo, para seus trabalhos ficarem juntos.</small></label>
<label>Clínica<select name="clinica" required>${opcoes_(CLINICAS)}</select></label>
<label>Tipo de estágio<select name="tipo" required>${opcoes_(TIPOS)}</select></label>
<label>Título do trabalho<input name="titulo" required maxlength="120"></label>
<label>Arquivo<input name="arquivo" id="a" type="file" required accept=".pdf,.doc,.docx,.odt"></label>
<div id="msg" role="status"></div><button id="b">Enviar trabalho</button></form>
<script>
var f=document.getElementById('f'),b=document.getElementById('b'),m=document.getElementById('msg'),a=document.getElementById('a');
function fim(t,ok){m.textContent=t;m.style.color=ok?'#0a6b3d':'#b3261e';b.disabled=false;b.textContent='Enviar trabalho';if(ok){a.value='';f.titulo.value=''}}
f.addEventListener('submit',function(e){e.preventDefault();var x=a.files[0];
if(x&&x.size>${LIMITE_MB}*1048576){fim('O arquivo passa de ${LIMITE_MB} MB.',false);return}
b.disabled=true;b.textContent='Enviando…';m.textContent='';
google.script.run.withSuccessHandler(function(r){fim(r.msg,r.ok)}).withFailureHandler(function(){fim('O envio falhou. Verifique a internet e tente de novo.',false)}).receber(f)});
</script></body></html>`;
