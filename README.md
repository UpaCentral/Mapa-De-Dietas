# Portal UPA Central 24h

Portal em React com build estático do Vite. Os sistemas clínicos existentes são servidos como páginas independentes dentro do portal. O login e os dados dos quatro sistemas são integrados ao Supabase.

## Desenvolvimento

Requer Node.js 20.19 ou superior.

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Preencha `VITE_SUPABASE_PUBLISHABLE_KEY` em `.env.local` com a chave pública anon/publishable do projeto. Antes do primeiro acesso, execute `supabase/schema.sql` e `supabase/profile-management.sql` no SQL Editor do Supabase. A conta `upa.ucs@hotmail.com` deve existir em **Authentication → Users**. Nunca use a chave `service_role` no aplicativo.

Para restringir as configurações de **Processo de Enfermagem** e **SAE** à conta administradora principal, execute também `supabase/clinical-settings.sql` depois de `supabase/profile-management.sql`. O script migra as configurações atuais para uma tabela própria com RLS, remove-as dos dados clínicos compartilhados e designa `upa.ucs@hotmail.com` como administrador principal. Ele falha explicitamente se a conta Auth ainda não existir.

Para ativar o histórico clínico de 7 dias, execute também `supabase/history.sql` no SQL Editor. Esse script cria a tabela protegida por RLS, permite apenas leitura/inserção/atualização para usuários autorizados e agenda a exclusão horária de registros vencidos com a extensão `pg_cron`. O navegador não tem permissão para excluir registros.

Se já executou esses scripts, execute novamente `supabase/schema.sql` e `supabase/history.sql` após atualizar para aplicar as políticas e permissões reforçadas.

O comando `prepare:legacy` copia as páginas existentes para `public/legacy` e injeta a ponte de armazenamento antes do desenvolvimento e da build.

A aba **Indicadores** importa arquivos `.xlsx`, `.xlsm`, `.xls` e `.csv` da pasta `indicadores/` ou do computador. Os arquivos e metadados de importação ficam no navegador atual. No painel de satisfação, clique em um cartão de serviço para filtrar gráficos e indicadores por esse setor, ou em uma avaliação (**Ótimo**, **Bom**, **Regular** ou **Ruim**) nos gráficos para filtrar os demais dados; clique novamente ou em **Limpar filtros** para remover os filtros. Valores históricos **Péssimo** e **Muito ruim** são agrupados em **Ruim**. O gráfico de satisfação lê somente os campos necessários da tabela `public.pesquisa_satisfacao`, filtra pela data da resposta (`carimbo_data_hora`, não pela data de inserção `created_at`), atualiza com Realtime e consulta novamente a cada minuto como alternativa. A tabela no fim da pesquisa lista uma linha para cada serviço avaliado, com data, horário do carimbo, avaliação e o comentário geral em `elogio_sugestao_reclamacao`, que se repete nas linhas dos serviços da mesma resposta; por padrão mostra os últimos 30 dias, em páginas de 25 avaliações, e os filtros de data permitem consultar outros períodos. Para o gráfico de período, um valor explícito de `periodo_atendimento` tem prioridade; quando estiver vazio, o painel infere **Dia** de 07:00 até antes de 19:00, ou **Noite** no restante do dia, usando a hora de `carimbo_data_hora`. Eventos adversos lê `public.eventos_adversos`, incluindo `falha_medicacao` na tabela de últimas notificações. A data exibida e usada nos filtros é a data da notificação em `carimbo_data_hora`; `data_ocorrencia` e `created_at` são alternativas quando o carimbo não existe. O painel carrega todas as páginas e atualiza com Realtime e consulta a cada minuto; a tabela deve permitir `SELECT` à sessão autenticada conforme as políticas RLS. Se a origem estiver na view `vw_indicadores_eventos_adversos`, informe esse nome em **Tabela eventos** e confirme que a view respeita as políticas de acesso. Para usar a conexão do portal em desenvolvimento local, abra a rota `/indicadores` após iniciar o portal e entrar; abrir `indicadores1.0.html` diretamente não usa a sessão Supabase do portal. Sem respostas válidas, a interface identifica os dados demonstrativos.

A tabela de últimas notificações de eventos adversos mostra por padrão os últimos 30 dias, em páginas de 25 registros; os filtros de data permitem consultar outros períodos.

As tabelas detalhadas acompanham os filtros ativos da respectiva aba e exibem esses filtros junto ao intervalo e à contagem de resultados. Na tabela de satisfação, a avaliação selecionada também limita as linhas às avaliações daquela categoria.

As quatro telas usam tokens de cor e espaçamento compartilhados, controles com estados de foco, componentes responsivos e navegação rápida entre as seções de enfermagem. A sincronização informa quando os dados estão sendo salvos e oferece uma nova tentativa em caso de falha.

## GitHub Pages

O workflow `.github/workflows/deploy-pages.yml` compila e publica `main` automaticamente em `https://upacentral.github.io/Mapa-De-Dietas/`.

1. Em **Settings → Pages**, altere a fonte para **GitHub Actions**.
2. Em **Settings → Secrets and variables → Actions**, crie o secret `VITE_SUPABASE_PUBLISHABLE_KEY` com a chave pública `sb_publishable_`. O workflow já usa a URL pública deste projeto; se preferir, ela também pode ser definida como variável `VITE_SUPABASE_URL`.
3. Faça push para `main` ou execute **Actions → Deploy GitHub Pages → Run workflow**.

O workflow testa a codificação segura de dados clínicos, audita dependências e falha explicitamente se a chave pública estiver ausente. Ele não publica Edge Functions; publique `manage-users` separadamente conforme as instruções abaixo. Não use a chave `sb_secret_` ou `service_role` no site.

## Build de produção

```powershell
npm run build
npm run preview
```

O resultado publicável fica em `dist/`. O preview local abre em `http://localhost:4173`.

## Sistemas incluídos

- Cabeceira do Paciente
- Mapa de Dietas 3.0
- Processo de Enfermagem
- SAE Enfermagem
- Notificação de Eventos Adversos (formulário externo)

As quatro primeiras telas continuam implementadas nos HTMLs originais e são abertas dentro do portal React. Essa etapa preserva o comportamento e os dados locais enquanto a migração de cada formulário para componentes React pode ser feita gradualmente.

## Supabase e acesso

- Os sistemas clínicos e os painéis protegidos exigem login por e-mail e senha do Supabase Auth. O script `supabase/profile-management.sql` configura `upa.ucs@hotmail.com` como perfil administrador principal; essa conta deve existir em **Authentication → Users** antes da execução.
- A página inicial, a lista de sistemas, os ramais e o chamado são públicos. Para abrir os sistemas, gerenciar perfis ou acessar indicadores é necessário entrar; **Indicadores** aparece somente para perfis ativos autorizados. A conta `upa.ucs@hotmail.com` recebe o perfil de administrador principal ao executar o script de perfis.
- O login não é restaurado após recarregar ou reabrir o portal: cada carregamento exige autenticação novamente. A sessão fica somente em memória; o portal também remove uma sessão persistida por versões anteriores e limpa o cache local dos sistemas.
- Desative o cadastro público de usuários no Supabase. Novas contas devem ser criadas pelo gerenciamento de perfis, com uma conta individual por profissional; habilite MFA quando disponível.
- As tabelas `cabecalho_paciente`, `mapa_dietas`, `processo_enfermagem` e `sae_enfermagem` têm políticas RLS; somente UUIDs cadastrados e habilitados em `upa_authorized_users` podem ler e gravar.
- `public.eventos_adversos` e `public.pesquisa_satisfacao` só permitem leitura autenticada a perfis ativos com `can_view_indicators = true`. O script de perfis revoga leitura de `anon`/`public` nessas tabelas e adiciona uma política restritiva para que políticas permissivas antigas não abram o acesso.
- Execute `supabase/security-hardening.sql` no SQL Editor para configurar as views de indicadores como `security_invoker` e remover a leitura de `anon`/`public`; usuários autenticados continuam sujeitos às políticas RLS das tabelas base.
- Cada tabela guarda o estado do respectivo sistema em uma linha compartilhada (`id = 'shared'`, coluna `payload` JSONB). O mapa de dietas e os formulários são sincronizados quando há alterações.
- As preferências de configuração de Processo de Enfermagem e SAE ficam em `public.upa_clinical_settings`, separadas dos dados compartilhados. Usuários autorizados podem lê-las para exibir as telas; somente o administrador principal ativo `upa.ucs@hotmail.com` pode gravar alterações, conforme RLS. Execute `supabase/clinical-settings.sql` para aplicar essa proteção.
- Os dados clínicos e o histórico são compartilhados entre todos os usuários autorizados. Contas individuais permitem identificar o usuário que gravou cada registro, mas não evitam que alterações simultâneas na mesma tela se sobrescrevam.
- Os dados locais existentes são migrados para a tabela correspondente na primeira abertura quando a tabela ainda não possui uma linha.
- Ao abrir o portal ou sair, o cache ativo (`upa:`) dos quatro sistemas é removido. Chaves antigas sem esse prefixo são mantidas para permitir a migração de dados ainda não sincronizados; confirme que foram migradas antes de limpar esses dados ou compartilhar o dispositivo. As páginas clínicas devem ser abertas dentro do portal autenticado.
- O botão **Histórico (7 dias)** aparece em cada sistema. Cabeceira, Processo e SAE atualizam automaticamente uma ficha após 2 segundos sem alterações, quando nome e prontuário estão preenchidos; o Mapa de Dietas registra a ficha ao adicioná-la ao mapa. A ficha é compartilhada pelo Supabase e expira 7 dias após a última atualização. No histórico, um único botão imprime todos os registros encontrados ou somente os que correspondem aos filtros aplicados.
- A CSP adicionada no HTML oferece proteção parcial e mantém `unsafe-inline` por compatibilidade com os formulários antigos. GitHub Pages não permite configurar, neste projeto estático, todos os cabeçalhos HTTP de segurança. Isso não constitui certificação de conformidade nem substitui uma revisão de segurança e privacidade; confirme os requisitos legais e contratuais aplicáveis antes de usar dados reais de pacientes.
- Ative a proteção contra senhas vazadas em **Authentication → Settings → Password Security** no Supabase e confirme o resultado de **Security Advisor** após aplicar `supabase/security-hardening.sql`.

## Gestão de perfis e acesso aos indicadores

1. Confirme que `upa.ucs@hotmail.com` existe em **Authentication → Users**. No SQL Editor do Supabase, execute `supabase/schema.sql`, depois `supabase/profile-management.sql` e, por fim, `supabase/clinical-settings.sql`. O script de perfis cria `public.upa_user_profiles`, importa os usuários já autorizados, prepara o administrador principal e protege a leitura das duas tabelas de indicadores. O script de configurações migra as preferências SAE/Processo e restringe sua gravação por RLS.
2. Na pasta `Mapa-De-Dietas`, vincule o CLI ao projeto e publique a Edge Function:

   ```powershell
   supabase login
   supabase link --project-ref SEU_PROJECT_REF
   supabase functions deploy manage-users
   ```

   Se o painel mostrar **“Failed to send a request to the Edge Function”**, confirme que `manage-users` está publicada no mesmo projeto Supabase configurado no portal e consulte **Edge Functions → Logs**. Um erro de função inexistente pode aparecer no navegador como uma falha genérica de CORS/rede.

3. Entre com a conta administradora configurada no script e abra **Administração**. Use **Editar meu perfil** para atualizar nome, CPF e telefone ou trocar sua senha; o e-mail, a função de administrador e o acesso principal aos indicadores ficam protegidos. Novos usuários exigem nome completo, CPF válido, telefone com DDD, e-mail/login, perfil, decisão explícita sobre acesso aos indicadores e senha inicial de no mínimo 12 caracteres. As validações são aplicadas pela interface, pela Edge Function e por uma restrição do banco; perfis antigos importados sem CPF ou telefone devem completar esses dados antes de serem editados. A senha é confirmada pelo administrador e deve ser compartilhada por canal seguro; senhas não são gravadas na tabela de perfis.

O perfil `Administrador` pode criar e editar outros usuários, liberar ou negar indicadores e desativar/reativar contas. A desativação é reversível; não há exclusão de usuários. O administrador principal não pode ser desativado nem perder acesso aos indicadores. A Edge Function verifica o JWT e a função do administrador no banco antes de usar a chave privilegiada. A chave `service_role` fica somente no ambiente gerenciado do Supabase; nunca a adicione a variáveis `VITE_`, ao site estático ou ao repositório.

`profile-management.sql` pressupõe que `eventos_adversos` e `pesquisa_satisfacao` são tabelas em `public`. A função de gestão lê as tabelas base diretamente. Se o painel consulta as views de indicadores, aplique `supabase/security-hardening.sql` e confirme que as tabelas subjacentes têm as mesmas políticas RLS; uma view comum pode contornar RLS.

Para autorizar manualmente uma conta antiga fora da gestão de perfis, substitua o UUID pelo ID exibido em **Authentication → Users** e execute no SQL Editor:

```sql
insert into public.upa_authorized_users (user_id)
values ('UUID-DA-CONTA');
```
