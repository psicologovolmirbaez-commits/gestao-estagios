// Atendimento que se repete toda semana, dias do estágio e limite de horas ao marcar. Só avisos: quem decide é o banco.
import { situacao } from './atendimento.js?v=69';
import { limiteDe, nomeDoDia } from './tempo.js?v=69';

const soma = (data, n) => {
  const d = new Date(data + 'T00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const br = d => d.slice(8) + '/' + d.slice(5, 7);
const lista = l => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l.at(-1) : l[0]);

// Seis meses depois, sem passar do fim do mês: 31/08 vai a 28/02. Mudou aqui, mude também public.atendimento_repetir no banco.
export const limiteRepetir = data => {
  const [a, m, d] = data.split('-').map(Number),
    ultimo = new Date(Date.UTC(a, m + 6, 0));
  return ultimo.getUTCDate() <= d ? ultimo.toISOString().slice(0, 10) : new Date(Date.UTC(a, m + 5, d)).toISOString().slice(0, 10);
};
// A sugestão é de 8 semanas.
export const ateSugerido = data => soma(data, 49);
export const datasSemanais = (data, ate) => {
  const l = [],
    fim = ate < limiteRepetir(data) ? ate : limiteRepetir(data);
  for (let d = data; d <= fim; d = soma(d, 7)) l.push(d);
  return l;
};

// Os próximos da mesma série que ainda vão acontecer. Mudou aqui, mude também privado.serie_seguintes no banco.
const quando = a => a.data + ' ' + a.hora;
export const seguintes = (atendimentos, x) =>
  x.serie ? atendimentos.filter(a => a.serie === x.serie && a.id !== x.id && situacao(a) === 'Agendado' && quando(a) > quando(x)) : [];
// Devolve a função que aplica a outro atendimento da série o que mudou em um deles: os mesmos campos e os mesmos dias de diferença.
export const mudancaDaSerie = (antes, x) => {
  const muda = Object.fromEntries(Object.entries(x).filter(([k, v]) => !['id', 'data', 'situacao', 'serie'].includes(k) && v !== antes[k])),
    dias = Math.round((Date.parse(x.data) - Date.parse(antes.data)) / 864e5);
  if (x.situacao === 'Cancelado' && antes.situacao !== 'Cancelado') muda.situacao = 'Cancelado';
  return a => ({ ...a, ...muda, data: soma(a.data, dias) });
};

// Quem tem estágio naquele dia, pelos dias e pelo período da ficha.
export const temEstagioEm = (e, data) => (e.dias || []).includes(nomeDoDia(data)) && (!e.inicio || data >= e.inicio) && (!e.fim || data <= e.fim);
// Avisa quando o dia da semana não é de estágio. Sem dias informados, não há o que avisar.
export const avisoDoDia = (e, data) => {
  if (!e?.dias?.length || e.dias.includes(nomeDoDia(data))) return '';
  const nomes = e.dias.map((d, i) => (d === 'Sábado' ? 'aos sábados' : (i ? '' : 'às ') + d.toLowerCase() + 's'));
  return `${e.nome} tem estágio ${lista(nomes)}. Este dia é ${nomeDoDia(data).toLowerCase()}.`;
};

// Avisa quando os atendimentos marcados, somados às horas já registradas, passam do limite do estagiário. "fora" traz os que vão ser trocados por estes.
export const avisoDeLimite = (dados, e, datas, minutos, fora = []) => {
  if (!e || !datas.length || !(minutos > 0)) return '';
  const L = limiteDe(e.ampliada),
    seg = d => soma(d, -((new Date(d + 'T00:00Z').getUTCDay() + 6) % 7)),
    dia = {},
    semana = {};
  const poe = (d, m) => {
    dia[d] = (dia[d] || 0) + m;
    semana[seg(d)] = (semana[seg(d)] || 0) + m;
  };
  dados.horas.filter(h => h.estagiario === e.id).forEach(h => poe(h.data, h.horas * 60));
  dados.atendimentos
    .filter(a => a.estagiario === e.id && !fora.includes(a.id) && ['Agendado', 'Realizado'].includes(situacao(a)))
    .forEach(a => poe(a.data, +a.duracao));
  datas.forEach(d => poe(d, minutos));
  const cita = l => (l.length > 3 ? `${l.slice(0, 3).map(br).join(', ')} e mais ${l.length - 3}` : lista(l.map(br))),
    noDia = datas.filter(d => dia[d] > L.dia * 60),
    naSemana = [...new Set(datas.map(seg))].filter(s => semana[s] > L.semana * 60),
    partes = [];
  if (noDia.length) partes.push(`de ${L.dia} h por dia em ${cita(noDia)}`);
  if (naSemana.length) partes.push(`de ${L.semana} h por semana ${naSemana.length === 1 ? 'na semana' : 'nas semanas'} de ${cita(naSemana)}`);
  return partes.length ? `${e.nome} passa do limite ${partes.join(' e do limite ')}.` : '';
};
