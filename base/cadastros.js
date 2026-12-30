// O que cada cadastro tem (campos, colunas, nomes) e as consultas sobre os dados abertos.
import { ATIVIDADES, CAMPOS_FICHA } from '../regras/campos.js?v=81';
import { horasDe, nomeCurto, papel } from '../regras/estagio.js?v=81';
import { pontua } from '../regras/numeros.js?v=81';
import { ABORDAGENS, ASSUNTOS, CLINICAS, ENCERRADOS, EXTERNA, SITUACOES, SITUACOES_SUPERVISAO, TIPOS_ESTAGIO } from '../regras/opcoes.js?v=81';
import { fh } from '../regras/tempo.js?v=81';
import { dataBr, iso } from './datas.js?v=81';
import { estado } from './estado.js?v=81';

const clinica = { k: 'clinica', l: 'Clínica', t: 'sel', o: CLINICAS, req: 1 };
const psi = { k: 'psicologo', l: 'Psicólogo encarregado', t: 'text', req: 1, d: () => estado.responsavel, list: 1 };
// f = campos do formulário; c = colunas da tabela; flt = campo do filtro
export const CADASTROS = {
  estagiarios: {
    n: 'Estagiários',
    s: 'estagiário',
    a: 'Novo',
    nome: x => x.nome,
    flt: 'tipo',
    f: [
      ...CAMPOS_FICHA.flatMap(f =>
        f.k === 'clinica'
          ? [f, { k: 'status', l: 'Situação', t: 'sel', o: ['Ativo', 'Aguardando autorização', 'Aguardando o aluno', ...ENCERRADOS], d: 'Ativo', req: 1 }]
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
    nome: x => nomeDe('estagiarios', x.estagiario) + ', ' + dataBr(x.data),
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
    nome: x => nomeDe('pacientes', x.paciente) + ', ' + dataBr(x.data),
    flt: 'situacao',
    f: [
      clinica,
      { k: 'paciente', l: 'Paciente', t: 'ref', r: 'pacientes', req: 1, so: 'Em tratamento' },
      psi,
      { k: 'data', l: 'Data', t: 'date', req: 1, d: () => iso(new Date()) },
      { k: 'hora', l: 'Horário', t: 'time', req: 1 },
      { k: 'duracao', l: 'Duração em minutos', t: 'number', d: 50, req: 1, min: 1 },
      { k: 'estagiario', l: 'Estagiário', t: 'ref', r: 'estagiarios', vz: 'Nenhum, só o psicólogo', papel: 1, so: 'Ativo' },
      {
        k: 'participa',
        l: 'Psicólogo participa do atendimento',
        t: 'marca',
        d: true,
        h: 'Ocupa também o horário do psicólogo.',
      },
      { k: 'situacao', l: 'Situação', t: 'sel', o: SITUACOES, d: 'Agendado', req: 1, h: 'Passa a Realizado sozinho quando o horário termina.' },
      { k: 'obs', l: 'Observações', t: 'area', w: 1 },
    ],
    c: ['data', 'hora', 'paciente', 'clinica', 'psicologo', 'estagiario', 'situacao'],
  },
  supervisoes: {
    n: 'Supervisões',
    s: 'supervisão',
    a: 'Nova',
    nome: x => 'Supervisão de ' + nomeDe('estagiarios', x.estagiario) + ', ' + dataBr(x.data),
    flt: 'situacao',
    f: [
      clinica,
      { k: 'estagiario', l: 'Estagiário', t: 'ref', r: 'estagiarios', req: 1, so: 'Ativo', grupos: ['Estágio específico', 'Estágio básico'] },
      { k: 'data', l: 'Data', t: 'date', req: 1, d: () => iso(new Date()) },
      { k: 'hora', l: 'Horário', t: 'time', req: 1 },
      { k: 'duracao', l: 'Duração em minutos', t: 'number', d: 50, req: 1, min: 1 },
      { k: 'forma', l: 'Forma', t: 'sel', o: ['Presencial', 'On-line'], d: 'Presencial', req: 1 },
      { k: 'situacao', l: 'Situação', t: 'sel', o: SITUACOES_SUPERVISAO, d: 'Confirmada', req: 1, h: 'Só a confirmada ocupa o seu horário.' },
      { k: 'obs', l: 'O que revisar', t: 'area', w: 1 },
      { k: 'resposta', l: 'Recado para o estagiário', t: 'area', w: 1, h: 'O estagiário lê este texto.' },
    ],
    c: ['data', 'hora', 'estagiario', 'clinica', 'forma', 'situacao'],
  },
  reunioes: {
    n: 'Reuniões',
    s: 'reunião',
    a: 'Nova',
    nome: x => 'Reunião ' + (x.tipo || '').toLowerCase() + ', ' + dataBr(x.data),
    flt: 'tipo',
    f: [
      { k: 'tipo', l: 'Tipo de reunião', t: 'sel', o: ['Semanal', 'Mensal'], req: 1, d: 'Semanal' },
      clinica,
      { k: 'data', l: 'Data', t: 'date', req: 1, d: () => iso(new Date()) },
      { k: 'hora', l: 'Horário', t: 'time' },
      { k: 'duracao', l: 'Duração em minutos', t: 'number', min: 1 },
      { k: 'pauta', l: 'Pauta', t: 'area', w: 1, req: 1 },
      { k: 'presentes', l: 'Estagiários participantes', t: 'multi', r: 'estagiarios', w: 1, ativos: 1 },
      { k: 'encaminhamentos', l: 'Encaminhamentos', t: 'area', w: 1 },
    ],
    c: ['data', 'tipo', 'clinica', 'pauta', ['Participantes', x => x.presentes.length]],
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
      { k: 'abordagem', l: 'Abordagem', t: 'sel', o: ABORDAGENS, d: 'TCC', req: 1 },
      { k: 'para', l: 'Para qual estágio', t: 'sel', o: ['Todos', ...TIPOS_ESTAGIO], d: 'Todos', req: 1 },
      { k: 'prazo', l: 'Estudar até', t: 'date' },
      { k: 'assunto', l: 'Assunto', t: 'sel', o: ASSUNTOS, d: ASSUNTOS[0], req: 1 },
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
export const nomeDe = (c, i) =>
  i
    ? estado.dados[c].find(x => x.id === i)
      ? CADASTROS[c].nome(estado.dados[c].find(x => x.id === i))
      : estado.antigos[i]
        ? estado.antigos[i] + ' (excluído)'
        : 'Cadastro excluído'
    : '';
export const nomeComPapel = i => {
  const e = estado.dados.estagiarios.find(x => x.id === i);
  return nomeDe('estagiarios', i) + (e ? ' (' + papel(e) + ')' : '');
};
export const horas = (i, dia) => horasDe(estado.dados, i, dia);
const clinicaDe = (c, x) => (c === 'horas' ? estado.dados.estagiarios.find(e => e.id === x.estagiario)?.clinica : x.clinica);
export const daClinica = c => estado.dados[c].filter(x => !estado.clinica || ['estudos', 'faculdades'].includes(c) || clinicaDe(c, x) === estado.clinica);
export const valorDe = (c, k, x) => {
  const f = [...CADASTROS[c].f, ...(CADASTROS[c].so || [])].find(f => f.k === k),
    v = x[k];
  if (!f) return '';
  if (f.t === 'ref') return f.papel ? (v ? nomeComPapel(v) : 'Só o psicólogo') : nomeDe(f.r, v);
  if (f.t === 'marca') return c === 'atendimentos' && !x.estagiario ? '' : v ? 'Sim' : 'Não';
  if (f.n) return pontua(f.n, v || '');
  if (f.t === 'date') return dataBr(v);
  if (f.t === 'dias') return (v || []).map(d => (f.o ? d : d.slice(0, 3))).join(', ');
  if (f.t === 'multi') return (v || []).map(i => nomeDe(f.r, i)).join(', ');
  if (f.t === 'file') return v?.nome || '';
  if (k === 'horas') return fh(+v || 0);
  if (k === 'duracao') return v ? fh(v / 60) : '';
  if (['meta', 'semanal', 'novoMeta', 'novoSemanal'].includes(k)) return v ? fh(+v) : '';
  return v ?? '';
};
export const celula = (c, col, x) => (Array.isArray(col) ? col[1](x) : valorDe(c, col, x));
export const tituloDaColuna = (c, col) =>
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
      }[col] || CADASTROS[c].f.find(f => f.k === col).l;
export const ordem = (c, a) =>
  [...a].sort((x, y) =>
    ['atendimentos', 'horas', 'reunioes', 'supervisoes'].includes(c)
      ? ((y.data || '') + (y.hora || '')).localeCompare((x.data || '') + (x.hora || ''))
      : CADASTROS[c].nome(x).localeCompare(CADASTROS[c].nome(y), 'pt-BR'),
  );
export const nomeCurtoDe = id => {
  const e = estado.dados.estagiarios.find(x => x.id === id);
  return e ? nomeCurto(estado.dados.estagiarios, e) : nomeDe('estagiarios', id);
};
// Toda gravação passa pelos serviços do banco, que conferem as regras. "versao" é a do cadastro quando a tela o abriu (nula quando é novo). No exemplo, nada sai da memória.
export const branco = c => ({
  ...Object.fromEntries(
    [...CADASTROS[c].f, ...(CADASTROS[c].so || [])]
      .filter(f => f.k)
      .map(f => [f.k, ['dias', 'multi'].includes(f.t) ? [] : f.t === 'marca' ? !!f.d : f.t === 'file' ? null : '']),
  ),
  ...(c === 'pacientes' && { transferencias: [] }),
  ...(c === 'atendimentos' && { serie: '' }),
});
// O que as regras da agenda precisam saber: os cadastros e como se chama cada um.
export const agenda = () => ({ dados: estado.dados, nome: nomeDe, responsavel: estado.responsavel });
// Transferência entre as duas clínicas: muda só a clínica. A situação e os atendimentos já registrados ficam como estão.
export const marcadosFora = (x, cl = x.clinica) =>
  ordem(
    'atendimentos',
    estado.dados.atendimentos.filter(a => a.paciente === x.id && a.clinica !== cl && a.situacao === 'Agendado' && a.data >= iso(new Date())),
  );
