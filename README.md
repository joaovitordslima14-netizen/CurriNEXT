# JobFinder Inteligente

Aplicação integrada de busca de vagas, gestão de currículos e acompanhamento de candidaturas.

## Funcionalidades implementadas

- Cadastro, autenticação segura e sessão HTTP-only.
- Currículos PDF, DOC e DOCX armazenados no banco, com extração textual quando suportada.
- Currículo principal e recomendação por aderência explicável.
- Pesquisas salvas por cargo, palavras-chave, tecnologias, nível, modalidades e localidades.
- Fontes reais via APIs públicas da Remotive e Arbeitnow.
- Links externos para vagas adicionais via integração futura ou configuração manual.
- Deduplicação por empresa, cargo, localização e URL.
- Dashboard, favoritos, status de candidatura, ignorar vagas e histórico de execuções.
- PostgreSQL em produção e SQLite em desenvolvimento.
- Endpoint de health check e endpoint protegido opcionalmente por segredo para cron.

## Integrações reais

- **Remotive:** API pública HTTP; vagas remotas.
- **Arbeitnow:** API pública HTTP; vagas internacionais e remotas.

Os portais LinkedIn, Indeed, Gupy, Vagas.com, Catho e similares não são apresentados como integrados automaticamente. Não foram usados scraping nem contornos de CAPTCHA/autenticação.

## Executar localmente

```powers
npm install
npm run migrate
npm run dev
```

Abra http://localhost:3000.

Para usar PostgreSQL local, defina `DATABASE_URL` no arquivo `.env`.

## Publicar no Render

1. Crie um repositório no GitHub e envie esta branch `main`.
2. No Render, selecione **Blueprint** e aponte para o repositório.
3. Confirme a criação do Web Service e do PostgreSQL.
4. Defina `SESSION_SECRET` como um valor aleatório longo.
5. Opcionalmente defina `CRON_SECRET`.
6. Aguarde o build e acesse a URL gerada.

O `npm start` executa a migração e inicia o servidor. Currículos são armazenados no PostgreSQL por `BYTEA`, preservados entre deploys.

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
