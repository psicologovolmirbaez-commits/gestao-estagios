// Encerrar ou excluir um estagiário.
import { mostraErro } from '../base/campo.js?v=86';
import { dataBr, iso } from '../base/datas.js?v=86';
import { fecha } from '../base/dialogo.js?v=86';
import { $, BOTAO_FECHAR, esc, toast } from '../base/dom.js?v=86';
import { estado } from '../base/estado.js?v=86';
import { cincoAnos } from '../regras/guarda.js?v=86';
import { avisoDepoisDoTermino, DIAS_DE_ACESSO } from '../regras/estagio.js?v=86';
import { porConferir } from '../regras/tempo.js?v=86';
import { desfeita, exclui, FALHA, gravaNoExemplo, servico } from '../servicos/gravar.js?v=86';
import { linhaDoEvento } from './eventos.js?v=86';
import { historico } from './historico.js?v=86';
import { abreReabre } from './reabrir.js?v=86';

// Saída do estagiário, em um modal próprio por cima do que estiver aberto. O banco diz o que muda e tem a palavra final; a tela mostra e pede a confirmação.
export let saida = null;
const blocoSaida = (l, um, varios, sub, opcao) =>
  l.length
    ? `<section><h3>${l.length === 1 ? um : varios} (${l.length})</h3>${sub ? `<p>${sub}</p>` : ''}<ul>${l.map(i => `<li><span>${linhaDoEvento(i)}</span>${opcao ? `<label><input type="checkbox" name="cancelar" value="${esc(i.id)}">Cancelar este</label>` : ''}</li>`).join('')}</ul></section>`
    : '';
// O fim da guarda: cinco anos depois do término, como diz a política de uso.
export const fimDaGuarda = d => dataBr(cincoAnos(d));
const avisoDaGuarda = d => fimDaGuarda(d) && `Pela política de uso, os dados ficam guardados por cinco anos, até ${fimDaGuarda(d)}.`;
// Até quando o aluno ainda entra. Quem tem os dados apagados não entra mais.
const fimDoAcesso = () => {
  const d = new Date();
  d.setDate(d.getDate() + DIAS_DE_ACESSO);
  return iso(d);
};
const textoAcesso = apaga =>
  apaga
    ? 'Com os dados pessoais apagados, o aluno perde o acesso ao sistema na hora.'
    : `O aluno ainda entra no sistema até ${dataBr(fimDoAcesso())} para ver horas, notas e materiais, lançar as últimas horas e enviar relatórios.`;
const semConferir = x => {
  const n = estado.dados.horas.filter(h => h.estagiario === x.id && !h.conferido).length,
    l = [porConferir(x) && 'datas e horas da ficha', n && (n === 1 ? '1 registro de horas' : n + ' registros de horas')].filter(Boolean);
  return l.length ? `<p class="guarda av"><b>Ainda sem conferência:</b> ${l.join(' e ')}. Se puder, volte e confira antes de encerrar.</p>` : '';
};
export async function abreSaida(id, tipo, versao = estado.servicos?.versao('estagiarios', id), erro = '', antes = {}) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (!x) return;
  const eu = (saida = { id, tipo, versao }),
    enc = tipo === 'encerrar',
    t = enc ? 'Encerrar estágio' : 'Excluir estagiário',
    fim = b => `<div class="act"><button type="button" class="r" data-volta>Voltar</button>${b}</div>${BOTAO_FECHAR.replace('data-fecha="1"', 'data-volta')}`;
  const mostra = h => {
    $('dlg2').innerHTML = `<form id="fsaida" class="saida"><h2 id="dt2">${t}</h2>${h}</form>`;
    if (!$('dlg2').open) $('dlg2').showModal();
    $('dlg2').scrollTop = 0;
  };
  if (!$('dlg2').open) mostra('<p role="status">Conferindo a agenda…</p>' + fim(''));
  let r = { historico: [], itens: [] };
  if (!estado.demo)
    try {
      r = await servico().saida(id);
    } catch (e) {
      if (saida === eu && $('dlg2').open)
        mostra(`<p class="err" role="alert">${esc(e?.m || 'Não foi possível conferir a agenda. Verifique a conexão e tente de novo.')}</p>` + fim(''));
      return;
    }
  if (saida !== eu || !$('dlg2').open) return;
  eu.marca = r.marca;
  const nome = `<b>${esc(x.nome)}</b>`;
  if (!enc && r.historico.length)
    return mostra(
      `<p>${nome} já tem histórico, por isso o cadastro não pode ser excluído:</p><ul class="hist">${r.historico.map(h => `<li>${esc(h)}</li>`).join('')}</ul><p>${x.status === 'Ativo' ? 'Se o estágio terminou, encerre-o. O nome e o histórico continuam guardados.' : 'O estágio já foi encerrado. O nome e o histórico continuam guardados.'}</p>` +
        fim(x.status === 'Ativo' ? `<button type="button" class="pri" data-encerra="${esc(id)}">Encerrar estágio</button>` : ''),
    );
  const de = (c, e) => r.itens.filter(i => i.colecao === c && i.efeito === e),
    hoje = iso(new Date()),
    pediu = enc && x.pediuExclusao,
    sit = antes.sit || ((x.fim ? x.fim > hoje : pediu) ? 'Afastado' : 'Concluído'),
    data = antes.data || hoje;
  mostra(
    (enc
      ? `<p>${nome} sai da agenda. O nome e o histórico continuam guardados.</p><p id="ateq" role="status">${textoAcesso(pediu && antes.apagar !== false)}</p>${pediu ? `<p class="guarda av"><b>${esc(x.nome)} pediu a exclusão do cadastro</b> em ${dataBr(iso(new Date(pediu)))}.</p>` : ''}<fieldset><div class="f w" role="radiogroup" aria-label="Situação">Situação<div class="sits">${[
          ['Concluído', 'Terminou o estágio'],
          ['Afastado', 'Saiu antes do previsto'],
        ]
          .map(
            ([v, s]) => `<label><input type="radio" name="sit" value="${v}" ${v === sit ? 'checked' : ''}><span><b>${v}</b><small>${s}</small></span></label>`,
          )
          .join(
            '',
          )}</div></div><label class="f">Data de término<input type="date" name="data" required max="${hoje}" ${x.inicio ? `min="${esc(x.inicio)}"` : ''} value="${esc(data)}">${x.fim ? `<em>Previsto no cadastro: ${dataBr(x.fim)}</em>` : ''}</label></fieldset><p class="guarda av" id="depois" role="status" ${avisoDepoisDoTermino(estado.dados, id, data) ? '' : 'hidden'}>${avisoDepoisDoTermino(estado.dados, id, data)}</p>${semConferir(x)}${pediu ? `<section><ul><li><label><input type="checkbox" name="apagar" ${antes.apagar === false ? '' : 'checked'}>Apagar também os dados pessoais</label></li></ul><p>Telefone, endereço, nascimento, contato de emergência, preferências e observações. Não dá para desfazer.</p></section>` : ''}`
      : `<p>O cadastro de ${nome} será apagado. ${r.itens.length ? 'Veja o que muda na agenda:' : 'Nada muda na agenda.'}</p>`) +
      blocoSaida(
        de('atendimentos', 'fica'),
        'Continua só com o psicólogo',
        'Continuam só com o psicólogo',
        'Em conjunto com o estagiário. Marque os que preferir cancelar.',
        true,
      ) +
      blocoSaida(de('atendimentos', 'cancela'), 'Será cancelado', 'Serão cancelados', 'Sem a participação do psicólogo.') +
      blocoSaida(de('supervisoes', 'cancela'), 'Supervisão cancelada', 'Supervisões canceladas') +
      blocoSaida(de('reunioes', 'sai'), 'Reunião em que o nome sai', 'Reuniões em que o nome sai') +
      (enc ? `<p class="guarda" id="guarda">${avisoDaGuarda(data)}</p>` : '') +
      `<p class="err" id="ferro2" role="alert" ${erro ? '' : 'hidden'}>${esc(erro)}</p>` +
      fim(`<button class="${!enc ? 'bad' : pediu && antes.apagar !== false ? 'perigo' : 'pri'}">${enc ? 'Encerrar estágio' : 'Excluir'}</button>`),
  );
  if (erro) mostraErro($('ferro2'), erro);
}
$('dlg2').addEventListener('input', e => {
  if (e.target.name === 'apagar' && saida) {
    $('ateq').textContent = textoAcesso(e.target.checked);
    $('dlg2').querySelector('.act button:last-child').className = e.target.checked ? 'perigo' : 'pri';
  }
  if (e.target.name !== 'data' || !saida) return;
  $('guarda').textContent = avisoDaGuarda(e.target.value);
  $('depois').textContent = avisoDepoisDoTermino(estado.dados, saida.id, e.target.value);
  $('depois').hidden = !$('depois').textContent;
});
$('dlg2').addEventListener('close', () => {
  saida = null;
});
$('dlg2').addEventListener('submit', async e => {
  e.preventDefault();
  const b = e.submitter,
    s = saida,
    f = new FormData(e.target),
    x = s && estado.dados.estagiarios.find(y => y.id === s.id);
  if (!x || !b) return;
  const vai = { p_marca: s.marca, p_cancelar: f.getAll('cancelar') },
    n = k => (k ? ` ${k === 1 ? '1 atendimento cancelado' : k + ' atendimentos cancelados'}.` : '');
  b.disabled = true;
  try {
    if (s.tipo === 'encerrar') {
      const r = estado.demo
        ? gravaNoExemplo('estagiarios', x.id, { ...x, status: f.get('sit'), encerrado: f.get('data'), acesso: fimDoAcesso() })
        : await servico().encerrar(s.id, s.versao, f.get('sit'), f.get('data'), { ...vai, p_apagar: f.has('apagar') });
      fecha();
      toast((f.has('apagar') ? 'Estágio encerrado e dados pessoais apagados.' : 'Estágio encerrado.') + n(r?.cancelados), () => abreReabre(x.id));
      if (estado.tela === 'historico') historico.le(true);
    } else {
      const [canc, desfaz] = await exclui('estagiarios', s.id, x, s.versao, vai);
      fecha();
      toast('Excluído.' + n(canc), () => desfeita(desfaz));
    }
  } catch (er) {
    if (saida === s) abreSaida(s.id, s.tipo, s.versao, er?.m || FALHA, { sit: f.get('sit'), data: f.get('data'), apagar: f.has('apagar') });
  }
});
