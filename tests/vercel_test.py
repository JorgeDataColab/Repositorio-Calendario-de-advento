"""
Teste do build do Vercel (.vercel/output) numa simulação local do Vercel:
função da API empacotada + estáticos + rotas do config.json, em modo de produção.
"""
import asyncio, os, re, signal, subprocess, sys, time
import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _pg import fresh_db

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 3900
URL = f"http://localhost:{PORT}"
results = []


def ok(c, m):
    results.append((bool(c), m))
    print(("PASS " if c else "FAIL ") + m, flush=True)


def start(env_extra):
    env = {k: v for k, v in os.environ.items() if not k.endswith(("DATABASE_URL", "POSTGRES_URL")) and k not in ("NODE_ENV", "APP_FAKE_NOW")}
    env.update({"VERCEL": "1", "NODE_ENV": "production"}, **env_extra)
    p = subprocess.Popen(["node", "tests/vercel_sim.mjs", str(PORT)], cwd=APP, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    out = ""
    while "simulação Vercel" not in out:
        out += p.stdout.readline()
    return p


# 1) Sem base de dados configurada: mensagem clara (não «Sem ligação»)
p = start({})
r = requests.get(f"{URL}/api/setup/status")
ok(r.status_code == 503 and "DATABASE_URL" in r.json()["error"], "sem DATABASE_URL: API responde 503 com o motivo")


async def offline_screen():
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        pg = await b.new_page()
        await pg.goto(URL + "/")
        await pg.wait_for_timeout(1500)
        reason = await pg.locator("[data-testid=offline-reason]").inner_text()
        ok("base de dados" in reason, f"ecrã mostra o motivo: «{reason[:60]}…»")
        await b.close()


asyncio.run(offline_screen())
p.send_signal(signal.SIGTERM); p.wait(5)

# 2) Com Postgres (como a Neon no Vercel)
db = fresh_db("advento_test_vercel")
p = start({"DATABASE_URL": db, "SETUP_TOKEN": "codigo-secreto-123"})
try:
    h = requests.get(f"{URL}/api/health").json()
    ok(h.get("database") == "ok", "função liga à base de dados e aplica as migrações")
    idx = requests.get(f"{URL}/")
    ok(idx.status_code == 200 and "<div id=\"root\">" in idx.text, "página inicial servida como estático")
    ok("Content-Security-Policy" in idx.headers and "X-Robots-Tag" not in idx.headers, "cabeçalhos de segurança; página inicial legível pelos leitores de pré-visualização")
    ok(requests.get(f"{URL}/admin").headers.get("X-Robots-Tag") == "noindex, nofollow" and requests.get(f"{URL}/api/health").headers.get("X-Robots-Tag") == "noindex, nofollow",
       "noindex no resto do site e na API")
    rb = requests.get(f"{URL}/robots.txt")
    rules = [l.strip() for l in rb.text.splitlines() if l.strip() and not l.startswith("#")]
    ok(rb.status_code == 200 and "Allow: /" in rules and "Disallow: /" not in rules and "Disallow: /api/" in rules,
       "robots.txt deixa ler a página (também com «?…» no fim) e a imagem; só a API fica de fora")
    import urllib.robotparser
    rp = urllib.robotparser.RobotFileParser(); rp.parse(rb.text.splitlines())
    ok(all(rp.can_fetch("SkypeUriPreview", f"{URL}{u}") for u in ["/", "/?24", "/?natal=1", "/preview-calendario-2026.jpg"]) and not rp.can_fetch("x", f"{URL}/api/me"),
       "leitor de pré-visualização pode ler /, /?24 e a imagem")
    q = requests.get(f"{URL}/?24")
    ok(q.status_code == 200 and "preview-calendario-2026.jpg" in q.text and "X-Robots-Tag" not in q.headers, "link com «?24» tem a imagem e não está marcado noindex")
    ok(requests.get(f"{URL}/qualquer/caminho").status_code == 200, "SPA: caminhos desconhecidos devolvem o index.html")
    og = re.search(r'property="og:image" content="([^"]+)"', idx.text)
    ok(og and og.group(1).startswith("https://") and og.group(1).endswith("/preview-calendario-2026.jpg"), f"etiqueta og:image com URL absoluto ({og.group(1) if og else None})")
    html = idx.content.decode("utf-8")
    ok('og:title" content="Calendário de Advento Data CoLAB 2026"' in html and 'twitter:card" content="summary_large_image"' in html, "título e cartão grande para pré-visualização do link")
    img = requests.get(f"{URL}/preview-calendario-2026.jpg")
    ok(img.headers.get("Cross-Origin-Resource-Policy") == "cross-origin" and "X-Robots-Tag" not in img.headers, "imagem pode ser carregada por outros sites (Teams)")
    ok(img.status_code == 200 and img.headers.get("content-type") == "image/jpeg" and 20_000 < len(img.content) < 300_000, f"imagem de pré-visualização publicada ({len(img.content)//1024} KB)")
    asset = [a for a in re.findall(r'/assets/[^"]+\.js', idx.text)][0]
    ok("immutable" in requests.get(URL + asset).headers.get("Cache-Control", ""), "assets com cache longa")
    r = requests.get(f"{URL}/api/nao-existe")
    ok(r.status_code in (401, 404) and r.headers.get("content-type", "").startswith("application/json"), f"rota da API desconhecida → JSON {r.status_code}, nunca o HTML da SPA")
    ok(requests.get(f"{URL}/api/calendar").status_code == 401, "calendário protegido (401 sem sessão)")

    s = requests.Session(); s.headers["Origin"] = URL
    r = s.post(f"{URL}/api/setup", json={"token": "errado", "name": "Jorge", "email": "jorge@datacolab.pt", "password": "Segredo12345"})
    ok(r.status_code == 403, "configuração inicial recusa código errado")
    r = s.post(f"{URL}/api/setup", json={"token": "codigo-secreto-123", "name": "Jorge", "email": "jorge@gmail.com", "password": "Segredo12345"})
    ok(r.status_code == 400 and "@datacolab.pt" in r.json()["error"], "em produção só aceita emails @datacolab.pt")
    r = s.post(f"{URL}/api/setup", json={"token": "codigo-secreto-123", "name": "Jorge", "email": "jorge@datacolab.pt", "password": "Segredo12345"})
    ok(r.status_code == 201, "primeiro administrador criado com SETUP_TOKEN")
    sc = r.headers.get("set-cookie", "")
    reg = requests.Session(); reg.headers["Origin"] = URL
    r2 = reg.post(f"{URL}/api/auth/register", json={"name": "Externo", "email": "alguem@gmail.com", "password": "Natal2026abc"})
    ok(r2.status_code == 400 and "@datacolab.pt" in r2.json()["error"], "registo em produção só aceita @datacolab.pt")
    r2 = reg.post(f"{URL}/api/auth/register", json={"name": "Marta Lopes", "email": "marta@datacolab.pt", "password": "Natal2026abc"})
    ok(r2.status_code == 201 and r2.json()["user"]["role"] == "user", "colaborador @datacolab.pt regista-se e entra como colaborador")
    ok("Secure" in sc and "HttpOnly" in sc, "cookie de sessão Secure + HttpOnly em produção")
finally:
    p.send_signal(signal.SIGTERM); p.wait(5)

# 3) Fluxo completo no browser sobre a simulação do Vercel (cold start novo)
p = start({"DATABASE_URL": db})


async def browser():
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        pg = await b.new_page(viewport={"width": 1440, "height": 900})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
        await pg.goto(URL + "/")
        await pg.wait_for_timeout(1500)
        ok(await pg.locator("[data-testid=login-form]").count() == 1, "login aparece (já não diz «Sem ligação»)")
        await pg.fill("input[name=identifier]", "jorge@datacolab.pt")
        await pg.fill("input[name=password]", "Segredo12345")
        await pg.click("button[type=submit]")
        await pg.wait_for_timeout(2500)
        ok(await pg.locator("[data-testid=grid]").count() == 1, "admin entra no calendário")
        await pg.click("[data-testid=admin-link]")
        await pg.wait_for_timeout(1500)
        await pg.click("[data-testid=tab-users]")
        await pg.wait_for_timeout(1000)
        await pg.click("[data-testid=new-user]")
        f = pg.locator("[data-testid=user-form]")
        await f.locator("input").nth(0).fill("Rui Costa")
        await f.locator("input").nth(1).fill("rui@datacolab.pt")
        await f.locator("input[type=password]").fill("Natal2026abc")
        await f.get_by_role("button", name="Criar conta").click()
        await pg.wait_for_timeout(1500)
        ok(await pg.locator("[data-testid='row-rui@datacolab.pt']").count() == 1, "admin cria colaborador @datacolab.pt")
        await pg.click("[data-testid=tab-ranking]")
        await pg.wait_for_timeout(1000)
        ok(await pg.locator("[data-testid=ranking]").count() == 1, "classificação abre")
        await pg.click("[data-testid=back-to-calendar]")
        await pg.wait_for_timeout(800)
        await pg.click("[data-testid=logout]")
        await pg.wait_for_timeout(1000)
        await pg.fill("input[name=identifier]", "rui@datacolab.pt")
        await pg.fill("input[name=password]", "Natal2026abc")
        await pg.click("button[type=submit]")
        await pg.wait_for_timeout(2500)
        ok(await pg.locator("[data-testid=grid]").count() == 1, "colaborador entra no calendário")
        ok(await pg.locator("[data-testid=admin-link]").count() == 0, "colaborador sem acesso à administração")
        await pg.screenshot(path="/tmp/vercel-sim-calendar.png")
        ok(not [e for e in errs if "401" not in e], f"sem erros no browser {errs[:2]}")
        await b.close()


try:
    asyncio.run(browser())
    r = requests.get(f"{URL}/api/health")
    ok(r.status_code == 200, "função responde após vários pedidos")
finally:
    p.send_signal(signal.SIGTERM); p.wait(5)

fails = [m for c, m in results if not c]
print(f"\n{len(results) - len(fails)}/{len(results)} testes passaram")
sys.exit(1 if fails else 0)
