// Junta as telas que falam com o servidor: como abrir, pintar e tratar o clique de cada uma.
import { fecha } from '../base/dialogo.js?v=82';
import { $, pedeOutroClique, toast } from '../base/dom.js?v=82';
import { estado } from '../base/estado.js?v=82';
import { textoDoErro } from '../base/formulario.js?v=82';
import { conexao } from '../servicos/conexao.js?v=82';
import { abrir } from './abrir.js?v=82';
import { cliqueNaAgenda, rotaDaAgenda, venceAgenda } from './agenda.js?v=82';
import { entendi, verAvisos } from './avisos-supervisao.js?v=82';
import { autoriza, convites, formConvite, mostraLink, recusa } from './convites.js?v=82';
import { formRegra } from './horarios-supervisao.js?v=82';
import { formHoras, horas } from './horas.js?v=82';
import { lido } from './lido.js?v=82';
import { telaDados } from './meus-dados.js?v=82';
import { formColegas, formEnvio, meus, verMeu } from './meus-relatorios.js?v=82';
import { acaoAgenda, agenda } from './minha-agenda.js?v=82';
import { abreArquivo } from './pecas-relatorio.js?v=82';
import { cliqueNaExclusao } from './pedido-exclusao.js?v=82';
import { formSup } from './pedido-supervisao.js?v=82';
import { formPolitica } from './politica.js?v=82';
import { ferrRecebidos, filtraSituacao, formAvalia, recebidos } from './relatorios.js?v=82';

async function cliqueNasAreas(b) {
  const d = b.dataset,
    tenta = async (fn, msg, view) => {
      b.disabled = true;
      try {
        await fn();
        if (msg) toast(msg);
        if (view) abrir(view);
      } catch (x) {
        b.disabled = false;
        toast(textoDoErro(x));
      }
    };
  const confirma = (txt, semVolta) => {
    if (d.certeza) return true;
    d.certeza = 1;
    pedeOutroClique(b, txt);
    if (semVolta) b.classList.replace('bad', 'perigo');
    return false;
  };
  if (d.rel) formEnvio(d.rel === 'novo' ? null : d.rel);
  else if (d.colegas) formColegas(d.colegas);
  else if (d.ag) cliqueNaAgenda(b);
  else if (d.supaviso) verAvisos();
  else if (d.entendi) {
    entendi();
    if (d.sup) formSup();
    else {
      fecha();
      $('v').querySelector('.agb h2')?.focus({ preventScroll: true });
    }
  } else if (d.sup) formSup();
  else if (d.suph)
    tenta(async () => {
      lido.sistema ||= await conexao.use('sistema');
      await formRegra();
      b.disabled = false;
    });
  else if (d.supcanc) {
    if (confirma('Confirmar cancelamento'))
      tenta(
        async () => {
          await lido.sistema.supCancelar(d.supcanc);
          venceAgenda();
          fecha();
        },
        'Supervisão cancelada.',
        'agenda',
      );
  } else if (d.hora) formHoras(d.hora === 'novo' ? null : d.hora);
  else if (d.horaexc) {
    if (confirma('Confirmar exclusão', true))
      tenta(
        async () => {
          await lido.sistema.horasExcluir(d.horaexc);
          fecha();
        },
        'Registro excluído.',
        'horas',
      );
  } else if (d.excluime) cliqueNaExclusao(b);
  else if (d.abre) abreArquivo(b);
  else if (d.aval) formAvalia(d.aval);
  else if (d.rver) verMeu(d.rver);
  else if ('rsit' in d) {
    filtraSituacao(d.rsit);
    $('v').querySelector('.chips [aria-pressed=true]')?.focus({ preventScroll: true });
  } else if (d.relexc) {
    if (confirma('Confirmar exclusão', true))
      tenta(
        async () => {
          const r = await lido.sistema.excluir(d.relexc);
          fecha();
          toast(r.arquivos ? 'Relatório excluído. Os arquivos foram para a lixeira do Drive.' : 'Relatório excluído, mas os arquivos continuam no Drive.');
        },
        '',
        'relatorios',
      );
  } else if (d.convite) formConvite();
  else if (d.politica) formPolitica();
  else if ('entrada' in d) {
    if (confirma(d.entrada ? 'Confirmar: ligar' : 'Confirmar: desligar'))
      tenta(() => lido.sistema.entrada(!!d.entrada), d.entrada ? 'Entrada ligada.' : 'Entrada desligada.', 'convites');
  } else if (d.refaz) {
    const c = lido.convites.find(x => x.id === d.refaz);
    if (!confirma('Confirmar novo link')) toast('O link anterior e o rascunho do aluno deixam de valer.');
    else tenta(async () => mostraLink(await (c.email ? lido.sistema.convidar({ id: c.id }) : lido.sistema.refazer(c.id)), !!c.email), '', 'convites');
  } else if (d.cancela) {
    if (confirma('Confirmar cancelamento')) tenta(() => lido.sistema.cancelar(d.cancela), 'Convite cancelado.', 'convites');
  } else if (d.autoriza) {
    const e = estado.dados.estagiarios.find(x => x.id === d.autoriza);
    tenta(() => autoriza(e), 'Estagiário autorizado.');
  } else if (d.recusa) {
    if (confirma('Confirmar recusa e excluir a ficha')) tenta(() => recusa(d.recusa), 'Cadastro recusado.');
  } else if (d.copia) {
    $('clink').select();
    try {
      await navigator.clipboard.writeText($('clink').value);
      toast('Link copiado.');
    } catch (_) {
      toast('Selecione o link e copie com Ctrl+C.');
    }
  } else return false;
  return true;
}
export const areas = {
  abrir: abrir,
  clique: cliqueNasAreas,
  rotaAgenda: rotaDaAgenda,
  telas: { agenda: agenda, meus: meus, horas: horas, dados: telaDados, relatorios: recebidos, convites: convites },
  ferr: { relatorios: ferrRecebidos },
  acao: { agenda: acaoAgenda, meus: () => '<button class="pri" data-rel="novo">Enviar relatório</button>' },
};
