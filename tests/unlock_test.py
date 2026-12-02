"""
Regra de desbloqueio: um colaborador só abre a janela do próprio dia e dos dias anteriores.
Corre o servidor várias vezes, com datas simuladas diferentes (APP_FAKE_NOW), sobre a mesma
base de dados, e verifica cada uma das 24 janelas.
"""
import asyncio, datetime as dt, os, re, signal, subprocess, sys
import requests
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _pg import fresh_db

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DBURL = fresh_db("advento_test_unlock")
PORT = 3700
BASE = f"http://localhost:{PORT}/api"
results = []


def ok(c, m):
    results.append((bool(c), m))
    print(("PASS " if c else "FAIL ") + m, flush=True)


def start(fake_now, tz=None):
    env = dict(os.environ, DATABASE_URL=DBURL, PORT=str(PORT), APP_FAKE_NOW=fake_now, NODE_ENV="development", SETUP_TOKEN="tok-unlock")
    if tz:
        env["TZ"] = tz  # fuso do sistema do servidor (não deve importar: conta APP_TZ)
    p = subprocess.Popen(["node", "build/index.js"], cwd=APP, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    while "a correr" not in p.stdout.readline():
        pass
    return p


def session(identifier, password):
    s = requests.Session()
    s.headers["Origin"] = f"http://localhost:{PORT}"
    r = s.post(f"{BASE}/auth/login", json={"identifier": identifier, "password": password})
    assert r.status_code == 200, r.text
    return s


def check(label, fake_now, expected_open, tz=None):
    """expected_open = último dia que o colaborador pode abrir (0 = nenhum)."""
    p = start(fake_now, tz)
    try:
        u = session("colab@datacolab.pt", "Natal2026abc")
        cal = u.get(f"{BASE}/calendar", params={"demo": "1"}).json()
        avail = sorted(d["day"] for d in cal["doors"] if d["state"] != "locked")
        leaked = [d["day"] for d in cal["doors"] if d["state"] == "locked" and "surprise" in d]
        ok(avail == list(range(1, expected_open + 1)), f"{label}: disponíveis {avail[:1] + ['…'] + avail[-1:] if len(avail) > 2 else avail}")
        ok(not leaked, f"{label}: nenhuma janela fechada envia conteúdo")
        codes = {day: u.post(f"{BASE}/doors/{day}/open", json={"demo": True}).status_code for day in range(1, 25)}
        allowed = [d for d, c in codes.items() if c == 200]
        refused = [d for d, c in codes.items() if c == 403]
        ok(allowed == list(range(1, expected_open + 1)) and refused == list(range(expected_open + 1, 25)),
           f"{label}: abre 1–{expected_open}, recusa {expected_open + 1}–24 (mesmo a pedir modo demo)")
        import psycopg
        with psycopg.connect(DBURL, autocommit=True) as c:
            c.execute("DELETE FROM door_opens")
    finally:
        p.send_signal(signal.SIGTERM)
        p.wait(5)


# preparação: administrador + colaborador
p = start("2026-11-30T10:00:00Z")
adm = requests.Session(); adm.headers["Origin"] = f"http://localhost:{PORT}"
adm.post(f"{BASE}/setup", json={"token": "tok-unlock", "name": "Admin", "email": "admin@datacolab.pt", "password": "Segredo12345"})
adm.post(f"{BASE}/admin/users", json={"name": "Colaborador", "email": "colab@datacolab.pt", "password": "Natal2026abc"})
p.send_signal(signal.SIGTERM); p.wait(5)

# Em dezembro, Lisboa está em UTC+0.
check("29 nov 23:59:59", "2026-11-29T23:59:59Z", 0)
check("30 nov 00:00:00 (dia 1 abre antecipadamente)", "2026-11-30T00:00:00Z", 1)
check("30 nov 23:59:59", "2026-11-30T23:59:59Z", 1)
check("1 dez 00:00:00", "2026-12-01T00:00:00Z", 1)
check("2 dez 00:00:00", "2026-12-02T00:00:00Z", 2)
check("14 dez (segunda): fins de semana e feriados que passaram abrem", "2026-12-14T09:00:00Z", 14)
check("9 dez 23:59:59", "2026-12-09T23:59:59Z", 9)
check("10 dez 00:00:00", "2026-12-10T00:00:00Z", 10)
check("24 dez 08:00", "2026-12-24T08:00:00Z", 24)
check("25 dez (Natal)", "2026-12-25T09:00:00Z", 24)
check("28 dez 23:59:59 (último dia com janelas)", "2026-12-28T23:59:59Z", 24)
check("29 dez 00:00 (encerrado: nenhuma janela)", "2026-12-29T00:00:00Z", 0)
# Servidor noutro fuso (Nova Iorque: ainda dia 9), mas a app conta em Lisboa (já dia 10)
check("servidor em Nova Iorque, 02:00 em Lisboa a 10 dez", "2026-12-10T02:00:00Z", 10, tz="America/New_York")

# Encerramento a 29 de dezembro: mensagem para colaboradores, calendário para admins
p = start("2026-12-29T10:00:00Z")
try:
    cal = session("colab@datacolab.pt", "Natal2026abc").get(f"{BASE}/calendar").json()
    ok(cal.get("closed") is True and "terminou" in " ".join(cal.get("closingMessage", [])) and not any("surprise" in d for d in cal["doors"]),
       "29 dez: colaborador recebe só a mensagem de encerramento")
    acal = session("admin@datacolab.pt", "Segredo12345").get(f"{BASE}/calendar").json()
    ok(acal.get("closed") is True and all("surprise" in d for d in acal["doors"]), "29 dez: administrador continua a ver as janelas")

    async def closing_screen():
        from playwright.async_api import async_playwright
        async with async_playwright() as pw:
            b = await pw.chromium.launch(); pg = await b.new_page()
            await pg.goto(f"http://localhost:{PORT}/")
            await pg.fill("input[name=identifier]", "colab@datacolab.pt"); await pg.fill("input[name=password]", "Natal2026abc")
            await pg.click("button[type=submit]"); await pg.wait_for_timeout(2500)
            txt = await pg.inner_text("[data-testid=closing]") if await pg.locator("[data-testid=closing]").count() else ""
            ok("O calendário do advento de 2026 terminou." in txt and "Feliz Ano Novo" in txt and await pg.locator("[data-testid=grid]").count() == 0,
               "ecrã de encerramento mostra a mensagem e esconde as portas")
            ok(await pg.locator("[data-testid=reset]").count() == 0, "colaborador: sem botão «Reiniciar»")
            await pg.set_viewport_size({"width": 1280, "height": 800}); await pg.wait_for_timeout(1200)
            await pg.screenshot(path="/tmp/advento-closing.png", full_page=True)
            await pg.set_viewport_size({"width": 390, "height": 844}); await pg.wait_for_timeout(1200)
            await pg.screenshot(path="/tmp/advento-closing-telemovel.png", full_page=True)
            await b.close()
    asyncio.run(closing_screen())
finally:
    p.send_signal(signal.SIGTERM); p.wait(5)

# Exemplo real: hoje é 2 dez no servidor e o portátil está em 6 dez
p = start("2026-12-02T10:00:00Z")
try:
    async def laptop_ahead():
        from playwright.async_api import async_playwright
        async with async_playwright() as pw:
            b = await pw.chromium.launch(); pg = await b.new_page()
            await pg.clock.set_fixed_time(dt.datetime(2026, 12, 6, 12, 0))
            await pg.goto(f"http://localhost:{PORT}/")
            await pg.fill("input[name=identifier]", "colab@datacolab.pt"); await pg.fill("input[name=password]", "Natal2026abc")
            await pg.click("button[type=submit]"); await pg.wait_for_timeout(2500)
            cd = await pg.inner_text("[data-testid=countdown]")
            ok(cd.strip() == "22", f"servidor a 2 dez, portátil a 6 dez: contagem diz 22 dias até 24 dez ({cd})")
            locked = await pg.locator('[data-state="locked"]').count()
            ok(locked == 22, f"servidor a 2 dez, portátil a 6 dez: só 1 e 2 abertos, 3–24 fechados ({locked} fechadas)")
            await b.close()
    asyncio.run(laptop_ahead())
finally:
    p.send_signal(signal.SIGTERM); p.wait(5)

# O relógio do computador do colaborador não conta: só o do servidor
p = start("2026-12-09T10:00:00Z")


async def browser_clock():
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        pg = await b.new_page()
        await pg.clock.set_fixed_time(dt.datetime(2026, 12, 24, 12, 0))  # computador adiantado para 24 dez
        await pg.goto(f"http://localhost:{PORT}/")
        await pg.fill("input[name=identifier]", "colab@datacolab.pt")
        await pg.fill("input[name=password]", "Natal2026abc")
        await pg.click("button[type=submit]")
        await pg.wait_for_timeout(2500)
        locked = await pg.locator('[data-state="locked"]').count()
        ok(locked == 15, f"relógio do computador adiantado para 24 dez não desbloqueia nada (15 fechadas: {locked})")
        ok((await pg.inner_text("[data-testid=countdown]")).strip() == "15", "contagem segue o servidor (9 dez → 15 dias até 24 dez)")
        await pg.goto(f"http://localhost:{PORT}/#dia-20")
        await pg.wait_for_timeout(2000)
        ok(await pg.locator("[data-testid=surprise-modal]").count() == 0, "link direto #dia-20 não abre uma janela futura")
        ok(await pg.locator("[data-testid=demo-toggle]").count() == 0, "colaborador não tem modo demonstração")

        # Página aberta de um dia para o outro: o servidor passa para 10 dez
        global p
        p.send_signal(signal.SIGTERM); p.wait(5)
        p = start("2026-12-10T08:00:00Z")
        await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        await pg.wait_for_timeout(2500)
        from _pg import connect
        days = [r[0] for r in connect(DBURL).execute(
            "select a.date from access_log a join users u on u.id = a.user_id where u.email = 'colab@datacolab.pt' order by a.date")]
        ok("2026-12-10" in days, f"página aberta de um dia para o outro regista a entrada do novo dia ({days[-2:]})")
        ok(await pg.locator('[data-state="locked"]').count() == 14, "e desbloqueia a janela do novo dia sem recarregar")
        await b.close()


try:
    asyncio.run(browser_clock())
finally:
    p.send_signal(signal.SIGTERM)
    p.wait(5)

fails = [m for c, m in results if not c]
print(f"\n{len(results) - len(fails)}/{len(results)} testes passaram")
sys.exit(1 if fails else 0)
