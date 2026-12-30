// Campos da ficha do estagiário. Servem ao cadastro por convite e à tela do administrador.
// g: título de um bloco; passo: começa uma etapa do cadastro; adm: só na tela do administrador; hc: dica no cadastro; quando é função, recebe o nome do responsável.
// n: telefone, CEP ou ramal, que têm máscara e ficam gravados só com os números.
// op: não obrigatório no cadastro, com o texto que aparece ao lado do nome do campo.
// esp: bloco só do estágio específico; gc, nota e lc: título, texto e nome de campo para o aluno; passoBasico: nome da etapa sem o bloco.
import { CIDADES_RS } from './cidades.js?v=77';

// Horários da supervisão, de meia em meia hora, das 7h às 22h.
const HORARIOS = Array.from({ length: 31 }, (_, i) => String(7 + (i >> 1)).padStart(2, '0') + (i % 2 ? ':30' : ':00'));
export const CAMPOS_FICHA = [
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
  {
    k: 'urgPar',
    l: 'Parentesco ou vínculo',
    t: 'sel',
    o: ['Mãe', 'Pai', 'Cônjuge ou companheiro(a)', 'Filho(a)', 'Irmão ou irmã', 'Avó ou avô', 'Tio(a)', 'Primo(a)', 'Amigo(a)', 'Outro'],
  },
  { k: 'urgTel', l: 'Telefone ou WhatsApp do contato', t: 'tel', n: 'telefone', hc: 'Celular ou fixo, com DDD' },
  { g: 'Dados acadêmicos', passo: 'Faculdade e estágio' },
  { k: 'faculdade', l: 'Instituição de ensino', t: 'ref', r: 'faculdades', w: 1, req: 1, hc: r => `Se a sua não aparecer, peça a ${r} para incluir.` },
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
  {
    k: 'ampliada',
    l: 'Liberar até 8 h por dia e 40 h por semana',
    t: 'marca',
    w: 1,
    adm: 1,
    h: 'Só para curso que alterna teoria e prática, em período sem aulas presenciais e com previsão no projeto pedagógico (Lei 11.788, art. 10, § 1º). O aluno vê, mas não muda.',
  },
  {
    g: 'Supervisão',
    gc: 'Preferência de supervisão',
    nota: 'Se ainda não souber, deixe em branco e informe depois em “Meus dados”.',
    esp: 1,
    passo: 'Supervisão e documentos',
    passoBasico: 'Documentos',
  },
  { k: 'supDia', l: 'Dia da supervisão', lc: 'Dia', t: 'sel', o: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'], op: 'opcional' },
  { k: 'supHora', l: 'Horário da supervisão', lc: 'Horário', t: 'sel', o: HORARIOS, op: 'opcional' },
  { k: 'supDia2', l: 'Segundo dia possível', t: 'sel', o: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'], op: 'opcional' },
  { k: 'supHora2', l: 'Horário do segundo dia', t: 'sel', o: HORARIOS, op: 'opcional' },
  { k: 'supForma', l: 'Preferência de supervisão', lc: 'Forma', t: 'sel', o: ['Presencial', 'On-line', 'Indiferente'], w: 1, op: 'opcional' },
  { g: 'Documentação do estágio' },
  {
    k: 'docs',
    l: 'Documentos já entregues',
    t: 'dias',
    o: [
      'Termo de Compromisso de Estágio',
      'Plano de Atividades',
      'Convênio ou termo institucional',
      'Documentação da faculdade',
      'Documentação do local de estágio',
      'Seguro',
      'Nenhum até agora',
    ],
    w: 1,
  },
  { k: 'docsOutros', l: 'Outros documentos', t: 'text', op: 'opcional' },
  { k: 'pendencias', l: 'Pendências', t: 'text', op: 'opcional' },
  { g: 'Informações complementares' },
  { k: 'info', l: 'Algo importante para organizar o estágio', t: 'area', w: 1, op: 'opcional', hc: 'Não inclua dados de saúde nem de pacientes.' },
];
// Campos que são da pessoa, e não do estágio. No banco ficam no cadastro "pessoas" (privado.campos_da_pessoa).
export const CAMPOS_DA_PESSOA = CAMPOS_FICHA.slice(
  0,
  CAMPOS_FICHA.findIndex(f => f.k === 'faculdade'),
)
  .filter(f => f.k)
  .map(f => f.k);
// O que se apaga quando a pessoa pede a exclusão dos dados. No banco: privado.campos_apagaveis.
export const CAMPOS_APAGAVEIS = [
  ...CAMPOS_DA_PESSOA.filter(k => !['nome', 'email'].includes(k)),
  'supDia',
  'supHora',
  'supDia2',
  'supHora2',
  'supForma',
  'pendencias',
  'info',
  'obs',
];
// Atividades do registro de horas. Mudou aqui, mude também privado.campos e public.horas_salvar no banco.
export const ESTUDO = 'Estudo e relatórios';
export const ATIVIDADES = ['Grupo de atendimento', 'Observação da rotina', 'Supervisão e reuniões', ESTUDO];
