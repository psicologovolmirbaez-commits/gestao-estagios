// Pedido de supervisão, pelo estagiário.
import { MUDOU } from '../base/campo.js?v=84';
import { hoje, iso } from '../base/datas.js?v=84';
import { fecha } from '../base/dialogo.js?v=84';
import { $, esc, tag, toast } from '../base/dom.js?v=84';
import { estado } from '../base/estado.js?v=84';
import { abreDialogo, acoes, aoEnviar, SIGLAS, textoDoErro } from '../base/formulario.js?v=84';
import { avisoTermino } from '../regras/tempo.js?v=84';
import { abrir } from './abrir.js?v=84';
import { venceAgenda } from './agenda.js?v=84';
import { aindaVale, desfeitas, diaCurto, itemAviso, podePedir, supervisoes } from './avisos-supervisao.js?v=84';
import { lido } from './lido.js?v=84';

// As supervisões marcadas, com o cancelamento, e as desfeitas.
const lista = mudou => {
  const minhas = supervisoes().filter(aindaVale);
  return `<h2 id="dt">Supervisão com ${esc(estado.responsavel)}</h2>${minhas.length ? `<h3>Marcadas</h3><ul class="ver">${minhas.map(s => `<li>${diaCurto(s.data)}, às ${esc(s.hora)}, ${s.forma === 'On-line' ? 'on-line' : 'em ' + esc(s.clinica)} ${tag(s.situacao)} <button type="button" class="bad" data-supcanc="${esc(s.id)}">Cancelar</button>${s.resposta ? `<p>${esc(s.resposta)}</p>` : ''}</li>`).join('')}</ul>` : ''}${mudou ? `<p class="err" role="alert">${MUDOU}</p>` : ''}${desfeitas().length ? `<h3>Canceladas, recusadas e excluídas</h3><ul class="ver">${desfeitas().map(itemAviso).join('')}</ul>` : ''}`;
};
// "mudou": a janela está sendo refeita porque a supervisão que o aluno cancelava já era outra.
export function formSup(mudou) {
  if (!podePedir()) return abreDialogo(`<div>${lista(mudou)}<div class="act"><button class="r" data-fecha="1">Fechar</button></div></div>`);
  abreDialogo(
    `<form class="largo">${lista(mudou)}<h3>Novo pedido</h3><p>Só aparecem os dias e horários livres. O pedido vale depois que ${esc(estado.responsavel)} confirmar.</p><fieldset><div class="f w" role="group" aria-label="Forma">Forma<div class="chk"><label><input type="radio" name="forma" value="Presencial" checked><span>Presencial<span id="supcli"></span></span></label><label><input type="radio" name="forma" value="On-line">On-line</label></div></div><div class="f w" id="supdias" role="group" aria-label="Dia" aria-live="polite"></div><div class="f w" id="suphoras" role="group" aria-label="Horário" aria-live="polite" hidden></div><p class="guarda av w" id="supfim" role="status" hidden></p><label class="f w">O que você quer revisar <span class="op">(opcional)</span><textarea name="obs" maxlength="500"></textarea><em>${SIGLAS}</em></label></fieldset>${acoes('Pedir supervisão')}</form>`,
  );
  const f = $('dlg').querySelector('form'),
    primeiro = hoje();
  let de = primeiro,
    livres = null,
    pedido = 0,
    fim = '';
  const mais = n => {
    const [a, m, d] = de.split('-').map(Number);
    return iso(new Date(a, m - 1, d + n));
  };
  const pintaFim = () => {
    const t = avisoTermino(fim, f.data?.value || '');
    $('supfim').hidden = !t;
    $('supfim').textContent = t && t + ' Você pode pedir assim mesmo. Se o estágio foi prorrogado, atualize a data em “Meus dados”.';
  };
  const pintaHoras = () => {
    pintaFim();
    const d = livres?.dias.find(x => x.data === f.data?.value);
    $('suphoras').hidden = !d;
    $('suphoras').innerHTML = d
      ? `Horários livres em ${diaCurto(d.data)}<div class="chk">${d.horas.map(x => `<label><input type="radio" name="hora" value="${esc(x)}" required>${esc(x)}</label>`).join('')}</div><em>Duração de ${+livres.duracao} minutos.</em>`
      : '';
  };
  const busca = async () => {
    const n = ++pedido;
    livres = null;
    $('ok').disabled = true;
    $('supdias').innerHTML = 'Procurando horários livres…';
    $('suphoras').hidden = $('supfim').hidden = true;
    try {
      const r = await lido.sistema.supHorarios(de, f.forma.value === 'On-line');
      if (n !== pedido || !f.isConnected) return;
      livres = r;
    } catch (x) {
      if (n === pedido && f.isConnected) $('supdias').innerHTML = `<p class="err" role="alert">${esc(textoDoErro(x))}</p>`;
      return;
    }
    $('ok').disabled = false;
    $('supcli').textContent = ' em ' + livres.clinica;
    const cheios = livres.dias.filter(d => !d.horas.length).length;
    $('supdias').innerHTML =
      `Dia<div class="chk g3">${livres.dias.map(d => `<label class="${d.horas.length ? '' : 'nao'}"><input type="radio" name="data" value="${esc(d.data)}" required ${d.horas.length ? '' : 'disabled'}><span>${diaCurto(d.data)}<br><small>${d.horas.length ? d.horas.length + (d.horas.length === 1 ? ' horário livre' : ' horários livres') : 'Sem horário livre'}</small></span></label>`).join('')}</div>${cheios === livres.dias.length ? '<em>Nenhum horário livre nestas duas semanas.</em>' : ''}<div class="bar" style="margin:10px 0 0">${de > primeiro ? '<button type="button" data-supmais="-14">Duas semanas antes</button>' : ''}${mais(14) <= maxSup() ? '<button type="button" data-supmais="14">Próximas duas semanas</button>' : ''}</div>`;
  };
  const maxSup = () => {
    const d = new Date();
    d.setDate(d.getDate() + 60);
    return iso(d);
  };
  f.addEventListener('change', e => {
    if (e.target.name === 'forma') busca();
    else if (e.target.name === 'data') {
      pintaHoras();
      // Os horários aparecem abaixo dos dias: sem descer até eles, parece que nada aconteceu.
      // O foco vem antes, sem rolar: o Safari só o dá depois deste evento e, ao dar, rola a janela de volta até o dia.
      e.target.focus({ preventScroll: true });
      $('suphoras')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    }
  });
  f.addEventListener('click', e => {
    const b = e.target.closest('[data-supmais]');
    if (b) {
      de = mais(+b.dataset.supmais);
      busca();
    }
  });
  aoEnviar(async d => {
    try {
      await lido.sistema.supPedir(Object.fromEntries(d));
    } catch (x) {
      await busca();
      throw x;
    }
    fecha();
    toast('Pedido enviado. Acompanhe a resposta aqui.');
    venceAgenda();
    abrir('agenda');
  }, 'Enviando…');
  // Só para o aviso: se esta consulta falhar, o pedido segue sem ele.
  lido.sistema
    .meusDados()
    .then(d => {
      if (f.isConnected) {
        fim = d.fim;
        pintaFim();
      }
    })
    .catch(() => {});
  busca();
}
