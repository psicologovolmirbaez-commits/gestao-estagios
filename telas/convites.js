// Convites, autorização de cadastros e entrada dos estagiários.
import { $, esc, tag } from '../base/dom.js?v=85';
import { estado } from '../base/estado.js?v=85';
import { abreDialogo, acoes, aoEnviar } from '../base/formulario.js?v=85';
import { fatiaDaTela } from '../base/paginas.js?v=85';
import { avisoDezAtivos } from '../regras/estagio.js?v=85';
import { gravaNoExemplo, servico } from '../servicos/gravar.js?v=85';
import { abrir } from './abrir.js?v=85';
import { espera, lido } from './lido.js?v=85';
import { dataHora } from './pecas-relatorio.js?v=85';

const situacaoDoConvite = c => (c.concluido_em ? 'Concluído' : c.cancelado_em ? 'Cancelado' : new Date(c.expira_em) < new Date() ? 'Vencido' : 'Pendente');
export function convites() {
  const p = espera(lido.convites);
  if (p) return p;
  const pagina = fatiaDaTela('', lido.convites),
    esperando = estado.dados.estagiarios.filter(e => e.status === 'Aguardando autorização');
  return `<section class="cfg"><div><b>Entrada dos estagiários: ${lido.ligada ? 'ligada' : 'desligada'}</b><p>${lido.ligada ? 'Convidados e estagiários ativos conseguem entrar.' : lido.politica ? 'Nenhum estagiário entra e os convites não funcionam.' : 'Publique a política de uso para poder ligar.'}</p></div><button data-entrada="${lido.ligada ? '' : '1'}" ${lido.politica || lido.ligada ? '' : 'disabled'}>${lido.ligada ? 'Desligar entrada' : 'Ligar entrada'}</button></section>
    <section class="cfg"><div><b>Política de uso: ${lido.politica ? 'versão ' + +lido.politica.versao : 'não publicada'}</b><p>${lido.politica ? 'Publicada em ' + esc(dataHora(lido.politica.publicada_em)) + '.' : 'Há um rascunho pronto para revisar.'}</p></div><button data-politica="1">${lido.politica ? 'Ver e atualizar' : 'Revisar rascunho'}</button></section>
    ${esperando.length ? `<h2>Aguardando sua autorização</h2><div class="lis">${esperando.map(e => `<article><div><h3>${esc(e.nome)}</h3>${tag(e.clinica)}</div><p>${esc([e.email, e.tipo, estado.dados.faculdades.find(x => x.id === e.faculdade)?.nome, e.semestre && e.semestre + ' semestre'].filter(Boolean).join(' · '))}</p><div class="bar"><button class="pri" data-autoriza="${esc(e.id)}">Autorizar</button><button data-ver="estagiarios" data-id="${esc(e.id)}">Ver ficha</button><button class="bad" data-recusa="${esc(e.id)}">Recusar</button></div></article>`).join('')}</div>` : ''}
    <div class="bar" style="margin-top:26px"><h2>Convites</h2><button class="pri" data-convite="1" ${lido.politica && estado.dados.faculdades.length ? '' : 'disabled'}>Convidar estagiário</button></div>${estado.dados.faculdades.length ? '' : '<p><b>Cadastre as faculdades primeiro.</b> O estagiário escolhe a dele em uma lista. <a href="#faculdades">Abrir Faculdades</a></p>'}${
      lido.convites.length
        ? `<table class="stack"><thead><tr><th>Para</th><th>Vale até</th><th>Situação</th><th></th></tr></thead><tbody>${pagina.itens
            .map(c => {
              const s = situacaoDoConvite(c);
              return `<tr>${[
                ['Para', esc(c.email || 'Quem receber o link')],
                ['Vale até', esc(dataHora(c.expira_em))],
                ['Situação', esc(s)],
                [
                  'Ações',
                  s === 'Pendente' || s === 'Vencido'
                    ? `<button data-refaz="${esc(c.id)}">Gerar novo link</button> ${s === 'Pendente' ? `<button class="bad" data-cancela="${esc(c.id)}">Cancelar</button>` : ''}`
                    : '',
                ],
              ]
                .map(([a, b]) => (b === '' ? '<td class="nd"></td>' : `<td data-l="${a}"><div>${b}</div></td>`))
                .join('')}</tr>`;
            })
            .join('')}</tbody></table>${pagina.rodape}`
        : '<p>Nenhum convite enviado ainda.</p>'
    }`;
}
export function formConvite() {
  const dez = avisoDezAtivos(estado.dados.estagiarios);
  abreDialogo(
    `<form><h2 id="dt" style="margin-bottom:18px">Convidar estagiário</h2><fieldset><legend>Como enviar</legend><div class="ace w"><label><input type="radio" name="forma" value="email" checked><span><b>Enviar por e-mail</b><br>Só esta conta Google conclui o cadastro, com acesso imediato.</span></label><label><input type="radio" name="forma" value="link"><span><b>Copiar um link</b><br>Você envia por WhatsApp ou outro meio. O acesso espera sua autorização.</span></label></div><label class="f w" id="cemail">E-mail Google do estagiário<input name="email" type="email" required maxlength="200"></label></fieldset>${dez ? `<p class="guarda av">${dez}</p>` : ''}${lido.ligada ? '' : '<p><b>A entrada está desligada.</b> O link só vai funcionar depois que você ligar.</p>'}${acoes('Criar convite')}</form>`,
  );
  const f = $('dlg').querySelector('form');
  f.addEventListener('change', e => {
    if (e.target.name === 'forma') {
      const m = f.forma.value === 'email';
      $('cemail').hidden = !m;
      f.email.required = m;
    }
  });
  aoEnviar(async d => {
    const o = Object.fromEntries(d);
    mostraLink(o.forma === 'email' ? await lido.sistema.convidar(o) : await lido.sistema.convite(), o.forma === 'email');
    abrir('convites');
  }, 'Criando…');
}
export function mostraLink(r, email) {
  abreDialogo(
    `<div><h2 id="dt">${email && r.enviado ? 'Convite enviado' : 'Convite criado'}</h2><p>${email ? (r.enviado ? 'O e-mail com o link foi enviado.' : 'O e-mail não saiu. Copie o link e envie por outro meio.') : 'Copie o link e envie ao estagiário.'} Vale 7 dias e só pode ser usado uma vez. Por segurança, ele não será mostrado de novo, mas você pode gerar um novo link se necessário.</p><label class="f">Link<input id="clink" readonly value="${esc(r.link)}"></label><div class="act" style="margin-top:20px"><button class="r" data-fecha="1">Fechar</button><button class="pri" data-copia="1">Copiar link</button></div></div>`,
  );
}
// Convite por link: o cadastro espera a autorização. Recusar exclui a ficha.
export const autoriza = async e => (estado.demo ? gravaNoExemplo('estagiarios', e.id, { ...e, status: 'Ativo' }) : servico().autorizar(e.id));
export const recusa = async id => (estado.demo ? gravaNoExemplo('estagiarios', id) : servico().recusar(id));
