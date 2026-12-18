# Publicação

## GitHub Pages

O workflow `.github/workflows/deploy-pages.yml` publica automaticamente `dist/` no endereço `https://upacentral.github.io/Mapa-De-Dietas/`.

1. Em **Settings → Pages**, selecione **GitHub Actions** como fonte de publicação.
2. Em **Settings → Secrets and variables → Actions**, configure o secret `VITE_SUPABASE_PUBLISHABLE_KEY` com a chave pública `sb_publishable_`. A URL pública do projeto já está definida no workflow; opcionalmente, substitua-a com a variável `VITE_SUPABASE_URL`.
3. Faça push para `main` ou inicie manualmente o workflow **Deploy GitHub Pages** na aba **Actions**.

O workflow usa a URL do projeto já definida e exige apenas a chave pública; falha se essa chave estiver ausente. Nunca configure uma chave `sb_secret_` ou `service_role` no front-end.

## Preparar a versão de produção

Na pasta `Mapa-De-Dietas`, execute:

```powershell
npm ci
npm run build
```

Publique o conteúdo de `dist/` em um host de arquivos estáticos. Em Cloudflare Pages, configure a raiz do projeto como `Mapa-De-Dietas`, o comando de build como `npm run build` e o diretório de saída como `dist`. O arquivo `public/_headers` acrescenta cabeçalhos HTTP de segurança no Cloudflare Pages; o HTML também inclui CSP para hosts que não suportam configuração de cabeçalhos. Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` como variáveis de ambiente de build; não configure uma chave `service_role` no front-end.

Antes de publicar, valide o portal e cada formulário em um ambiente de homologação. O build inclui as páginas clínicas em `dist/legacy/`; os comandos `predev` e `prebuild` mantêm essas cópias sincronizadas com os HTMLs originais.

## Dados e integração

- Execute `supabase/schema.sql` no SQL Editor do projeto Supabase antes de abrir o portal. O script cria quatro tabelas separadas com RLS para registros autenticados.
- Confirme que `upa.ucs@hotmail.com` existe em **Authentication → Users** e execute `supabase/profile-management.sql` para configurá-la como administradora principal.
- Execute `supabase/clinical-settings.sql` depois do script de perfis. Ele migra as preferências de Processo de Enfermagem e SAE para uma tabela separada com RLS, permitindo gravá-las somente à conta principal.
- Execute `supabase/security-hardening.sql` para que as views de indicadores respeitem as políticas RLS e não possam ser consultadas anonimamente.
- Publique `supabase/functions/manage-users` separadamente com `supabase functions deploy manage-users`. A função exige sessão autenticada e valida o perfil administrador antes de usar privilégios de servidor. Nunca adicione `service_role` às variáveis do Cloudflare Pages.
- Cada sistema mantém uma linha compartilhada JSONB na tabela correspondente. O estado local anterior é enviado à tabela na primeira abertura quando ainda não existe registro remoto.
- Contas individuais identificam os profissionais e o acesso aos indicadores pode ser atribuído por usuário. Alterações simultâneas nos dados clínicos compartilhados ainda podem se sobrescrever.
- Ao sair do portal, o cache local dos quatro sistemas é removido. As páginas clínicas acessadas diretamente, fora do portal, não exibem os dados.
- Os dados são sensíveis: restrinja o acesso às contas autorizadas e use apenas HTTPS em produção.
- O formulário de Eventos Adversos é externo e continua abrindo no Google Forms.
- Nenhum deploy é executado por `npm run build`; o comando apenas gera os arquivos em `dist/`.
