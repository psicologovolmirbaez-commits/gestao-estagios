// Datas, dias e carga horária do estágio.

// Horas por extenso: 1.5 vira "1 h 30 min".
export const fh = n => {
  const m = Math.round(n * 60),
    a = (m / 60) | 0,
    b = m % 60;
  return [a || !b ? a.toLocaleString('pt-BR') + ' h' : '', b ? b + ' min' : ''].filter(Boolean).join(' ');
};
// Limites da Lei 11.788, art. 10, em horas. Mudou aqui, mude também privado.conferir_carga e public.horas_salvar no banco.
// O administrador pode liberar o limite maior na ficha, para o caso do § 1º.
export const limiteDe = ampliada => (ampliada ? { dia: 8, semana: 40 } : { dia: 6, semana: 30 });
const contaDias = n => (n === 1 ? '1 dia' : n + ' dias');
// Confere datas e horas do estágio. Devolve o campo com problema e o aviso, ou null. Campo vazio não é conferido aqui.
export const confereTempo = ({ inicio, fim, meta, semanal, dias, ampliada }) => {
  const L = limiteDe(ampliada);
  if (inicio && fim && fim <= inicio) return { k: 'fim', m: 'O término precisa ser depois do início.' };
  if (+semanal > L.semana) return { k: 'semanal', limite: 1, m: `A carga horária semanal não pode passar de ${L.semana} horas.` };
  if (dias.length && +semanal > L.dia * dias.length)
    return {
      k: 'semanal',
      limite: 1,
      m: `Com ${fh(semanal)} em ${contaDias(dias.length)}, são ${fh(semanal / dias.length)} por dia, e o limite é de ${L.dia} h. Marque mais dias ou diminua a carga semanal.`,
    };
  if (+meta && +semanal > +meta) return { k: 'semanal', m: 'A carga horária semanal não pode ser maior que a total.' };
  return null;
};
const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
// O nome do dia, como nos "Dias do estágio".
export const nomeDoDia = data => DIAS_SEMANA[new Date(data + 'T00:00Z').getUTCDay()];
// Quantos dias do estágio caem no período, contando o primeiro e o último.
export const diasDoEstagio = (inicio, fim, dias) => {
  let n = 0;
  for (const d = new Date(inicio + 'T00:00Z'), f = new Date(fim + 'T00:00Z'); d <= f; d.setUTCDate(d.getUTCDate() + 1))
    if (dias.includes(DIAS_SEMANA[d.getUTCDay()])) n++;
  return n;
};
// Avisa quando a carga horária não combina com o período. Não impede de salvar: há férias, feriados e estágios fora do comum.
// Sem dias marcados, a conta é pela proporção de semanas, e o aviso diz que é aproximada.
// O excesso só avisa quando passa de 20% da carga total e também de 30 h, folga para feriados e faltas.
// "feitas" traz as horas cumpridas, { total, hoje }. Com o estágio em andamento, a conta soma essas horas aos dias que restam,
// e assim mudar os dias da semana não mexe no que já passou. Sem "feitas", como no cadastro, vale o período inteiro.
export const avisoTempo = ({ inicio, fim, meta, semanal, dias }, feitas) => {
  if (!inicio || !fim || !+meta || !+semanal || fim <= inicio) return '';
  const hoje = new Date().toLocaleDateString('sv-SE'),
    anda = !!feitas && inicio < hoje,
    conta = dias.length ? dias : DIAS_SEMANA,
    porDia = semanal / conta.length;
  let n = diasDoEstagio(anda ? hoje : inicio, fim, conta),
    cabem = n * porDia;
  // As horas de hoje já estão nas cumpridas: hoje só soma o que falta para completar o dia.
  if (anda && feitas.hoje > 0 && fim >= hoje && diasDoEstagio(hoje, hoje, conta)) {
    cabem -= Math.min(feitas.hoje, porDia);
    if (feitas.hoje >= porDia) n--;
  }
  const total = cabem + (anda ? feitas.total : 0);
  if (total >= meta - 0.01 && total <= +meta + Math.max(30, meta * 0.2) + 0.01) return '';
  // O texto usa horas inteiras. A diferença sai dos números já arredondados, para a conta mostrada sempre fechar.
  const feito = anda ? Math.round(feitas.total) : 0,
    resta = Math.round(cabem),
    alvo = Math.round(meta),
    sobra = feito + resta - alvo,
    cerca = dias.length ? '' : 'cerca de ';
  if (total < meta && sobra >= 0) return '';
  const soma = !anda
    ? dias.length
      ? `O período tem ${contaDias(n)} de estágio, que somam ${fh(resta)}`
      : `Com ${fh(semanal)} por semana, o período soma cerca de ${fh(resta)}`
    : !n
      ? `São ${fh(feito)} cumpridas, e não restam dias de estágio até o término`
      : `São ${fh(feito)} cumpridas e mais ${cerca}${fh(resta)} ${dias.length ? (n === 1 ? 'no dia que resta' : `nos ${n} dias que restam`) : 'até o término'}`;
  const compara =
    sobra < 0
      ? `${sobra > -2 ? 'Falta' : 'Faltam'} ${cerca}${fh(-sobra)} para a carga total de ${fh(alvo)}.${anda ? ' Horas ainda não registradas não entram na conta.' : ''}`
      : `São ${cerca}${fh(sobra)} a mais que a carga total de ${fh(alvo)}. Veja se o término e a carga semanal estão certos.`;
  return `${soma}. ${compara}${dias.length ? '' : ' Marque os dias do estágio para uma conta exata.'}`;
};
// Soma os minutos por dia e por semana, de segunda a domingo. Cada item traz { data, minutos }.
export const segundaDe = d => {
  const x = new Date(d + 'T00:00Z');
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
};
export const somaPorPeriodo = itens => {
  const dia = {},
    semana = {};
  for (const { data, minutos } of itens) {
    dia[data] = (dia[data] || 0) + minutos;
    semana[segundaDe(data)] = (semana[segundaDe(data)] || 0) + minutos;
  }
  return { dia, semana };
};
// Os dias e as semanas de "datas" que passam do limite. Não impede: o registro mostra o que aconteceu, e o psicólogo vê o excesso ao conferir.
export const excessos = (itens, datas, ampliada) => {
  const L = limiteDe(ampliada),
    t = somaPorPeriodo(itens),
    ds = [...new Set(datas)].sort(),
    acima = (l, soma, max) => l.filter(d => Math.round(soma[d]) > max * 60).map(d => ({ data: d, horas: Math.round(soma[d]) / 60, max }));
  return { dias: acima(ds, t.dia, L.dia), semanas: acima([...new Set(ds.map(segundaDe))], t.semana, L.semana) };
};
const dataCheia = d => d.split('-').reverse().join('/');
// Para o aluno, ao registrar. "itens" já inclui o registro que está no formulário.
export const avisoExcesso = (itens, data, ampliada, responsavel) => {
  const { dias, semanas } = excessos(itens, [data], ampliada),
    l = [...dias.map(x => ['o dia', x]), ...semanas.map(x => [`a semana de ${dataCheia(x.data)}`, x])];
  if (!l.length) return '';
  const partes = l.map(([q, x]) =>
    l.length > 1 ? `${q} chega a ${fh(x.horas)}, com limite de ${x.max} h` : `${q} chega a ${fh(x.horas)}, e o limite da lei é de ${x.max} h`,
  );
  return `Com este registro, ${partes.join(', e ')}. Registre só o que você fez. ${responsavel} verá este excesso ao conferir.`;
};
// Para o psicólogo, ao conferir: "14/12/2026, com 8 h de 6 h; semana de 14/12/2026, com 32 h de 30 h".
export const textoExcessos = ({ dias, semanas }) => {
  const l = [
    ...semanas.map(x => `semana de ${dataCheia(x.data)}, com ${fh(x.horas)} de ${x.max} h`),
    ...dias.map(x => `dia ${dataCheia(x.data)}, com ${fh(x.horas)} de ${x.max} h`),
  ];
  return l.slice(0, 5).join('; ') + (l.length > 5 ? `; e mais ${l.length - 5}` : '');
};
// Início do tratamento a mais de 3 meses de hoje: costuma ser o ano digitado errado. Só avisa.
export const avisoInicioDistante = (inicio, hoje) => {
  const [a, m, d] = hoje.split('-').map(Number),
    limite = new Date(Date.UTC(a, m + 2, d)).toISOString().slice(0, 10);
  return inicio > limite ? 'O início do tratamento está a mais de 3 meses de hoje. Confira a data. Você pode salvar assim mesmo.' : '';
};
// O registro de horas não pode ser de antes do estágio. Mudou aqui, mude também public.horas_salvar no banco.
export const antesDoInicio = (inicio, data) =>
  inicio && data && data < inicio
    ? `Esta data é anterior ao início do estágio, ${inicio.split('-').reverse().join('/')}. Se o início está errado, corrija em “Meus dados”.`
    : '';
// Avisa quando um compromisso cai depois do término previsto. Não impede: o estágio pode ser prorrogado.
export const avisoTermino = (fim, data) => (fim && data > fim ? `Esta data passa do término previsto do estágio, ${fim.split('-').reverse().join('/')}.` : '');
// O mesmo para os dois lados, para quem marca atendimento ou supervisão.
export const avisoPeriodo = (e, data) =>
  e?.inicio && data && data < e.inicio ? `Esta data é anterior ao início do estágio, ${e.inicio.split('-').reverse().join('/')}.` : avisoTermino(e?.fim, data);
// Datas e horas: o aluno informa e o psicólogo confere. Os campos "novo..." são a mudança que espera; até lá, vale o que já estava conferido.
export const TEMPO = ['inicio', 'fim', 'meta', 'semanal', 'dias'];
const novoDe = k => 'novo' + k[0].toUpperCase() + k.slice(1);
export const porConferir = x => x.status === 'Ativo' && (!x.conferido || !!x.novoInicio);
export const informado = x => Object.fromEntries(TEMPO.map(k => [k, (x.novoInicio ? x[novoDe(k)] : x[k]) ?? '']));
// Quem libera o limite maior é o administrador, então o aviso dele diz onde.
export const confereLimite = x => {
  const t = confereTempo(x);
  return t?.limite && !x.ampliada && !confereTempo({ ...x, ampliada: true, dias: +x.semanal > 30 ? [] : x.dias })?.limite
    ? { ...t, m: t.m + ' Se o curso se enquadra na exceção da lei, marque a liberação.' }
    : t;
};
