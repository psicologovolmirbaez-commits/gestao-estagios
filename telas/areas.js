import { dataBr, iso, segunda } from '../base/datas.js?v=64';
import { fecha } from '../base/dialogo.js?v=64';
import { $, BOTAO_FECHAR, BOTAO_FILTROS, esc, tag, telaGrande, toast } from '../base/dom.js?v=64';
import { estado, pinta } from '../base/estado.js?v=64';
import { fatia } from '../base/paginas.js?v=64';
import { papel } from '../regras/estagio.js?v=64';
import { CLINICAS } from '../regras/opcoes.js?v=64';
import { fh } from '../regras/tempo.js?v=64';
import { gravaNoExemplo, servico } from '../servicos/gravar.js?v=64';
import { classeDoEvento, contaEventos, evento, mioloDoEvento } from './eventos.js?v=64';
import { telasDeEstagio } from './relatorios.js?v=64';

export const areas = telasDeEstagio({
  fatia: (k, l) => fatia(JSON.stringify([estado.tela, estado.clinica, k]), l),
  X: BOTAO_FECHAR,
  FILTRA: BOTAO_FILTROS,
  CL: CLINICAS,
  grande: telaGrande,
  nEv: contaEventos,
  evento: evento,
  classe: classeDoEvento,
  miolo: mioloDoEvento,
  inicioDaSemana: () => segunda(estado.semana),
  iso: iso,
  papel,
  $: $,
  esc: esc,
  toast: t => toast(t),
  tag: tag,
  fh,
  fd: dataBr,
  D: () => estado.dados,
  clin: () => estado.clinica,
  adm: () => estado.adm,
  pinta: () => pinta(),
  fecha: () => fecha(),
  limpaDlg: () => {
    estado.edicao = estado.ficha = null;
  },
  autoriza: async e => (estado.demo ? gravaNoExemplo('estagiarios', e.id, { ...e, status: 'Ativo' }) : servico().autorizar(e.id)),
  recusa: async id => (estado.demo ? gravaNoExemplo('estagiarios', id) : servico().recusar(id)),
});
