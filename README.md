# Calendário de Advento 2026 — versão 2 (privada, com login e administração)

> «Um Natal tranquilo, mesas cheias e um 2027 com tudo o que ainda está por fazer. Obrigado por este ano connosco.»

Calendário de advento interativo, acessível apenas a utilizadores autenticados, com registo diário de entradas e painel de administração para acompanhar a adesão dos colaboradores.

## Arquitetura

| Camada | Tecnologia |
|---|---|
| Frontend | React + TypeScript, Tailwind CSS, Framer Motion (Vite) |
| Servidor | Node.js + Express (TypeScript) |
| Base de dados | SQLite (better-sqlite3), num ficheiro persistente |
| Validação | zod, no servidor |

```
server/
  index.ts            → servidor HTTP: API + ficheiros do calendário, cabeçalhos de segurança
  config.ts           → variáveis de ambiente
  db.ts               → ligação SQLite e migrações numeradas (nunca apagam dados)
  lib/passwords.ts    → hashing scrypt com sal por utilizador
  lib/auth.ts         → sessões, permissões, proteção CSRF, limite de tentativas
  lib/time.ts         → datas no fuso APP_TZ, desbloqueio das janelas
  lib/validation.ts   → regras de validação
  routes/auth.ts      → configuração inicial, login, logout, recuperação, mudar palavra-passe
  routes/calendar.ts  → calendário, check-in, abrir janela, reiniciar progresso
  routes/admin.ts     → indicadores, presenças, classificação, utilizadores, histórico, contas, CSV
  content/surprises.ts→ as 24 surpresas (ficam no servidor)
  cli/create-admin.ts → criar administrador pela linha de comandos
shared/types.ts       → tipos partilhados servidor/browser
src/
  App.tsx             → decide o ecrã: configuração inicial → login → calendário / painel
  pages/LoginPage.tsx, SetupPage.tsx, AuthLayout.tsx
  pages/CalendarPage.tsx → o calendário (componentes da versão 1 reutilizados)
  pages/admin/        → painel: visão geral, gráfico, utilizadores, histórico, pedidos
  components/         → Door, SurpriseModal, Hero (novo título), Ambient, Icons, Form
```

## Segurança

- **Palavras-passe** guardadas com **scrypt** (N=2¹⁵, sal aleatório). Nunca em texto simples. Mínimo de 10 caracteres, com letras e números.
- **Sessões** com cookie `httpOnly`, `SameSite=Lax` e `Secure` em produção. Na base de dados guarda-se só o hash SHA-256 do token. As sessões expiram ao fim de 7 dias sem atividade.
- **Rotas protegidas no servidor.** Sem sessão, a API responde 401. Um utilizador comum que chame rotas de administração recebe 403.
- **O conteúdo das janelas futuras nunca chega ao browser.** O servidor só envia o texto das janelas já desbloqueadas. O modo demonstração existe apenas para administradores.
- **Proteção CSRF.** Os pedidos que alteram dados têm de vir da mesma origem e ter corpo JSON.
- **Força bruta.** Ao fim de 8 tentativas falhadas, o acesso fica bloqueado durante 15 minutos (por IP e por conta).
- **Mensagens de erro** genéricas, que não revelam se uma conta existe. A verificação demora o mesmo tempo, exista ou não a conta.
- **Ao desativar uma conta ou mudar-lhe a palavra-passe**, as sessões abertas dessa conta terminam.
- **Cabeçalhos de segurança:** CSP, X-Frame-Options, nosniff, Referrer-Policy e HSTS.
- **Configuração inicial segura.** Não há credenciais pré-definidas. O primeiro administrador é criado com um **código de uso único**, que aparece apenas no registo do servidor (ou é definido em `SETUP_TOKEN`). Em alternativa, pode ser criado com `npm run create-admin`.

## Registo de entradas (check-in)

Cada vez que um utilizador autenticado abre o calendário, fica registado: **utilizador, data, hora e dia do advento** (tabela `access_log`, no fuso `APP_TZ`).

- Há **uma linha por sessão e por dia**, por isso recarregar a página não duplica o registo.
- **Sessões** é o número de linhas. **Utilizadores únicos** é o número de pessoas diferentes. São medidas separadas: a participação diária conta cada pessoa uma só vez.
- As métricas de adesão contam apenas contas com o perfil «utilizador». Os administradores não entram nas estatísticas.
- Classificação da participação de cada pessoa:

| Classificação | Critério |
|---|---|
| **Regular** | Entrou em pelo menos 60% dos últimos 7 dias |
| **Deixou de aceder** | Sem entradas há 3 dias ou mais |
| **Nunca entrou** | Ainda não abriu o calendário |
| **Ocasional** | Os restantes casos |

## Classificação por pontos

Separador **Classificação** do painel (colaboradores; administradores excluídos):

- **1 ponto** por cada dia do advento (1–24 dez) em que a pessoa entrou no calendário. Várias entradas no mesmo dia contam uma só vez.
- **1 ponto** por cada card aberta, mesmo que seja aberta num dia posterior.
- **Máximo: 48 pontos.** O painel mostra também o máximo possível até ao dia de hoje.

O separador inclui:

- pódio dos três primeiros;
- posição (os empates partilham o lugar);
- grelha dia a dia com o que cada pessoa fez em cada um dos 24 dias;
- filtro **«Entraram todos os dias»**;
- exportação para CSV.

## Recuperar palavra-passe

A aplicação não envia emails. O pedido feito em «Esqueceste-te da palavra-passe?» aparece no separador **Pedidos de acesso** do painel. O administrador define aí uma nova palavra-passe e entrega-a à pessoa. Depois, cada utilizador pode mudá-la em «Alterar palavra-passe», no rodapé do calendário.

## Desenvolvimento

```bash
npm install
cp .env.example .env        # ajustar se necessário
npm run dev:server          # API em http://localhost:3000 (mostra o código de configuração)
npm run dev                 # calendário em http://localhost:5173 (encaminha /api para :3000)
```

## Produção

```bash
npm run build               # compila o frontend (dist/) e o servidor (build/)
npm start                   # serve tudo na porta PORT
```

**Primeiro arranque:** abre o endereço da app e introduz o código de configuração que aparece no registo do servidor (ou o valor de `SETUP_TOKEN`). Em alternativa:

```bash
npm run create-admin -- --name "Nome Apelido" --email nome@empresa.pt
```

### Onde alojar

A app precisa de um **servidor Node a correr continuamente** e de um **disco persistente** para a base de dados. O Netlify e o Vercel alojam só páginas estáticas e funções sem disco, por isso **não servem para esta versão**. Opções adequadas:

- **Render.** O `render.yaml` incluído cria o serviço Docker, um disco de 1 GB em `/data` e um `SETUP_TOKEN` aleatório, que fica visível nas variáveis de ambiente do serviço.
- **Railway, Fly.io**, uma VPS ou um servidor interno. Usa o `Dockerfile` e monta um volume em `/data`.

### Variáveis de ambiente

Ver `.env.example`. As mais importantes:

| Variável | Função |
|---|---|
| `DATABASE_PATH` | Ficheiro da base de dados, num volume persistente |
| `APP_TZ` | Fuso horário (por omissão `Europe/Lisbon`) |
| `ALLOWED_EMAIL_DOMAINS` | Domínios de email aceites nas contas (`datacolab.pt` por omissão no Docker/Render) |
| `TRUST_PROXY=true` | Necessária atrás de um proxy HTTPS |
| `SETUP_TOKEN` | Opcional |

### Cópias de segurança

Copia o ficheiro `DATABASE_PATH`, por exemplo com `sqlite3 advento.db ".backup copia.db"`.

**Atualizar a aplicação nunca apaga dados.** As migrações são numeradas e só acrescentam alterações.

## Pré-visualização sem servidor

`npm run build:preview` gera a pasta `dist-preview/`: o calendário e o painel a funcionar dentro do browser, com dados de exemplo e o dia 9 de dezembro simulado. Serve para mostrar a interface sem instalar o servidor, por exemplo num link de pré-visualização.

**Não tem segurança nenhuma** e não serve para uso real. O build normal (`npm run build`) não inclui este modo.

## Testes

```bash
pip install -r tests/requirements.txt
python -m playwright install chromium
npm run build
npm test            # ou: npm run test:api | test:unlock | test:ui
```

| Ficheiro | O que cobre |
|---|---|
| `tests/api_test.py` | Segurança, permissões, contas, check-in, classificação e persistência após reinício (77 verificações) |
| `tests/unlock_test.py` | Regra de desbloqueio (24 verificações) |
| `tests/ui_test.py` | Fluxos completos no browser, em computador, tablet e telemóvel (37 verificações) |

O que o `tests/unlock_test.py` verifica:
- um colaborador só abre a janela do dia e as anteriores;
- a mudança dá-se à meia-noite exata de Lisboa;
- o fuso horário do servidor não altera o resultado;
- o relógio do computador do utilizador não conta;
- o conteúdo das janelas futuras nunca é enviado ao browser.

## Publicar no GitHub

O projeto já é um repositório Git, com um primeiro commit no ramo `main`.

1. No GitHub, cria um repositório **vazio**, sem README, sem .gitignore e sem licença. Exemplo: `datacolab/calendario-advento-2026`, de preferência **privado**.
2. Na pasta do projeto:
   ```bash
   git remote add origin https://github.com/<organizacao>/<repositorio>.git
   git push -u origin main
   ```
3. A integração contínua (`.github/workflows/ci.yml`) corre sozinha em cada push e em cada pull request:
   - lint
   - compilação do frontend e do servidor
   - todos os testes

Não ficam no repositório:
- `.env`
- a base de dados (`data/`, `*.db`)
- `node_modules`
- as pastas compiladas

Os segredos, como `SETUP_TOKEN`, vão só para as variáveis de ambiente do alojamento.
