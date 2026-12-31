// Serviços do administrador: cada função chama uma do banco e atualiza os dados que a tela já tem.
// Aqui não há regra nenhuma. Quem confere é o banco (cada nome abaixo é uma função de lá), e o aviso dele chega à tela em "m".
export const criarServicos = ({ rpc, dados }) => {
  const SALVAR = {
    estagiarios: 'estagiario_salvar',
    faculdades: 'faculdade_salvar',
    pacientes: 'paciente_salvar',
    atendimentos: 'atendimento_salvar',
    supervisoes: 'supervisao_salvar',
    reunioes: 'reuniao_salvar',
    estudos: 'estudo_salvar',
  };
  const AGENDA = ['atendimentos', 'supervisoes', 'reunioes'];
  // Quando o banco recusa, a lista é buscada de novo, porque a recusa costuma ser sinal de tela desatualizada. "relido" avisa quando ela chegou.
  const chama = async (c, nome, p) => {
    try {
      return await rpc(nome, p);
    } catch (e) {
      throw { ...e, relido: dados.recarregar([c]).catch(() => {}) };
    }
  };
  // Serviços que devolvem o cadastro como ficou gravado.
  const grava = async (c, id, nome, p) => dados.guardar(c, id, await chama(c, nome, { p_id: id, ...p }));
  return {
    versao: dados.versao,
    salvar: (c, id, p_dados, p_versao) => grava(c, id, SALVAR[c], { p_dados, p_versao }),
    // Nome e contato são da pessoa e aparecem em todos os estágios dela, por isso a lista é buscada de novo quando há mais de um.
    salvarEstagiario: async (id, p_dados, p_versao, varias) => {
      await grava('estagiarios', id, 'estagiario_salvar', { p_dados, p_versao });
      if (varias) await dados.recarregar(['estagiarios']).catch(() => {});
    },
    novoEstagio: (p_de, id, p_tipo, p_clinica) => grava('estagiarios', id, 'estagiario_novo_estagio', { p_de, p_tipo, p_clinica }),
    // Sem p_dados, aceita o que o aluno informou.
    conferir: (id, p_dados, p_versao) => grava('estagiarios', id, 'estagiario_conferir', { p_dados, p_versao }),
    conferirHoras: async (p_estagiario, p_registros, p_conferido) => {
      const n = await chama('horas', 'horas_conferir', { p_estagiario, p_registros, p_conferido });
      await dados.recarregar(['horas']).catch(() => {});
      return n;
    },
    // "saida" vem da confirmação de que o estagiário sai: { p_marca, p_cancelar, p_apagar }.
    encerrar: async (id, p_versao, p_situacao, p_data, saida) => {
      const r = await chama('estagiarios', 'estagiario_encerrar', { p_id: id, p_versao, p_situacao, p_data, ...saida });
      dados.guardar('estagiarios', id, r);
      // O banco abre o prazo de acesso do aluno. E os dados apagados saem de todos os estágios da pessoa.
      await dados.recarregar(['estagiarios']).catch(() => {});
      if (saida.p_marca) await dados.recarregar(AGENDA).catch(() => {});
      return r.saida;
    },
    // Até quando quem já saiu ainda entra no sistema.
    acesso: async (p_id, p_ate) => {
      await chama('estagiarios', 'acesso_salvar', { p_id, p_ate });
      await dados.recarregar(['estagiarios']).catch(() => {});
    },
    saida: p_id => rpc('estagiario_saida', { p_id }),
    // O que pode voltar para a agenda se o estágio for reaberto. "p_devolver" traz os escolhidos, em "colecao/id".
    reabertura: p_id => rpc('estagiario_reabertura', { p_id }),
    reabrir: async (id, p_versao, p_marca, p_devolver) => {
      const r = await chama('estagiarios', 'estagiario_reabrir', { p_id: id, p_versao, p_marca, p_devolver });
      dados.guardar('estagiarios', id, r);
      if (p_devolver.length) await dados.recarregar(AGENDA).catch(() => {});
      return r.voltaram;
    },
    // Os dados pessoais são da pessoa: mudam em todos os estágios dela.
    apagarDados: async (p_id, p_versao) => {
      dados.guardar('estagiarios', p_id, await chama('estagiarios', 'estagiario_apagar_dados', { p_id, p_versao }));
      await dados.recarregar(['estagiarios']).catch(() => {});
    },
    apagarDeVez: async p_id => {
      await rpc('estagiario_apagar_de_vez', { p_id });
      await dados.recarregar(['supervisoes']).catch(() => {});
    },
    // Saem também as observações dos atendimentos, por isso a lista é buscada de novo.
    apagarPaciente: async (p_id, p_versao) => {
      await chama('pacientes', 'paciente_apagar', { p_id, p_versao });
      dados.tirar('pacientes', p_id);
      await dados.recarregar(['atendimentos']).catch(() => {});
    },
    // Atendimentos que se repetem: devolvem quantos foram gravados ou excluídos. Os outros da série só chegam lendo a lista de novo.
    repetir: async (p_dados, p_datas) => {
      const n = await chama('atendimentos', 'atendimento_repetir', { p_dados, p_datas });
      await dados.recarregar(['atendimentos']).catch(() => {});
      return n;
    },
    salvarSerie: async (p_id, p_dados, p_versao) => {
      const n = await chama('atendimentos', 'atendimento_serie_salvar', { p_id, p_dados, p_versao });
      await dados.recarregar(['atendimentos']).catch(() => {});
      return n;
    },
    excluirSerie: async (p_id, p_versao) => {
      const n = await chama('atendimentos', 'atendimento_serie_excluir', { p_id, p_versao });
      await dados.recarregar(['atendimentos']).catch(() => {});
      return n;
    },
    // Quem deixa o tratamento sai da agenda. "p_cancelar" é quantos atendimentos a pessoa confirmou.
    salvarPaciente: async (id, p_dados, p_versao, p_cancelar) => {
      await grava('pacientes', id, 'paciente_salvar', { p_dados, p_versao, p_cancelar });
      if (p_cancelar) await dados.recarregar(['atendimentos']).catch(() => {});
    },
    situacao: (id, p_situacao, p_versao) => grava('atendimentos', id, 'atendimento_situacao', { p_situacao, p_versao }),
    responder: (id, p_situacao, p_resposta, p_versao) => grava('supervisoes', id, 'supervisao_responder', { p_situacao, p_resposta, p_versao }),
    transferir: (id, p_clinica, p_data) => grava('pacientes', id, 'paciente_transferir', { p_clinica, p_data }),
    autorizar: id => grava('estagiarios', id, 'estagiario_autorizar', {}),
    recusar: async id => {
      await chama('estagiarios', 'estagiario_recusar', { p_id: id });
      dados.tirar('estagiarios', id);
    },
    excluir: async (c, id, p_versao, saida = {}) => {
      const r = await chama(c, 'cadastro_excluir', { p_colecao: c, p_id: id, p_versao, ...saida });
      dados.tirar(c, id);
      if (r.cancelados || saida.p_marca) await dados.recarregar(AGENDA).catch(() => {});
      return r;
    },
    desfazer: async (c, id) => {
      const r = await chama(c, 'exclusao_desfazer', { p_colecao: c, p_id: id });
      await dados.recarregar([c, ...AGENDA]).catch(() => {});
      return r;
    },
    recuperar: async p_id => {
      const r = await rpc('historico_recuperar', { p_id });
      await dados.recarregar().catch(() => {});
      return r;
    },
    restaurar: async (p_registros, p_criada) => {
      const r = await rpc('copia_restaurar', { p_registros, p_criada });
      await dados.recarregar().catch(() => {});
      return r;
    },
  };
};
