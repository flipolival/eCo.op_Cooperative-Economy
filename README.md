 2.0

Plataforma de economia local e cooperativa: produtores, cooperativas e comunidades
trocam produtos, serviços, tempo e conhecimento, sem intermediários. A eCo.op
**não processa as vendas entre pessoas nem gere entregas** — liga quem oferece a
quem procura, que combinam tudo diretamente. O único pagamento feito na
plataforma é a **mensalidade** (produtores, negócios e cooperativas), cobrada
através do Stripe.

A app está em português, inglês e espanhol e funciona como PWA (com uma versão
Android em `eCo.op-twa/`).

## O que inclui

| Área | Onde (`app/`) |
|---|---|
| Mercado de produtos e produtores, com mapa | `produtos`, `produtores`, `produtor` |
| Cooperativas (registo, pedidos de entrada, administradores, mensalidade) | `cooperativas`, `api/cooperativa` |
| Comunidades (membros, administradores, chat, economia própria) | `comunidades` |
| Banco de boletos (moeda complementar, com depreciação diária) e banco de serviços | `banco-boletos`, `banco-servicos` |
| Biblioteca de itens, cadeia circular, boleias, ajudadas | `biblioteca`, `cadeia-circular`, `ajudadas` |
| Fórum, mensagens e notificações (app, email e push) | `forum`, `mensagens`, `notificacoes` |
| Negócios | `negocio` |
| Administração geral | `admin`, `api/admin` |

## Stack

- **Next.js** (App Router) + **React** + **TypeScript**
- **Supabase**: autenticação, Postgres com RLS, storage e realtime (`supabase/`)
- **Stripe**: mensalidades (webhook em `app/api/stripe/webhook`)
- **Resend** (email) e **Web Push** (notificações)
- **Leaflet** (mapas), copiado para `public/leaflet/` no `postinstall`
- **Vercel** (deploy e cron diário em `vercel.json`)

## Como correr localmente

```bash
npm install
cp .env.example .env.local   # depois preenche as variáveis (ver abaixo)
npm run dev
```

Abre http://localhost:3000

### Base de dados

Corre `supabase/schema.sql` no editor SQL do Supabase e, por ordem cronológica,
as migrações `supabase/migration_*.sql` que ainda não aplicaste. As `seed_e2e*.sql`
são só para os testes end-to-end.

### Variáveis de ambiente

O `.env.example` lista todas, agrupadas: Supabase (`NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`), Stripe, URL do site,
chaves VAPID, Resend, `CRON_SECRET`, `RATE_LIMIT_SALT` e Brave Search.

`SUPABASE_SERVICE_ROLE_KEY` ignora a RLS e só pode ser usada no servidor. Nas rotas
de `app/api` obtém-se **sempre** através de `criarClienteServico()` (`lib/sessao.ts`)
— não leias a variável diretamente nem cries outra cópia do cliente.

## Testes e verificações

```bash
npm run typecheck      # tsc --noEmit
npm run lint           # eslint
npm test               # testes unitários (node:test), em tests/unit/
npm run test:e2e       # Playwright, em e2e/ (ver e2e/LEIA-ME.md)
npm run verificar:i18n # chaves de tradução em falta
```

Os testes unitários cobrem as funções puras mais críticas: `caminhoSeguro`
(redirecionamentos), `ipPrivado` (proteção contra SSRF), `estadoDaSubscricao` e
`blocosDeProdutores` (mensalidades) e a fórmula de depreciação dos boletos. Para
serem testáveis sem Next nem Stripe, vivem em ficheiros próprios de `lib/` sem
dependências de runtime (`proximo.ts`, `ipPrivado.ts`, `subscricao.ts`,
`depreciacao.ts`); os testes importam-nos por caminho relativo.

### Integração contínua

`.github/workflows/ci.yml` corre em cada push para `main` e em cada pull request:
`tsc`, `eslint` e os testes unitários, mais um job separado com
`npm audit --omit=dev --audit-level=high` (que também corre semanalmente). Os
testes end-to-end precisam de um projeto Supabase com seed e por isso não correm
no CI.

## Estrutura de pastas

```
app/            páginas (App Router) e rotas de API (app/api)
components/     componentes de interface
lib/            lógica partilhada (sessão, mensalidades, boletos, i18n, ...)
tests/unit/     testes unitários
e2e/            testes end-to-end (Playwright)
supabase/       esquema, migrações e seeds
scripts/        scripts auxiliares (leaflet, verificação de i18n)
eCo.op-twa/     projeto Android (Trusted Web Activity)
```

## Licença

O código está licenciado sob a licença AGPL-3.0-or-later (ver `LICENSE`). O nome e o logótipo
eCo.op não estão cobertos por esta licença.

## Segurança

Nunca submetas chaves, `.env*` nem dumps da base de dados. Usa `.env.example` como
modelo. Para reportar uma vulnerabilidade, escreve para apoio@ecoop-app.com.
