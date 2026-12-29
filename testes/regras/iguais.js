// As regras que existem na tela e no banco precisam dar a mesma resposta. Compara as duas em casos sorteados.
// O banco decide; a tela só avisa antes. Uma diferença aqui é um aviso errado para quem usa.
import { execFileSync } from 'node:child_process';
import { situacao } from '../../regras/atendimento.js';
import { ATIVIDADES } from '../../regras/campos.js';
import { conflito, TROCA } from '../../regras/conflito.js';
import { limpaNumero } from '../../regras/numeros.js';
import { confereTempo } from '../../regras/tempo.js';

// Sorteio que se repete: SEMENTE=123 refaz o mesmo de uma falha.
let semente = +process.env.SEMENTE || Math.floor(process.hrtime()[1] % 1e9);
const inicial = semente;
const sorte = () => {
  semente = (semente + 0x6d2b79f5) | 0;
  let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const um = l => l[(sorte() * l.length) | 0];

const psql = q => execFileSync('psql', ['-X', '-At', '-q', '-v', 'ON_ERROR_STOP=1', '-d', 'modelo'], { input: q, maxBuffer: 1e8 }).toString().trim();
const json = x => '$q$' + JSON.stringify(x) + '$q$';
const noBanco = (casos, expressao) =>
  JSON.parse(psql(`select json_agg(${expressao} order by n) from jsonb_array_elements(${json(casos)}) with ordinality t(x,n)`));
// O banco do teste tem a data parada: a tela usa a mesma.
const Real = Date,
  desvio = +psql('select floor(extract(epoch from clock_timestamp())*1000)') - Real.now();
globalThis.Date = class extends Real {
  constructor(...a) {
    if (a.length) super(...a);
    else super(Real.now() + desvio);
  }
  static now() {
    return Real.now() + desvio;
  }
};
const responsavel = psql('select privado.responsavel()');
let falhas = 0;
const compara = (nome, casos, tela, banco, minimo = 1) => {
  const dif = casos.map((c, i) => [c, tela[i], banco[i]]).filter(([, a, b]) => a !== b),
    tipos = new Set(tela).size;
  const certo = !dif.length && tipos > minimo;
  if (!certo) falhas++;
  console.log(
    `${certo ? 'ok     ' : 'FALHOU '} ${nome}: ${casos.length} casos, ${dif.length} diferenças${certo ? '' : ' ' + JSON.stringify(dif.slice(0, 3)) + (tipos > minimo ? '' : ' sorteio sem variedade')}`,
  );
};

// Situação do atendimento, com muitos casos perto da hora em que ele termina.
{
  const casos = [],
    agora = Date.now() - 3 * 36e5;
  while (casos.length < 4000) {
    const x = new Date(agora + (sorte() - 0.5) * (casos.length % 2 ? 4 * 36e5 : 6e9)).toISOString(),
      duracao = um([30, 50, 60, 90, 1440]);
    if (Math.abs(+new Date(x.slice(0, 16) + 'Z') + duracao * 6e4 - agora) < 3e5) continue; // o relógio anda entre as duas contas
    casos.push({ data: x.slice(0, 10), hora: x.slice(11, 16), duracao, situacao: um(['Agendado', 'Realizado', 'Faltou', 'Cancelado', '']) });
  }
  compara('situação do atendimento', casos, casos.map(situacao), noBanco(casos, 'privado.situacao_atendimento(x)'), 3);
}

// Conflitos da agenda, em 25 agendas sorteadas. Com mais de um conflito, cada lado pode citar um deles, por isso compara só se há aviso.
{
  const evento = (c, id) => {
    const b = {
      id,
      clinica: um(['Canoas', 'Cachoeirinha']),
      data: '2040-01-' + um(['10', '11', '12']),
      hora: String(um([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 23])).padStart(2, '0') + ':' + um(['00', '10', '20', '30', '50', '59']),
      estagiario: um(['e1', 'e2', 'e3', 'e4', 'e5', ...(c === 'atendimentos' ? ['', ''] : [])]),
      duracao: um([20, 30, 50, 60, 90, 120]),
    };
    if (c === 'atendimentos')
      return {
        ...b,
        paciente: um(['p1', 'p2', 'p3', 'p4', 'p5', 'p6']),
        psicologo: um(['Volmir Baez', 'volmir baez ', 'Outra Pessoa']),
        participa: um([true, false, false]),
        situacao: um(['Agendado', 'Realizado', 'Faltou', 'Cancelado']),
      };
    if (c === 'supervisoes')
      return { ...b, forma: um(['Presencial', 'On-line']), situacao: um(['Pedida', 'Confirmada', 'Confirmada', 'Recusada', 'Cancelada']) };
    return {
      id,
      clinica: b.clinica,
      data: b.data,
      hora: um([b.hora, '']),
      duracao: um(['', 90]),
      tipo: um(['Semanal', 'Mensal']),
      presentes: ['e1', 'e2', 'e3'].filter(() => sorte() < 0.4),
    };
  };
  const casos = [],
    tela = [],
    banco = [];
  for (let k = 0; k < 25; k++) {
    const varios = (c, n) => Array.from({ length: n }, (_, i) => evento(c, c[0] + i));
    const dados = {
      estagiarios: ['e1', 'e2', 'e3', 'e4', 'e5'].map((id, n) => ({ id, nome: 'Est ' + n })),
      pacientes: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id, n) => ({ id, nome: 'Pac ' + n })),
      atendimentos: varios('atendimentos', 8),
      supervisoes: varios('supervisoes', 4),
      reunioes: varios('reunioes', 2),
    };
    const nome = (c, i) => (i ? (dados[c].find(x => x.id === i)?.nome ?? 'Cadastro excluído') : '');
    const pedidos = Array.from({ length: 160 }, (_, n) => {
      const c = n % 2 ? 'atendimentos' : 'supervisoes';
      return { c, id: um([null, c[0] + (n % 4)]), x: evento(c, 'n') };
    });
    const linhas = Object.entries(dados).flatMap(([c, l]) => l.map(({ id, ...d }) => ({ c, id, dados: d })));
    casos.push(...pedidos);
    tela.push(...pedidos.map(p => conflito({ dados, nome, responsavel }, p.id, p.x, p.c)?.m ?? ''));
    banco.push(
      ...JSON.parse(
        psql(`begin;insert into registros(colecao,id,dados) select x->>'c',x->>'id',x->'dados' from jsonb_array_elements(${json(linhas)}) x;
select json_agg(coalesce(privado.choque(x->>'c',coalesce(x->>'id','novo'),x->'x'),'') order by n) from jsonb_array_elements(${json(pedidos)}) with ordinality t(x,n);rollback;`),
      ),
    );
  }
  compara('conflito de horário', casos, tela.map(Boolean), banco.map(Boolean));
  compara('intervalo entre as clínicas', [0], [TROCA], [+psql('select extract(epoch from privado.troca())/60')], 0);
}

// Telefone, CEP e ramal: o que a tela limpa, o banco aceita; o que ela recusa, ele recusa.
{
  const base = [
    '',
    '51999990000',
    '5133330000',
    '0800123456',
    '08001234567',
    '1133334444',
    '2033334444',
    '51 9999',
    '94900000',
    '9490000',
    '123456',
    '1234567',
    '5113330000',
    '00000000000',
    '519999900001',
  ];
  const casos = ['telefone', 'telefone0800', 'cep', 'ramal'].flatMap(tipo =>
    [...base, ...Array.from({ length: 400 }, () => String(Math.floor(sorte() * 10 ** um([4, 6, 7, 8, 10, 11, 11, 12]))))]
      .filter(Boolean)
      .map(v => ({ tipo, v })),
  );
  // A tela também tira o 55 e o zero antes do DDD. O banco já recebe sem eles.
  compara(
    'telefone, CEP e ramal',
    casos,
    casos.map(c => limpaNumero(c.tipo, c.v) === c.v),
    noBanco(casos, "privado.numero_valido(x->>'tipo',x->>'v')"),
  );
}

// Limites da carga horária semanal.
{
  const dias = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const casos = Array.from({ length: 600 }, () => ({
    semanal: um([1, 6, 7, 12, 13, 18, 24, 30, 31, 36, 40, 41]),
    dias: dias.filter(() => sorte() < 0.5),
    ampliada: sorte() < 0.5,
  }));
  const banco = JSON.parse(
    psql(`create function pg_temp.aviso(x jsonb) returns text language plpgsql as $$ begin perform privado.conferir_carga((x->>'semanal')::numeric,x->'dias',(x->>'ampliada')::boolean); return ''; exception when others then return sqlerrm; end $$;
select json_agg(pg_temp.aviso(x) order by n) from jsonb_array_elements(${json(casos)}) with ordinality t(x,n)`),
  );
  compara(
    'carga horária semanal',
    casos,
    casos.map(c => confereTempo({ ...c, inicio: '', fim: '', meta: '' })?.m ?? ''),
    banco,
    5,
  );
}

// Atividades das horas: a mesma lista, na mesma ordem.
{
  const banco = JSON.parse(psql("select to_json(opcoes) from privado.campos('horas') where campo='atividade'"));
  compara('atividades das horas', [0], [ATIVIDADES.join('|')], [banco.join('|')], 0);
}
if (falhas) console.log('Para repetir este sorteio: SEMENTE=' + inicial);
process.exitCode = falhas ? 1 : 0;
