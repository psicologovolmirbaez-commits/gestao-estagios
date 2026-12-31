// Calendário do administrador: a semana, o dia e os estagiários previstos.
import { daClinica, nomeComPapel, nomeCurtoDe, nomeDe } from '../base/cadastros.js?v=82';
import { dataBr, diasDe, iso, minutos, porHora, relogio, segunda } from '../base/datas.js?v=82';
import { esc, seta, SETA_ANTES, SETA_DEPOIS, tag, telaGrande } from '../base/dom.js?v=82';
import { COLECOES, estado } from '../base/estado.js?v=82';
import { supervisaoVale } from '../regras/atendimento.js?v=82';
import { nomeCurto } from '../regras/estagio.js?v=82';
import { temEstagioEm } from '../regras/repeticao.js?v=82';
import { CLINICAS } from '../regras/opcoes.js?v=82';
import { cartao, contaEventos, evento, fora } from './eventos.js?v=82';
import { paraResolver } from './pendencias.js?v=82';

export const botaoConvidar = () => (estado.demo ? '' : '<button class="pri" data-ir="convites">Convidar estagiário</button>');
function inicio() {
  return `<section class="vazio"><h2>Comece pelo primeiro cadastro</h2><p>Convide os estagiários, que preenchem a própria ficha, e cadastre os pacientes. Os atendimentos que você marcar aparecem aqui, dia a dia.</p><div>${botaoConvidar()}<button data-novo="pacientes">Novo paciente</button><button data-demo="1">Ver com dados de exemplo</button></div></section>`;
}
// Em telas grandes a agenda ocupa a altura da janela e rola por dentro, então a coluna lista tudo. No celular, aparece um dia por vez. Acima de CHEIO eventos, a visão do dia aperta os cartões.
const CHEIO = 12,
  LIVRE = 30;
// Dia escolhido no celular: o do endereço, hoje ou a segunda-feira.
export const diaSel = () => {
  if (estado.dia) return estado.dia;
  const h = iso(new Date()),
    l = diasDe(segunda(estado.semana)).map(d => d[1]);
  return l.includes(h) ? h : l[0];
};
function colunaDia(d, evs) {
  return (
    evs
      .filter(e => e.data === d)
      .sort(porHora)
      .map(cartao)
      .join('') || '<span class="none">Sem atendimentos</span>'
  );
}
// Semana em colunas, do administrador. A do estagiário fica em telas/agenda.js. O domingo só aparece quando há algo marcado nele.
// Com "novo", o espaço livre do dia e o botão + abrem um evento novo naquela data. O nome do dia abre a visão do dia.
function grade(ini, evs, rodape = () => '', novo = false) {
  const hj = iso(new Date()),
    ds = diasDe(ini).filter(([, d], i) => i < 6 || evs.some(e => e.data === d) || d === estado.dia);
  if (!telaGrande.matches) {
    const s = diaSel();
    return `<div class="fx" role="group" aria-label="Dia" style="--n:${ds.length}">${ds
      .map(([n, d]) => {
        const l = evs.filter(e => e.data === d && !fora(e));
        return `<button data-abredia="${d}" data-troco="1" aria-pressed="${d === s}" aria-label="${n}, ${dataBr(d).slice(0, 5)}${d === hj ? ', hoje' : ''}, ${contaEventos(l) || 'nada marcado'}" class="${d === hj ? 'hoje' : ''}"><span>${n.slice(0, 3)}</span><b>${+d.slice(8)}</b><span class="pts">${CLINICAS.filter(
          c => l.some(e => e.clinica === c),
        )
          .map(c => `<span class="${c}"><i class="pt"></i></span>`)
          .join('')}</span></button>`;
      })
      .join('')}</div>${visaoDia(s, evs, rodape, novo, true)}`;
  }
  if (estado.dia) return visaoDia(estado.dia, evs, rodape, novo);
  return `<div class="week ${ds.length > 6 ? 'sete' : ''}">${ds.map(([n, d]) => `<div class="day ${d === hj ? 'hoje' : ''} ${novo ? 'livre' : ''}" ${novo ? `data-novodia="${d}"` : ''}><b><button data-abredia="${d}" title="Ver o dia"><i>${+d.slice(8)}</i> ${n}</button></b>${novo ? `<button class="mais" data-novodia="${d}" aria-label="Novo evento, ${n}, ${dataBr(d).slice(0, 5)}" title="Novo evento">+</button>` : ''}<div class="evs" data-rola="${d}">${colunaDia(d, evs)}</div>${rodape(n, d)}</div>`).join('')}</div>`;
}
// Um dia inteiro em sequência, com uma coluna por clínica ou, com "lista" (celular), tudo em uma só. Mostra todos os eventos e os intervalos livres.
function visaoDia(d, evs, rodape, novo, lista) {
  const l = evs.filter(e => e.data === d).sort(porHora),
    canc = l.filter(e => e.situacao === 'Cancelado'),
    v = l.filter(e => e.situacao !== 'Cancelado'),
    cs = estado.clinica && novo ? [estado.clinica] : CLINICAS.filter(c => novo || l.some(e => e.clinica === c));
  const n = diasDe(segunda(estado.semana)).find(x => x[1] === d)[0],
    card = e => evento(e, lista ? (e.quando ?? e.hora ?? '') : e.hora ? e.hora + (e.duracao ? ' às ' + relogio(minutos(e.hora) + +e.duracao) : '') : '');
  let h = '',
    fim = null;
  for (const t of [...new Set(v.map(e => e.hora || ''))]) {
    const m = t ? minutos(t) : null,
      g = v.filter(e => (e.hora || '') === t);
    if (t && fim !== null && m - fim >= LIVRE) {
      const txt = `Livre das ${relogio(fim)} às ${t}`;
      h += novo
        ? `<button class="vago" data-novodia="${d}" data-hora0="${relogio(fim)}">${txt} <span>Novo evento</span></button>`
        : `<div class="vago">${txt}</div>`;
    }
    h += lista
      ? g.map(card).join('')
      : `<div class="dlin"><time>${t || 'Sem horário'}</time>${cs
          .map(
            c =>
              `<div>${g
                .filter(e => e.clinica === c)
                .map(card)
                .join('')}</div>`,
          )
          .join('')}</div>`;
    // Reunião não tem duração: depois dela, não dá para dizer quando o horário fica livre.
    if (t) fim = g.some(e => !e.duracao) ? null : Math.max(fim ?? 0, ...g.map(e => m + +e.duracao));
  }
  return `<section class="dia ${lista ? 'lista' : v.length > CHEIO ? 'cheio' : ''}" data-rola="dia" data-dia="${d}" style="--n:${cs.length || 1}">${l.length ? `<p>${lista ? (d === iso(new Date()) ? 'Hoje' : n) + ': ' : ''}${(t => (lista ? t.toLowerCase() : t))(contaEventos(v) || 'Nada marcado')}${canc.length ? `, além de ${canc.length} ${canc.length === 1 ? 'cancelado' : 'cancelados'}` : ''}</p>` : ''}${rodape(n, d)}${v.length ? `${lista ? '' : `<div class="dlin cab"><span></span>${cs.map(c => `<b>${tag(c)}</b>`).join('')}</div>`}${h}` : '<p class="none">Nada marcado neste dia.</p>'}${canc.length ? `<details><summary>${canc.length === 1 ? '1 cancelado' : canc.length + ' cancelados'}</summary><div class="canc">${canc.map(card).join('')}</div></details>` : ''}</section>`;
}
const barraSemana = (ini, resumo = '') => {
  if (estado.dia && telaGrande.matches) {
    const x = new Date(estado.dia + 'T12:00'),
      v = n => {
        const y = new Date(x);
        y.setDate(y.getDate() + n);
        return iso(y);
      },
      hj = iso(new Date());
    return `<div class="bar"><h2 tabindex="-1">${x.toLocaleDateString('pt-BR', { weekday: 'long' }).replace(/^./, c => c.toUpperCase())}, ${dataBr(estado.dia)}</h2><button data-abredia="">Ver a semana</button><button data-abredia="${hj}" data-troco="1">Hoje</button>${seta(`data-abredia="${v(-1)}" data-troco="1"`, 'Dia anterior', SETA_ANTES)}${seta(`data-abredia="${v(1)}" data-troco="1"`, 'Próximo dia', SETA_DEPOIS)}</div>`;
  }
  const f = new Date(ini);
  f.setDate(f.getDate() + 5);
  const mes = d => d.toLocaleDateString('pt-BR', { month: 'long' });
  return `<div class="bar"><h2>${ini.getDate()}${mes(ini) === mes(f) ? '' : ' de ' + mes(ini)} a ${f.getDate()} de ${mes(f)}</h2>${resumo ? `<span class="none so-g">${resumo}</span>` : ''}<button data-sem="0">Hoje</button>${seta('data-sem="-1"', 'Semana anterior', SETA_ANTES)}${seta('data-sem="1"', 'Próxima semana', SETA_DEPOIS)}</div>`;
};
// Quem tem estágio no dia, pelos dias e pelo período da ficha. É previsão: não diz quem atende nem confirma presença.
// Com pouca altura ou em três colunas, a semana mostra só a contagem, e o clique abre os nomes daquele dia. Os dias abertos continuam abertos quando a tela é repintada.
export const diasAbertos = new Set();
function previstos(l, d) {
  if (!l.length) return '';
  const cs = estado.clinica ? [estado.clinica] : CLINICAS.filter(c => l.some(e => e.clinica === c)),
    n = c => l.filter(e => e.clinica === c).length,
    ab = diasAbertos.has(d);
  const nomes = c =>
    l
      .filter(e => e.clinica === c)
      .map(
        (e, i, t) =>
          `<button data-ver="estagiarios" data-id="${esc(e.id)}" title="Abrir a ficha de ${esc(e.nome)}">${esc(nomeCurto(estado.dados.estagiarios, e))}${i < t.length - 1 ? ',' : ''}</button>`,
      )
      .join(' ');
  return `<div class="est ${ab ? 'ab' : ''}" role="group" aria-label="Estagiários previstos"><span class="et" title="Previstos pelos dias e pelo período do estágio. Não confirma presença.">Estagiários${estado.clinica ? ':' : ''}</span><button class="ec" data-ests="${d}" aria-expanded="${ab}" aria-label="Estagiários previstos: ${cs.map(c => n(c) + ' em ' + c).join(', ')}" title="Mostrar ou esconder os nomes. É previsão, não confirma presença.">Estagiários ${cs.map(c => `<span class="${c}"><i class="pt"></i>${n(c)}</span>`).join('')}</button> ${estado.clinica ? `<span class="en">${nomes(estado.clinica)}</span>` : cs.map(c => `<div class="${c}" title="${c}"><i class="pt"></i><span><span class="vh">${c}: </span>${nomes(c)}</span></div>`).join('')}</div>`;
}
export function semana() {
  const ini = segunda(estado.semana),
    ds = diasDe(ini).map(d => d[1]),
    ats = daClinica('atendimentos').filter(a => ds.includes(a.data)),
    at = daClinica('estagiarios').filter(e => e.status === 'Ativo');
  const evs = [
    ...ats.map(a => ({
      ...a,
      abre: 'atendimentos',
      titulo: nomeDe('pacientes', a.paciente),
      curto: a.estagiario ? nomeCurtoDe(a.estagiario) : (a.psicologo || '').split(' ')[0],
      quem: a.estagiario ? nomeDe('estagiarios', a.estagiario) : a.psicologo,
      papel: a.estagiario ? nomeComPapel(a.estagiario) : '',
    })),
    ...daClinica('reunioes').map(r => ({ ...r, abre: 'reunioes', titulo: 'Reunião ' + r.tipo.toLowerCase(), quem: r.clinica, curto: r.clinica })),
    ...daClinica('supervisoes')
      .filter(supervisaoVale)
      .map(s => ({
        ...s,
        situacao: '',
        sup: s.situacao,
        abre: 'supervisoes',
        titulo: 'Supervisão',
        curto: nomeCurtoDe(s.estagiario),
        quem: nomeDe('estagiarios', s.estagiario) + (s.forma === 'On-line' ? ', on-line' : ''),
      })),
  ];
  const rodape = (n, d) =>
    previstos(
      at.filter(e => temEstagioEm(e, d)),
      d,
    );
  // Cancelado não entra na conta, como na visão do dia.
  const n = ats.filter(a => a.situacao !== 'Cancelado').length,
    f = ats.filter(a => a.situacao === 'Realizado').length;
  return (
    barraSemana(ini, `${n} ${n === 1 ? 'atendimento' : 'atendimentos'}, ${f} ${f === 1 ? 'realizado' : 'realizados'}`) +
    paraResolver() +
    (COLECOES.every(c => !estado.dados[c].length) ? inicio() : grade(ini, evs, rodape, true))
  );
}
