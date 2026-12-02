# Calendário de Advento Data CoLAB 2026

> «Um Natal tranquilo, mesas cheias e um 2027 com tudo o que ainda está por fazer. Obrigado por este ano connosco.»

Calendário de advento interativo e privado.

- Cada colaborador entra com a sua conta @datacolab.pt e abre uma janela por dia.
- A plataforma regista as entradas diárias.
- O painel de administração mostra a adesão e a classificação.

## Arquitetura

| Camada | Tecnologia |
|---|---|
| Frontend | React + TypeScript, Tailwind CSS, Framer Motion (Vite) |
| API | Node.js + Express (TypeScript), validação com zod |
| Base de dados | PostgreSQL (Neon no Vercel); PGlite (Postgres embebido) em desenvolvimento |
| Publicação | Vercel (recomendado), Docker, Render |

```
server/
  app.ts               → aplicação Express: API /api/*, cabeçalhos de segurança
  index.ts             → servidor Node (desenvolvimento, Docker)
  vercel-entry.cjs     → entrada da função do Vercel
  config.ts            → variáveis de ambiente
  db.ts                → ligação Postgres/PGlite e migrações (nunca apagam dados)
  lib/                 → palavras-passe (scrypt), sessões, limites de tentativas, datas, validação
  routes/              → auth, calendar (check-in, abrir janelas), admin (painel, classificação, CSV)
  content/surprises.ts → as 24 surpresas (ficam no servidor)
  cli/create-admin.ts  → criar administrador pela linha de comandos
scripts/build-vercel.mjs → gera .vercel/output (Build Output API v3)
shared/types.ts        → tipos partilhados servidor/browser
src/                   → frontend: login, calendário, painel de administração
tests/                 → testes (Python + Playwright) contra Postgres
```

## Publicar no Vercel

### 1. Importar o repositório

1. Em vercel.com → **Add New… → Project**, importa este repositório.
2. Não mudes as definições de build. O `vercel.json` já indica o comando `npm run build:vercel`, que gera o site e a função da API.

### 2. Ligar a base de dados (obrigatório)

1. No projeto do Vercel, abre **Storage → Create Database → Neon (Postgres)**. A Neon tem plano gratuito.
2. Liga a base de dados ao projeto, em todos os ambientes. O Vercel cria sozinho a variável `DATABASE_URL`.

Sem este passo, a app mostra «A base de dados ainda não está configurada».

### 3. Definir variáveis (Settings → Environment Variables)

| Variável | Valor | Obrigatória |
|---|---|---|
| `DATABASE_URL` | criada pela Neon | sim |
| `SETUP_TOKEN` | um código longo e secreto, para criar o primeiro administrador | recomendada |
| `ALLOWED_EMAIL_DOMAINS` | `datacolab.pt` (já é o valor por omissão em produção) | não |
| `APP_TZ` | `Europe/Lisbon` (já é o valor por omissão) | não |
| `ALLOW_SIGNUP` | `false` para fechar o registo próprio (por omissão está aberto) | não |

### 4. Publicar e criar o administrador

1. Faz **Redeploy**, para as variáveis entrarem em vigor.
2. Abre o endereço da app. Aparece o ecrã **Configuração inicial**.
3. Introduz o `SETUP_TOKEN`, o teu nome, o teu email @datacolab.pt e uma palavra-passe.
4. Os colaboradores criam a própria conta: no login, em **«Criar conta»**, com o email @datacolab.pt. Entram sempre como **colaboradores**.
5. No painel, em **Utilizadores**, o administrador escolhe quem passa a administrador (**«Tornar admin»**) ou volta a colaborador. Também pode desativar contas e criar contas manualmente.

Para verificar o estado da API e da base de dados, abre `https://<o-teu-dominio>/api/health`.

## Segurança

- **Palavras-passe:**
  - guardadas com **scrypt** e sal aleatório;
  - mínimo de 10 caracteres, com letras e números.
- **Sessões:**
  - cookie `httpOnly`, `Secure` e `SameSite=Lax`;
  - na base de dados fica só o hash do token;
  - expiram ao fim de 7 dias sem atividade.
- **Rotas protegidas no servidor:**
  - 401 sem sessão;
  - 403 para quem não é administrador.
- **Janelas:** o calendário tem **24 janelas (1 a 24 de dezembro)**; os textos e a mensagem de encerramento estão em `server/content/surprises.ts`.
- **Encerramento:** a partir de **29 de dezembro** (variável `CLOSE_DATE`, por omissão `2026-12-29`) os colaboradores deixam de ver as janelas e veem a mensagem de encerramento; a janela de 24 fica disponível até segunda-feira, dia 28. Os administradores continuam a ver tudo.
- **Janelas futuras:** o servidor nunca envia o conteúdo de uma janela futura. Um colaborador só abre o dia atual e os anteriores, no fuso de Lisboa. A janela do **dia 1 abre antecipadamente a 30 de novembro** (`DAY1_UNLOCK_DATE`).
- **CSRF:** os pedidos que alteram dados têm de vir da mesma origem e ter corpo JSON.
- **Tentativas de login:** os limites ficam guardados na base de dados, com uma janela de 15 minutos:

| Limite | Falhas permitidas |
|---|---|
| Mesma pessoa, a partir do mesmo IP | 8 |
| Mesma conta, de qualquer IP | 30 |
| Mesmo IP, para todas as contas | 100 |

  Assim, os enganos de um colega não bloqueiam o escritório inteiro.
- **Mensagens de erro:**
  - não revelam se uma conta existe;
  - a exportação CSV está protegida contra fórmulas do Excel.
- **Cabeçalhos:**
  - CSP, X-Frame-Options, HSTS;
  - `noindex`, para a página não aparecer nos motores de busca.
- **Primeiro administrador:** é criado com um código de uso único (`SETUP_TOKEN`, ou um código gerado e escrito apenas nos registos do servidor). Não há credenciais pré-definidas no código.

## Contas e registo

| Origem da conta | Quem a cria | Perfil inicial |
|---|---|---|
| Configuração inicial | Primeiro administrador, com o `SETUP_TOKEN` | administrador |
| Registo próprio | O colaborador, em **«Criar conta»**, só com email @datacolab.pt | **sempre colaborador** |
| Painel | O administrador, em **Utilizadores → Novo utilizador** | à escolha |

- Ao mudar o perfil de alguém, as sessões dessa pessoa terminam e a mudança vale na entrada seguinte.
- No painel, as contas criadas pelo próprio colaborador aparecem marcadas com «registo próprio».
- Para fechar o registo, define `ALLOW_SIGNUP=false`.
- **Nota:** a app não envia emails, por isso não confirma que a pessoa é dona do email com que se registou. Se alguém se registar com o email de um colega, o administrador vê a conta no painel e pode desativá-la.

## Registo de entradas e classificação

**Check-in**

- Fica registada uma linha por sessão e por dia, com utilizador, data, hora e dia do advento.
- O registo é feito ao abrir o calendário. Também é feito quando o dia muda com a página aberta.
- **Sessões** e **pessoas únicas** são contadas em separado.

**Fins de semana e feriados**

- Os fins de semana (5, 6, 12, 13, 19 e 20 de dezembro de 2026), os feriados nacionais (1 e 8 de dezembro) e o dia de férias da empresa (24 de dezembro) estão assinalados a dourado no calendário e no painel (`shared/calendarDays.ts`).
- As janelas desses dias, como todas as dos dias que já passaram, podem ser abertas mais tarde.
- «Entraram todos os dias úteis» não conta os fins de semana e feriados como falta.

**Classificação**

- **1 ponto** por cada dia em que a pessoa entrou.
- **1 ponto** por cada card aberta.
- Máximo de 48 pontos (24 dias × 2).
- O botão «Reiniciar» só aparece aos administradores (para testar): volta a fechar as janelas no ecrã, sem apagar pontos. Os colaboradores não podem reiniciar o histórico.

**Participação**

| Classificação | Critério |
|---|---|
| Regular | Entrou em 60% ou mais dos últimos 7 dias |
| Ocasional | Os restantes casos |
| Deixou de aceder | Sem entradas há 3 dias ou mais |
| Nunca entrou | Ainda não abriu o calendário |

Os administradores não entram nas estatísticas.

**Recuperar palavra-passe:** o pedido aparece no separador **Pedidos de acesso** do painel. O administrador define aí uma nova palavra-passe.

## Pré-visualização do link (imagem ao partilhar)

Ao partilhar o endereço no Teams, WhatsApp, Slack, LinkedIn ou email, aparece um cartão com título, descrição e imagem.

- A imagem é `public/preview-calendario-2026.jpg` (1200×630). Para a gerar de novo, edita `scripts/og/og-image.html` e corre `python3 scripts/og/render.py`.
- As etiquetas `og:*` e `twitter:*` estão em `index.html`.
- O endereço absoluto da imagem vem de `SITE_URL`. No Vercel, por omissão, vem do domínio de produção do projeto.
- As aplicações guardam os cartões em cache. Se a imagem mudar, aumenta o `?v=` em `index.html`.

## Desenvolvimento

```bash
npm install
cp .env.example .env
npm run dev:server   # API em http://localhost:3000 (Postgres embebido; mostra o código de configuração)
npm run dev          # calendário em http://localhost:5173
```

Para usar um Postgres local, define `DATABASE_URL` no `.env`.

## Testes

Precisam de um Postgres acessível em `TEST_DATABASE_URL`. Por omissão: `postgres://postgres:postgres@localhost:5432/postgres`.

```bash
pip install -r tests/requirements.txt
python -m playwright install chromium
npm run build
npm test
```

| Ficheiro | O que cobre |
|---|---|
| `tests/api_test.py` | Segurança, permissões, contas, check-in, classificação, «Reiniciar», CSV, persistência |
| `tests/unlock_test.py` | Desbloqueio dia a dia, meia-noite de Lisboa, relógio do utilizador, página aberta de um dia para o outro |
| `tests/ui_test.py` | Fluxos no browser, em computador, tablet e telemóvel |
| `tests/vercel_test.py` | O build do Vercel (`.vercel/output`) numa simulação local: rotas, função, cabeçalhos e o fluxo completo |

A integração contínua (`.github/workflows/ci.yml`) corre tudo isto com um Postgres em cada push.

## Outras opções de alojamento

- **Docker:** `docker build -t advento . && docker run -p 3000:3000 -v advento-data:/data -e DATABASE_URL=… advento`
- **Render:** `render.yaml`.

Sem `DATABASE_URL`, o contentor usa Postgres embebido no volume `/data`.

## Pré-visualização sem servidor

`npm run build:preview` gera `dist-preview/`: a interface com dados de exemplo, a funcionar só no browser e sem segurança.

Serve apenas para mostrar o aspeto. O build normal não inclui este modo.
