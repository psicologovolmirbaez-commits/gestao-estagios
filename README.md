# Gestão de Estágios

Site para gerir estágios de psicologia em duas clínicas (Cachoeirinha e Canoas), com portal de estudos para os estagiários.

O acesso é só para pessoas autorizadas, com conta Google. O estagiário entra por convite e vê apenas o que é dele.

## Como o projeto está organizado

O site usa HTML, CSS e JavaScript puros, sem etapa de compilação.

| Pasta ou arquivo | Conteúdo |
|---|---|
| `index.html` | Página e estilos |
| `app.js` | Começa o sistema depois da entrada e leva cada clique à ação dele |
| `regras/` | Cálculos e validações. Não conhecem a tela nem o servidor |
| `base/` | Peças usadas em todo o sistema: datas, listas, diálogos, menu, sessão, rascunho e textos fixos |
| `servicos/` | Login e conversa com o servidor |
| `telas/` | Uma tela ou assunto por arquivo |
| `marca/` e `vendor/` | Identidade visual e biblioteca de login |
| `supabase/` | Código do banco, um arquivo por assunto, e a função do servidor |
| `google-script/` | Código que roda na conta Google |
| `testes/` | Testes das regras, do banco e das telas |

Os arquivos são módulos do navegador: cada um diz, no começo, o que usa dos outros. `regras` só usa `regras`; `base` usa `regras`; `servicos` usa as duas; `telas` usa todas. Um teste confere isso.

## Testes

Usam só dados inventados e um banco temporário, e rodam sozinhos no GitHub a cada envio. No computador, precisam de Node 24, Postgres 16 e faketime:

1. `cd testes && npm ci && npx playwright install chromium`, só na primeira vez.
2. `npm run unitarios` testa as regras e a organização dos arquivos.
3. `npm run regras` sorteia casos e compara as regras da tela com as do banco.
4. `npm run telas` abre o site e usa as telas de verdade, no Chromium. No GitHub, elas rodam também no Firefox e no WebKit, o motor do Safari.
5. `banco/rodar.sh` testa o banco.

## Como publicar uma mudança

1. Edite e teste no seu computador, com dados inventados.
2. Se mudou algum arquivo `.js`, aumente a versão: `node testes/versao.mjs 65` troca o número em todos os arquivos. Use o mesmo comando ao criar ou apagar um arquivo.
3. Envie para `main`. O site só é atualizado depois que todos os testes passam; se algum falhar, continua no ar a versão anterior.

Mudanças em `supabase/` e `google-script/` não entram em uso só com o envio ao GitHub. Quem administra essas contas precisa aplicá-las. Os arquivos de `supabase/` têm sempre a versão atual do banco: para mudar uma função, edite-a no arquivo do assunto e aplique a mesma definição; para mudar uma tabela, edite `01_tabelas.sql` e aplique o `alter table` equivalente.

Para conferir se o banco no ar está igual ao repositório, abra em Actions > Testes o envio mais recente ao `main`, copie a consulta do resumo e execute no editor SQL do Supabase. Ela só lê: responde "Tudo igual" ou lista o que difere.

## Atualizar as dependências

Uma vez por mês, o Dependabot do GitHub abre pull requests com as versões novas (`.github/dependabot.yml`). Nada entra sozinho.

1. **Só aceite com todos os testes aprovados.** Se um falhar, corrija no ramo do próprio pull request, e não na `main`: aceitar publica o site.
2. A biblioteca do Supabase tem cópias no site e na função do servidor, e o teste falha até elas serem trocadas. No ramo do pull request, rode `cd testes && npm ci && node biblioteca.mjs atualizar` e aumente a versão com `versao.mjs`. Os testes de tela imitam essa biblioteca: antes de aceitar, confira a entrada com uma conta Google. Depois, publique a função `servidor` no Supabase.
3. A versão do Node e a do Postgres dos testes ficam em `.github/workflows/testes.yml` e são trocadas à mão.

## Cuidados

Este repositório é público. **Nunca envie para cá senhas, chaves secretas, arquivos `.env`, planilhas, cópias de segurança, nomes ou documentos de pacientes e estagiários.** Se uma chave vazar, troque-a: apagar do histórico não basta.

As instruções de instalação e a descrição interna do servidor ficam fora do repositório, com os responsáveis pelo projeto.
