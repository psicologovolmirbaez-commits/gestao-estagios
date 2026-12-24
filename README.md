# Gestão de Estágios

Site para gerir estágios de psicologia em duas clínicas (Cachoeirinha e Canoas), com portal de estudos para os estagiários.

- `index.html` e `app.js` são o site; `inicio.js` aplica o tema; `conexao.js` faz o login com Google e fala com o banco.
- Os cadastros ficam no Supabase, não neste repositório. As regras de acesso estão em `supabase/estrutura.sql`. O histórico de alterações está em `supabase/02_historico.sql`.
- Só o administrador entra. A entrada de estagiários no portal de estudos está desligada; liga em `privado.ajustes`, chave `portal_estagiarios`.
- O repositório é público para o GitHub Pages funcionar.

**Nunca envie para cá senhas, chaves secretas (`sb_secret_…`, segredo do cliente Google), arquivos `.env`, planilhas, nomes ou documentos de pacientes e estagiários.**

## Envio de trabalhos para o Google Drive

O arquivo `google-script/Codigo.gs` cria a página em que os estagiários enviam trabalhos em PDF ou Word (até 10 MB). Os arquivos ficam no Drive da conta que instalar o script, separados por clínica e estagiário, e cada envio vira uma linha na planilha "Avaliação dos trabalhos".

Instalação, com a conta do Google que vai guardar os arquivos:

1. Abra https://script.google.com e crie um projeto novo.
2. Apague o conteúdo de `Código.gs`, cole o de `Codigo.gs` e salve.
3. Escolha a função `configurar` e clique em Executar. Autorize o acesso ao Drive e às Planilhas.
4. No registro de execução, copie o código da turma.
5. Em Implantar > Nova implantação > App da Web, escolha executar como "Eu" e acesso "Qualquer pessoa". Copie o endereço que termina em `/exec`.
6. No site, abra Estudos > Link de envio, cole o endereço e salve.

Para trocar o código da turma, execute `novoCodigo`. Não publique o código da turma aqui.
