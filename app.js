// Telas do administrador e portal de estudos.
import { ligaNumero, mostraErro } from './base/campo.js?v=64';
import { diasDe, dt, fd, iso, minutos, porHora, relogio, segunda, semanaDe } from './base/datas.js?v=64';
import { $, ANT, esc, FILTRA, ico, PROX, seta, tag, toast, X } from './base/dom.js?v=64';
import { alvo, aoPintar, bloqueado, COLECOES, estado, noPortal, pinta, vazio } from './base/estado.js?v=64';
import { MANUAL } from './base/manual.js?v=64';
import { anda, fatia } from './base/paginas.js?v=64';
import { opcoesSit, pedidaPeloAluno, situacao, valeSup } from './regras/atendimento.js?v=64';
import { ATIVIDADES, CAMPOS_FICHA, ESTUDO } from './regras/campos.js?v=64';
import { confereAgenda, conflito } from './regras/conflito.js?v=64';
import { compara, defeitoDaCopia, FORMATO_COPIA, VERSAO_COPIA } from './regras/copia.js?v=64';
import { contaEstudo, emailRepetido, estagiosDe, horasDe, mesmoEmail, nomeCurto, ordemDe, papel, podeNovo } from './regras/estagio.js?v=64';
import { limpaNumero, pontua } from './regras/numeros.js?v=64';
import { ABORD, ASS, CL, DIAS, EXCECAO, EXTERNA, FORA, RESP, SIT, SUPS, TIPO } from './regras/opcoes.js?v=64';
import { planilha } from './regras/planilha.js?v=64';
import { avisoTempo, avisoTermino, confereLimite, fh, informado, porConferir, TEMPO } from './regras/tempo.js?v=64';
import { conexao } from './servicos/conexao.js?v=64';
import { entrada } from './telas/porta.js?v=64';
import { telasDeEntrada } from './telas/entrada.js?v=64';
import { telaDoHistorico } from './telas/historico.js?v=64';
import { telasDeEstagio } from './telas/relatorios.js?v=64';

const clinica = { k: 'clinica', l: 'Clínica', t: 'sel', o: CL, req: 1 };
const psi = { k: 'psicologo', l: 'Psicólogo encarregado', t: 'text', req: 1, d: RESP, list: 1 };
// f = campos do formulário; c = colunas da tabela; flt = campo do filtro
const S = {
  estagiarios: {
    n: 'Estagiários',
    s: 'estagiário',
    a: 'Novo',
    nome: x => x.nome,
    flt: 'tipo',
    f: [
      ...CAMPOS_FICHA.flatMap(f =>
        f.k === 'clinica'
          ? [f, { k: 'status', l: 'Situação', t: 'sel', o: ['Ativo', 'Aguardando autorização', 'Aguardando o aluno', ...FORA], d: 'Ativo', req: 1 }]
          : f.k === 'fim'
            ? [f, { k: 'encerrado', l: 'Término real', t: 'date', soEd: 1 }]
            : [f],
      ),
      { g: 'Anotações' },
      { k: 'obs', l: 'Observações', t: 'area', w: 1 },
    ],
    // Só o banco grava estes. Aparecem no histórico, não no formulário.
    so: [
      { k: 'conferido', l: 'Datas e horas conferidas em', t: 'date' },
      { k: 'mudou', l: 'Datas e horas informadas em', t: 'date' },
      { k: 'novoInicio', l: 'Início, a conferir', t: 'date' },
      { k: 'novoFim', l: 'Término previsto, a conferir', t: 'date' },
      { k: 'novoMeta', l: 'Carga horária total, a conferir', t: 'number' },
      { k: 'novoSemanal', l: 'Carga horária semanal, a conferir', t: 'number' },
      { k: 'novoDias', l: 'Dias do estágio, a conferir', t: 'dias' },
    ],
    c: [
      'nome',
      'clinica',
      'tipo',
      'dias',
      [
        'Horas cumpridas',
        x => fh(horas(x.id)) + (x.meta ? ' de ' + fh(+x.meta) : ''),
        x => (+x.meta ? `<div class="tr"><i style="width:${Math.min(100, (horas(x.id) / x.meta) * 100)}%"></i></div>` : ''),
      ],
      'status',
    ],
  },
  faculdades: {
    n: 'Faculdades',
    s: 'faculdade',
    a: 'Nova',
    nome: x => x.nome,
    f: [
      { k: 'nome', l: 'Nome da instituição de ensino', t: 'text', req: 1, w: 1, h: 'O estagiário escolhe nesta lista ao fazer o cadastro.' },
      { k: 'portal', l: 'Link do portal', t: 'url', w: 1, h: 'Endereço que começa com https://' },
      {
        k: 'estudo',
        l: 'Aceita estudo e relatórios como horas de estágio',
        t: 'marca',
        d: true,
        w: 1,
        h: 'Sem a marcação, essas horas aparecem separadas e ficam fora do total do estagiário.',
      },
      { g: 'Coordenação do curso' },
      { k: 'coord', l: 'Nome do coordenador', t: 'text', w: 1, h: 'Só o administrador vê estes contatos. Prefira os institucionais.' },
      { k: 'coordEmail', l: 'E-mail', t: 'email' },
      { k: 'coordTel', l: 'Telefone', t: 'tel', n: 'telefone0800', h: 'Celular, fixo com DDD ou 0800.' },
      { k: 'coordRamal', l: 'Ramal', t: 'text', n: 'ramal' },
      { k: 'coordObs', l: 'Outros contatos ou recados', t: 'area', w: 1 },
    ],
    c: ['nome', 'portal', 'coord', ['Estagiários', x => estado.dados.estagiarios.filter(e => e.faculdade === x.id).length]],
  },
  horas: {
    n: 'Horas',
    s: 'registro de horas',
    a: 'Novo',
    nome: x => nm('estagiarios', x.estagiario) + ', ' + fd(x.data),
    flt: 'atividade',
    f: [
      { k: 'estagiario', l: 'Estagiário', t: 'ref', r: 'estagiarios', req: 1 },
      { k: 'data', l: 'Data', t: 'date', req: 1, d: () => iso(new Date()) },
      { k: 'horas', l: 'Quantidade de horas', t: 'number', req: 1, step: '0.25' },
      { k: 'atividade', l: 'Atividade', t: 'sel', o: ATIVIDADES, req: 1 },
      { k: 'obs', l: 'Observações', t: 'area', w: 1 },
    ],
    so: [{ k: 'conferido', l: 'Conferido em', t: 'date' }],
    c: ['data', 'estagiario', 'atividade', 'horas', 'obs'],
  },
  pacientes: {
    n: 'Pacientes',
    s: 'paciente',
    a: 'Novo',
    nome: x => x.nome,
    flt: 'status',
    f: [
      { k: 'nome', l: 'Nome do paciente', t: 'text', req: 1, w: 1 },
      clinica,
      psi,
      { k: 'inicio', l: 'Início do tratamento', t: 'date', req: 1 },
      { k: 'status', l: 'Situação', t: 'sel', o: ['Em tratamento', 'Alta', 'Desistência', EXTERNA], d: 'Em tratamento', req: 1, soEd: 1 },
      { k: 'obs', l: 'Observações', t: 'area', w: 1, h: 'Use para recados de organização. A evolução clínica fica no prontuário.' },
    ],
    c: ['nome', 'clinica', 'psicologo', 'inicio', 'status'],
  },
  atendimentos: {
    n: 'Atendimentos',
    s: 'atendimento',
    a: 'Novo',
    nome: x => nm('pacientes', x.paciente) + ', ' + fd(x.data),
    flt: 'situacao',
    f: [
      clinica,
      { k: 'paciente', l: 'Paciente', t: 'ref', r: 'pacientes', req: 1, so: 'Em tratamento' },
      { k: 'estagiario', l: 'Estagiário', t: 'ref', r: 'estagiarios', vz: 'Nenhum, só o psicólogo', papel: 1, so: 'Ativo' },
      { k: 'data', l: 'Data', t: 'date', req: 1, d: () => iso(new Date()) },
      { k: 'hora', l: 'Horário', t: 'time', req: 1 },
      { k: 'duracao', l: 'Duração em minutos', t: 'number', d: 50, req: 1, min: 1 },
      psi,
      {
        k: 'participa',
        l: 'Psicólogo participa do atendimento',
        t: 'marca',
        d: true,
        h: 'Com a marcação, o horário fica ocupado para o estagiário e para o psicólogo.',
      },
      { k: 'situacao', l: 'Situação', t: 'sel', o: SIT, d: 'Agendado', req: 1, h: 'Passa a Realizado sozinho quando o horário termina.' },
      { k: 'obs', l: 'Observações', t: 'area', w: 1 },
    ],
    c: ['data', 'hora', 'paciente', 'clinica', 'psicologo', 'estagiario', 'situacao'],
  },
  supervisoes: {
    n: 'Supervisões',
    s: 'supervisão',
    a: 'Nova',
    nome: x => 'Supervisão de ' + nm('estagiarios', x.estagiario) + ', ' + fd(x.data),
    flt: 'situacao',
    f: [
      clinica,
      { k: 'estagiario', l: 'Estagiário', t: 'ref', r: 'estagiarios', req: 1, so: 'Ativo' },
      { k: 'data', l: 'Data', t: 'date', req: 1, d: () => iso(new Date()) },
      { k: 'hora', l: 'Horário', t: 'time', req: 1 },
      { k: 'duracao', l: 'Duração em minutos', t: 'number', d: 50, req: 1, min: 1 },
      { k: 'forma', l: 'Forma', t: 'sel', o: ['Presencial', 'On-line'], d: 'Presencial', req: 1 },
      { k: 'situacao', l: 'Situação', t: 'sel', o: SUPS, d: 'Confirmada', req: 1, h: 'Só a confirmada ocupa o seu horário.' },
      { k: 'obs', l: 'O que revisar', t: 'area', w: 1 },
      { k: 'resposta', l: 'Recado para o estagiário', t: 'area', w: 1, h: 'O estagiário lê este texto.' },
    ],
    c: ['data', 'hora', 'estagiario', 'clinica', 'forma', 'situacao'],
  },
  reunioes: {
    n: 'Reuniões',
    s: 'reunião',
    a: 'Nova',
    nome: x => 'Reunião ' + (x.tipo || '').toLowerCase() + ', ' + fd(x.data),
    flt: 'tipo',
    f: [
      { k: 'tipo', l: 'Tipo de reunião', t: 'sel', o: ['Semanal', 'Mensal'], req: 1, d: 'Semanal' },
      clinica,
      { k: 'data', l: 'Data', t: 'date', req: 1, d: () => iso(new Date()) },
      { k: 'hora', l: 'Horário', t: 'time' },
      { k: 'pauta', l: 'Pauta', t: 'area', w: 1, req: 1 },
      { k: 'presentes', l: 'Estagiários presentes', t: 'multi', r: 'estagiarios', w: 1, ativos: 1 },
      { k: 'encaminhamentos', l: 'Encaminhamentos', t: 'area', w: 1 },
    ],
    c: ['data', 'tipo', 'clinica', 'pauta', ['Presentes', x => x.presentes.length]],
  },
  estudos: {
    n: 'Estudos',
    s: 'material de estudo',
    a: 'Novo',
    nome: x => x.titulo,
    flt: 'abordagem',
    f: [
      { k: 'titulo', l: 'Título do livro ou tema', t: 'text', req: 1, w: 1 },
      { k: 'formato', l: 'Formato', t: 'sel', o: ['Livro', 'Tema', 'Artigo', 'Vídeo'], d: 'Livro', req: 1 },
      { k: 'autor', l: 'Autor', t: 'text' },
      { k: 'abordagem', l: 'Abordagem', t: 'sel', o: ABORD, d: 'TCC', req: 1 },
      { k: 'para', l: 'Para qual estágio', t: 'sel', o: ['Todos', ...TIPO], d: 'Todos', req: 1 },
      { k: 'prazo', l: 'Estudar até', t: 'date' },
      { k: 'assunto', l: 'Assunto', t: 'sel', o: ASS, d: ASS[0], req: 1 },
      { k: 'link', l: 'Link do vídeo ou da página', t: 'url', w: 1, h: 'Endereço que começa com https://' },
      {
        k: 'arquivo',
        l: 'Arquivo em PDF ou vídeo',
        t: 'file',
        w: 1,
        h: 'Até 32 MB, em PDF, MP4 ou WebM. Publique o que você tem autorização para distribuir. Para arquivos maiores, use o link.',
      },
      { k: 'obs', l: 'O que observar na leitura', t: 'area', w: 1 },
    ],
    c: ['titulo', 'formato', 'assunto', 'abordagem', 'para', 'prazo'],
  },
};
// As horas são registradas pelo estagiário; o administrador confere na ficha, por isso não têm tela própria aqui.
const TELAS = COLECOES.filter(c => c !== 'horas'),
  SUG = [
    ['Terapia Cognitivo-Comportamental: Teoria e Prática', 'Judith S. Beck', 'TCC'],
    ['Prevenção de Recaída', 'G. Alan Marlatt e Dennis M. Donovan', 'Prevenção de recaída'],
    ['Entrevista Motivacional', 'William R. Miller e Stephen Rollnick', 'Entrevista motivacional'],
    ['Terapia Familiar: Conceitos e Métodos', 'Michael P. Nichols', 'Sistêmica'],
    ['Famílias: Funcionamento e Tratamento', 'Salvador Minuchin', 'Sistêmica'],
  ];
const sugA = a => (a === 'TCC' ? ASS[1] : a === 'Sistêmica' ? ASS[2] : ASS[0]);
const EXT = {
  manual: ['Manual do estagiário', MANUAL.local],
  relatorios: ['Relatórios recebidos', 'Avaliação dos relatórios enviados pelos estagiários'],
  convites: ['Convites', 'Entrada dos estagiários e política de uso'],
  historico: ['Histórico', 'Quem mudou cada cadastro e cópia de segurança dos dados'],
  meus: ['Meus relatórios', 'Envio, situação, notas e comentários'],
  horas: ['Minhas horas', 'Registro das atividades do estágio'],
  dados: ['Meus dados', 'Mantenha o seu contato atualizado'],
  agenda: ['Minha agenda', 'Seus atendimentos, reuniões e supervisões'],
};
const nm = (c, i) =>
  i
    ? estado.dados[c].find(x => x.id === i)
      ? S[c].nome(estado.dados[c].find(x => x.id === i))
      : estado.antigos[i]
        ? estado.antigos[i] + ' (excluído)'
        : 'Cadastro excluído'
    : '';
const nmPapel = i => {
  const e = estado.dados.estagiarios.find(x => x.id === i);
  return nm('estagiarios', i) + (e ? ' (' + papel(e) + ')' : '');
};
const horas = (i, dia) => horasDe(estado.dados, i, dia);
const clinDe = (c, x) => (c === 'horas' ? estado.dados.estagiarios.find(e => e.id === x.estagiario)?.clinica : x.clinica);
const da = c => estado.dados[c].filter(x => !estado.clinica || ['estudos', 'faculdades'].includes(c) || clinDe(c, x) === estado.clinica);
const val = (c, k, x) => {
  const f = [...S[c].f, ...(S[c].so || [])].find(f => f.k === k),
    v = x[k];
  if (!f) return '';
  if (f.t === 'ref') return f.papel ? (v ? nmPapel(v) : 'Só o psicólogo') : nm(f.r, v);
  if (f.t === 'marca') return c === 'atendimentos' && !x.estagiario ? '' : v ? 'Sim' : 'Não';
  if (f.n) return pontua(f.n, v || '');
  if (f.t === 'date') return fd(v);
  if (f.t === 'dias') return (v || []).map(d => (f.o ? d : d.slice(0, 3))).join(', ');
  if (f.t === 'multi') return (v || []).map(i => nm(f.r, i)).join(', ');
  if (f.t === 'file') return v?.nome || '';
  if (k === 'horas') return fh(+v || 0);
  if (k === 'duracao') return v ? fh(v / 60) : '';
  if (['meta', 'semanal', 'novoMeta', 'novoSemanal'].includes(k)) return v ? fh(+v) : '';
  return v ?? '';
};
const cel = (c, col, x) => (Array.isArray(col) ? col[1](x) : val(c, col, x));
const cab = (c, col) =>
  Array.isArray(col)
    ? col[0]
    : {
        nome: 'Nome',
        titulo: 'Título',
        psicologo: 'Psicólogo',
        estagiario: 'Estagiário',
        tipo: 'Tipo',
        para: 'Estágio',
        dias: 'Dias',
        portal: 'Portal',
        coord: 'Coordenador',
        horas: 'Horas',
      }[col] || S[c].f.find(f => f.k === col).l;
const ordem = (c, a) =>
  [...a].sort((x, y) =>
    ['atendimentos', 'horas', 'reunioes', 'supervisoes'].includes(c)
      ? ((y.data || '') + (y.hora || '')).localeCompare((x.data || '') + (x.hora || ''))
      : S[c].nome(x).localeCompare(S[c].nome(y), 'pt-BR'),
  );
const IC = {
  dados: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 3.500-6 8-6s8 2 8 6',
  manual: 'M6 3h11a1 1 0 0 1 1 1v16H7a2 2 0 0 1-2-2V4a1 1 0 0 1 1-1M5 18a2 2 0 0 1 2-2h11M9 7h5M9 10h5',
  relatorios: 'M6 3h9l4 4v14H6zM15 3v4h4M9 13l2 2 4-4',
  meus: 'M6 3h9l4 4v14H6zM15 3v4h4M9 13l2 2 4-4',
  convites: 'M3 6h18v12H3zM3 7l9 7 9-7',
  historico: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM12 8v4l3 2',
  semana: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  estagiarios: 'M12 4l9 4-9 4-9-4zM7 10.5v5c3 2 7 2 10 0v-5M21 8v6',
  faculdades: 'M4 9l8-5 8 5M4 9h16M6 9v8M10 9v8M14 9v8M18 9v8M4 20h16',
  horas: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  pacientes: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 20c0-6 16-6 16 0',
  atendimentos: 'M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5',
  reunioes: 'M7 4h10v16H7zM10 8h4M10 12h4M10 16h2',
  estudos: 'M4 5c4-1 6 0 8 2 2-2 4-3 8-2v13c-4-1-6 0-8 2-2-2-4-3-8-2zM12 7v13',
};
IC.agenda = IC.semana;
IC.supervisoes = 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 19c0-5 12-5 12 0M16 5h5v5M21 5l-5 5';
const SUB = {
  estagiarios: 'Fichas, horas cumpridas e contato de urgência',
  faculdades: 'Lista do cadastro, portal e contato da coordenação',
  pacientes: 'Clínica, encarregado e situação de cada um',
  atendimentos: 'Agenda, situação e encarregados',
  supervisoes: 'Encontros para revisar atendimentos com o estágio específico',
  reunioes: 'Encontros semanais e mensais de cada clínica',
  estudos: 'Livros, vídeos e links para a turma',
};
function pintaTema() {
  const a = document.documentElement.dataset.tema || 'claro';
  $('tema').innerHTML = [
    ['claro', 'Claro', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M19 5l-1 1M6 18l-1 1'],
    ['escuro', 'Escuro', 'M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z'],
  ]
    .map(([k, n, i]) => `<button data-tema="${k}" aria-pressed="${k === a}" title="Tema ${n.toLowerCase()}">${ico(i)}<span>${n}</span></button>`)
    .join('');
}
// No computador, o menu pode ficar só com os ícones. No celular, há uma barra embaixo e o menu completo abre em "Mais".
const MENU = [
    ['Agenda', [['semana', 'Calendário'], ['atendimentos'], ['supervisoes'], ['reunioes']]],
    ['Pessoas', [['estagiarios'], ['pacientes'], ['faculdades']]],
    ['Acompanhamento', [['relatorios', 'Relatórios'], ['estudos']]],
    [
      'Administração',
      [
        ['convites', 'Convites'],
        ['historico', 'Histórico'],
      ],
    ],
  ],
  BARRA = ['semana', 'estagiarios', 'pacientes', 'relatorios'];
const MENU_EST = [
    ['', [['agenda', 'Minha agenda'], ['meus', 'Meus relatórios'], ['horas', 'Minhas horas'], ['estudos'], ['dados', 'Meus dados'], ['manual', 'Manual']]],
  ],
  BARRA_EST = ['agenda', 'meus', 'horas', 'estudos'],
  CURTO = { agenda: 'Agenda', meus: 'Relatórios', horas: 'Horas' };
function pintaMenu() {
  const g = estado.adm ? MENU : MENU_EST,
    b = estado.adm ? BARRA : BARRA_EST,
    nome = ([k, n]) => n || S[k].n,
    at = k => (k === estado.tela ? 'aria-current="page"' : '');
  $('nav').innerHTML = g
    .map(
      ([t, l]) =>
        `<div class="gr">${t ? `<p>${t}</p>` : ''}${l.map(i => `<a href="#${i[0]}" class="${b.includes(i[0]) ? 'nabarra' : ''}" title="${nome(i)}" ${at(i[0])}>${ico(IC[i[0]])}<span>${nome(i)}</span></a>`).join('')}</div>`,
    )
    .join('');
  $('barra').innerHTML =
    b.map(k => `<a href="#${k}" ${at(k)}><i>${ico(IC[k])}</i>${CURTO[k] || nome(g.flatMap(x => x[1]).find(i => i[0] === k))}</a>`).join('') +
    `<button id="abremenu" class="${b.includes(estado.tela) ? '' : 'on'}" aria-expanded="false" aria-controls="lado"><i>${ico('M5 7h14M5 12h14M5 17h14')}</i>Mais</button>`;
}
function pintaRecolhe() {
  const m = document.documentElement.dataset.menu === 'min',
    t = m ? 'Expandir o menu' : 'Minimizar o menu',
    b = $('recolhe');
  b.setAttribute('aria-expanded', !m);
  b.setAttribute('aria-label', t);
  b.title = t;
}
// A tela é refeita uma vez só, já na largura final. O deslize usa transform no conteúdo e largura apenas no menu, para não pesar.
function moveMenu(de) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const l = $('lado'),
    c = $('corpo'),
    t = $('tema'),
    o = { duration: 180, easing: 'ease-out' };
  for (const e of [l, c, t]) e.getAnimations().forEach(a => a.cancel());
  const para = l.offsetWidth;
  if (de === para) return;
  l.animate([{ width: de + 'px' }, { width: para + 'px' }], o);
  c.animate([{ transform: `translateX(${de - para}px)` }, { transform: 'none' }], o);
  t.animate([{ opacity: 0 }, { opacity: 1 }], o);
}
function menuCel(abre) {
  const l = $('lado');
  if (l.classList.contains('aberto') === abre) return;
  l.classList.toggle('aberto', abre);
  $('veu').hidden = !abre;
  $('corpo').inert = abre;
  $('abremenu')?.setAttribute('aria-expanded', abre);
  if (abre) l.querySelector('nav a:not(.nabarra)')?.focus();
  else $('abremenu')?.focus();
}
$('veu').addEventListener('click', () => menuCel(false));
addEventListener('keydown', e => {
  if (e.key === 'Escape') menuCel(false);
});
function topo() {
  const P = noPortal(),
    h = new Date().getHours(),
    sm = estado.tela === 'semana' && !P;
  document.body.classList.toggle('fixa', !P && ['semana', 'agenda'].includes(estado.tela));
  $('ti').innerHTML = P
    ? 'Portal de Estudos'
    : sm
      ? `<span class="so-g">${h < 5 || h > 17 ? 'Boa noite' : h < 12 ? 'Bom dia' : 'Boa tarde'}, Volmir</span><span class="so-p">Calendário</span>`
      : EXT[estado.tela]
        ? EXT[estado.tela][0]
        : S[estado.tela].n;
  $('sub').textContent =
    EXT[estado.tela] && !P
      ? EXT[estado.tela][1]
      : P
        ? 'Livros, vídeos e links escolhidos por Volmir Baez'
        : sm
          ? 'Clínicas de Cachoeirinha e Canoas'
          : SUB[estado.tela];
  $('clin').hidden = P || ['estudos', 'faculdades', 'convites', 'historico', 'agenda', 'meus', 'horas', 'dados', 'manual'].includes(estado.tela);
  $('nav').hidden = $('barra').hidden = estado.previa;
  $('vp').hidden = !estado.previa;
  $('clin').innerHTML = ['', ...CL]
    .map(
      c => `<button data-clin="${c}" aria-pressed="${c === estado.clinica}">${c ? `<span class="cl ${c}"><i class="pt"></i>${c}</span>` : 'As duas'}</button>`,
    )
    .join('');
  pintaMenu();
  $('faixa').hidden = !estado.demo;
  $('faixat').textContent = 'Você está vendo dados fictícios de exemplo. Nada do que mudar aqui fica salvo.';
}
const CONVIDA = () => (estado.demo ? '' : '<button class="pri" data-ir="convites">Convidar estagiário</button>');
function ferr() {
  if (noPortal()) {
    $('ferr').innerHTML =
      `<div class="filt"><input id="busca" type="search" placeholder="Buscar livro, vídeo ou tema" aria-label="Buscar material" value="${esc(estado.busca)}">${FILTRA}<select id="filtro" aria-label="Abordagem"><option value="">Todas as abordagens</option>${ABORD.map(o => `<option ${o === estado.filtro ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`;
    return;
  }
  if (estado.tela === 'semana' || EXT[estado.tela]) {
    $('ferr').innerHTML = (!estado.demo && E2.ferr[estado.tela]?.()) || '';
    return;
  }
  const s = S[estado.tela],
    f = s.f.find(f => f.k && f.k === s.flt);
  $('ferr').innerHTML =
    `<div class="filt"><input id="busca" type="search" placeholder="Buscar" aria-label="Buscar em ${s.n}" value="${esc(estado.busca)}">${FILTRA}${f ? `<select id="filtro" aria-label="${f.l}"><option value="">${f.l}: todos</option>${f.o.map(o => `<option ${o === estado.filtro ? 'selected' : ''}>${o}</option>`).join('')}</select>` : ''}${estado.tela === 'supervisoes' && !estado.demo ? '<button data-suph="1">Horários de supervisão</button>' : ''}${estado.tela === 'estudos' ? '<button id="pv">Ver como estagiário</button>' : ''}<button id="csv" ${estado.downloads ? '' : 'hidden'}>Baixar planilha</button></div>`;
}
// Botão principal da tela: no topo, no computador, e acima da barra, no celular.
function acao() {
  const h = noPortal()
    ? ''
    : EXT[estado.tela]
      ? E2.acao[estado.tela]?.() || ''
      : estado.tela === 'semana'
        ? `<button class="pri" ${estado.dia || !grande.matches ? `data-novodia="${diaSel()}"` : 'data-novo="atendimentos"'}>Novo atendimento</button>`
        : estado.tela === 'estagiarios'
          ? CONVIDA()
          : `<button class="pri" data-novo="${estado.tela}">${S[estado.tela].a} ${S[estado.tela].s}</button>`;
  if ($('acao').innerHTML !== h) $('acao').innerHTML = h;
}
// Resumo ao lado do título, com os números da clínica escolhida.
function resumo() {
  if (noPortal() || !['semana', 'estagiarios'].includes(estado.tela)) return;
  const n = s => da('estagiarios').filter(e => e.status === s).length,
    t = da('pacientes').filter(p => p.status === 'Em tratamento').length,
    a = n('Ativo'),
    g = n('Aguardando autorização');
  $('sub').textContent =
    estado.tela === 'semana'
      ? `${a} ${a === 1 ? 'estagiário ativo' : 'estagiários ativos'} e ${t} ${t === 1 ? 'paciente' : 'pacientes'} em tratamento`
      : `${a} ${a === 1 ? 'ativo' : 'ativos'}${g ? ` e ${g} aguardando autorização` : ''}`;
}
// Telas com data abrem no que ainda vem pela frente, do mais próximo ao mais distante. As outras fases ficam com o mais recente no topo.
const DATADAS = ['atendimentos', 'supervisoes', 'reunioes'],
  FASES = {
    hoje: ['A partir de hoje', x => x.data >= iso(new Date())],
    antes: ['Passados', x => x.data < iso(new Date())],
    mes: ['Este mês', x => (x.data || '').startsWith(iso(new Date()).slice(0, 7))],
    '': ['Todos', () => true],
  };
const nomeFase = k => (estado.tela === 'atendimentos' ? FASES[k][0] : FASES[k][0].replace('Passados', 'Passadas').replace('Todos', 'Todas'));
const chipsFase = l =>
  `<div class="chips" role="group" aria-label="Período">${Object.keys(FASES)
    .map(
      k =>
        `<button data-fase="${k}" aria-pressed="${k === estado.fase}">${nomeFase(k)} <small>${l.filter(FASES[k][1]).length.toLocaleString('pt-BR')}</small></button>`,
    )
    .join('')}</div>`;
const daFase = l => {
  if (!DATADAS.includes(estado.tela)) return l;
  const r = l.filter(FASES[estado.fase][1]);
  return estado.fase === 'hoje' ? r.reverse() : r;
};
function linhas() {
  const s = S[estado.tela],
    q = estado.busca.trim().toLowerCase(),
    nq = /^[\d\s()+.-]{3,}$/.test(q) ? q.replace(/\D/g, '') : '';
  return ordem(estado.tela, da(estado.tela)).filter(
    x =>
      (!estado.filtro || x[s.flt] === estado.filtro) &&
      (!q ||
        s.f.some(
          f =>
            f.k &&
            (String(val(estado.tela, f.k, x))
              .toLowerCase()
              .includes(q) ||
              (f.n && nq && (x[f.k] || '').includes(nq))),
        )),
  );
}
function tabela(c, r) {
  return `<table class="stack cad-${c}"><thead><tr>${S[c].c.map(k => `<th>${cab(c, k)}</th>`).join('')}</tr></thead><tbody>${r
    .map(
      x =>
        `<tr class="abre">${S[c].c
          .map((k, i) => {
            const v = cel(c, k, x);
            const tit = c === 'atendimentos' ? k === 'paciente' : c === 'supervisoes' ? k === 'estagiario' : i === 0,
              sit = ['status', 'situacao'].includes(k);
            let h = tit
              ? `<button class="link" data-ver="${c}" data-id="${esc(x.id)}">${esc(v)}</button>${c === 'estagiarios' && ordemDe(estado.dados.estagiarios, x) ? `<small class="oe">${ordemDe(estado.dados.estagiarios, x)}</small>` : ''}`
              : k === 'clinica' || sit
                ? tag(v)
                : k === 'portal' && /^https:\/\//.test(v)
                  ? `<a href="${esc(v)}" target="_blank" rel="noopener" style="color:inherit">Abrir portal</a>`
                  : Array.isArray(k) && k[2]
                    ? `${k[2](x)}<span>${esc(v)}</span>`
                    : `<span>${esc(v)}</span>`;
            return v === '' && i
              ? '<td class="nd"></td>'
              : `<td data-l="${cab(c, k)}" class="${tit ? 'tit' : sit ? 'sit' : Array.isArray(k) ? '' : 'k-' + k}"><div>${h}</div></td>`;
          })
          .join('')}</tr>`,
    )
    .join('')}</tbody></table>`;
}
function inicio() {
  return `<section class="vazio"><h2>Comece pelo primeiro cadastro</h2><p>Convide os estagiários, que preenchem a própria ficha, e cadastre os pacientes. Os atendimentos que você marcar aparecem aqui, dia a dia.</p><div>${CONVIDA()}<button data-novo="pacientes">Novo paciente</button><button data-demo="1">Ver com dados de exemplo</button></div></section>`;
}
// Em telas grandes a agenda ocupa a altura da janela e rola por dentro, então a coluna lista tudo. No celular, aparece um dia por vez. Acima de CHEIO eventos, a visão do dia aperta os cartões.
const CHEIO = 12,
  LIVRE = 30,
  grande = matchMedia('(min-width:901px)');
grande.addEventListener('change', () => {
  menuCel(false);
  if (['semana', 'agenda'].includes(estado.tela)) pinta();
  if (estado.tela === 'agenda') E2.abrir('agenda');
});
// Dia escolhido no celular: o do endereço, hoje ou a segunda-feira.
const diaSel = () => {
  if (estado.dia) return estado.dia;
  const h = iso(new Date()),
    l = diasDe(segunda(estado.semana)).map(d => d[1]);
  return l.includes(h) ? h : l[0];
};
const fora = e => EXCECAO.includes(e.situacao),
  nEv = l => {
    const a = l.filter(e => e.situacao).length,
      s = l.filter(e => e.sup).length,
      r = l.length - a - s;
    return [
      a ? a + (a === 1 ? ' atendimento' : ' atendimentos') : '',
      s ? s + (s === 1 ? ' supervisão' : ' supervisões') : '',
      r ? r + (r === 1 ? ' reunião' : ' reuniões') : '',
    ]
      .filter(Boolean)
      .join(', ')
      .replace(/, ([^,]*)$/, ' e $1');
  };
const marca = s =>
  s === 'Realizado'
    ? `<span class="ok" role="img" aria-label="Realizado" title="Realizado">${ico('M5 12.5l4.5 4.5L19 7.5')}</span>`
    : EXCECAO.includes(s)
      ? `<span>${s}</span>`
      : '';
const classeEv = (e, linha) =>
  `ev ${linha ? 'li' : ''} ${esc(e.clinica)} ${e.situacao ? '' : 'reu'} ${fora(e) ? 'off' : ''} ${e.sup === 'Pedida' ? 'pedida' : ''}`;
const mioloEv = (e, quando) =>
  `<span class="eh">${esc(quando)}</span><span class="es">${e.sup === 'Pedida' ? '<span>Pedida</span>' : marca(e.situacao)}</span><b>${esc(e.titulo)}</b><span class="eq">${esc(e.quem || '')}</span>`;
// Um evento na agenda: cartão ou, com "linha", uma linha curta. Só abre a ficha na agenda do administrador.
function evento(e, quando, linha) {
  const t = e.abre ? 'button' : 'div',
    txt = [quando, e.titulo, e.papel || e.quem, e.situacao, e.sup].filter(Boolean).join(', ');
  return `<${t} class="${classeEv(e, linha)}" title="${esc(txt)}" ${linha && e.abre ? `aria-label="${esc(txt)}"` : ''} ${e.abre ? `data-ver="${e.abre}" data-id="${esc(e.id)}"` : ''}>${linha ? `${esc(e.hora || '')} <b>${esc(linha)}</b>` : mioloEv(e, quando)}</${t}>`;
}
// Na semana, todo evento tem o mesmo cartão de duas linhas: hora, quem atende e situação; embaixo, o paciente. O resto fica no title e na ficha.
const cartao = e => {
  const txt = [e.hora, e.titulo, e.papel || e.quem, e.situacao, e.sup].filter(Boolean).join(', ');
  return `<button class="${classeEv(e)} cp" title="${esc(txt)}" aria-label="${esc(txt)}" data-ver="${e.abre}" data-id="${esc(e.id)}"><span class="eh">${esc(e.hora || '')}</span><span class="eq">${esc(e.curto)}</span><span class="es">${e.sup === 'Pedida' ? '<span>Pedida</span>' : marca(e.situacao)}</span><b>${esc(e.titulo)}</b></button>`;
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
// Semana em colunas, do administrador. A do estagiário fica em agenda.js. O domingo só aparece quando há algo marcado nele.
// Com "novo", o espaço livre do dia e o botão + abrem um evento novo naquela data. O nome do dia abre a visão do dia.
function grade(ini, evs, rodape = () => '', novo = false) {
  const hj = iso(new Date()),
    ds = diasDe(ini).filter(([, d], i) => i < 6 || evs.some(e => e.data === d) || d === estado.dia);
  if (!grande.matches) {
    const s = diaSel();
    return `<div class="fx" role="group" aria-label="Dia" style="--n:${ds.length}">${ds
      .map(([n, d]) => {
        const l = evs.filter(e => e.data === d && !fora(e));
        return `<button data-abredia="${d}" data-troco="1" aria-pressed="${d === s}" aria-label="${n}, ${fd(d).slice(0, 5)}${d === hj ? ', hoje' : ''}, ${nEv(l) || 'nada marcado'}" class="${d === hj ? 'hoje' : ''}"><span>${n.slice(0, 3)}</span><b>${+d.slice(8)}</b><span class="pts">${CL.filter(
          c => l.some(e => e.clinica === c),
        )
          .map(c => `<span class="${c}"><i class="pt"></i></span>`)
          .join('')}</span></button>`;
      })
      .join('')}</div>${visaoDia(s, evs, rodape, novo, true)}`;
  }
  if (estado.dia) return visaoDia(estado.dia, evs, rodape, novo);
  return `<div class="week ${ds.length > 6 ? 'sete' : ''}">${ds.map(([n, d]) => `<div class="day ${d === hj ? 'hoje' : ''} ${novo ? 'livre' : ''}" ${novo ? `data-novodia="${d}"` : ''}><b><button data-abredia="${d}" title="Ver o dia"><i>${+d.slice(8)}</i> ${n}</button></b>${novo ? `<button class="mais" data-novodia="${d}" aria-label="Novo evento, ${n}, ${fd(d).slice(0, 5)}" title="Novo evento">+</button>` : ''}<div class="evs" data-rola="${d}">${colunaDia(d, evs)}</div>${rodape(n, d)}</div>`).join('')}</div>`;
}
// Um dia inteiro em sequência, com uma coluna por clínica ou, com "lista" (celular), tudo em uma só. Mostra todos os eventos e os intervalos livres.
function visaoDia(d, evs, rodape, novo, lista) {
  const l = evs.filter(e => e.data === d).sort(porHora),
    canc = l.filter(e => e.situacao === 'Cancelado'),
    v = l.filter(e => e.situacao !== 'Cancelado'),
    cs = estado.clinica && novo ? [estado.clinica] : CL.filter(c => novo || l.some(e => e.clinica === c));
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
  return `<section class="dia ${lista ? 'lista' : v.length > CHEIO ? 'cheio' : ''}" data-rola="dia" data-dia="${d}" style="--n:${cs.length || 1}">${l.length ? `<p>${lista ? (d === iso(new Date()) ? 'Hoje' : n) + ': ' : ''}${(t => (lista ? t.toLowerCase() : t))(nEv(v) || 'Nada marcado')}${canc.length ? `, além de ${canc.length} ${canc.length === 1 ? 'cancelado' : 'cancelados'}` : ''}</p>` : ''}${rodape(n, d)}${v.length ? `${lista ? '' : `<div class="dlin cab"><span></span>${cs.map(c => `<b>${tag(c)}</b>`).join('')}</div>`}${h}` : '<p class="none">Nada marcado neste dia.</p>'}${canc.length ? `<details><summary>${canc.length === 1 ? '1 cancelado' : canc.length + ' cancelados'}</summary><div class="canc">${canc.map(card).join('')}</div></details>` : ''}</section>`;
}
const barraSemana = (ini, resumo = '') => {
  if (estado.dia && grande.matches) {
    const x = new Date(estado.dia + 'T12:00'),
      v = n => {
        const y = new Date(x);
        y.setDate(y.getDate() + n);
        return iso(y);
      },
      hj = iso(new Date());
    return `<div class="bar"><h2 tabindex="-1">${x.toLocaleDateString('pt-BR', { weekday: 'long' }).replace(/^./, c => c.toUpperCase())}, ${fd(estado.dia)}</h2><button data-abredia="">Ver a semana</button><button data-abredia="${hj}" data-troco="1">Hoje</button>${seta(`data-abredia="${v(-1)}" data-troco="1"`, 'Dia anterior', ANT)}${seta(`data-abredia="${v(1)}" data-troco="1"`, 'Próximo dia', PROX)}</div>`;
  }
  const f = new Date(ini);
  f.setDate(f.getDate() + 5);
  const mes = d => d.toLocaleDateString('pt-BR', { month: 'long' });
  return `<div class="bar"><h2>${ini.getDate()}${mes(ini) === mes(f) ? '' : ' de ' + mes(ini)} a ${f.getDate()} de ${mes(f)}</h2>${resumo ? `<span class="none so-g">${resumo}</span>` : ''}<button data-sem="0">Hoje</button>${seta('data-sem="-1"', 'Semana anterior', ANT)}${seta('data-sem="1"', 'Próxima semana', PROX)}</div>`;
};
// Pedidos de supervisão que ainda vão acontecer e esperam a resposta do psicólogo.
const pedidos = () => da('supervisoes').filter(s => s.situacao === 'Pedida' && s.data >= iso(new Date()));
const avisoSup = () => {
  const n = pedidos().length;
  return n
    ? `<div class="cfg"><b>${n === 1 ? '1 pedido de supervisão espera' : n + ' pedidos de supervisão esperam'} sua resposta</b><button data-ir="supervisoes">Ver ${n === 1 ? 'pedido' : 'pedidos'}</button></div>`
    : '';
};
// O pedido depois do término previsto só recebe um aviso. Recusada ou cancelada, a data já não importa.
const passaFim = s => (valeSup(s) ? avisoTermino(estado.dados.estagiarios.find(e => e.id === s.estagiario)?.fim, s.data) : '');
function listaPedidos() {
  const l = pedidos().sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  return l.length
    ? `<h2>Esperando sua resposta</h2><div class="lis">${l
        .map(
          s =>
            `<article><div><h3>${esc(nm('estagiarios', s.estagiario))}</h3>${tag(s.clinica)}</div><p>${dt(s.data)
              .toLocaleDateString('pt-BR', { weekday: 'long' })
              .replace(/^./, c =>
                c.toUpperCase(),
              )}, ${fd(s.data)}, às ${esc(s.hora)} · ${esc(s.forma)}</p>${s.obs ? `<p>${esc(s.obs)}</p>` : ''}${passaFim(s) ? `<p class="guarda av">${passaFim(s)}</p>` : ''}<div class="bar"><button class="pri" data-ver="supervisoes" data-id="${esc(s.id)}">Responder</button></div></article>`,
        )
        .join('')}</div><h2>Lista de supervisões</h2>`
    : '';
}
const curtoDe = id => {
  const e = estado.dados.estagiarios.find(x => x.id === id);
  return e ? nomeCurto(estado.dados.estagiarios, e) : nm('estagiarios', id);
};
// Quem tem estágio no dia, pelos dias e pelo período da ficha. É previsão: não diz quem atende nem confirma presença.
// Com pouca altura ou em três colunas, a semana mostra só a contagem, e o clique abre os nomes daquele dia. Os dias abertos continuam abertos quando a tela é repintada.
const estAbertos = new Set();
function previstos(l, d) {
  if (!l.length) return '';
  const cs = estado.clinica ? [estado.clinica] : CL.filter(c => l.some(e => e.clinica === c)),
    n = c => l.filter(e => e.clinica === c).length,
    ab = estAbertos.has(d);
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
function semana() {
  const ini = segunda(estado.semana),
    ds = diasDe(ini).map(d => d[1]),
    ats = da('atendimentos').filter(a => ds.includes(a.data)),
    at = da('estagiarios').filter(e => e.status === 'Ativo');
  const evs = [
    ...ats.map(a => ({
      ...a,
      abre: 'atendimentos',
      titulo: nm('pacientes', a.paciente),
      curto: a.estagiario ? curtoDe(a.estagiario) : (a.psicologo || '').split(' ')[0],
      quem: a.estagiario ? nm('estagiarios', a.estagiario) : a.psicologo,
      papel: a.estagiario ? nmPapel(a.estagiario) : '',
    })),
    ...da('reunioes').map(r => ({ ...r, abre: 'reunioes', titulo: 'Reunião ' + r.tipo.toLowerCase(), quem: r.clinica, curto: r.clinica })),
    ...da('supervisoes')
      .filter(valeSup)
      .map(s => ({
        ...s,
        situacao: '',
        sup: s.situacao,
        abre: 'supervisoes',
        titulo: 'Supervisão',
        curto: curtoDe(s.estagiario),
        quem: nm('estagiarios', s.estagiario) + (s.forma === 'On-line' ? ', on-line' : ''),
      })),
  ];
  const rodape = (n, d) =>
    previstos(
      at.filter(e => (e.dias || []).includes(n) && (!e.inicio || d >= e.inicio) && (!e.fim || d <= e.fim)),
      d,
    );
  const n = ats.length,
    f = ats.filter(a => a.situacao === 'Realizado').length;
  return (
    barraSemana(ini, `${n} ${n === 1 ? 'atendimento' : 'atendimentos'}, ${f} ${f === 1 ? 'realizado' : 'realizados'}`) +
    avisoSup() +
    (COLECOES.every(c => !estado.dados[c].length) ? inicio() : grade(ini, evs, rodape, true))
  );
}
// Portal de estudos: uma linha por material. O que tem link ou arquivo abre ao tocar na linha; o resto é só referência.
const MAT = {
  pdf: ['Abrir PDF', 'M6 3h9l4 4v14H6zM15 3v4h4M9 13h6M9 17h4'],
  video: ['Ver vídeo', 'M4 5h16v14H4zM10 9l5 3-5 3z'],
  link: ['Abrir página', 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1'],
  ref: ['Referência', 'M6 3h12v18H7a2 2 0 0 1-2-2V4a1 1 0 0 1 1-1M5 19a2 2 0 0 1 2-2h11'],
};
// Dentro do assunto: primeiro o que tem prazo a vencer, pela data; depois os links, os arquivos e as referências, cada grupo por tipo e em ordem alfabética.
const TIPOMAT = ['Livro', 'Artigo', 'Vídeo', 'Tema'],
  aVencer = x => (x.prazo && x.prazo >= iso(new Date()) ? x.prazo : '9999');
const temLink = x => /^https:\/\//.test(x.link || ''),
  grupoMat = x => (temLink(x) ? 0 : x.arquivo ? 1 : 2);
const ordemMat = (a, b) =>
  aVencer(a).localeCompare(aVencer(b)) ||
  grupoMat(a) - grupoMat(b) ||
  TIPOMAT.indexOf(a.formato) - TIPOMAT.indexOf(b.formato) ||
  a.titulo.localeCompare(b.titulo, 'pt-BR');
function material(x) {
  const f = x.arquivo,
    ls = [];
  if (f && /^[\w-]+$/.test(f.id || '')) ls.push([/^video/.test(f.tipo) ? 'video' : 'pdf', `href="#" data-arq="${esc(f.id)}"`]);
  if (temLink(x)) ls.push([/\.pdf([?#]|$)/i.test(x.link) ? 'pdf' : x.formato === 'Vídeo' ? 'video' : 'link', `href="${esc(x.link)}"`]);
  const k = ls[0]?.[0] || 'ref',
    vence = aVencer(x) !== '9999',
    meta = [x.formato, x.autor, x.para && x.para !== 'Todos' ? x.para : ''].filter(Boolean).join(', ');
  return `<article class="mat ${k === 'ref' ? 'ref' : ''}"><span class="mi">${ico(MAT[k][1])}</span><div><b>${esc(x.titulo)}</b><p>${esc(meta + (x.obs ? '. ' + x.obs : ''))}</p></div>${x.prazo ? `<span class="tag ${vence ? 't-av' : ''}">${vence ? 'Até' : 'Prazo:'} ${fd(x.prazo)}</span>` : ''}<div class="ac">${ls.map(([t, h]) => `<a target="_blank" rel="noopener" ${t === 'video' ? 'data-video ' : ''}${h}><span>${MAT[t][0]}</span><span class="vh">: ${esc(x.titulo)}</span>${ico('M8 16L17 7M9 7h8v8')}</a>`).join('') || `<span>${MAT.ref[0]}</span>`}</div></article>`;
}
function portal() {
  const de = x => (ASS.includes(x.assunto) ? x.assunto : 'Outro'),
    tem = ASS.filter(a => estado.dados.estudos.some(x => de(x) === a)),
    q = estado.busca.trim().toLowerCase();
  if (!tem.includes(estado.assunto)) estado.assunto = '';
  const r = estado.dados.estudos
    .filter(
      x =>
        (!estado.assunto || de(x) === estado.assunto) &&
        (!estado.filtro || x.abordagem === estado.filtro) &&
        (!q || [x.titulo, x.autor, x.obs, x.assunto, x.abordagem, x.formato].join(' ').toLowerCase().includes(q)),
    )
    .sort(ordemMat);
  const chips =
    tem.length > 1
      ? `<div class="chips" role="group" aria-label="Assunto">${['', ...tem].map(a => `<button data-assu="${a}" aria-pressed="${a === estado.assunto}">${a || 'Todos'}</button>`).join('')}</div>`
      : '';
  if (!r.length)
    return `${chips}<section class="vazio"><h2>${estado.dados.estudos.length ? 'Nenhum material encontrado' : 'Os materiais vão aparecer aqui'}</h2><p>${estado.dados.estudos.length ? 'Tente outro assunto ou outra palavra.' : 'Quando o responsável publicar livros, vídeos e links, eles ficam nesta página.'}</p></section>`;
  return (
    chips +
    tem
      .map(a => {
        const l = r.filter(x => de(x) === a);
        return l.length ? `<section><h2 class="as">${a} <small>${l.length}</small></h2>${l.map(material).join('')}</section>` : '';
      })
      .join('')
  );
}
// Atualiza a situação dos atendimentos que já terminaram. Diz se algum mudou.
const emDia = () => {
  let m = false;
  for (const a of estado.dados.atendimentos) {
    const s = situacao(a);
    if (a.situacao !== s) {
      a.situacao = s;
      m = true;
    }
  }
  return m;
};
setInterval(() => {
  if (estado.adm && emDia() && !$('v').contains(document.activeElement)) pinta();
}, 6e4);
// Repintar a agenda não pode perder o ponto em que a pessoa estava.
function redesenha() {
  const era = Object.fromEntries(
    [...document.querySelectorAll('[data-rola]')].map(e => [e.dataset.rola === 'dia' ? 'dia' + e.dataset.dia : e.dataset.rola, e.scrollTop]),
  );
  const at = document.activeElement,
    foco = at?.dataset?.f || (at?.matches('#v h2') ? 'titulo' : '');
  pintaTela();
  if (foco) ($('v').querySelector(`[data-f="${foco}"]`) || $('v').querySelector('h2[tabindex]'))?.focus({ preventScroll: true });
  for (const e of document.querySelectorAll('[data-rola]')) {
    const t = era[e.dataset.rola === 'dia' ? 'dia' + e.dataset.dia : e.dataset.rola];
    if (t) e.scrollTop = t;
  }
}
aoPintar(redesenha);
function pintaTela() {
  emDia();
  acao();
  const v = $('v');
  if (!estado.demo && estado.erro) {
    v.innerHTML = `<section class="vazio"><h2>Não foi possível abrir os dados</h2><p>${esc(estado.erro)}</p><div><button data-demo="1" ${estado.adm ? '' : 'hidden'}>Ver com dados de exemplo</button></div></section>`;
    return;
  }
  if (!estado.demo && estado.pronto.size < alvo().length) {
    v.innerHTML = '<p>Carregando os dados…</p>';
    return;
  }
  resumo();
  if (noPortal()) {
    v.innerHTML = portal();
    return;
  }
  if (estado.tela === 'semana') {
    v.innerHTML = semana();
    return;
  }
  if (estado.tela === 'historico') {
    if (estado.demo) v.innerHTML = '<p>O histórico e a cópia de segurança só funcionam com os dados reais. Saia do exemplo para usar.</p>';
    else HIST.pinta();
    return;
  }
  if (estado.tela === 'manual') {
    v.innerHTML = `<article class="doc">${telasDeEntrada.politicaHtml(MANUAL.texto)}</article>`;
    return;
  }
  if (estado.tela === 'dados' && $('md')?.firstChild) return; // o formulário já está na tela: refazer apagaria o que foi digitado
  if (EXT[estado.tela]) {
    v.innerHTML = estado.demo ? '<p>Esta área só funciona com os dados reais. Saia do exemplo para usar.</p>' : E2.telas[estado.tela]();
    return;
  }
  const l = linhas(),
    r = daFase(l),
    s = S[estado.tela],
    datada = DATADAS.includes(estado.tela) && da(estado.tela).length;
  let h = '';
  if (estado.tela === 'estudos' && !estado.dados.estudos.length)
    h = `<section class="vazio"><h2>Monte a biblioteca do estágio</h2><p>Adicione livros e temas, ou comece com ${SUG.length} obras conhecidas de TCC, sistêmica, entrevista motivacional e prevenção de recaída. Você pode editar ou excluir cada uma.</p><div><button class="pri" data-sug="1">Adicionar as ${SUG.length} sugestões</button></div></section>`;
  else
    h +=
      (estado.tela === 'supervisoes' ? listaPedidos() : estado.tela === 'estagiarios' ? avisoTempos() : '') +
      (datada ? chipsFase(l) : '') +
      (r.length
        ? (f => tabela(estado.tela, f.itens) + f.rodape)(
            fatia(JSON.stringify([estado.tela, estado.clinica, estado.busca.trim(), estado.filtro, estado.fase]), r),
          )
        : `<p>${datada && l.length ? 'Nada nesta parte da lista. Veja os outros botões acima.' : da(estado.tela).length ? 'Nenhum resultado para esta busca.' : estado.tela === 'estagiarios' ? 'Nenhum estagiário ainda. A ficha aparece aqui quando ele conclui o cadastro pelo convite.' : 'Nada cadastrado aqui ainda. Use o botão “' + s.a + ' ' + s.s + '”.'}</p>`);
  v.innerHTML = h;
}
const E2 = telasDeEstagio({
  fatia: (k, l) => fatia(JSON.stringify([estado.tela, estado.clinica, k]), l),
  X: X,
  FILTRA: FILTRA,
  CL: CL,
  grande: grande,
  nEv: nEv,
  evento: evento,
  classe: classeEv,
  miolo: mioloEv,
  inicioDaSemana: () => segunda(estado.semana),
  iso: iso,
  papel,
  $: $,
  esc: esc,
  toast: t => toast(t),
  tag: tag,
  fh,
  fd: fd,
  D: () => estado.dados,
  clin: () => estado.clinica,
  adm: () => estado.adm,
  pinta: () => pinta(),
  fecha: () => fecha(),
  limpaDlg: () => {
    estado.edicao = estado.ficha = null;
  },
  autoriza: async e => (estado.demo ? noDemo('estagiarios', e.id, { ...e, status: 'Ativo' }) : servico().autorizar(e.id)),
  recusa: async id => (estado.demo ? noDemo('estagiarios', id) : servico().recusar(id)),
});
const tudo = () => {
  topo();
  ferr();
  pinta();
};
// Toda gravação passa pelos serviços do banco, que conferem as regras. "versao" é a do cadastro quando a tela o abriu (nula quando é novo). No exemplo, nada sai da memória.
// Cadastro vazio, com todos os campos, como o banco grava. Só o exemplo precisa dele aqui.
const branco = c => ({
  ...Object.fromEntries(
    [...S[c].f, ...(S[c].so || [])]
      .filter(f => f.k)
      .map(f => [f.k, ['dias', 'multi'].includes(f.t) ? [] : f.t === 'marca' ? !!f.d : f.t === 'file' ? null : '']),
  ),
  ...(c === 'pacientes' && { transferencias: [] }),
});
const noDemo = (c, id, b) => {
  estado.dados[c] = [...estado.dados[c].filter(y => y.id !== id), ...(b ? [{ ...branco(c), ...(c === 'estagiarios' && { pessoa: id }), ...b, id }] : [])];
  pinta();
};
const servico = () => {
  if (bloqueado() || !estado.servicos) throw 0;
  return estado.servicos;
};
async function salva(c, id, x, versao = null) {
  const { id: _, ...b } = x;
  return estado.demo
    ? noDemo(c, id, b)
    : c === 'estagiarios'
      ? servico().salvarEstagiario(
          id,
          b,
          versao,
          estado.dados.estagiarios.some(e => e.id !== id && e.pessoa === b.pessoa),
        )
      : servico().salvar(c, id, b, versao);
}
// Excluir um paciente desmarca o que ele ainda tem pela frente. Realizados e faltas ficam, porque contam nas horas e no histórico.
const aDesmarcar = id => estado.dados.atendimentos.filter(a => a.paciente === id && situacao(a) === 'Agendado').map(a => ({ ...a }));
// Saída do estagiário, em um modal próprio por cima do que estiver aberto. O banco diz o que muda e tem a palavra final; a tela mostra e pede a confirmação.
let saida = null;
const nomeEv = i => esc(fd(i.data) + (i.hora ? ', ' + i.hora : '') + (i.paciente ? ', ' + i.paciente : ''));
const blocoSaida = (l, um, varios, sub, opcao) =>
  l.length
    ? `<section><h3>${l.length === 1 ? um : varios} (${l.length})</h3>${sub ? `<p>${sub}</p>` : ''}<ul>${l.map(i => `<li><span>${nomeEv(i)}</span>${opcao ? `<label><input type="checkbox" name="cancelar" value="${esc(i.id)}">Cancelar este</label>` : ''}</li>`).join('')}</ul></section>`
    : '';
const guarda = d => {
  if (!/^20\d\d-\d\d-\d\d$/.test(d)) return '';
  const x = new Date(d + 'T00:00');
  x.setFullYear(x.getFullYear() + 5);
  return 'Pela política de uso, os dados ficam guardados por cinco anos, até ' + fd(iso(x)) + '.';
};
const semConferir = x => {
  const n = estado.dados.horas.filter(h => h.estagiario === x.id && !h.conferido).length,
    l = [porConferir(x) && 'datas e horas da ficha', n && (n === 1 ? '1 registro de horas' : n + ' registros de horas')].filter(Boolean);
  return l.length ? `<p class="guarda av"><b>Ainda sem conferência:</b> ${l.join(' e ')}. Se puder, volte e confira antes de encerrar.</p>` : '';
};
async function abreSaida(id, tipo, versao = estado.servicos?.versao('estagiarios', id), erro = '', antes = {}) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (!x) return;
  const eu = (saida = { id, tipo, versao }),
    enc = tipo === 'encerrar',
    t = enc ? 'Encerrar estágio' : 'Excluir estagiário',
    fim = b => `<div class="act"><button type="button" class="r" data-volta>Voltar</button>${b}</div>${X.replace('data-fecha="1"', 'data-volta')}`;
  const mostra = h => {
    $('dlg2').innerHTML = `<form id="fsaida" class="saida"><h2 id="dt2">${t}</h2>${h}</form>`;
    if (!$('dlg2').open) $('dlg2').showModal();
    $('dlg2').scrollTop = 0;
  };
  if (!$('dlg2').open) mostra('<p role="status">Conferindo a agenda…</p>' + fim(''));
  let r = { historico: [], itens: [] };
  if (!estado.demo)
    try {
      r = await servico().saida(id);
    } catch (e) {
      if (saida === eu && $('dlg2').open)
        mostra(`<p class="err" role="alert">${esc(e?.m || 'Não foi possível conferir a agenda. Verifique a conexão e tente de novo.')}</p>` + fim(''));
      return;
    }
  if (saida !== eu || !$('dlg2').open) return;
  eu.marca = r.marca;
  const nome = `<b>${esc(x.nome)}</b>`;
  if (!enc && r.historico.length)
    return mostra(
      `<p>${nome} já tem histórico, por isso o cadastro não pode ser excluído:</p><ul class="hist">${r.historico.map(h => `<li>${esc(h)}</li>`).join('')}</ul><p>${x.status === 'Ativo' ? 'Se o estágio terminou, encerre-o. O nome e o histórico continuam guardados.' : 'O estágio já foi encerrado. O nome e o histórico continuam guardados.'}</p>` +
        fim(x.status === 'Ativo' ? `<button type="button" class="pri" data-encerra="${esc(id)}">Encerrar estágio</button>` : ''),
    );
  const de = (c, e) => r.itens.filter(i => i.colecao === c && i.efeito === e),
    hoje = iso(new Date()),
    sit = antes.sit || (x.fim && x.fim > hoje ? 'Afastado' : 'Concluído'),
    data = antes.data || hoje;
  mostra(
    (enc
      ? `<p>${nome} deixa de ter acesso ao sistema. O nome e o histórico continuam guardados.</p><fieldset><div class="f w" role="radiogroup" aria-label="Situação">Situação<div class="sits">${[
          ['Concluído', 'Terminou o estágio'],
          ['Afastado', 'Saiu antes do previsto'],
        ]
          .map(
            ([v, s]) => `<label><input type="radio" name="sit" value="${v}" ${v === sit ? 'checked' : ''}><span><b>${v}</b><small>${s}</small></span></label>`,
          )
          .join(
            '',
          )}</div></div><label class="f">Data de término<input type="date" name="data" required max="${hoje}" ${x.inicio ? `min="${esc(x.inicio)}"` : ''} value="${esc(data)}">${x.fim ? `<em>Previsto no cadastro: ${fd(x.fim)}</em>` : ''}</label></fieldset>${semConferir(x)}`
      : `<p>O cadastro de ${nome} será apagado. ${r.itens.length ? 'Veja o que muda na agenda:' : 'Nada muda na agenda.'}</p>`) +
      blocoSaida(
        de('atendimentos', 'fica'),
        'Continua só com o psicólogo',
        'Continuam só com o psicólogo',
        'Em conjunto com o estagiário. Marque os que preferir cancelar.',
        true,
      ) +
      blocoSaida(de('atendimentos', 'cancela'), 'Será cancelado', 'Serão cancelados', 'Sem a participação do psicólogo.') +
      blocoSaida(de('supervisoes', 'cancela'), 'Supervisão cancelada', 'Supervisões canceladas') +
      blocoSaida(de('reunioes', 'sai'), 'Reunião em que o nome sai', 'Reuniões em que o nome sai') +
      (enc ? `<p class="guarda" id="guarda">${guarda(data)}</p>` : '') +
      `<p class="err" id="ferro2" role="alert" ${erro ? '' : 'hidden'}>${esc(erro)}</p>` +
      fim(`<button class="${enc ? 'pri' : 'perigo'}">${enc ? 'Encerrar estágio' : 'Excluir'}</button>`),
  );
  if (erro) mostraErro($('ferro2'), erro);
}
$('dlg2').addEventListener('input', e => {
  if (e.target.name === 'data') $('guarda').textContent = guarda(e.target.value);
});
$('dlg2').addEventListener('close', () => {
  saida = null;
});
$('dlg2').addEventListener('submit', async e => {
  e.preventDefault();
  const b = e.submitter,
    s = saida,
    f = new FormData(e.target),
    x = s && estado.dados.estagiarios.find(y => y.id === s.id);
  if (!x || !b) return;
  const vai = { p_marca: s.marca, p_cancelar: f.getAll('cancelar') },
    n = k => (k ? ` ${k === 1 ? '1 atendimento cancelado' : k + ' atendimentos cancelados'}.` : '');
  b.disabled = true;
  try {
    if (s.tipo === 'encerrar') {
      const r = estado.demo
        ? noDemo('estagiarios', x.id, { ...x, status: f.get('sit'), encerrado: f.get('data') })
        : await servico().encerrar(s.id, s.versao, f.get('sit'), f.get('data'), vai);
      fecha();
      toast('Estágio encerrado.' + n(r?.cancelados), () => abreReabre(x.id));
      if (estado.tela === 'historico') HIST.le(true);
    } else {
      const [canc, desfaz] = await exclui('estagiarios', s.id, x, s.versao, vai);
      fecha();
      toast('Excluído.' + n(canc), () => desfeita(desfaz));
    }
  } catch (er) {
    if (saida === s) abreSaida(s.id, s.tipo, s.versao, er?.m || FALHA, { sit: f.get('sit'), data: f.get('data') });
  }
});
// Reabrir um estágio encerrado por engano. O banco diz o que pode voltar para a agenda e por que o resto não pode; a tela mostra e pede a confirmação.
let reab = null;
const origemEv = i =>
  i.colecao === 'reunioes'
    ? 'Reunião ' + (i.tipo || '').toLowerCase()
    : i.colecao === 'supervisoes'
      ? i.situacao === 'Pedida'
        ? 'Pedido de supervisão'
        : 'Supervisão confirmada'
      : i.cancelado
        ? 'Atendimento cancelado'
        : 'Em conjunto, ficou com o psicólogo';
const textoReabre = n => (n ? 'Reabrir e devolver ' + n : 'Reabrir estágio');
async function abreReabre(id, versao = estado.servicos?.versao('estagiarios', id), erro = '', tirados = []) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (!x) return;
  const eu = (reab = { id, versao }),
    fim = b => `<div class="act"><button type="button" class="r" data-volta>Voltar</button>${b}</div>${X.replace('data-fecha="1"', 'data-volta')}`;
  const mostra = h => {
    $('dlg2').innerHTML = `<form id="freabre" class="saida"><h2 id="dt2">Reabrir estágio</h2>${h}</form>`;
    if (!$('dlg2').open) $('dlg2').showModal();
    $('dlg2').scrollTop = 0;
  };
  if (!$('dlg2').open) mostra('<p role="status">Conferindo a agenda…</p>' + fim(''));
  let r = { itens: [] };
  if (!estado.demo)
    try {
      r = await servico().reabertura(id);
    } catch (e) {
      if (reab === eu && $('dlg2').open)
        mostra(`<p class="err" role="alert">${esc(e?.m || 'Não foi possível conferir a agenda. Verifique a conexão e tente de novo.')}</p>` + fim(''));
      return;
    }
  if (reab !== eu || !$('dlg2').open) return;
  eu.marca = r.marca ?? null;
  const chave = i => i.colecao + '/' + i.id,
    pode = r.itens.filter(i => !i.motivo),
    nao = r.itens.filter(i => i.motivo),
    marcados = pode.filter(i => !tirados.includes(chave(i))).length;
  mostra(
    `<p><b>${esc(x.nome)}</b> volta a ficar “Ativo” e recupera o acesso ao sistema.${x.encerrado ? ` A data de término, ${fd(x.encerrado)}, é apagada.` : ''}</p><p class="guarda">Use só para corrigir um encerramento feito por engano. Para outro estágio da mesma pessoa, use “Novo estágio”.</p>` +
      (r.itens.length ? '' : '<p>Nenhum compromisso mudou com o encerramento.</p>') +
      (pode.length
        ? `<section><h3>${pode.length === 1 ? 'Pode voltar' : 'Podem voltar'} (${pode.length})</h3><p>O horário continua livre. Desmarque o que não deve voltar.</p><ul>${pode.map(i => `<li class="dev"><span>${nomeEv(i)}<small>${esc(origemEv(i))}</small></span><label><input type="checkbox" name="devolver" value="${esc(chave(i))}" ${tirados.includes(chave(i)) ? '' : 'checked'}>Devolver</label></li>`).join('')}</ul></section>`
        : '') +
      (nao.length
        ? `<section><h3>${nao.length === 1 ? 'Não pode voltar' : 'Não podem voltar'} (${nao.length})</h3><p>${nao.length === 1 ? 'Continua como está' : 'Continuam como estão'}. Se precisar, remarque pela agenda.</p><ul>${nao.map(i => `<li class="dev"><span>${nomeEv(i)}<small>${esc(i.motivo)}</small></span></li>`).join('')}</ul></section>`
        : '') +
      `<p class="err" id="ferro2" role="alert" ${erro ? '' : 'hidden'}>${esc(erro)}</p>` +
      fim(`<button class="pri" id="reabre">${textoReabre(marcados)}</button>`),
  );
  if (erro) mostraErro($('ferro2'), erro);
}
$('dlg2').addEventListener('change', e => {
  if (e.target.name === 'devolver') $('reabre').textContent = textoReabre(e.target.form.querySelectorAll('[name=devolver]:checked').length);
});
$('dlg2').addEventListener('close', () => {
  reab = null;
});
$('dlg2').addEventListener('submit', async e => {
  if (e.target.id !== 'freabre') return;
  e.preventDefault();
  const s = reab,
    b = e.submitter,
    x = s && estado.dados.estagiarios.find(y => y.id === s.id),
    l = [...e.target.querySelectorAll('[name=devolver]')];
  if (!x || !b) return;
  b.disabled = true;
  try {
    const n = estado.demo
      ? (noDemo('estagiarios', x.id, { ...x, status: 'Ativo', encerrado: '' }), 0)
      : await servico().reabrir(
          s.id,
          s.versao,
          s.marca,
          l.filter(i => i.checked).map(i => i.value),
        );
    fecha();
    toast('Estágio reaberto.' + (n ? ` ${n === 1 ? '1 compromisso voltou' : n + ' compromissos voltaram'} para a agenda.` : ''));
    if (estado.tela === 'historico') HIST.le(true);
  } catch (er) {
    if (reab === s)
      abreReabre(
        s.id,
        s.versao,
        er?.m || FALHA,
        l.filter(i => !i.checked).map(i => i.value),
      );
  }
});
// Desfaz uma exclusão e avisa o que não coube mais na agenda.
async function desfeita(desfaz) {
  try {
    const k = (await desfaz())?.sem_horario;
    if (k)
      toast(
        `Exclusão desfeita. ${k === 1 ? '1 compromisso não voltou, porque o horário foi ocupado' : k + ' compromissos não voltaram, porque os horários foram ocupados'}.`,
      );
  } catch (e) {
    toast(e?.m || FALHA);
  }
}
// Devolve quantos atendimentos foram cancelados e a função que desfaz a exclusão.
async function exclui(c, id, base, versao, saida) {
  if (!estado.demo) {
    const r = await servico().excluir(c, id, versao, saida);
    return [r.cancelados, () => servico().desfazer(c, id)];
  }
  const desm = c === 'pacientes' ? aDesmarcar(id) : [],
    volta = l => l.forEach(a => noDemo('atendimentos', a.id, a));
  volta(desm.map(a => ({ ...a, situacao: 'Cancelado' })));
  noDemo(c, id);
  return [
    desm.length,
    async () => {
      noDemo(c, id, base);
      volta(desm);
    },
  ];
}
const FALHA = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
// formulário
// "so" limita a lista a uma situação. Quem já está no registro continua aparecendo, mesmo que a situação tenha mudado.
const ops = (f, cl, sel) =>
  ordem(f.r, estado.dados[f.r]).filter(
    x =>
      [].concat(sel || []).includes(x.id) ||
      (f.ativos ? x.status === 'Ativo' && x.clinica === cl : (!f.so || x.status === f.so) && (!cl || !x.clinica || x.clinica === cl)),
  );
function campo(f, v, cl) {
  if (f.g) return '';
  const i = 'c_' + f.k,
    r = f.req ? 'required' : '',
    L = f.l + (f.req || f.vz ? '' : ' <span style="font-weight:400;color:var(--mut)">(opcional)</span>'),
    h = f.h ? `<em>${f.h}</em>` : '';
  if (f.t === 'dias' || f.t === 'multi') {
    const o = f.t === 'dias' ? (f.o || DIAS).map(d => [d, d]) : ops(f, cl, v).map(x => [x.id, S[f.r].nome(x)]);
    return `<div class="f w" id="${i}" role="group" aria-label="${f.l}">${f.l}<div class="chk">${o.map(([a, b]) => `<label><input type="checkbox" value="${esc(a)}" ${(v || []).includes(a) ? 'checked' : ''}>${esc(b)}</label>`).join('') || `<span class="none">${f.ativos ? (cl ? 'Nenhum estagiário ativo nesta clínica.' : 'Escolha a clínica para ver os estagiários ativos dela.') : 'Nenhum cadastro nesta clínica ainda.'}</span>`}</div></div>`;
  }
  if (f.t === 'sel' || f.t === 'ref') {
    const o = f.t === 'sel' ? f.o.map(x => [x, x]) : ops(f, cl, v).map(x => [x.id, f.papel ? nmPapel(x.id) : S[f.r].nome(x)]);
    return `<label class="f ${f.w ? 'w' : ''}">${L}<select id="${i}" ${r}><option value="">${f.vz || 'Escolher'}</option>${o.map(([a, b]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>${f.t === 'ref' && !f.vz && !o.length ? `<em>${f.so && estado.dados[f.r].length ? `Nenhum ${S[f.r].s} com a situação “${f.so}”${cl ? ' nesta clínica' : ''}.` : `Cadastre primeiro em ${S[f.r].n}.`}</em>` : h}</label>`;
  }
  if (f.t === 'file')
    return `<div class="f w"><label for="${i}">${L}</label><input id="${i}" type="file" accept="application/pdf,video/mp4,video/webm" ${estado.anexos ? '' : 'disabled'}>${v ? `<em>Arquivo atual: ${esc(v.nome)}</em><div class="chk"><label><input type="checkbox" id="c_tira">Remover o arquivo atual</label></div>` : ''}${h}</div>`;
  if (f.t === 'marca')
    return `<div class="f ${f.w ? 'w' : ''}"><div class="chk"><label><input type="checkbox" id="${i}" ${(v ?? f.d) ? 'checked' : ''}>${f.l}</label></div>${h}</div>`;
  if (f.t === 'area') return `<label class="f w">${L}<textarea id="${i}" ${r} maxlength="5000">${esc(v)}</textarea>${h}</label>`;
  return `<label class="f ${f.w ? 'w' : ''}">${L}<input id="${i}" type="${f.t}" ${r} value="${esc(f.n ? pontua(f.n, v || '') : v)}" ${f.t === 'number' ? `min="${f.min ?? 0}" step="${f.step || 1}"` : 'maxlength="300"'} ${f.list ? 'list="psis"' : f.sug ? `list="l_${f.k}"` : ''} ${f.t === 'url' ? 'pattern="https://.+" title="O link precisa começar com https://"' : ''}>${f.sug ? `<datalist id="l_${f.k}">${f.sug.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : ''}${h}</label>`;
}
// Na agenda, o evento novo pode ser atendimento ou reunião. A troca mantém clínica, data e horário.
const EVENTO = { atendimentos: 'Atendimento', supervisoes: 'Supervisão', reunioes: 'Reunião' };
function troca(c) {
  if (c === estado.edicao.c) return;
  abre(c, null, { clinica: $('c_clinica').value, data: $('c_data').value, hora: $('c_hora').value });
  $('dlg').querySelector('[data-troca][aria-pressed=true]').focus();
}
function abre(c, id, vals) {
  const s = S[c],
    x = id
      ? vals || estado.dados[c].find(y => y.id === id)
      : { ...Object.fromEntries(s.f.filter(f => f.k).map(f => [f.k, f.k === 'clinica' ? estado.clinica : typeof f.d === 'function' ? f.d() : f.d])), ...vals };
  if (!x) return;
  estado.edicao = {
    c,
    id: id || null,
    versao: id ? estado.servicos?.versao(c, id) : null,
    base: id ? estado.dados[c].find(y => y.id === id) || {} : Object.fromEntries(s.f.filter(f => f.soEd).map(f => [f.k, f.d])),
  };
  estado.ficha = null;
  const saiu = c === 'estagiarios' && FORA.includes(estado.edicao.base.status),
    gs = [];
  for (let f of s.f) {
    if ((f.soEd && !id) || (f.k === 'encerrado' && !saiu)) continue;
    if (c === 'estagiarios' && f.k === 'status')
      f = {
        ...f,
        o: saiu ? FORA : id && estado.edicao.base.status !== 'Ativo' ? [estado.edicao.base.status || 'Aguardando autorização', 'Ativo'] : ['Ativo'],
        h: saiu ? 'Se o encerramento foi engano, feche e use “Reabrir estágio”.' : id ? 'Para mudar, feche e use “Encerrar estágio”.' : '',
      };
    if (f.g || !gs.length) gs.push([f.g || '', []]);
    if (f.k) gs.at(-1)[1].push(f);
  }
  const ps = [...new Set([RESP, ...estado.dados.pacientes.map(p => p.psicologo), ...estado.dados.atendimentos.map(p => p.psicologo)].filter(Boolean))];
  $('dlg').innerHTML = `<form id="form" autocomplete="off"><h2 id="dt" style="margin-bottom:18px">${id ? 'Editar' : s.a} ${s.s}</h2>${
    !id && estado.tela === 'semana' && EVENTO[c]
      ? `<div class="seg ev2" role="group" aria-label="Tipo de evento">${Object.entries(EVENTO)
          .map(([k, n]) => `<button type="button" data-troca="${k}" aria-pressed="${k === c}">${n}</button>`)
          .join('')}</div>`
      : ''
  }<datalist id="psis">${ps.map(p => `<option value="${esc(p)}">`).join('')}</datalist>${gs.map(([g, fs]) => `<fieldset>${g ? `<legend>${g}</legend>` : ''}${fs.map(f => campo(f, x[f.k], x.clinica)).join('')}</fieldset>`).join('')}${c === 'supervisoes' ? '<p class="guarda av" id="c_termino" role="status" hidden></p>' : ''}<p class="err" id="ferro" role="alert" hidden></p><div class="act">${id && !(c === 'supervisoes' && pedidaPeloAluno(id)) ? '<button type="button" class="bad" id="exc">Excluir</button>' : ''}<button type="button" class="r" data-fecha="1">Cancelar</button><button class="pri" id="ok">Salvar</button></div>${X}</form>`;
  for (const f of s.f) if (f.n && $('c_' + f.k)) ligaNumero($('c_' + f.k), f.n);
  veParticipa();
  veSituacao();
  veTermino();
  if (!$('dlg').open) $('dlg').showModal();
  $('dlg').scrollTop = 0;
}
const veTermino = () => {
  const p = $('c_termino');
  if (!p) return;
  p.textContent = passaFim(le());
  p.hidden = !p.textContent;
};
const veParticipa = () => {
  const p = $('c_participa');
  if (p) p.closest('.f').hidden = !$('c_estagiario').value;
};
// Oferece "Agendado" ou "Realizado" conforme o horário digitado, além das exceções.
const veSituacao = () => {
  const s = $('c_situacao');
  if (!s || estado.edicao.c !== 'atendimentos') return;
  const l = opcoesSit({ data: $('c_data').value, hora: $('c_hora').value, duracao: $('c_duracao').value }),
    v = EXCECAO.includes(s.value) ? s.value : l[0];
  s.innerHTML = l.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('');
};
function le() {
  const o = {};
  for (const f of S[estado.edicao.c].f) {
    if (!f.k) continue;
    if (f.t === 'file') continue;
    const e = $('c_' + f.k);
    if (!e) continue;
    o[f.k] =
      f.t === 'dias' || f.t === 'multi'
        ? [...e.querySelectorAll(':checked')].map(i => i.value)
        : f.t === 'marca'
          ? e.checked
          : f.t === 'number'
            ? e.value === ''
              ? ''
              : +e.value
            : f.n
              ? limpaNumero(f.n, e.value)
              : e.value.trim();
  }
  return o;
}
function avisoTempos() {
  const l = ordem('estagiarios', da('estagiarios').filter(porConferir));
  if (!l.length) return '';
  const b = (x, t, c) => `<button ${c} data-ver="estagiarios" data-id="${esc(x.id)}">${t}</button>`;
  return l.length === 1
    ? `<div class="cfg"><b>${esc(l[0].nome)} ${l[0].novoInicio ? 'mudou' : 'informou'} datas e horas do estágio</b>${b(l[0], 'Conferir', '')}</div>`
    : `<div class="cfg"><div><b>Datas e horas para conferir em ${l.length} fichas</b><p>${l.map(x => b(x, esc(x.nome), 'class="link"')).join(' ')}</p></div></div>`;
}
function fichaTempo(x) {
  if (x.status !== 'Ativo') return '';
  const id = esc(x.id);
  if (!porConferir(x)) return '';
  const n = informado(x),
    muda = !!x.novoInicio,
    v = (k, o) => esc(val('estagiarios', k, o) || 'Não informado'),
    cheio = n.inicio && n.fim && n.meta && n.semanal,
    av = avisoTempo(n, { total: horas(x.id), hoje: horas(x.id, iso(new Date())) });
  return `<section class="cf"><h3>Datas e horas para conferir</h3><p class="none">${muda ? `O aluno mudou em ${fd(x.mudou)}. A última conferência foi em ${fd(x.conferido)}.` : x.mudou ? `O aluno informou em ${fd(x.mudou)}.` : 'Ainda não foram conferidas.'}</p><table class="cmp">${muda ? '<thead><tr><th></th><th>Conferido</th><th>Informado agora</th></tr></thead>' : ''}<tbody>${TEMPO.map(
    k => {
      const r = S.estagiarios.f.find(f => f.k === k).l,
        igual = v(k, x) === v(k, n);
      return `<tr><td>${r}</td>${muda ? `<td>${v(k, x)}</td>` : ''}<td>${muda && igual ? 'Sem mudança' : `<b>${v(k, n)}</b>`}</td></tr>`;
    },
  ).join(
    '',
  )}</tbody></table>${av ? `<p class="guarda av"><b>Confira a carga horária.</b> ${esc(av)}</p>` : ''}<p class="err" id="ftmsg" role="alert" hidden></p><div class="bar">${cheio ? `<button class="pri" data-confere="${id}">Marcar como conferido</button>` : ''}<button data-corrige="${id}">${cheio ? 'Corrigir' : 'Preencher'}</button></div></section>`;
}
// "Corrigir" abre só estes campos, com o que o aluno informou. Salvar já deixa conferido.
function formCorrige(id) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (!x) return;
  const n = { ...informado(x), ampliada: x.ampliada },
    f = k => campo({ ...S.estagiarios.f.find(f => f.k === k), ...(k !== 'ampliada' && { req: k !== 'dias', h: '' }) }, n[k]).replaceAll('c_' + k, 't_' + k);
  $('dlg2').innerHTML =
    `<form id="fcorrige" class="saida" data-id="${esc(id)}" data-versao="${esc(estado.ficha?.versao || '')}"><h2 id="dt2">Corrigir datas e horas</h2><p>Ao salvar, a ficha de <b>${esc(x.nome)}</b> fica conferida com estes números.</p><fieldset>${[...TEMPO, 'ampliada'].map(f).join('')}</fieldset><p class="err" id="ferro2" role="alert" hidden></p><div class="act"><button type="button" class="r" data-volta>Voltar</button><button class="pri">Salvar e conferir</button></div>${X.replace('data-fecha="1"', 'data-volta')}</form>`;
  $('dlg2').showModal();
  $('dlg2').scrollTop = 0;
}
async function confere(id, dados, versao) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (estado.demo)
    noDemo('estagiarios', id, {
      ...x,
      ...(dados || informado(x)),
      conferido: iso(new Date()),
      novoInicio: '',
      novoFim: '',
      novoMeta: '',
      novoSemanal: '',
      novoDias: [],
    });
  else await servico().conferir(id, dados, versao);
  $('dlg2').close();
  ficha('estagiarios', id);
  toast('Datas e horas conferidas.');
}
$('dlg2').addEventListener('submit', async e => {
  if (e.target.id !== 'fcorrige') return;
  e.preventDefault();
  const g = k => $('t_' + k),
    b = e.submitter,
    diz = m => mostraErro($('ferro2'), m);
  const o = {
      inicio: g('inicio').value,
      fim: g('fim').value,
      meta: +g('meta').value,
      semanal: +g('semanal').value,
      dias: [...g('dias').querySelectorAll(':checked')].map(i => i.value),
      ampliada: g('ampliada').checked,
    },
    t = confereLimite(o);
  if (t) return diz(t.m);
  b.disabled = true;
  try {
    await confere(e.target.dataset.id, o, e.target.dataset.versao);
  } catch (er) {
    if ($('ferro2')) {
      diz(er?.m || FALHA);
      b.disabled = false;
    }
  }
});
// Registros de horas: os que esperam a conferência e os já conferidos, que o aluno não muda mais.
const versoesH = l => Object.fromEntries(l.map(h => [h.id, estado.servicos?.versao('horas', h.id)]));
let hvers = {};
async function confereHoras(id, ids, sim) {
  const p = Object.fromEntries(ids.map(i => [i, hvers[i]]));
  if (estado.demo) ids.forEach(i => noDemo('horas', i, { ...estado.dados.horas.find(h => h.id === i), conferido: sim ? iso(new Date()) : '' }));
  else await servico().conferirHoras(id, p, sim);
  const y = $('dlg').scrollTop;
  ficha('estagiarios', id);
  $('dlg').scrollTop = y;
  toast(sim ? (ids.length === 1 ? '1 registro conferido.' : ids.length + ' registros conferidos.') : 'Registro liberado para o aluno corrigir.');
}
// Horas do estagiário para conferência: total, soma por atividade e cada registro feito por ele.
function registrosDe(id, r) {
  hvers = versoesH(r);
  const soma = l => fh(l.reduce((s, h) => s + (+h.horas || 0), 0)),
    sim = r.filter(h => h.conferido),
    nao = r.filter(h => !h.conferido),
    n = l => (l.length === 1 ? '1 registro' : l.length + ' registros');
  const li = h =>
      `<li><div class="lib"><span>${fd(h.data)}, <b>${fh(+h.horas)}</b>, ${esc(h.atividade)}</span>${h.conferido ? `<small>Conferido em ${fd(h.conferido)}</small><button class="link" data-libera="${esc(h.id)}" data-est="${esc(id)}">Liberar para correção</button>` : ''}</div>${h.obs ? `<p>${esc(h.obs)}</p>` : ''}</li>`,
    ul = l => `<ul class="ver">${l.map(li).join('')}</ul>`;
  return (
    `<p>${!sim.length ? 'Nenhum registro do estagiário foi conferido ainda.' : nao.length ? `Dos registros do estagiário, ${soma(sim)} já conferidas e ${soma(nao)} para conferir.` : 'Todos os registros do estagiário foram conferidos.'}</p>` +
    (nao.length
      ? `<section class="cf"><h4>Para conferir</h4>${nao.length > 10 ? `<details><summary>${n(nao)}</summary>${ul(nao)}</details>` : ul(nao)}<p class="none">Depois da conferência, o aluno não altera nem exclui estes registros.</p><p class="err" id="fhmsg" role="alert" hidden></p><div class="bar"><button class="pri" data-confereh="${esc(id)}">Conferir ${n(nao)}</button></div></section>`
      : '') +
    (sim.length ? `<details><summary>${sim.length === 1 ? '1 registro conferido' : sim.length + ' registros conferidos'}</summary>${ul(sim)}</details>` : '')
  );
}
function fichaHoras(id, x) {
  const r = ordem(
      'horas',
      estado.dados.horas.filter(h => h.estagiario === id),
    ),
    t = horas(id),
    m = +x.meta || 0,
    conta = contaEstudo(estado.dados, id),
    fora = conta ? 0 : r.filter(h => h.atividade === ESTUDO).reduce((s, h) => s + (+h.horas || 0), 0),
    at = t + fora - r.reduce((s, h) => s + (+h.horas || 0), 0);
  const por = ATIVIDADES.filter(a => conta || a !== ESTUDO).map(a => [a, r.filter(h => h.atividade === a).reduce((s, h) => s + (+h.horas || 0), 0)]);
  if (at > 0.001) por.unshift(['Atendimentos da agenda', at]);
  return `<h3>Horas</h3><div class="hr" style="grid-template-columns:minmax(0,1fr) auto">${m ? `<div class="tr"><i style="width:${Math.min(100, (t / m) * 100)}%"></i></div>` : '<div class="none">Sem total exigido na ficha</div>'}<span><b>${fh(t)}</b>${m ? ' de ' + fh(m) : ''}</span></div>${
    t
      ? `<p>${por
          .filter(p => p[1])
          .map(([a, n]) => `${a}: ${fh(n)}`)
          .join(' · ')}</p>`
      : ''
  }${fora ? `<p>Fora do total: ${fh(fora)} de estudo e relatórios, que a faculdade não aceita.</p>` : ''}${r.length ? registrosDe(id, r) : '<p class="none">O estagiário ainda não registrou horas.</p>'}`;
}
// Os outros estágios da mesma pessoa, do mais novo para o mais antigo.
function fichaEstagios(x) {
  const l = estagiosDe(estado.dados.estagiarios, x);
  if (l.length < 2) return '';
  return `<h3>Estágios desta pessoa</h3><div class="eps">${l
    .map((e, i) => {
      const n = `${i + 1}º estágio, ${esc((e.tipo || '').replace('Estágio ', ''))}`,
        h = horas(e.id);
      return `<div><span>${e.id === x.id ? `<b>${n}</b>` : `<button class="link" data-ver="estagiarios" data-id="${esc(e.id)}">${n}</button>`}</span><small>${esc([e.clinica, e.inicio && (FORA.includes(e.status) && e.encerrado ? `${fd(e.inicio)} a ${fd(e.encerrado)}` : 'desde ' + fd(e.inicio)), h && fh(h), e.status].filter(Boolean).join(' · '))}</small></div>`;
    })
    .reverse()
    .join('')}</div>`;
}
function formNovoEstagio(id) {
  const x = estado.dados.estagiarios.find(e => e.id === id);
  if (!x) return;
  const sel = (k, l, o) =>
      `<label class="f">${l}<select name="${k}" required><option value="">Escolher</option>${o.map(v => `<option>${v}</option>`).join('')}</select></label>`,
    f = CAMPOS_FICHA.find(f => f.k === 'tipo'),
    fim = x.encerrado;
  $('dlg2').innerHTML =
    `<form id="fnovo" class="saida" data-id="${esc(id)}"><h2 id="dt2">Novo estágio</h2><p><b>${esc(x.nome)}</b> recebe um convite por e-mail${x.email ? ` em <b>${esc(x.email)}</b>` : ''}. Ao entrar, confere os dados pessoais e completa o restante.</p><fieldset>${sel('tipo', 'Tipo de estágio', f.o)}${sel('clinica', 'Clínica', CL)}</fieldset><p class="guarda">Até o aluno concluir, a ficha aparece como “Aguardando o aluno”. O estágio anterior${fim ? `, encerrado em ${fd(fim)},` : ''} não muda.</p><p class="err" id="ferro2" role="alert" hidden></p><div class="act"><button type="button" class="r" data-volta>Voltar</button><button class="pri">Abrir estágio</button></div>${X.replace('data-fecha="1"', 'data-volta')}</form>`;
  if (!$('dlg2').open) $('dlg2').showModal();
  $('dlg2').scrollTop = 0;
}
$('dlg2').addEventListener('submit', async e => {
  if (e.target.id !== 'fnovo') return;
  e.preventDefault();
  const x = estado.dados.estagiarios.find(y => y.id === e.target.dataset.id),
    f = new FormData(e.target),
    b = e.submitter,
    id = 'i' + crypto.randomUUID();
  if (!x || !b) return;
  b.disabled = true;
  try {
    if (estado.demo)
      noDemo('estagiarios', id, {
        ...x,
        encerrado: '',
        ampliada: false,
        inicio: '',
        fim: '',
        meta: '',
        semanal: '',
        dias: [],
        obs: '',
        tipo: f.get('tipo'),
        clinica: f.get('clinica'),
        status: 'Aguardando o aluno',
      });
    else await servico().novoEstagio(x.id, id, f.get('tipo'), f.get('clinica'));
    const nome = x.nome.split(' ')[0];
    b.textContent = 'Enviando o convite…';
    const foi =
      !estado.demo &&
      (await conexao
        .use('sistema')
        .then(s => s.convidar({ email: x.email }))
        .then(
          r => r.enviado,
          () => false,
        ));
    fecha();
    toast(
      foi
        ? `Estágio aberto. ${nome} recebeu o convite por e-mail.`
        : `Estágio aberto, mas o convite não saiu. Avise ${nome} para entrar com a conta ${x.email}.`,
    );
  } catch (er) {
    if ($('ferro2')) {
      mostraErro($('ferro2'), er?.m || FALHA);
      b.disabled = false;
    }
  }
});
function ficha(c, id) {
  const x = estado.dados[c].find(y => y.id === id);
  if (!x) return;
  estado.ficha = { c, id, versao: estado.servicos?.versao(c, id) };
  estado.edicao = null;
  const s = S[c];
  let m = '';
  const lst = (t, cc, r) =>
    `<h3>${t}</h3>${
      r.length
        ? r
            .slice(0, 30)
            .map(
              y =>
                `<div><button class="link" data-ver="${cc}" data-id="${esc(y.id)}">${esc(S[cc].nome(y))}</button>${cc === 'atendimentos' ? ' ' + tag(y.situacao) : ''}</div>`,
            )
            .join('')
        : '<p class="none">Nada registrado ainda.</p>'
    }`;
  if (c === 'estagiarios')
    m =
      fichaEstagios(x) +
      fichaHoras(id, x) +
      lst(
        'Pacientes',
        'pacientes',
        ordem(
          'pacientes',
          estado.dados.pacientes.filter(p => estado.dados.atendimentos.some(a => a.paciente === p.id && a.estagiario === id)),
        ),
      ) +
      lst(
        'Atendimentos',
        'atendimentos',
        ordem(
          'atendimentos',
          estado.dados.atendimentos.filter(p => p.estagiario === id),
        ),
      );
  if (c === 'atendimentos')
    m = `<label class="f">Situação<select data-sit="${esc(id)}">${opcoesSit(x)
      .map(o => `<option ${o === situacao(x) ? 'selected' : ''}>${o}</option>`)
      .join('')}</select><em>Passa a Realizado sozinho quando o horário termina.</em></label><p id="ferro" role="status" hidden></p>`;
  if (c === 'supervisoes' && passaFim(x)) m = `<p class="guarda av">${passaFim(x)}</p>`;
  if (c === 'supervisoes' && x.situacao === 'Pedida')
    m += `<form id="fresp" data-id="${esc(id)}"><label class="f">Recado para o estagiário <span class="op">(opcional)</span><textarea name="resposta" maxlength="500">${esc(x.resposta)}</textarea></label><p class="err" id="ferro" role="alert" hidden></p><div class="bar"><button class="pri" value="Confirmada">Confirmar</button><button class="bad" value="Recusada">Recusar</button></div></form>`;
  if (c === 'pacientes')
    m =
      (x.transferencias.length
        ? `<h3>Transferências entre as clínicas</h3><ul class="ver">${x.transferencias.map(t => `<li>${fd(t.data)}, de ${esc(t.de)} para ${esc(t.para)}</li>`).join('')}</ul>`
        : '') +
      (marcados(x).length ? lst('Ainda marcados na outra clínica', 'atendimentos', marcados(x)) : '') +
      lst(
        'Atendimentos',
        'atendimentos',
        ordem(
          'atendimentos',
          estado.dados.atendimentos.filter(p => p.paciente === id),
        ),
      );
  $('dlg').innerHTML = `<div class="ficha"><h2 id="dt">${esc(s.nome(x))}</h2>${c === 'estagiarios' ? fichaTempo(x) : ''}<dl>${s.f
    .filter(f => f.k && !['nome', 'titulo'].includes(f.k) && !(c === 'atendimentos' && f.k === 'situacao') && !(f.k === 'ampliada' && !x.ampliada))
    .map(f => {
      const v = val(c, f.k, x);
      return v === ''
        ? ''
        : `<div><dt>${f.l}</dt><dd>${f.t === 'url' && /^https:\/\//.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener" style="color:inherit">${esc(v)}</a>` : f.k === 'clinica' ? tag(v) : esc(v)}</dd></div>`;
    })
    .join(
      '',
    )}</dl>${m}<div class="act" style="margin-top:20px"><button class="r" data-fecha="1">Fechar</button>${c === 'pacientes' && x.status === 'Em tratamento' ? `<button data-transf="${esc(id)}">Transferir de clínica</button>` : ''}${c === 'estagiarios' && x.status === 'Ativo' ? `<button data-encerra="${esc(id)}">Encerrar estágio</button>` : ''}${c === 'estagiarios' && FORA.includes(x.status) ? `<button data-reabre="${esc(id)}">Reabrir estágio</button>` : ''}${c === 'estagiarios' && podeNovo(estado.dados.estagiarios, x) ? `<button data-novoest="${esc(id)}">Novo estágio</button>` : ''}<button class="${m.includes('id="fresp"') ? '' : 'pri'}" data-edit="${c}" data-id="${esc(id)}">Editar</button></div>${X}</div>`;
  if (!$('dlg').open) $('dlg').showModal();
  $('dlg').scrollTop = 0;
}
// O que as regras da agenda precisam saber: os cadastros e como se chama cada um.
const agenda = () => ({ dados: estado.dados, nome: nm });
// Transferência entre as duas clínicas: muda só a clínica. A situação e os atendimentos já registrados ficam como estão.
const marcados = (x, cl = x.clinica) =>
  ordem(
    'atendimentos',
    estado.dados.atendimentos.filter(a => a.paciente === x.id && a.clinica !== cl && a.situacao === 'Agendado' && a.data >= iso(new Date())),
  );
function formTransf(id) {
  const x = estado.dados.pacientes.find(p => p.id === id);
  if (!x) return;
  estado.edicao = estado.ficha = null;
  const n = marcados(x, '').length;
  $('dlg').innerHTML =
    `<form id="ftransf" data-id="${esc(id)}"><h2 id="dt">Transferir de clínica</h2><p>${esc(x.nome)} está em ${tag(x.clinica)} e continua em tratamento. Os atendimentos já registrados não mudam.</p><fieldset><label class="f">Nova clínica<select id="t_para" required>${CL.length > 2 ? '<option value="">Escolher</option>' : ''}${CL.filter(
      c => c !== x.clinica,
    )
      .map(c => `<option>${c}</option>`)
      .join(
        '',
      )}</select></label><label class="f">Data da transferência<input id="t_data" type="date" required max="${iso(new Date())}" value="${iso(new Date())}"></label></fieldset>${n ? `<p><b>${n === 1 ? 'Há 1 atendimento marcado' : `Há ${n} atendimentos marcados`} de hoje em diante.</b> Depois de transferir, remarque ou cancele pela ficha do paciente.</p>` : ''}<p class="err" id="ferro" role="alert" hidden></p><div class="act"><button type="button" class="r" data-ver="pacientes" data-id="${esc(id)}">Voltar</button><button class="pri" id="ok">Transferir</button></div>${X}</form>`;
  if (!$('dlg').open) $('dlg').showModal();
  $('dlg').scrollTop = 0;
}
async function transfere(id) {
  const x = estado.dados.pacientes.find(p => p.id === id),
    para = $('t_para').value,
    data = $('t_data').value,
    b = $('ok');
  if (!x || x.clinica === para) return;
  b.disabled = true;
  b.textContent = 'Transferindo…';
  try {
    const novo = { ...x, clinica: para, transferencias: [...x.transferencias, { de: x.clinica, para, data }] };
    if (estado.demo) noDemo('pacientes', id, novo);
    else await servico().transferir(id, para, data);
    ficha('pacientes', id);
    toast('Paciente transferido para ' + para + '.');
  } catch (e) {
    mostraErro($('ferro'), e?.m || FALHA);
    b.disabled = false;
    b.textContent = 'Transferir';
  }
}
// Resposta ao pedido de supervisão. Confirmar confere os conflitos, porque a agenda pode ter mudado depois do pedido.
async function respondeSup(f, b) {
  const x = estado.dados.supervisoes.find(s => s.id === f.dataset.id);
  if (!x || !b) return;
  const novo = { ...x, situacao: b.value, resposta: f.resposta.value.trim() },
    cf = conflito(agenda(), x.id, novo, 'supervisoes'),
    bs = [...f.querySelectorAll('button')];
  const diz = m => mostraErro($('ferro'), m);
  if (cf) return diz(cf.m);
  bs.forEach(y => (y.disabled = true));
  try {
    if (estado.demo) noDemo('supervisoes', x.id, novo);
    else await servico().responder(x.id, novo.situacao, novo.resposta);
    fecha();
    toast(b.value === 'Confirmada' ? 'Supervisão confirmada.' : 'Pedido recusado.');
  } catch (e) {
    diz(e?.m || FALHA);
    bs.forEach(y => (y.disabled = false));
  }
}
const fecha = () => {
  estado.edicao = estado.ficha = null;
  $('dlg2').close();
  $('dlg').close();
};
$('dlg').addEventListener('close', () => {
  estado.edicao = estado.ficha = null;
});
$('dlg').addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'ftransf') return transfere(e.target.dataset.id);
  if (e.target.id === 'fresp') return respondeSup(e.target, e.submitter);
  if (!estado.edicao) return;
  const b = $('ok'),
    { c, id, base, versao } = estado.edicao;
  b.disabled = true;
  b.textContent = 'Salvando…';
  let sobe = null;
  try {
    const novo = { ...base, ...le() },
      a = $('c_arquivo')?.files[0],
      velho = base.arquivo?.id,
      tempo =
        estado.edicao.c === 'estagiarios' ? confereLimite(novo) || emailRepetido(estado.dados.estagiarios, id, novo) : confereAgenda(agenda(), c, id, novo);
    if (tempo) throw tempo;
    // O e-mail é a chave de entrada do aluno: a troca pede uma segunda confirmação.
    if (c === 'estagiarios' && id && base.email && mesmoEmail(base.email) !== mesmoEmail(novo.email) && b.dataset.email !== mesmoEmail(novo.email)) {
      b.dataset.email = mesmoEmail(novo.email);
      b.disabled = false;
      b.textContent = novo.email ? 'Confirmar troca do e-mail' : 'Confirmar retirada do e-mail';
      mostraErro(
        $('ferro'),
        novo.email
          ? `O acesso passa de ${base.email} para ${novo.email}. A conta antiga deixa de entrar na hora. Confira o endereço com o aluno.`
          : `Sem e-mail, ${novo.nome} não consegue mais entrar no sistema.`,
      );
      return;
    }
    if (a) {
      if (!/^(application\/pdf|video\/(mp4|webm))$/.test(a.type)) throw { m: 'Escolha um arquivo em PDF, MP4 ou WebM.' };
      if (a.size > 32 * 1048576) throw { m: 'O arquivo passa de 32 MB. Use um link para ele.' };
      b.textContent = 'Enviando arquivo…';
      try {
        sobe = await estado.anexos.upload(a);
      } catch (_) {
        throw { m: 'Não foi possível enviar o arquivo. Tente de novo ou use um link.' };
      }
      novo.arquivo = { id: sobe.id, nome: a.name, tipo: a.type };
    } else if ($('c_tira')?.checked) delete novo.arquivo;
    await salva(c, id || 'i' + crypto.randomUUID(), novo, versao);
    if (velho && velho !== novo.arquivo?.id && !estado.demo) estado.anexos?.delete(velho).catch(() => {});
    fecha();
    toast('Salvo.');
  } catch (x) {
    if (sobe) estado.anexos.delete(sobe.id).catch(() => {});
    if ($('ferro')) {
      mostraErro($('ferro'), x?.m || FALHA);
      b.disabled = false;
      b.textContent = 'Salvar';
    }
  }
});
$('dlg').addEventListener('change', e => {
  if (e.target.id === 'c_clinica') {
    const v = le();
    for (const f of S[estado.edicao.c].f)
      if (f.t === 'ref' || f.t === 'multi') {
        const h = $('c_' + f.k),
          n = document.createElement('div');
        const keep = [].concat(v[f.k] || []).filter(i => {
          const x = estado.dados[f.r].find(x => x.id === i);
          return x && (!x.clinica || x.clinica === v.clinica);
        });
        n.innerHTML = campo(f, f.t === 'ref' ? keep[0] || '' : keep, v.clinica);
        (f.t === 'ref' ? h.closest('label') : h).replaceWith(n.firstElementChild);
      }
  }
  if (e.target.id === 'c_paciente' && estado.edicao.c === 'atendimentos') {
    const p = estado.dados.pacientes.find(x => x.id === e.target.value);
    if (p) {
      if (!$('c_clinica').value) {
        $('c_clinica').value = p.clinica;
        $('c_clinica').dispatchEvent(new Event('change', { bubbles: true }));
      }
      $('c_psicologo').value = p.psicologo || RESP;
    }
  }
  if (estado.edicao) {
    veParticipa();
    veTermino();
    if (e.target.id !== 'c_situacao') veSituacao();
  }
});
// Clicar em qualquer ponto da linha de uma tabela aciona o botão dela. Links e botões da linha seguem com a própria ação.
document.addEventListener('click', async e => {
  let b = e.target.closest('button,a,summary,label,select,tr.abre,.est,[data-novodia]');
  if (b?.matches('tr.abre')) b = getSelection().toString() ? null : b.querySelector('.link');
  if (!b || b.matches('a,summary,label,select,.est')) return;
  const d = b.dataset;
  if (await E2.clique(b)) return;
  if (b.dataset.tema) {
    const r = document.documentElement;
    if (b.dataset.tema === 'escuro') r.dataset.tema = 'escuro';
    else delete r.dataset.tema;
    try {
      localStorage.tema = r.dataset.tema || '';
    } catch (_) {}
    pintaTema();
    $('tema').querySelector('[aria-pressed=true]').focus();
  } else if (b.id === 'recolhe') {
    const r = document.documentElement,
      de = $('lado').offsetWidth;
    if (r.dataset.menu) delete r.dataset.menu;
    else r.dataset.menu = 'min';
    moveMenu(de);
    try {
      localStorage.menu = r.dataset.menu || '';
    } catch (_) {}
    pintaRecolhe();
  } else if (b.id === 'abremenu') menuCel(true);
  else if ('assu' in d) {
    const x = $('v').querySelector('.chips').scrollLeft;
    estado.assunto = d.assu;
    pinta();
    const c = $('v').querySelector('.chips');
    c.scrollLeft = x;
    const n = c.querySelector('[aria-pressed=true]');
    n.focus({ preventScroll: true });
    n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  } else if (b.id === 'filtra') b.setAttribute('aria-expanded', b.closest('.filt').classList.toggle('aberto'));
  else if ('clin' in d) {
    estado.clinica = d.clin;
    try {
      localStorage.clin = estado.clinica;
    } catch (_) {}
    topo();
    pinta();
  } else if (d.ests) {
    const a = !estAbertos.delete(d.ests);
    if (a) estAbertos.add(d.ests);
    b.setAttribute('aria-expanded', a);
    b.parentNode.classList.toggle('ab', a);
  } else if (d.novo || d.novodia) {
    if (bloqueado()) return toast('Os dados ainda não abriram. Tente de novo em instantes.');
    abre(d.novo || 'atendimentos', null, d.novodia && { data: d.novodia, hora: d.hora0 || '' });
  } else if ('abredia' in d) {
    const h = '#' + estado.tela + (d.abredia ? '/' + d.abredia : '');
    if (d.troco) location.replace(h);
    else location.hash = h;
  } else if (d.troca) troca(d.troca);
  else if (d.ir) location.hash = d.ir;
  else if (d.ver) ficha(d.ver, d.id);
  else if (d.edit) abre(d.edit, d.id);
  else if (d.transf) formTransf(d.transf);
  else if (d.encerra) abreSaida(d.encerra, 'encerrar', estado.edicao?.id === d.encerra ? estado.edicao.versao : saida?.versao);
  else if (d.reabre) abreReabre(d.reabre);
  else if (d.novoest) formNovoEstagio(d.novoest);
  else if (d.corrige) formCorrige(d.corrige);
  else if (d.confere || d.confereh || d.libera) {
    b.disabled = true;
    const p = () => $(d.confere ? 'ftmsg' : 'fhmsg');
    try {
      await (d.confere
        ? confere(d.confere, null, estado.ficha?.versao)
        : d.libera
          ? confereHoras(d.est, [d.libera], false)
          : confereHoras(
              d.confereh,
              estado.dados.horas.filter(h => h.estagiario === d.confereh && hvers[h.id] !== undefined && !h.conferido).map(h => h.id),
              true,
            ));
    } catch (e) {
      b.disabled = false;
      const m = e?.m || FALHA;
      if (p()) mostraErro(p(), m);
      else toast(m);
    }
  } else if ('volta' in d) $('dlg2').close();
  else if (d.fecha) fecha();
  else if (d.sem) {
    if (estado.dia) {
      estado.dia = '';
      history.replaceState(null, '', '#' + estado.tela);
    }
    estado.semana = d.sem === '0' ? 0 : estado.semana + +d.sem;
    pinta();
  } else if (d.demo) {
    estado.demo = true;
    estado.dados = exemplo();
    tudo();
  } else if (b.id === 'pv' || b.id === 'vp') {
    estado.previa = b.id === 'pv';
    estado.busca = estado.filtro = estado.assunto = '';
    tudo();
  } else if (d.pag) {
    if (estado.tela === 'historico' && HIST.lendo()) return;
    anda(+d.pag);
    if (estado.tela === 'historico') HIST.le();
    else pinta();
    scrollTo(0, 0);
  } else if ('fase' in d) {
    estado.fase = d.fase;
    pinta();
    $('v').querySelector('.chips [aria-pressed=true]')?.focus({ preventScroll: true });
  } else if (b.id === 'copiar') baixaCopia(b);
  else if (b.id === 'escolhe') $('arqcopia').click();
  else if (b.id === 'restaura') restauraCopia(b);
  else if (d.recupera) recupera(+d.recupera, b);
  else if (b.id === 'sair') {
    estado.demo = false;
    estado.dados = estado.reais;
    rota();
  } else if (d.sug) {
    b.disabled = true;
    try {
      for (const [titulo, autor, abordagem] of SUG)
        await salva('estudos', 'i' + crypto.randomUUID(), {
          titulo,
          autor,
          abordagem,
          assunto: sugA(abordagem),
          formato: 'Livro',
          para: 'Todos',
          prazo: '',
          link: '',
          obs: '',
        });
      toast('Sugestões adicionadas.');
    } catch (e) {
      toast(e?.m || FALHA);
    }
  } else if (b.id === 'exc') {
    const { c, id, base, versao } = estado.edicao,
      n = c === 'pacientes' ? aDesmarcar(id).length : 0;
    if (c === 'estagiarios') return abreSaida(id, 'excluir', versao);
    if (!d.ok) {
      d.ok = 1;
      b.textContent = 'Confirmar exclusão';
      if (n)
        mostraErro(
          $('ferro'),
          n === 1 ? 'O atendimento que ainda não aconteceu será cancelado.' : `Os ${n} atendimentos que ainda não aconteceram serão cancelados.`,
        );
      return;
    }
    try {
      const [canc, desfaz] = await exclui(c, id, base, versao);
      fecha();
      const q = !estado.demo && base.arquivo?.id;
      if (q) estado.anexos?.delete(q).catch(() => {});
      toast(canc ? `Excluído. ${canc === 1 ? '1 atendimento cancelado' : canc + ' atendimentos cancelados'}.` : 'Excluído.', q ? null : () => desfeita(desfaz));
    } catch (e) {
      toast(e?.m || FALHA);
    }
  } else if (b.id === 'csv') {
    const fs = S[estado.tela].f.filter(f => f.k);
    const t = planilha([fs.map(f => f.l), ...daFase(linhas()).map(x => fs.map(f => val(estado.tela, f.k, x)))]);
    try {
      await estado.downloads.save({ filename: estado.tela + '.csv', data: t });
      if (DATADAS.includes(estado.tela) && estado.fase) toast(`A planilha traz só “${nomeFase(estado.fase)}”. Para baixar tudo, escolha “${nomeFase('')}”.`);
    } catch (_) {}
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'busca') {
    estado.busca = e.target.value;
    pinta();
  }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'arqcopia') return leCopia(t);
  if (t.id === 'filtro') {
    estado.filtro = t.value;
    pinta();
  } else if (t.dataset.sit) mudaSit(t);
});
// Situação trocada na ficha do atendimento: grava na hora e avisa ali mesmo.
async function mudaSit(t) {
  const x = estado.dados.atendimentos.find(a => a.id === t.dataset.sit);
  if (!x) return;
  const novo = { ...x, situacao: t.value };
  const diz = (m, erro) => {
    const p = $('ferro');
    if (!p) return;
    p.textContent = m;
    p.className = erro ? 'err' : '';
    if (erro) mostraErro(p, m);
    else p.hidden = false;
  };
  const cf = x.situacao === 'Cancelado' && conflito(agenda(), x.id, novo);
  if (cf) {
    t.value = x.situacao;
    return diz(cf.m, 1);
  }
  t.disabled = true;
  try {
    if (estado.demo) noDemo('atendimentos', x.id, novo);
    else await servico().situacao(x.id, novo.situacao);
    diz('Situação atualizada.');
  } catch (e) {
    t.value = x.situacao;
    diz(e?.m || FALHA, 1);
  }
  t.disabled = false;
}
// "#semana/2026-12-25" abre um dia da agenda; assim o botão voltar do navegador retorna à semana.
function rota() {
  estado.previa = false;
  menuCel(false);
  const [h, dv = ''] = location.hash.slice(1).split('/'),
    era = estado.dia;
  estado.dia = /^20\d\d-\d\d-\d\d$/.test(dv) && !isNaN(new Date(dv + 'T00:00')) && iso(new Date(dv + 'T00:00')) === dv ? dv : '';
  const n = estado.adm
    ? TELAS.includes(h) || ['relatorios', 'convites', 'historico'].includes(h)
      ? h
      : 'semana'
    : ['meus', 'horas', 'estudos', 'dados', 'manual'].includes(h)
      ? h
      : 'agenda';
  if (n !== 'semana') estado.dia = '';
  if (n === 'agenda') E2.rotaAgenda(h === 'agenda' ? location.hash.slice(1).split('/').slice(1) : []);
  if (estado.dia) estado.semana = semanaDe(estado.dia);
  if (n !== estado.tela) {
    estado.tela = n;
    estado.busca = estado.filtro = '';
    estado.fase = 'hoje';
    HIST.limpa();
  }
  if (n === 'historico') HIST.le(true);
  else if (EXT[n] && n !== 'manual' && !estado.demo) E2.abrir(n);
  tudo();
  if (estado.dia && estado.dia !== era)
    $('v')
      .querySelector(grande.matches ? 'h2' : '.fx [aria-pressed=true]')
      ?.focus({ preventScroll: true });
}
addEventListener('hashchange', rota);
// histórico e cópia de segurança
let copia = null;
const COPIA = `<section class="copia"><div><h2>Cópia de segurança</h2><p>Contém dados pessoais: guarde em local seguro. Arquivos em PDF, Word e vídeo não entram, e a restauração traz só os cadastros.</p></div><div class="bar"><button id="copiar">Baixar cópia</button><button id="escolhe">Restaurar</button><input id="arqcopia" type="file" accept="application/json,.json" aria-label="Arquivo da cópia de segurança" hidden></div></section>`;
const HIST = telaDoHistorico({
  $: $,
  esc: esc,
  S: S,
  val: val,
  nm: nm,
  iso: iso,
  D: () => estado.dados,
  copia: () => COPIA,
  aberto: () => estado.tela === 'historico' && !estado.demo && !noPortal() && !estado.erro && estado.pronto.size >= alvo().length,
});
async function recupera(id, b) {
  if (!HIST.item(id)) return;
  b.disabled = true;
  try {
    const r = await servico().recuperar(id);
    toast(r.sem_arquivo ? 'Cadastro recuperado, sem o arquivo anexado.' : 'Cadastro recuperado.');
    HIST.le(true);
  } catch (e) {
    b.disabled = false;
    toast(e?.m || FALHA);
  }
}
async function baixaCopia(b) {
  if (!estado.seguranca || !estado.downloads) return toast('Os dados ainda não abriram. Tente de novo em instantes.');
  b.disabled = true;
  try {
    const [registros, complemento] = await Promise.all([estado.seguranca.copia(), estado.seguranca.complemento()]);
    await estado.downloads.save({
      filename: 'copia-gestao-de-estagios-' + iso(new Date()) + '.json',
      tipo: 'application/json',
      data: JSON.stringify({ formato: FORMATO_COPIA, versao: VERSAO_COPIA, criada_em: new Date().toISOString(), registros, complemento }),
    });
    toast(registros.length === 1 ? 'Cópia baixada com 1 cadastro.' : `Cópia baixada com ${registros.length} cadastros.`);
  } catch (_) {
    toast('Não foi possível gerar a cópia. Tente de novo.');
  }
  b.disabled = false;
}
async function leCopia(t) {
  const f = t.files[0];
  t.value = '';
  if (!f || !estado.seguranca) return;
  try {
    const j = JSON.parse(await f.text()),
      defeito = defeitoDaCopia(j, ['pessoas', ...COLECOES, 'config']);
    if (defeito === 'versao') {
      copia = null;
      return toast('Esta cópia é de outra versão do sistema e não pode ser restaurada.');
    }
    if (defeito) throw 0;
    const { novos, mudados: dif } = compara(j.registros, await estado.seguranca.copia());
    copia = [...novos, ...dif];
    estado.edicao = estado.ficha = null;
    $('dlg').innerHTML =
      `<div><h2 id="dt">Restaurar cópia de segurança</h2>${copia.length ? `<p>Cópia de ${esc(new Date(j.criada_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}.</p><p>Cadastros que serão incluídos de volta: <b>${novos.length}</b><br>Cadastros atuais que voltarão ao que eram na cópia: <b>${dif.length}</b></p><p>Nenhum cadastro será excluído. Tudo fica registrado no histórico.</p>` : '<p>Os cadastros atuais já são iguais aos da cópia. Não há nada para restaurar.</p>'}<div class="act" style="margin-top:20px"><button class="r" data-fecha="1">${copia.length ? 'Cancelar' : 'Fechar'}</button>${copia.length ? '<button class="pri" id="restaura">Restaurar</button>' : ''}</div></div>`;
    $('dlg').showModal();
  } catch (_) {
    copia = null;
    toast('Este arquivo não é uma cópia de segurança válida.');
  }
}
async function restauraCopia(b) {
  if (!copia?.length) return;
  b.disabled = true;
  b.textContent = 'Restaurando…';
  try {
    const { choques: n } = await servico().restaurar(copia);
    copia = null;
    fecha();
    toast('Cópia restaurada.' + (n ? ` Confira a agenda: ${n === 1 ? '1 evento está' : n + ' eventos estão'} em choque de horário.` : ''));
    HIST.le(true);
  } catch (e) {
    b.disabled = false;
    b.textContent = 'Tentar de novo';
    toast(e?.m || 'Não foi possível confirmar a restauração. Confira os cadastros e tente de novo.');
  }
}
function exemplo() {
  const s0 = segunda(0),
    dia = n => {
      const d = new Date(s0);
      d.setDate(d.getDate() + n);
      return iso(d);
    },
    E = vazio();
  E.estagiarios = [
    ['e1', 'Ana Exemplo', 'Cachoeirinha', 0, ['Segunda', 'Quarta'], '5º', 80],
    ['e2', 'Bruno Modelo', 'Cachoeirinha', 1, ['Quarta', 'Sexta'], '9º', 120],
    ['e3', 'Carla Fictícia', 'Canoas', 1, ['Terça', 'Quinta'], '8º', 120],
    ['e4', 'Diego Teste', 'Canoas', 1, ['Terça', 'Sexta'], '9º', 120],
  ].map(([id, nome, clinica, t, dias, semestre, meta]) => ({
    id,
    nome,
    clinica,
    tipo: TIPO[t],
    dias,
    semestre,
    meta,
    pessoa: id,
    status: 'Ativo',
    faculdade: 'f1',
    email: id + '@exemplo.com',
    telefone: '51900000100',
    endereco: 'Rua Exemplo, 100',
    urgNome: 'Contato Exemplo',
    urgTel: '5130000199',
    urgPar: 'Mãe',
  }));
  E.faculdades = [{ id: 'f1', nome: 'Faculdade Exemplo' }];
  E.pacientes = [
    ['p1', 'Paciente A. S.', 'Cachoeirinha', 'e1'],
    ['p2', 'Paciente B. M.', 'Cachoeirinha', 'e2'],
    ['p3', 'Paciente C. R.', 'Canoas', 'e3'],
    ['p4', 'Paciente D. L.', 'Canoas', 'e4'],
  ].map(([id, nome, clinica, estagiario]) => ({ id, nome, clinica, estagiario, psicologo: RESP, status: 'Em tratamento', inicio: dia(-30) }));
  E.atendimentos = [
    [0, '09:30', 0, 1],
    [1, '10:00', 2, 1],
    [1, '14:00', 3, 2],
    [2, '10:00', 0, 1],
    [2, '15:00', 1, 0],
    [3, '09:00', 2, 0],
    [4, '11:00', 1, 0],
    [4, '14:30', 3, 0],
  ].map(([n, hora, p, s], i) => ({
    id: 'a' + i,
    data: dia(n),
    hora,
    paciente: E.pacientes[p].id,
    clinica: E.pacientes[p].clinica,
    estagiario: E.pacientes[p].estagiario,
    psicologo: RESP,
    duracao: 50,
    situacao: SIT[s],
  }));
  E.horas = [
    ['e1', 22, 'Observação da rotina'],
    ['e2', 61, 'Grupo de atendimento'],
    ['e3', 48, 'Supervisão e reuniões'],
    ['e4', 35, ESTUDO],
  ].map(([estagiario, horas, atividade], i) => ({ id: 'h' + i, estagiario, horas, atividade, data: dia(-7) }));
  E.reunioes = [
    { id: 'r1', tipo: 'Semanal', clinica: 'Cachoeirinha', data: dia(4), hora: '16:00', pauta: 'Discussão dos casos da semana', presentes: ['e1', 'e2'] },
    { id: 'r2', tipo: 'Mensal', clinica: 'Canoas', data: dia(3), hora: '16:00', pauta: 'Avaliação do mês', presentes: ['e3', 'e4'] },
  ];
  E.supervisoes = [
    {
      id: 'v1',
      estagiario: 'e2',
      clinica: 'Cachoeirinha',
      data: dia(8),
      hora: '14:00',
      duracao: 50,
      forma: 'On-line',
      situacao: 'Pedida',
      obs: 'Revisar o plano do caso.',
    },
    { id: 'v2', estagiario: 'e3', clinica: 'Canoas', data: dia(1), hora: '16:00', duracao: 50, forma: 'Presencial', situacao: 'Confirmada' },
  ];
  E.estudos = SUG.map(([titulo, autor, abordagem], i) => ({
    id: 's' + i,
    titulo,
    autor,
    abordagem,
    assunto: sugA(abordagem),
    formato: 'Livro',
    para: 'Todos',
  }));
  for (const c of COLECOES) E[c] = E[c].map(x => ({ ...branco(c), ...x }));
  return E;
}
function inicia(st) {
  pintaTema();
  pintaRecolhe();
  try {
    estado.clinica = CL.includes(localStorage.clin) ? localStorage.clin : '';
  } catch (_) {}
  if (st?.demo) {
    estado.demo = true;
    estado.dados = st.mem || exemplo();
  }
  if (st) {
    estado.semana = st.sem || 0;
    estado.clinica = st.clin ?? estado.clinica;
  }
  rota();
  if (st?.ed) abre(st.ed.c, st.ed.id, st.ed.v);
  const nao = 'Não foi possível falar com o banco de dados. Verifique a internet e abra o site de novo.';
  conexao
    .use('downloads')
    .then(d => {
      estado.downloads = d;
      if (d && $('csv')) $('csv').hidden = false;
    })
    .catch(() => {});
  conexao
    .use('seguranca')
    .then(s => {
      estado.seguranca = s;
      HIST.liga(s);
      if (estado.tela === 'historico') HIST.le();
    })
    .catch(() => {});
  conexao
    .use('servicos')
    .then(s => {
      estado.servicos = s;
    })
    .catch(() => {});
  conexao
    .use('assets')
    .then(a => {
      estado.anexos = a;
    })
    .catch(() => {});
  const t = setTimeout(() => {
    if (estado.pronto.size < alvo().length) {
      estado.erro = 'Os dados estão demorando para responder. Verifique a internet; a página continua tentando.';
      pinta();
    }
  }, 12000);
  Promise.all([
    conexao.use('db'),
    conexao
      .use('user')
      .then(async u => {
        if (u && (await u.canEdit()) === false) {
          estado.adm = false;
          rota();
        }
      })
      .catch(() => {}),
  ])
    .then(([x]) => {
      estado.banco = x;
      if (!x) {
        clearTimeout(t);
        estado.erro = nao;
        pinta();
        return;
      }
      for (const c of alvo())
        x.collection(c).onSnapshot(
          s => {
            estado.reais[c] = s.docs.map(d => ({ ...d.data(), id: d.id }));
            if (!s.metadata.fromCache) estado.pronto.add(c);
            if (estado.pronto.size === alvo().length) {
              clearTimeout(t);
              estado.erro = '';
            }
            if (!estado.demo) pinta();
          },
          () => {
            clearTimeout(t);
            estado.erro = 'A conexão com os dados foi interrompida. Feche e abra a página de novo.';
            estado.pronto.delete(c);
            if (!estado.demo) pinta();
          },
        );
    })
    .catch(() => {
      clearTimeout(t);
      estado.erro = nao;
      pinta();
    });
}
pintaTema();
entrada.then(() => inicia());
