# CurriNEXT

Aplicação integrada de busca de vagas, gestão de currículos e acompanhamento de candidaturas.

## Funcionalidades implementadas

- Cadastro, autenticação segura e sessão HTTP-only.
- Currículos PDF, DOC e DOCX armazenados no banco, com extração textual quando suportada.
- Currículo principal e recomendação por aderência explicável.
- Pesquisas salvas por cargo, palavras-chave, tecnologias, nível, modalidades e localidades.
- Fontes reais via APIs públicas da Remotive e Arbeitnow.
- Links para buscas públicas externas por portal, sem scraping ou login nas plataformas.
- Deduplicação por empresa, cargo, localização e URL.
- Filtros de vagas por texto, localidade e status, com busca de localidade sem distinção de acentos.
- Dashboard, favoritos, status de candidatura, ignorar vagas e histórico de execuções.
- PostgreSQL em produção e SQLite em desenvolvimento.
- Endpoint de health check e endpoint protegido opcionalmente por segredo para cron.
- Login com LinkedIn via OpenID Connect (Authorization Code + PKCE), quando configurado.

## Integrações reais

- **Remotive:** API pública HTTP; vagas remotas.
- **Arbeitnow:** API pública HTTP; vagas internacionais e remotas.

**LinkedIn OIDC** fornece login e dados básicos de identidade, não acesso a vagas ou candidaturas. Os portais LinkedIn Jobs, Indeed, Gupy, Vagas.com, Catho e similares não são apresentados como fontes de vagas integradas automaticamente. Não foram usados scraping nem contornos de CAPTCHA/autenticação.

### Busca de anúncios públicos

Na página **Buscar vagas**, preencha cargo, palavras-chave e localidade para gerar buscas públicas em LinkedIn Jobs, Gupy, Indeed, InfoJobs, Vagas.com, Catho, Trabalha Brasil, Programathor e Glassdoor. Esses atalhos abrem resultados de busca externos; não fazem scraping, não exigem login no CurriNEXT e não garantem que cada anúncio esteja acessível sem login no portal.

Os atalhos não copiam os anúncios para o banco nem fazem scraping: abrem os resultados no mecanismo de busca para que você confira a vaga original. A lista interna do CurriNEXT permanece limitada a fontes com integrações autorizadas. Não é possível garantir cobertura de toda a internet; anúncios podem estar desatualizados, exigir login ou não divulgar contato. Contatos só aparecem se uma fonte integrada os fornecer explicitamente.

A página **Acesso às plataformas** oferece atalhos para abrir os portais no navegador. Entre no portal diretamente; depois, os links de anúncio abrem no mesmo navegador e podem aproveitar a sessão criada pelo próprio site. Senhas externas nunca são solicitadas ou guardadas pelo CurriNEXT. O LinkedIn OIDC configurado no aplicativo é apenas para autenticar a conta CurriNEXT, não para estabelecer uma sessão LinkedIn Jobs.

Nota: a documentação atual do Google informa que a Custom Search JSON API não está mais disponível para novos clientes; por isso, o CurriNEXT não depende dela.

## Login LinkedIn (OpenID Connect)

1. No [LinkedIn Developer Portal](https://www.linkedin.com/developers/apps), configure o produto **Sign In with LinkedIn using OpenID Connect** para o aplicativo **CurriNEXT**.
2. Na aba **Auth**, adicione uma URL de redirecionamento autorizada exatamente igual à configurada na aplicação.
3. Configure `LINKEDIN_CLIENT_ID` e `LINKEDIN_CLIENT_SECRET` como variáveis privadas do ambiente. Nunca publique o client secret.
4. Configure `APP_URL` com a origem pública da aplicação, por exemplo `https://seu-servico.onrender.com`.
5. O callback padrão é `APP_URL/api/auth/linkedin/callback`. Alternativamente, defina `LINKEDIN_REDIRECT_URI`, mantendo-o idêntico ao valor registrado no portal LinkedIn.
6. Em desenvolvimento, os valores podem ser adicionados ao `.env` local (não versionado). No Render, configure-os no painel ou via Blueprint.

O fluxo solicita apenas `openid profile email`, valida `state`, `nonce` e a assinatura/claims do ID Token usando os metadados e chaves públicas OIDC do LinkedIn. PKCE é usado apenas se o servidor anunciar suporte S256 em seus metadados. O e-mail do LinkedIn é opcional; se não vier verificado, a conta é associada pelo identificador OIDC estável, sem vinculação automática a uma conta local de mesmo e-mail. A autenticação OIDC não é uma verificação de identidade civil.

## Executar localmente

```powers
npm install
npm run migrate
npm run dev
```

Abra http://localhost:3000.

Para usar PostgreSQL local, defina `DATABASE_URL` no arquivo `.env`.

## Publicar no Render

1. Use o repositório GitHub CurriNEXT já conectado à branch `main`.
2. No Render, selecione **Blueprint** e conecte esse repositório.
3. Confirme a criação do Web Service e do PostgreSQL.
4. O Blueprint organiza o serviço e o banco em `CurriNEXT / CurriNEXT`.
5. Aguarde o build e acesse a URL gerada.

O `npm start` executa a migração e inicia o servidor. Currículos são armazenados no PostgreSQL por `BYTEA`. O Blueprint está no plano gratuito para teste; o PostgreSQL gratuito do Render expira 30 dias após a criação. Faça upgrade para um plano pago antes de armazenar dados importantes ou usar em produção, e configure backups adequados.

Para habilitar LinkedIn OIDC, adicione `APP_URL`, `LINKEDIN_CLIENT_ID` e `LINKEDIN_CLIENT_SECRET` nas variáveis do serviço no Render e registre `APP_URL/api/auth/linkedin/callback` como callback no LinkedIn Developer Portal.

## Executar pesquisas periodicamente

Crie um Render Cron Job apontando para o endpoint da aplicação:

```text
https://SEU-SERVICO.onrender.com/api/cron/run
```

Configure o método POST e, se `CRON_SECRET` estiver definido, envie o cabeçalho `x-cron-secret`.

## Git e GitHub

```powers
git add .
git commit -m "feat: implement JobFinder MVP"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
git push -u origin main
```

Execute essas operações apenas depois de criar o repositório no GitHub.

## Testes

```powers
npm test
```
