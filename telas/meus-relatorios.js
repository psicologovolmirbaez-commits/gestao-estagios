// Relatórios do estagiário: lista, envio e correção.
import { dataBr, iso } from '../base/datas.js?v=85';
import { fecha } from '../base/dialogo.js?v=85';
import { $, esc, ico, toast } from '../base/dom.js?v=85';
import { estado } from '../base/estado.js?v=85';
import { abreDialogo, acoes, aoEnviar, opcoesHtml, SIGLAS } from '../base/formulario.js?v=85';
import { abrir } from './abrir.js?v=85';
import { espera, lido } from './lido.js?v=85';
import {
  anteriores,
  arquivo,
  data,
  dataCurta,
  grupo,
  nota,
  passou,
  porPagina,
  recado,
  secao,
  selo,
  TIPOS_BASICO,
  TIPOS_ESPECIFICO,
  tituloDe,
  VAI,
} from './pecas-relatorio.js?v=85';

export function meus() {
  const p = espera(lido.relatorios);
  if (p) return p;
  if (!lido.relatorios.length)
    return '<section class="vazio"><h2>Nenhum relatório enviado</h2><p>Envie em PDF, .docx ou .odt, com até 10 MB. Depois acompanhe aqui a situação, a nota e os comentários.</p></section>';
  const linha = r =>
    `<article class="rl"><div><button class="link" data-rver="${esc(r.id)}">${esc(tituloDe(r))}</button><p>${esc([r.periodo, r.colegas && 'em grupo com ' + r.colegas].filter(Boolean).join(', '))}</p></div><div class="dr">${r.situacao === 'Em avaliação' ? selo(r.situacao) : ''}${passou(r)}</div>${ico(VAI)}</article>`;
  return (
    secao(
      'Para corrigir',
      grupo(lido.relatorios, 'Devolvido'),
      r =>
        `<article class="cor"><div><button class="link" data-rver="${esc(r.id)}">${esc(tituloDe(r))}</button><p>${esc([r.periodo, 'devolvido em ' + dataCurta(data(r))].join(', '))}</p></div><button class="pri" data-rel="${esc(r.id)}">Enviar correção</button>${recado('Comentário de ' + estado.responsavel, r.comentario)}</article>`,
    ) +
    secao('Em análise', grupo(lido.relatorios, 'avaliar'), linha) +
    secao('Aprovados', porPagina('', grupo(lido.relatorios, 'Aprovado')), linha)
  );
}
export function verMeu(id) {
  const r = lido.relatorios.find(x => x.id === id);
  if (!r) return;
  const envia = { Devolvido: 'Enviar correção', Enviado: 'Trocar o arquivo' }[r.situacao];
  abreDialogo(
    `<div class="relat"><h2 id="dt">${esc(tituloDe(r))}</h2><p>${selo(r.situacao)} ${r.nota === null ? '' : `<b>Nota ${esc(nota(r.nota))}</b> `}${esc(r.periodo)}</p>${r.relatorio_versoes[0] ? arquivo(r.relatorio_versoes[0]) : ''}${recado('Comentário de ' + estado.responsavel, r.comentario)}${anteriores(r, 'Comentário de ' + estado.responsavel)}${r.tipo === 'Semanal' ? `<h3>Colegas do grupo</h3><p>${esc(r.colegas || 'Nenhum colega informado.')}</p><button type="button" data-colegas="${esc(r.id)}">${r.colegas ? 'Mudar colegas' : 'Informar colegas'}</button>` : ''}<div class="act"><button type="button" class="r" data-fecha="1">Fechar</button>${envia ? `<button type="button" class="pri" data-rel="${esc(r.id)}">${envia}</button>` : ''}</div></div>`,
  );
}
// Semanas para o relatório semanal: a atual e as sete anteriores.
const semanas = () =>
  Array.from({ length: 8 }, (_, i) => {
    const a = new Date();
    a.setHours(12, 0, 0, 0);
    a.setDate(a.getDate() - ((a.getDay() + 6) % 7) - i * 7);
    const b = new Date(a);
    b.setDate(b.getDate() + 5);
    return [dataBr(iso(a)), `${dataBr(iso(a)).slice(0, 5)} a ${dataBr(iso(b))}`];
  });
const campoColegas = v =>
  `<label class="f w" id="lcol">Colegas do grupo <span class="op">(opcional)</span><input name="colegas" maxlength="300" value="${esc(v)}" placeholder="Ex.: Ana Souza e Bruno Lima"><em>Se o relatório foi feito em grupo, um envio basta. Só ${esc(estado.responsavel)} vê estes nomes.</em></label>`;
export function formColegas(id) {
  const r = lido.relatorios.find(x => x.id === id);
  abreDialogo(
    `<form><h2 id="dt" style="margin-bottom:18px">Colegas do grupo</h2><p>${esc(r.titulo)}</p><fieldset>${campoColegas(r.colegas)}</fieldset>${acoes('Salvar')}</form>`,
  );
  aoEnviar(async f => {
    await lido.sistema.colegas(r.id, f.get('colegas'));
    fecha();
    toast('Colegas salvos.');
    abrir('meus');
  }, 'Salvando…');
}
export function formEnvio(id) {
  const r = id && lido.relatorios.find(x => x.id === id),
    basico = /básico/i.test(lido.tipo || ''),
    sems = semanas();
  abreDialogo(
    `<form><h2 id="dt" style="margin-bottom:18px">${r ? 'Nova versão de ' + esc(r.titulo) : 'Enviar relatório'}</h2><fieldset>${r ? '' : `<label class="f">Tipo<select name="tipo" required>${basico ? opcoesHtml(TIPOS_BASICO, 'Semanal') : opcoesHtml(TIPOS_ESPECIFICO, 'Relatório')}</select></label>${basico ? `<label class="f" id="lsem">Semana observada<select name="semana">${opcoesHtml(sems)}</select></label>${campoColegas('')}` : ''}<label class="f" id="lper">${basico ? 'Data do seminário' : 'Período'}<input name="periodo" required maxlength="60" placeholder="${basico ? 'Ex.: 12/12/2026' : 'Ex.: dezembro de 2026'}"></label><label class="f w" id="ltit">Título<input name="titulo" required minlength="3" maxlength="120"><em>${SIGLAS}</em></label>`}<label class="f w">Arquivo<input name="arquivo" type="file" required accept=".pdf,.docx,.odt"><em>PDF, .docx ou .odt, com até 10 MB.</em></label></fieldset><div class="ace"><label><input type="checkbox" name="sem_pacientes" value="sim" required><span>Confirmo que pacientes só são citados quando necessário e, sempre que possível, pelas siglas do nome e do último sobrenome. Ex.: Maria da Silva vira M. S.</span></label></div>${acoes('Enviar')}</form>`,
  );
  const fm = $('dlg').querySelector('form');
  // O semanal dispensa título e período: os dois saem da semana escolhida.
  const veTipo = () => {
    const s = fm.tipo.value === 'Semanal';
    $('lsem').hidden = $('lcol').hidden = !s;
    $('lper').hidden = $('ltit').hidden = fm.periodo.disabled = fm.titulo.disabled = s;
  };
  if (basico && !r) {
    fm.tipo.addEventListener('change', veTipo);
    veTipo();
  }
  aoEnviar(async f => {
    const a = f.get('arquivo'),
      semanal = f.get('tipo') === 'Semanal',
      colegas = semanal ? f.get('colegas').trim() : '';
    if (semanal) {
      f.set('titulo', 'Observação da semana de ' + f.get('semana'));
      f.set('periodo', sems.find(s => s[0] === f.get('semana'))[1]);
    }
    if (/\.doc$/i.test(a.name)) throw { m: 'O formato .doc é antigo e não é aceito. Salve como .docx ou PDF e envie de novo.' };
    if (!/\.(pdf|docx|odt)$/i.test(a.name)) throw { m: 'Envie o arquivo em PDF, .docx ou .odt.' };
    if (a.size > 10485760) throw { m: 'O arquivo passa de 10 MB.' };
    if (r) f.set('relatorio', r.id);
    await lido.sistema.enviar(f);
    fecha();
    let aviso = 'Relatório enviado.';
    // O último enviado é o que acabou de chegar.
    if (colegas)
      await lido.sistema
        .relatorios()
        .then(l => lido.sistema.colegas(l[0].id, colegas))
        .catch(() => {
          aviso = 'Relatório enviado, mas os colegas não foram salvos. Abra o relatório e use “Informar colegas”.';
        });
    toast(aviso);
    abrir('meus');
  }, 'Enviando…');
}
