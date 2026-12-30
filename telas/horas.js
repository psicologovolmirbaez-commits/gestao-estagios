// "Minhas horas", do estagiário.
import { dataBr, hoje } from '../base/datas.js?v=80';
import { fecha } from '../base/dialogo.js?v=80';
import { $, esc, toast } from '../base/dom.js?v=80';
import { estado } from '../base/estado.js?v=80';
import { abreDialogo, acoes, aoEnviar, opcoesHtml, SIGLAS } from '../base/formulario.js?v=80';
import { fatiaDaTela } from '../base/paginas.js?v=80';
import { ATIVIDADES, ESTUDO } from '../regras/campos.js?v=80';
import { avisoHorasRepetidas } from '../regras/repetidos.js?v=80';
import { antesDoInicio, avisoExcesso, avisoTermino, fh, limiteDe } from '../regras/tempo.js?v=80';
import { abrir } from './abrir.js?v=80';
import { espera, lido } from './lido.js?v=80';

export function horas() {
  const p = espera(lido.horas);
  if (p) return p;
  const pagina = fatiaDaTela('', lido.horas.registros),
    conta = lido.horas.estudo !== false,
    soma = l => l.reduce((s, r) => s + +r.horas, 0),
    fora = conta ? 0 : soma(lido.horas.registros.filter(r => r.atividade === ESTUDO)),
    at = +lido.horas.atendimentos || 0,
    t = at + soma(lido.horas.registros) - fora,
    m = +lido.horas.meta || 0;
  return `<section class="cfg"><div style="flex:1"><b>${fh(t)} cumpridas${m ? ' de ' + fh(m) : ''}</b>${m ? `<div class="tr" style="margin:10px 0 6px;background:var(--line)"><i style="width:${Math.min(100, (t / m) * 100)}%"></i></div>` : ''}<p>${at ? `Inclui ${fh(at)} de atendimentos da agenda, que contam sozinhos.` : 'Os atendimentos da agenda já contam sozinhos. Não registre de novo.'}</p>${fora ? `<p>Fora do total: ${fh(fora)} de estudo e relatórios, que a sua faculdade não aceita como horas de estágio.</p>` : ''}</div></section>
    <div class="bar" style="margin-top:22px"><h2>Registros</h2><button class="pri" data-hora="novo">Registrar horas</button></div>${lido.horas.registros.some(r => r.conferido) ? `<p>Registros já conferidos não mudam mais. Se houver erro, fale com ${esc(estado.responsavel)}.</p>` : ''}${
      lido.horas.registros.length
        ? `<table class="stack hs"><thead><tr><th>Data</th><th>Horas</th><th>Atividade</th><th>Conferência</th><th>Observações</th></tr></thead><tbody>${pagina.itens
            .map(
              r =>
                `<tr ${r.conferido ? '' : 'class="abre"'}>${[
                  ['Data', r.conferido ? dataBr(r.data) : `<button class="link" data-hora="${esc(r.id)}" title="Editar registro">${dataBr(r.data)}</button>`],
                  ['Horas', fh(+r.horas)],
                  ['Atividade', esc(r.atividade)],
                  ['Conferência', r.conferido ? '<span class="tag t-ok">Conferido</span>' : 'A conferir'],
                  ['Observações', esc(r.obs)],
                ]
                  .map(([a, b]) => (b === '' ? '<td class="nd"></td>' : `<td data-l="${a}"><div>${b}</div></td>`))
                  .join('')}</tr>`,
            )
            .join('')}</tbody></table>${pagina.rodape}`
        : '<p>Nenhuma hora registrada ainda.</p>'
    }`;
}
export function formHoras(id) {
  const L = limiteDe(lido.horas.ampliada),
    r = (id && lido.horas.registros.find(x => x.id === id)) || {},
    tot = Math.round((+r.horas || 0) * 60),
    mins = Array.from({ length: 12 }, (_, i) => i * 5),
    fim = lido.horas.encerrado, // só de quem já saiu
    ultima = fim && fim < hoje() ? fim : hoje();
  abreDialogo(
    `<form><h2 id="dt" style="margin-bottom:18px">${r.id ? 'Editar registro' : 'Registrar horas'}</h2><fieldset><label class="f">Data<input name="data" type="date" required min="${esc(lido.horas.inicio || '2020-01-01')}" max="${esc(ultima)}" value="${esc(r.data || ultima)}">${fim ? `<em>O estágio terminou em ${dataBr(fim)}.</em>` : ''}</label><div class="hm"><label class="f">Horas<input name="horas" type="number" min="0" max="${L.dia}" step="1" inputmode="numeric" placeholder="0" value="${tot ? (tot / 60) | 0 : ''}"></label><label class="f">Minutos<select name="minutos">${mins.map(n => `<option ${n === tot % 60 ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div><p class="guarda av w" id="horafim" role="status" style="margin:0" hidden></p><p class="guarda av w" id="horaexc" role="status" style="margin:0" hidden></p><p class="guarda av w" id="horarep" role="status" style="margin:0" hidden></p><p class="w none">Cada registro vai até ${L.dia} h. Se você fez mais no dia, lance o restante em outro.</p><label class="f w">Atividade<select name="atividade" required>${opcoesHtml(r.atividade && !ATIVIDADES.includes(r.atividade) ? [...ATIVIDADES, r.atividade] : ATIVIDADES, r.atividade, 'Escolher')}</select><em>${lido.horas.estudo === false ? 'Estudo e relatórios podem ser registrados, mas a sua faculdade não os conta no total.' : 'Os atendimentos da agenda já contam sozinhos.'}</em></label><label class="f w">Observações <span class="op">(opcional)</span><textarea name="obs" maxlength="500">${esc(r.obs)}</textarea><em>${SIGLAS}</em></label></fieldset>${acoes('Salvar', r.id ? `<button type="button" class="bad" data-horaexc="${esc(r.id)}">Excluir</button>` : '')}</form>`,
  );
  // O navegador recusa a data pelo "min"; o texto diz por quê.
  const d = $('dlg').querySelector('[name=data]'),
    veData = () => {
      d.setCustomValidity(antesDoInicio(lido.horas.inicio, d.value));
      const t = fim ? '' : avisoTermino(lido.horas.fim, d.value);
      $('horafim').hidden = !t;
      $('horafim').textContent = t && t + ' Você pode registrar assim mesmo. Se o estágio foi prorrogado, atualize a data em “Meus dados”.';
    };
  d.addEventListener('input', veData);
  veData();
  // Nenhum destes avisos impede de salvar.
  const fm = $('dlg').querySelector('form'),
    mostra = (id, t) => {
      $(id).hidden = !t;
      $(id).textContent = t;
    },
    outros = [
      ...Object.entries(lido.horas.agenda).map(([data, m]) => ({ data, minutos: +m })),
      ...lido.horas.registros.filter(x => x.id !== r.id).map(x => ({ data: x.data, minutos: x.horas * 60 })),
    ],
    veAvisos = () => {
      const data = fm.data.value,
        minutos = fm.horas.value * 60 + +fm.minutos.value;
      mostra('horarep', avisoHorasRepetidas(lido.horas.registros, r.id, { data, atividade: fm.atividade.value, minutos }));
      // Acima do limite do registro, a mensagem é outra: a de lançar o restante em outro.
      const vale = data && minutos > 0 && minutos <= L.dia * 60;
      mostra('horaexc', vale ? avisoExcesso([...outros, { data, minutos }], data, lido.horas.ampliada, estado.responsavel) : '');
    };
  fm.addEventListener('input', veAvisos);
  veAvisos();
  aoEnviar(async f => {
    const min = f.get('horas') * 60 + +f.get('minutos');
    if (!(min > 0)) throw { m: 'Informe o tempo. Ele precisa ser maior que zero.' };
    if (min > L.dia * 60) throw { m: `Cada registro vai até ${L.dia} h. Se você fez mais no dia, lance o restante em outro.` };
    await lido.sistema.horasSalvar({ ...Object.fromEntries(f), id: r.id });
    fecha();
    toast('Horas salvas.');
    abrir('horas');
  }, 'Salvando…');
}
