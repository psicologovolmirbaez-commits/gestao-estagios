# Gestão de Estágios

Site para gerir estágios de psicologia em duas clínicas (Cachoeirinha e Canoas), com portal de estudos para os estagiários.

O acesso é só para pessoas autorizadas, com conta Google. O estagiário entra por convite e vê apenas o que é dele.

## Como o projeto está organizado

O site usa HTML, CSS e JavaScript puros, sem etapa de compilação.

| Arquivo | Conteúdo |
|---|---|
| `index.html` | Página e estilos |
| `inicio.js` | Tema claro ou escuro |
| `conexao.js` | Login e comunicação com o servidor |
| `rascunho.js` | Rascunho cifrado do cadastro por convite, só no navegador |
| `sessao.js` | Aviso e saída automática após 1 hora sem uso |
| `app.js` | Telas do administrador, agenda e portal de estudos |
| `relatorios.js` | Relatórios, convites e "Minhas horas" |
| `listas.js` | Páginas das listas e texto de pesquisa |
| `historico.js` | Pesquisa e lista do histórico |
| `agenda.js` | "Minha agenda", do estagiário: dia, semana e mês |
| `cadastro.js` e `ficha.js` | Cadastro por convite, novo estágio, "Meus dados" e campos da ficha |
| `politica.js` e `manual.js` | Modelo da política de uso e manual do estagiário |
| `cidades.js` | Sugestões do campo Cidade |
| `marca/` | Identidade visual |
| `supabase/` e `google-script/` | Código do servidor |

## Como publicar uma mudança

1. Edite e teste no seu computador, com dados inventados.
2. Se mudou algum arquivo `.js`, aumente o número de `?v=` de todos em `index.html`.
3. Envie para `main`. O site é atualizado em 1 a 2 minutos.

Mudanças em `supabase/` e `google-script/` não entram em uso só com o envio ao GitHub. Quem administra essas contas precisa aplicá-las.

## Cuidados

Este repositório é público. **Nunca envie para cá senhas, chaves secretas, arquivos `.env`, planilhas, cópias de segurança, nomes ou documentos de pacientes e estagiários.** Se uma chave vazar, troque-a: apagar do histórico não basta.

As instruções de instalação e a descrição interna do servidor ficam fora do repositório, com os responsáveis pelo projeto.
