# Gestão de Estágios

Site para gerir estágios de psicologia em duas clínicas (Cachoeirinha e Canoas), com portal de estudos para os estagiários.

- `index.html` e `app.js` são o site; `inicio.js` aplica o tema; `conexao.js` faz o login com Google e fala com o banco.
- Os cadastros ficam no Supabase, não neste repositório. As regras de acesso estão em `supabase/estrutura.sql`. O histórico de alterações está em `supabase/02_historico.sql`.
- O repositório é público para o GitHub Pages funcionar.

**Nunca envie para cá senhas, chaves secretas (`sb_secret_…`, segredo do cliente Google), arquivos `.env`, planilhas, nomes ou documentos de pacientes e estagiários.**

## Convites e relatórios

- `supabase/03_convites_relatorios.sql`: convites de uso único, política de uso, relatórios e limites de uso (rate limit).
- `ficha.js`: campos da ficha do estagiário. Mudou um campo aqui, mude também em `supabase/11_revisao.sql` (a versão mais nova de `convite_concluir`).
- Horas: o estagiário registra as próprias pelas funções `minhas_horas`, `horas_salvar` e `horas_excluir`, também em `supabase/11_revisao.sql`. O administrador confere na ficha.
- `manual.js`: texto do manual do estagiário e a declaração confirmada no cadastro. Mudou o texto, mude a versão.
- `cidades.js`: municípios do Rio Grande do Sul, sugestões do campo Cidade, que aceita qualquer cidade.
- `cadastro.js`: cadastro por convite e aceite da política. `relatorios.js`: envio, avaliação e convites. `politica.js`: rascunho da política.
- `supabase/functions/servidor/index.ts`: única ponte entre o site e o Google Drive. Confere o login e a permissão antes de entregar qualquer arquivo.
- `google-script/Codigo.gs`: guarda os arquivos em pastas no Drive e envia os convites por e-mail. Só responde a quem tem a chave secreta.

Limites: 120 gravações por minuto por conta, 30 convites por hora, 20 tentativas de convite a cada 15 minutos, 10 relatórios por dia por estagiário e 60 arquivos abertos a cada 10 minutos.

A entrada dos estagiários começa desligada. O administrador publica a política de uso e liga a entrada na tela Convites.

### Instalar o script, com a conta do Google que vai guardar os arquivos

1. Abra https://script.google.com e crie um projeto novo.
2. Em Configurações do projeto, marque "Mostrar arquivo de manifesto appsscript.json no editor".
3. Substitua o conteúdo de `Código.gs` pelo de `Codigo.gs` e o de `appsscript.json` pelo arquivo de mesmo nome. Salve.
4. Execute a função `configurar` e autorize. A chave secreta aparece no registro de execução.
5. Em Implantar > Nova implantação > App da Web, execute como "Eu", com acesso de "Qualquer pessoa". Copie o endereço que termina em `/exec`.
6. No Supabase, em Edge Functions > Secrets, crie `SCRIPT_URL` com o endereço e `SCRIPT_CHAVE` com a chave.

Para trocar a chave, execute `trocarChave` e atualize `SCRIPT_CHAVE`. Nunca publique a chave aqui.
