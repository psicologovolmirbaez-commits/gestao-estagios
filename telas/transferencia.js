// Transferência de um paciente entre as clínicas.
import { marcadosFora } from '../base/cadastros.js?v=85';
import { mostraErro } from '../base/campo.js?v=85';
import { iso } from '../base/datas.js?v=85';
import { $, BOTAO_FECHAR, esc, tag, toast } from '../base/dom.js?v=85';
import { estado } from '../base/estado.js?v=85';
import { CLINICAS } from '../regras/opcoes.js?v=85';
import { FALHA, gravaNoExemplo, servico } from '../servicos/gravar.js?v=85';
import { abreFicha } from './ficha.js?v=85';

export function formTransf(id) {
  const x = estado.dados.pacientes.find(p => p.id === id);
  if (!x) return;
  estado.edicao = estado.ficha = null;
  const n = marcadosFora(x, '').length;
  $('dlg').innerHTML =
    `<form id="ftransf" data-id="${esc(id)}"><h2 id="dt">Transferir de clínica</h2><p>${esc(x.nome)} está em ${tag(x.clinica)} e continua em tratamento. Os atendimentos já registrados não mudam.</p><fieldset><label class="f">Nova clínica<select id="t_para" required>${CLINICAS.length > 2 ? '<option value="">Escolher</option>' : ''}${CLINICAS.filter(
      c => c !== x.clinica,
    )
      .map(c => `<option>${c}</option>`)
      .join(
        '',
      )}</select></label><label class="f">Data da transferência<input id="t_data" type="date" required min="${esc(x.inicio)}" max="${iso(new Date())}" value="${iso(new Date())}"></label></fieldset>${n ? `<p><b>${n === 1 ? 'Há 1 atendimento marcado' : `Há ${n} atendimentos marcados`} de hoje em diante.</b> Depois de transferir, remarque ou cancele pela ficha do paciente.</p>` : ''}<p class="err" id="ferro" role="alert" hidden></p><div class="act"><button type="button" class="r" data-ver="pacientes" data-id="${esc(id)}">Voltar</button><button class="pri" id="ok">Transferir</button></div>${BOTAO_FECHAR}</form>`;
  if (!$('dlg').open) $('dlg').showModal();
  $('dlg').scrollTop = 0;
}
export async function transfere(id) {
  const x = estado.dados.pacientes.find(p => p.id === id),
    para = $('t_para').value,
    data = $('t_data').value,
    b = $('ok');
  if (!x || x.clinica === para) return;
  b.disabled = true;
  b.textContent = 'Transferindo…';
  try {
    const novo = { ...x, clinica: para, transferencias: [...x.transferencias, { de: x.clinica, para, data }] };
    if (estado.demo) gravaNoExemplo('pacientes', id, novo);
    else await servico().transferir(id, para, data);
    abreFicha('pacientes', id);
    toast('Paciente transferido para ' + para + '.');
  } catch (e) {
    mostraErro($('ferro'), e?.m || FALHA);
    b.disabled = false;
    b.textContent = 'Transferir';
  }
}
