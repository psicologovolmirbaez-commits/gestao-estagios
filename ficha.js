'use strict';
// Campos da ficha do estagiário. Servem ao cadastro por convite e à tela do administrador.
// g: título de um bloco; passo: começa uma etapa do cadastro; adm: só na tela do administrador; hc: dica no cadastro.
// op: não obrigatório no cadastro, com o texto que aparece ao lado do nome do campo.
// Horários da supervisão, de meia em meia hora, das 7h às 22h.
const HORARIOS = Array.from({ length: 31 }, (_, i) => String(7 + (i >> 1)).padStart(2, '0') + (i % 2 ? ':30' : ':00'));
window.CAMPOS_FICHA = [
  { g: 'Dados pessoais', passo: 'Dados pessoais' },
  { k: 'nome', l: 'Nome completo', t: 'text', w: 1, req: 1, ac: 'name' },
  { k: 'email', l: 'E-mail', t: 'email', adm: 1, h: 'Com o e-mail da conta Google, o estagiário ativo entra no sistema.' },
  { k: 'nascimento', l: 'Data de nascimento', t: 'date', ac: 'bday', hc: 'Idade mínima de 18 anos' },
  { k: 'telefone', l: 'Telefone ou WhatsApp', t: 'tel', ac: 'tel-national', hc: 'Ex.: (51) 99999-9999' },
  { k: 'cep', l: 'CEP', t: 'text', ac: 'postal-code', op: 'opcional', hc: 'Preenche rua, bairro e cidade.' },
  { k: 'cidade', l: 'Cidade', t: 'text', sug: CIDADES_RS, hc: 'De outro estado, inclua a sigla. Ex.: Florianópolis - SC' },
  { k: 'endereco', l: 'Endereço', t: 'text', w: 1, ac: 'address-line1', hc: 'Rua ou avenida' },
  { k: 'numero', l: 'Número', t: 'text', hc: 'Se não houver, escreva S/N.' },
  { k: 'complemento', l: 'Complemento', t: 'text', ac: 'address-line2', hc: 'Ex.: casa ou apto 101' },
  { k: 'bairro', l: 'Bairro', t: 'text', w: 1 },
  { g: 'Contato de emergência' },
  { k: 'urgNome', l: 'Nome do contato', t: 'text', w: 1 },
  { k: 'urgPar', l: 'Parentesco ou vínculo', t: 'sel', o: ['Mãe', 'Pai', 'Cônjuge ou companheiro(a)', 'Filho(a)', 'Irmão ou irmã', 'Avó ou avô', 'Tio(a)', 'Primo(a)', 'Amigo(a)', 'Outro'] },
  { k: 'urgTel', l: 'Telefone ou WhatsApp do contato', t: 'tel', hc: 'Ex.: (51) 99999-9999' },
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
  { k: 'semanal', l: 'Carga horária semanal', t: 'number', step: '0.5', hc: 'Em horas, até 40 e sem passar da total' },
  { k: 'dias', l: 'Dias do estágio', t: 'dias', w: 1, op: 'se souber' },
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
// Confere datas e horas do estágio. Devolve o campo com problema e o aviso, ou null. Campo vazio não é conferido aqui.
window.confereTempo = ({ inicio, fim, meta, semanal }) => {
  if (inicio && fim && fim <= inicio) return { k: 'fim', m: 'O término precisa ser depois do início.' };
  if (+semanal > 40) return { k: 'semanal', m: 'A carga horária semanal não pode passar de 40 horas.' };
  if (+meta && +semanal > +meta) return { k: 'semanal', m: 'A carga horária semanal não pode ser maior que a total.' };
  return null;
};
// Avisa quando a carga horária não combina com o período. Não impede de salvar: há férias e estágios fora do comum.
window.avisoTempo = ({ inicio, fim, meta, semanal }) => {
  if (!inicio || !fim || !+meta || !+semanal || fim <= inicio) return '';
  const tem = Math.ceil((Date.parse(fim) - Date.parse(inicio)) / 6048e5), leva = Math.ceil(meta / semanal), n = x => x.toLocaleString('pt-BR'), s = x => n(x) + (x === 1 ? ' semana' : ' semanas'), hr = x => n(+x) + (+x === 1 ? ' hora' : ' horas');
  return leva > tem || leva * 2 < tem ? `Com ${hr(semanal)} por semana, ${hr(meta)} levam ${s(leva)}. O período tem ${n(tem)}.` : '';
};
// Atividades do registro de horas. Mudou aqui, mude também em supabase/11_revisao.sql.
window.ESTUDO = 'Estudo e relatórios';
window.ATIVIDADES = ['Grupo de atendimento', 'Observação da rotina', 'Supervisão e reuniões', ESTUDO];
// Nomes usados antes, que ainda podem vir de uma cópia de segurança. Os desconhecidos ficam como estão.
window.atividade = a => ({ 'Supervisão': ATIVIDADES[2], 'Reunião': ATIVIDADES[2], 'Grupo terapêutico': ATIVIDADES[0], 'Observação': ATIVIDADES[1], 'Estudo': ESTUDO })[a] || a;
