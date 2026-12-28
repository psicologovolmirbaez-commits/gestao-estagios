'use strict';
// Campos da ficha do estagiário. Servem ao cadastro por convite e à tela do administrador.
// g: título de um bloco; passo: começa uma etapa do cadastro; adm: só na tela do administrador; hc: dica no cadastro.
// n: telefone, CEP ou ramal, que têm máscara e ficam gravados só com os números.
// op: não obrigatório no cadastro, com o texto que aparece ao lado do nome do campo.
// Horários da supervisão, de meia em meia hora, das 7h às 22h.
const HORARIOS = Array.from({ length: 31 }, (_, i) => String(7 + (i >> 1)).padStart(2, '0') + (i % 2 ? ':30' : ':00'));
window.CAMPOS_FICHA = [
  { g: 'Dados pessoais', passo: 'Dados pessoais' },
  { k: 'nome', l: 'Nome completo', t: 'text', w: 1, req: 1, ac: 'name' },
  { k: 'email', l: 'E-mail', t: 'email', adm: 1, h: 'Com o e-mail da conta Google, o estagiário ativo entra no sistema.' },
  { k: 'nascimento', l: 'Data de nascimento', t: 'date', ac: 'bday', hc: 'Idade mínima de 18 anos' },
  { k: 'telefone', l: 'Telefone ou WhatsApp', t: 'tel', n: 'telefone', ac: 'tel-national', hc: 'Celular ou fixo, com DDD' },
  { k: 'cep', l: 'CEP', t: 'text', n: 'cep', ac: 'postal-code', op: 'opcional', hc: 'Preenche rua, bairro e cidade.' },
  { k: 'cidade', l: 'Cidade', t: 'text', sug: CIDADES_RS, hc: 'De outro estado, inclua a sigla. Ex.: Florianópolis - SC' },
  { k: 'endereco', l: 'Endereço', t: 'text', w: 1, ac: 'address-line1', hc: 'Rua ou avenida' },
  { k: 'numero', l: 'Número', t: 'text', hc: 'Se não houver, escreva S/N.' },
  { k: 'complemento', l: 'Complemento', t: 'text', ac: 'address-line2', hc: 'Ex.: casa ou apto 101' },
  { k: 'bairro', l: 'Bairro', t: 'text', w: 1 },
  { g: 'Contato de emergência' },
  { k: 'urgNome', l: 'Nome do contato', t: 'text', w: 1 },
  { k: 'urgPar', l: 'Parentesco ou vínculo', t: 'sel', o: ['Mãe', 'Pai', 'Cônjuge ou companheiro(a)', 'Filho(a)', 'Irmão ou irmã', 'Avó ou avô', 'Tio(a)', 'Primo(a)', 'Amigo(a)', 'Outro'] },
  { k: 'urgTel', l: 'Telefone ou WhatsApp do contato', t: 'tel', n: 'telefone', hc: 'Celular ou fixo, com DDD' },
  { g: 'Dados acadêmicos', passo: 'Faculdade e estágio' },
  { k: 'faculdade', l: 'Instituição de ensino', t: 'ref', r: 'faculdades', w: 1, req: 1, hc: 'Se a sua não aparecer, peça ao Volmir para incluir.' },
  { k: 'semestre', l: 'Semestre', t: 'sel', o: Array.from({ length: 12 }, (_, i) => i + 1 + 'º') },
  { k: 'modalidade', l: 'Modalidade do curso', t: 'sel', o: ['Presencial', 'EAD', 'Híbrido'] },
  { g: 'Estágio' },
  { k: 'clinica', l: 'Clínica', t: 'sel', o: ['Cachoeirinha', 'Canoas'], req: 1 },
  { k: 'tipo', l: 'Tipo de estágio', t: 'sel', o: ['Estágio básico', 'Estágio específico'], req: 1 },
  { k: 'inicio', l: 'Início', t: 'date' },
  { k: 'fim', l: 'Término previsto', t: 'date' },
  { k: 'meta', l: 'Carga horária total', t: 'number', step: '0.5', hc: 'Em horas, como pede a faculdade' },
  { k: 'semanal', l: 'Carga horária semanal', t: 'number', step: '0.5', hc: 'Em horas, até 30 e sem passar da total' },
  { k: 'dias', l: 'Dias do estágio', t: 'dias', w: 1, op: 'se souber' },
  { k: 'ampliada', l: 'Liberar até 8 h por dia e 40 h por semana', t: 'marca', w: 1, adm: 1, h: 'Só para curso que alterna teoria e prática, em período sem aulas presenciais e com previsão no projeto pedagógico (Lei 11.788, art. 10, § 1º). O aluno vê, mas não muda.' },
  { g: 'Supervisão', passo: 'Supervisão e documentos' },
  { k: 'supDia', l: 'Dia da supervisão', t: 'sel', o: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'] },
  { k: 'supHora', l: 'Horário da supervisão', t: 'sel', o: HORARIOS },
  { k: 'supDia2', l: 'Segundo dia possível', t: 'sel', o: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'], op: 'opcional' },
  { k: 'supHora2', l: 'Horário do segundo dia', t: 'sel', o: HORARIOS, op: 'opcional' },
  { k: 'supForma', l: 'Preferência de supervisão', t: 'sel', o: ['Presencial', 'On-line', 'Indiferente'], w: 1 },
  { g: 'Documentação do estágio' },
  { k: 'docs', l: 'Documentos já entregues', t: 'dias', o: ['Termo de Compromisso de Estágio', 'Plano de Atividades', 'Convênio ou termo institucional', 'Documentação da faculdade', 'Documentação do local de estágio', 'Seguro', 'Nenhum até agora'], w: 1 },
  { k: 'docsOutros', l: 'Outros documentos', t: 'text', op: 'opcional' },
  { k: 'pendencias', l: 'Pendências', t: 'text', op: 'opcional' },
  { g: 'Informações complementares' },
  { k: 'info', l: 'Algo importante para organizar o estágio', t: 'area', w: 1, op: 'opcional', hc: 'Não inclua dados de saúde nem de pacientes.' },
];
// Campos que são da pessoa, e não do estágio. No banco ficam no cadastro "pessoas" (privado.campos_da_pessoa).
window.CAMPOS_DA_PESSOA = window.CAMPOS_FICHA.slice(0, window.CAMPOS_FICHA.findIndex(f => f.k === 'faculdade')).filter(f => f.k).map(f => f.k);
// Só os números de um telefone, CEP ou ramal, ou vazio se não valer. Tira o +55 e o zero antes do DDD, e nunca supõe o DDD.
// Mudou a regra aqui, mude também privado.numero_valido no banco.
const FONE = /^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])([2-9]\d{7}|9\d{8})$/;
window.limpaNumero = (tipo, v) => {
  const n = v.replace(/\D/g, '');
  if (tipo === 'cep') return n.length === 8 ? n : '';
  if (tipo === 'ramal') return n.length <= 6 ? n : '';
  if (tipo === 'telefone0800' && /^0800\d{7}$/.test(n)) return n;
  const f = n.replace(/^(55|0)(?=\d{10,11}$)/, '');
  return FONE.test(f) ? f : '';
};
// Pontua os números, mesmo incompletos.
window.pontua = (tipo, n) => tipo === 'ramal' ? n : tipo === 'cep' ? n.replace(/^(\d{5})(\d)/, '$1-$2')
  : n.startsWith('0800') ? n.replace(/^(\d{4})(\d{1,3})(\d*)$/, (_, a, b, c) => [a, b, c].filter(Boolean).join(' '))
  : n.startsWith('0') || n.length < 3 ? n
  : `(${n.slice(0, 2)}) ` + (n.length < 7 ? n.slice(2) : n.slice(2, n.length > 10 ? 7 : 6) + '-' + n.slice(n.length > 10 ? 7 : 6));
const AVISO_NUMERO = { telefone: 'Informe o DDD e o número, como (51) 99999-9999 ou (51) 3333-3333.', telefone0800: 'Informe o DDD e o número, ou um 0800.', cep: 'O CEP tem 8 números, no formato 00000-000.', ramal: 'O ramal tem até 6 números.' };
// Máscara: pontua enquanto a pessoa digita e, ao colar, aproveita o número que vier com +55, zero ou texto junto.
window.ligaNumero = (x, tipo) => {
  const max = { cep: 8, ramal: 6 }[tipo] || 11;
  x.inputMode = x.type === 'tel' ? 'tel' : 'numeric';
  const confere = () => x.setCustomValidity(x.value.trim() && !limpaNumero(tipo, x.value) ? AVISO_NUMERO[tipo] : '');
  x.addEventListener('input', ev => {
    const n = x.value.replace(/\D/g, ''), digitou = /^(insertText|insertCompositionText|delete)/.test(ev.inputType || ''), bom = limpaNumero(tipo, x.value);
    // Quem começa com "+" ainda vai digitar o 55: a pontuação espera o fim.
    if (!digitou) { if (bom) x.value = pontua(tipo, bom); }
    else if (!x.value.startsWith('+')) {
      const fim = x.selectionStart === x.value.length, antes = x.value.slice(0, x.selectionStart).replace(/\D/g, '').length;
      x.value = pontua(tipo, n.slice(0, n.startsWith('0') && max === 11 && !n.startsWith('0800') ? 12 : max));
      let p = x.value.length;
      if (!fim) for (p = 0; p < x.value.length && x.value.slice(0, p).replace(/\D/g, '').length < antes;) p++;
      x.setSelectionRange(p, p);
    }
    confere();
  });
  x.addEventListener('change', () => { const n = limpaNumero(tipo, x.value); if (n) x.value = pontua(tipo, n); confere(); });
  return confere;
};
// Horas por extenso: 1.5 vira "1 h 30 min".
window.fh = n => { const m = Math.round(n * 60), a = m / 60 | 0, b = m % 60; return [a || !b ? a.toLocaleString('pt-BR') + ' h' : '', b ? b + ' min' : ''].filter(Boolean).join(' '); };
// Limites da Lei 11.788, art. 10, em horas. Mudou aqui, mude também privado.conferir_carga e privado.conferir_jornada no banco.
// O administrador pode liberar o limite maior na ficha, para o caso do § 1º.
window.limiteDe = ampliada => ampliada ? { dia: 8, semana: 40 } : { dia: 6, semana: 30 };
const contaDias = n => n === 1 ? '1 dia' : n + ' dias';
// Confere datas e horas do estágio. Devolve o campo com problema e o aviso, ou null. Campo vazio não é conferido aqui.
window.confereTempo = ({ inicio, fim, meta, semanal, dias, ampliada }) => {
  const L = limiteDe(ampliada);
  if (inicio && fim && fim <= inicio) return { k: 'fim', m: 'O término precisa ser depois do início.' };
  if (+semanal > L.semana) return { k: 'semanal', limite: 1, m: `A carga horária semanal não pode passar de ${L.semana} horas.` };
  if (dias.length && +semanal > L.dia * dias.length) return { k: 'semanal', limite: 1, m: `Com ${fh(semanal)} em ${contaDias(dias.length)}, são ${fh(semanal / dias.length)} por dia, e o limite é de ${L.dia} h. Marque mais dias ou diminua a carga semanal.` };
  if (+meta && +semanal > +meta) return { k: 'semanal', m: 'A carga horária semanal não pode ser maior que a total.' };
  return null;
};
// Quantos dias do estágio caem no período, contando o primeiro e o último.
const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
window.diasDoEstagio = (inicio, fim, dias) => {
  let n = 0;
  for (const d = new Date(inicio + 'T00:00Z'), f = new Date(fim + 'T00:00Z'); d <= f; d.setUTCDate(d.getUTCDate() + 1)) if (dias.includes(DIAS_SEMANA[d.getUTCDay()])) n++;
  return n;
};
// Avisa quando a carga horária não combina com o período. Não impede de salvar: há férias, feriados e estágios fora do comum.
// Sem dias marcados, a conta é pela proporção de semanas, e o aviso diz que é aproximada.
// O excesso só avisa quando passa de 20% da carga total e também de 30 h, folga para feriados e faltas.
// "feitas" traz as horas cumpridas, { total, hoje }. Com o estágio em andamento, a conta soma essas horas aos dias que restam,
// e assim mudar os dias da semana não mexe no que já passou. Sem "feitas", como no cadastro, vale o período inteiro.
window.avisoTempo = ({ inicio, fim, meta, semanal, dias }, feitas) => {
  if (!inicio || !fim || !+meta || !+semanal || fim <= inicio) return '';
  const hoje = new Date().toLocaleDateString('sv-SE'), anda = !!feitas && inicio < hoje, conta = dias.length ? dias : DIAS_SEMANA, porDia = semanal / conta.length;
  let n = diasDoEstagio(anda ? hoje : inicio, fim, conta), cabem = n * porDia;
  // As horas de hoje já estão nas cumpridas: hoje só soma o que falta para completar o dia.
  if (anda && feitas.hoje > 0 && fim >= hoje && diasDoEstagio(hoje, hoje, conta)) { cabem -= Math.min(feitas.hoje, porDia); if (feitas.hoje >= porDia) n--; }
  const total = cabem + (anda ? feitas.total : 0);
  if (total >= meta - 0.01 && total <= +meta + Math.max(30, meta * 0.2) + 0.01) return '';
  // O texto usa horas inteiras. A diferença sai dos números já arredondados, para a conta mostrada sempre fechar.
  const feito = anda ? Math.round(feitas.total) : 0, resta = Math.round(cabem), alvo = Math.round(meta), sobra = feito + resta - alvo, cerca = dias.length ? '' : 'cerca de ';
  if (total < meta && sobra >= 0) return '';
  const soma = !anda ? dias.length ? `O período tem ${contaDias(n)} de estágio, que somam ${fh(resta)}` : `Com ${fh(semanal)} por semana, o período soma cerca de ${fh(resta)}`
    : !n ? `São ${fh(feito)} cumpridas, e não restam dias de estágio até o término`
    : `São ${fh(feito)} cumpridas e mais ${cerca}${fh(resta)} ${dias.length ? n === 1 ? 'no dia que resta' : `nos ${n} dias que restam` : 'até o término'}`;
  const compara = sobra < 0 ? `${sobra > -2 ? 'Falta' : 'Faltam'} ${cerca}${fh(-sobra)} para a carga total de ${fh(alvo)}.${anda ? ' Horas ainda não registradas não entram na conta.' : ''}`
    : `São ${cerca}${fh(sobra)} a mais que a carga total de ${fh(alvo)}. Veja se o término e a carga semanal estão certos.`;
  return `${soma}. ${compara}${dias.length ? '' : ' Marque os dias do estágio para uma conta exata.'}`;
};
// Avisa quando um compromisso cai depois do término previsto. Não impede: o estágio pode ser prorrogado.
window.avisoTermino = (fim, data) => fim && data > fim ? `Esta data passa do término previsto do estágio, ${fim.split('-').reverse().join('/')}.` : '';
// Mostra a mensagem no formulário e rola até ela: no fim de um formulário longo, ela ficaria fora da tela.
window.mostraErro = (p, m) => { p.textContent = m; p.hidden = false; p.scrollIntoView({ block: 'center' }); };
// Atividades do registro de horas. Mudou aqui, mude também privado.campos e public.horas_salvar no banco.
window.ESTUDO = 'Estudo e relatórios';
window.ATIVIDADES = ['Grupo de atendimento', 'Observação da rotina', 'Supervisão e reuniões', ESTUDO];
