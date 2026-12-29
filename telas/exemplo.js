// Dados inventados, para conhecer o sistema sem gravar nada.
import { branco } from '../base/cadastros.js?v=73';
import { iso, segunda } from '../base/datas.js?v=73';
import { COLECOES, estado, vazio } from '../base/estado.js?v=73';
import { ESTUDO } from '../regras/campos.js?v=73';
import { SITUACOES, TIPOS_ESTAGIO } from '../regras/opcoes.js?v=73';
import { assuntoDaSugestao, SUGESTOES } from './estudos.js?v=73';

export function exemplo() {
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
    tipo: TIPOS_ESTAGIO[t],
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
  ].map(([id, nome, clinica, estagiario]) => ({ id, nome, clinica, estagiario, psicologo: estado.responsavel, status: 'Em tratamento', inicio: dia(-30) }));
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
    psicologo: estado.responsavel,
    duracao: 50,
    situacao: SITUACOES[s],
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
  E.estudos = SUGESTOES.map(([titulo, autor, abordagem], i) => ({
    id: 's' + i,
    titulo,
    autor,
    abordagem,
    assunto: assuntoDaSugestao(abordagem),
    formato: 'Livro',
    para: 'Todos',
  }));
  for (const c of COLECOES) E[c] = E[c].map(x => ({ ...branco(c), ...x }));
  return E;
}
