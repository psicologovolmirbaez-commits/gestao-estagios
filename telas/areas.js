// Junta as telas que falam com o servidor: como abrir, pintar e tratar o clique de cada uma.
import { dataBr } from '../base/datas.js?v=84';
import { fecha } from '../base/dialogo.js?v=84';
import { $, esc, pedeOutroClique, toast } from '../base/dom.js?v=84';
import { estado } from '../base/estado.js?v=84';
import { textoDoErro } from '../base/formulario.js?v=84';
import { fh } from '../regras/tempo.js?v=84';
import { conexao } from '../servicos/conexao.js?v=84';
import { abrir } from './abrir.js?v=84';
import { cliqueNaAgenda, rotaDaAgenda, venceAgenda } from './agenda.js?v=84';
import { entendi, supervisoes, verAvisos } from './avisos-supervisao.js?v=84';
import { autoriza, convites, formConvite, mostraLink, recusa } from './convites.js?v=84';
import { formRegra } from './horarios-supervisao.js?v=84';
import { formHoras, horas } from './horas.js?v=84';
import { lido } from './lido.js?v=84';
import { telaDados } from './meus-dados.js?v=84';
import { formColegas, formEnvio, meus, verMeu } from './meus-relatorios.js?v=84';
import { acaoAgenda, agenda } from './minha-agenda.js?v=84';
import { abreArquivo, tituloDe } from './pecas-relatorio.js?v=84';
import { cliqueNaExclusao } from './pedido-exclusao.js?v=84';
import { formSup } from './pedido-supervisao.js?v=84';
import { formPolitica } from './politica.js?v=84';
import { ferrRecebidos, filtraSituacao, formAvalia, recebidos, trocaVersao } from './relatorios.js?v=84';
import { semVolta } from './sem-volta.js?v=84';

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
        if (x) toast(textoDoErro(x)); // sem texto, o aviso já está na janela
      }
    };
  const confirma = txt => {
    if (d.certeza) return true;
    d.certeza = 1;
    pedeOutroClique(b, txt);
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
          const versao = () => supervisoes().find(s => s.id === d.supcanc)?.versao,
            vista = versao();
          try {
            await lido.sistema.supCancelar(d.supcanc, vista);
          } catch (x) {
            // Mudou depois que a janela abriu: busca de novo e mostra como está.
            venceAgenda();
            await abrir('agenda', true);
            const mudou = versao() !== vista && $('dlg').contains(b);
            if ($('dlg').contains(b)) formSup(mudou);
            throw mudou ? null : x;
          }
          venceAgenda();
          fecha();
        },
        'Supervisão cancelada.',
        'agenda',
      );
  } else if (d.hora) formHoras(d.hora === 'novo' ? null : d.hora);
  else if (d.horaexc) {
    const h = lido.horas.registros.find(x => x.id === d.horaexc);
    semVolta(
      'Excluir registro de horas',
      `<p><b>${fh(h.horas)}</b> de ${esc(h.atividade)}, em ${dataBr(h.data)}.</p><p class="guarda av">O registro sai das suas horas e não pode ser recuperado.</p>`,
      'Excluir registro',
      async () => {
        await lido.sistema.horasExcluir(h.id);
        fecha();
        toast('Registro excluído.');
        abrir('horas');
      },
    );
  } else if (d.excluime) cliqueNaExclusao(b);
  else if (d.abre) abreArquivo(b, estado.adm ? trocaVersao : null);
  else if (d.aval) formAvalia(d.aval);
  else if (d.rver) verMeu(d.rver);
  else if ('rsit' in d) {
    filtraSituacao(d.rsit);
    $('v').querySelector('.chips [aria-pressed=true]')?.focus({ preventScroll: true });
  } else if (d.relexc) {
    const x = lido.relatorios.find(y => y.id === d.relexc),
      n = x.relatorio_versoes.length,
      dono = estado.dados.estagiarios.find(y => y.id === x.estagiario)?.nome;
    semVolta(
      'Excluir relatório',
      `<p><b>${esc(tituloDe(x))}</b>${dono ? `, de ${esc(dono)}` : ''}.</p><p class="guarda av">O relatório sai do sistema com ${n > 1 ? `as ${n} versões` : 'o arquivo'}, os comentários e a nota, e não pode ser recuperado por aqui.</p>`,
      'Excluir relatório',
      async () => {
        const r = await lido.sistema.excluir(x.id);
        fecha();
        toast(r.arquivos ? 'Relatório excluído. Os arquivos foram para a lixeira do Drive.' : 'Relatório excluído, mas os arquivos continuam no Drive.');
        abrir('relatorios');
      },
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
    if (confirma('Confirmar cancelamento'))
      tenta(
        async () => {
          try {
            await lido.sistema.cancelar(d.cancela);
          } catch (x) {
            abrir('convites', true);
            throw x;
          }
        },
        'Convite cancelado.',
        'convites',
      );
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
