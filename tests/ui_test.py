"""Testes de interface (Playwright) + capturas. Dados de exemplo apenas para teste."""
import asyncio, os, random, re, signal, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _pg import connect, fresh_db
import requests
from playwright.async_api import async_playwright

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); DB = fresh_db("advento_test_ui"); PORT = 3300
URL = f"http://localhost:{PORT}/"; API = URL + "api"; SH = "/tmp/advento-shot-"
results = []
def ok(c, m):
    results.append((bool(c), m)); print(("PASS " if c else "FAIL ") + m, flush=True)

def start(db=DB, port=PORT):
    env = dict(os.environ, DATABASE_URL=db, PORT=str(port), APP_FAKE_NOW="2026-12-09T10:00:00Z", NODE_ENV="development")
    p = subprocess.Popen(["node", "build/index.js"], cwd=APP, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    out = ""
    while "a correr" not in out:
        out += p.stdout.readline()
    return p, out

p, log = start()
token = re.search(r"uso único\): (\S+)", log).group(1)

# ---- dados de exemplo
s = requests.Session(); s.headers["Origin"] = URL.rstrip("/")
s.post(f"{API}/setup", json={"token": token, "name": "Ana Ferreira", "email": "ana@empresa.pt", "username": "ana", "password": "Segredo12345"})
names = ["Rui Costa", "Marta Lopes", "João Reis", "Inês Santos", "Pedro Alves", "Sofia Martins", "Tiago Sousa", "Beatriz Gomes",
         "Miguel Pinto", "Catarina Rocha", "André Carvalho", "Rita Fonseca", "Hugo Mendes", "Leonor Dias"]
for n in names:
    first = n.split()[0].lower().replace("ã", "a").replace("ê", "e").replace("é", "e").replace("ç", "c").replace("í", "i")
    s.post(f"{API}/admin/users", json={"name": n, "email": f"{first}@empresa.pt", "password": "Natal2026abc"})
con = connect(DB)
random.seed(4)
ids = [r[0] for r in con.execute("select id from users where role='user' order by id")]
profiles = [0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.6, 0.55, 0.5, 0.35, 0.3, 0.0, 0.0, 0.9]
for uid, prob in zip(ids, profiles):
    for d in range(1, 9):
        if uid == ids[9] and d > 5:  # alguém que deixou de aceder
            continue
        if uid == ids[0] or random.random() < prob:
            if uid == ids[0] or random.random() < 0.8:
                con.execute("insert into door_opens (user_id, day, opened_at) values (%s,%s,%s) on conflict do nothing", (uid, d, "2026-12-01T00:00:00Z"))
            n = 1 + (random.random() < 0.25)
            for k in range(n):
                con.execute("insert into access_log (user_id, session_id, date, time, advent_day, created_at) values (%s,%s,%s,%s,%s,%s)",
                            (uid, f"seed-{uid}-{d}-{k}", f"2026-12-{d:02d}", f"{random.randint(8, 18):02d}:{random.randint(0, 59):02d}:00", d, "2026-12-01T00:00:00Z"))
con.execute("update users set created_at = '2026-11-28T10:00:00.000Z'")
con.commit()

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        errs = []
        ctx = await b.new_context(viewport={"width": 1440, "height": 900})
        pg = await ctx.new_page(); pg.set_default_timeout(8000)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(URL + "#dia-3"); await pg.wait_for_timeout(1500)
        ok(await pg.locator("[data-testid=login-form]").count() == 1, "sem sessão: aparece a página de login")
        ok(await pg.locator("[data-testid=grid]").count() == 0, "sem sessão: o calendário não é mostrado")
        body = await pg.inner_text("body")
        ok("Um Natal tranquilo" in body and "Obrigado por este ano connosco." in body, "novo título no login")
        await pg.screenshot(path=SH + "login-desktop.png")
        await pg.fill("input[name=identifier]", "rui@empresa.pt"); await pg.fill("input[name=password]", "errada12345")
        await pg.click("button[type=submit]"); await pg.wait_for_timeout(700)
        ok("incorretos" in await pg.inner_text("body"), "erro de login claro")
        await pg.screenshot(path=SH + "login-error.png")
        # recuperar palavra-passe
        await pg.get_by_text("Esqueceste-te da palavra-passe?").click(); await pg.wait_for_timeout(500)
        await pg.fill("input[name=identifier]", "marta@empresa.pt"); await pg.get_by_role("button", name="Enviar pedido").click(); await pg.wait_for_timeout(600)
        ok("pedido foi enviado ao administrador" in await pg.inner_text("body"), "pedido de recuperação enviado")
        await pg.get_by_text("Voltar").click(); await pg.wait_for_timeout(500)
        # registo próprio pela interface
        await pg.click("[data-testid=go-register]"); await pg.wait_for_timeout(500)
        rf = pg.locator("[data-testid=register-form]")
        await rf.locator("input[name=name]").fill("Paula Nova")
        await rf.locator("input[name=email]").fill("paula@empresa.pt")
        await rf.locator("input[name=password]").fill("Natal2026abc")
        await rf.locator("input[name=confirm]").fill("Natal2026abX")
        await rf.get_by_role("button", name="Criar conta e entrar").click(); await pg.wait_for_timeout(500)
        ok("não coincidem" in await rf.inner_text(), "registo: aviso quando as palavras-passe não coincidem")
        await pg.screenshot(path=SH + "register.png")
        await rf.locator("input[name=confirm]").fill("Natal2026abc")
        await rf.get_by_role("button", name="Criar conta e entrar").click(); await pg.wait_for_timeout(2500)
        ok(await pg.locator("[data-testid=grid]").count() == 1, "registo pela interface entra logo no calendário")
        ok(await pg.locator("[data-testid=admin-link]").count() == 0, "conta registada entra como colaborador")
        # navegação pela ordem dos dias numa conta nova (o link #dia-3 abriu o dia 3)
        if await pg.locator("[data-testid=surprise-modal]").count():
            ok((await pg.inner_text("[data-testid=modal-position]")).strip() == "3/24", "contador mostra o dia (3/24)")
            await pg.keyboard.press("ArrowRight"); await pg.wait_for_timeout(900)
            ok((await pg.inner_text("[data-testid=modal-position]")).strip() == "4/24", "seta → passa para o dia 4 (ordem dos dias)")
            await pg.keyboard.press("Escape"); await pg.locator("[data-testid=surprise-modal]").wait_for(state="detached")
            await pg.wait_for_timeout(300)
            ok(await pg.get_attribute('[data-day="4"]', "data-state") == "opened", "avançar para um dia ainda por abrir abre essa card")
        await pg.click("[data-testid=logout]"); await pg.wait_for_timeout(1000)
        await pg.goto(URL + "#dia-3"); await pg.wait_for_timeout(1200)
        # login utilizador (com link direto #dia-3 preservado)
        await pg.fill("input[name=identifier]", "rui"); await pg.fill("input[name=password]", "Natal2026abc")
        await pg.fill("input[name=identifier]", "rui@empresa.pt")
        await pg.click("button[type=submit]"); await pg.wait_for_timeout(2500)
        ok(await pg.locator("[data-testid=grid]").count() == 1, "utilizador encaminhado para o calendário")
        ok(await pg.locator("[data-testid=surprise-modal]").count() == 1, "link direto #dia-3 abre a surpresa após o login")
        await pg.keyboard.press("Escape"); await pg.locator("[data-testid=surprise-modal]").wait_for(state="detached")
        ok(await pg.locator("[data-testid=admin-link]").count() == 0 and await pg.locator("[data-testid=demo-toggle]").count() == 0, "utilizador comum não vê administração nem demo")
        ok(await pg.locator('[data-state="locked"]').count() == 15, "calendário a 9 dez: 15 janelas fechadas (10–24)")
        ok((await pg.inner_text("[data-testid=tag-24]")).lower() == "férias", "dia 24 assinalado como dia de férias")
        ok((await pg.inner_text("[data-testid=tag-5]")).lower() == "sáb" and (await pg.inner_text("[data-testid=tag-6]")).lower() == "dom", "fins de semana assinalados (5 sáb, 6 dom)")
        ok((await pg.inner_text("[data-testid=tag-8]")).lower() == "feriado" and await pg.locator("[data-testid=tag-9]").count() == 0, "feriado assinalado (8 dez) e dia útil sem etiqueta")
        ok(await pg.locator("[data-testid=weekend-note]").count() == 1, "nota sobre fins de semana e feriados")
        st5 = await pg.get_attribute('[data-day="5"]', "data-state"); st8 = await pg.get_attribute('[data-day="8"]', "data-state")
        ok(st5 in ("available", "opened") and st8 in ("available", "opened"), f"fim de semana (5) e feriado (8) que já passaram estão disponíveis ({st5}/{st8})")
        await pg.click('[data-day="9"]'); await pg.wait_for_timeout(1600)
        t9 = (await pg.locator("[data-testid=surprise-modal]").inner_text()).lower()
        ok("9 de dezembro" in t9 and "coisa natalícia na tua secretária" in t9, "abrir a janela de hoje (novo texto do dia 9)")
        await pg.keyboard.press("Escape"); await pg.locator("[data-testid=surprise-modal]").wait_for(state="detached")
        # setas: 1 → 2 → 3 … e nunca para um dia fechado
        await pg.click('[data-day="1"]'); await pg.wait_for_timeout(1300)
        ok((await pg.inner_text("[data-testid=modal-position]")).strip() == "1/24", "dia 1 mostra 1/24")
        ok(await pg.get_by_role("button", name="Dia anterior").is_disabled(), "no dia 1 não há dia anterior")
        seq = []
        for _ in range(10):
            await pg.keyboard.press("ArrowRight"); await pg.wait_for_timeout(700)
            seq.append((await pg.inner_text("[data-testid=modal-position]")).strip())
        ok(seq[:8] == [f"{d}/24" for d in range(2, 10)] and seq[-1] == "9/24", f"setas seguem 2, 3 … 9 e param no último dia desbloqueado ({seq[-3:]})")
        ok(await pg.get_by_role("button", name="Dia seguinte").is_disabled(), "botão «Dia seguinte» desativado antes de um dia fechado (10)")
        await pg.keyboard.press("ArrowLeft"); await pg.wait_for_timeout(700)
        ok((await pg.inner_text("[data-testid=modal-position]")).strip() == "8/24", "seta ← volta ao dia 8")
        await pg.keyboard.press("Escape"); await pg.locator("[data-testid=surprise-modal]").wait_for(state="detached")
        await pg.click('[data-day="20"]'); await pg.wait_for_timeout(500)
        ok("20 de dezembro" in await pg.inner_text("body"), "janela futura mostra quando abre")
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path=SH + "calendar-desktop.png", full_page=True)
        await pg.goto(URL + "#admin"); await pg.wait_for_timeout(1500)
        ok(await pg.locator("[data-testid=overview]").count() == 0, "#admin não abre o painel a utilizadores comuns")
        await pg.reload(); await pg.wait_for_timeout(1500)
        ok(await pg.locator('[data-state="opened"]').count() == 9, "progresso mantém-se após recarregar (conta)")
        await pg.click("[data-testid=logout]"); await pg.wait_for_timeout(1000)
        ok(await pg.locator("[data-testid=login-form]").count() == 1, "terminar sessão volta ao login")
        await pg.goto(URL); await pg.wait_for_timeout(1000)
        ok(await pg.locator("[data-testid=grid]").count() == 0, "após sair, o calendário já não abre")

        # admin
        await pg.fill("input[name=identifier]", "ana"); await pg.fill("input[name=password]", "Segredo12345")
        await pg.click("button[type=submit]"); await pg.wait_for_timeout(2000)
        await pg.click("[data-testid=admin-link]"); await pg.wait_for_timeout(1500)
        ok(await pg.locator("[data-testid=overview]").count() == 1, "admin acede ao painel")
        today_s = await pg.inner_text("[data-testid=stat-today-sessions]"); today_u = await pg.inner_text("[data-testid=stat-today-unique]")
        ok(today_s == "2" and today_u == "2", f"acessos de hoje no painel (Rui e a pessoa registada): {today_s}/{today_u}")
        await pg.screenshot(path=SH + "admin-overview.png", full_page=True)
        await pg.fill("[data-testid=attendance-date]", "2026-12-08"); await pg.wait_for_timeout(800)
        n_entered = await pg.locator("[data-testid=entered] li").count()
        ok(n_entered > 3, f"presenças de 8 dez: {n_entered} pessoas")
        await pg.click("[data-testid=tab-ranking]"); await pg.wait_for_timeout(1200)
        ok(await pg.locator("[data-testid=podium] > div").count() == 3, "classificação: pódio com 3 pessoas")
        first = await pg.locator("tbody tr").first.get_attribute("data-testid")
        ok(first == "rank-rui@empresa.pt", f"Rui (todos os dias + todas as cards) em 1.º ({first})")
        ok((await pg.locator("tbody tr").first.locator("[data-testid=points]").inner_text()) == "18", "Rui com 18 pontos (9 dias + 9 cards)")
        await pg.screenshot(path=SH + "admin-ranking.png", full_page=True)
        await pg.click("[data-testid=only-all-days]"); await pg.wait_for_timeout(300)
        ok(await pg.locator("tbody tr").count() >= 1 and all([(await r.get_attribute("data-testid")) for r in await pg.locator("tbody tr").all()]), "filtro «entraram todos os dias»")
        await pg.click("[data-testid=tab-users]"); await pg.wait_for_timeout(1200)
        ok(await pg.locator("tbody tr").count() == 16, "tabela com 16 contas (inclui a registada)")
        await pg.screenshot(path=SH + "admin-users.png", full_page=True)
        await pg.fill("[data-testid=search]", "marta"); await pg.wait_for_timeout(800)
        ok(await pg.locator("tbody tr").count() == 1, "pesquisa na tabela")
        await pg.fill("[data-testid=search]", ""); await pg.wait_for_timeout(800)
        await pg.select_option("[data-testid=engagement-filter]", "nunca"); await pg.wait_for_timeout(300)
        ok(await pg.locator("tbody tr").count() >= 2 and "Hugo Mendes" in await pg.inner_text("tbody"), "filtro «nunca entrou»")
        await pg.select_option("[data-testid=engagement-filter]", "parou"); await pg.wait_for_timeout(300)
        ok(await pg.locator("tbody tr").count() >= 1, "filtro «deixou de aceder»")
        await pg.select_option("[data-testid=engagement-filter]", ""); await pg.wait_for_timeout(300)
        await pg.locator("[data-testid='row-rui@empresa.pt']").get_by_text("Histórico").click(); await pg.wait_for_timeout(1000)
        ok(await pg.locator("[data-testid=history] li").count() >= 3, "histórico individual")
        await pg.screenshot(path=SH + "admin-history.png")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)
        # criar utilizador pela interface
        await pg.click("[data-testid=new-user]"); await pg.wait_for_timeout(500)
        f = pg.locator("[data-testid=user-form]")
        await f.locator("input").nth(0).fill("Nuno Teste"); await f.locator("input").nth(1).fill("rui@empresa.pt")
        await f.get_by_role("button", name="Criar conta").click(); await pg.wait_for_timeout(700)
        ok("Já existe uma conta com este email" in await f.inner_text(), "duplicado mostrado no formulário")
        await f.locator("input").nth(1).fill("nuno@empresa.pt")
        await f.get_by_role("button", name="Criar conta").click(); await pg.wait_for_timeout(1200)
        ok(await pg.locator("[data-testid='row-nuno@empresa.pt']").count() == 1, "conta criada pela interface")
        await pg.click("[data-testid=tab-requests]"); await pg.wait_for_timeout(800)
        ok("Marta Lopes" in await pg.inner_text("main"), "pedido de recuperação visível no painel")
        await ctx.close()

        # mobile
        for name, vp in [("mobile", (390, 844)), ("tablet", (820, 1180))]:
            ctx = await b.new_context(viewport={"width": vp[0], "height": vp[1]}, is_mobile=name == "mobile", has_touch=True)
            pg = await ctx.new_page(); pg.set_default_timeout(8000); pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(URL); await pg.wait_for_timeout(1200)
            await pg.screenshot(path=SH + f"login-{name}.png", full_page=True)
            await pg.fill("input[name=identifier]", "ana"); await pg.fill("input[name=password]", "Segredo12345")
            await pg.click("button[type=submit]"); await pg.wait_for_timeout(3000)
            sw = await pg.evaluate("document.documentElement.scrollWidth")
            ok(sw <= vp[0], f"{name}: calendário sem scroll horizontal ({sw})")
            await pg.screenshot(path=SH + f"calendar-{name}.png", full_page=True)
            if name == "mobile":
                # janela com muito texto (dia 1) num ecrã pequeno: arrasta-se até ao fim
                await pg.set_viewport_size({"width": 375, "height": 667})
                await pg.locator('[data-day="1"]').click(); await pg.wait_for_timeout(2500)
                m = pg.locator("[data-testid=surprise-modal]")
                top0 = (await m.bounding_box())["y"]
                await pg.mouse.wheel(0, 2000); await pg.wait_for_timeout(800)
                box = await m.bounding_box()
                ok(top0 >= 0 and box["y"] + box["height"] <= 667 + 1 and box["y"] < top0,
                   f"{name}: janela do dia 1 começa visível e deixa arrastar até ao fim (topo {top0:.0f} → {box['y']:.0f})")
                await pg.keyboard.press("Escape"); await pg.wait_for_timeout(800)
                await pg.set_viewport_size({"width": vp[0], "height": vp[1]})
            await pg.click("[data-testid=admin-link]"); await pg.wait_for_timeout(1500)
            sw = await pg.evaluate("document.documentElement.scrollWidth")
            ok(sw <= vp[0], f"{name}: painel sem scroll horizontal ({sw})")
            await pg.screenshot(path=SH + f"admin-{name}.png", full_page=True)
            await ctx.close()

        # configuração inicial
        p2, log2 = start(fresh_db("advento_test_setup"), 3301)
        tok = re.search(r"uso único\): (\S+)", log2).group(1)
        ctx = await b.new_context(viewport={"width": 1440, "height": 900}); pg = await ctx.new_page()
        await pg.goto("http://localhost:3301/"); await pg.wait_for_timeout(1200)
        ok(await pg.locator("[data-testid=setup-form]").count() == 1, "primeiro arranque mostra a configuração inicial")
        await pg.screenshot(path=SH + "setup.png")
        inputs = pg.locator("[data-testid=setup-form] input")
        vals = [tok, "Admin Teste", "admin@empresa.pt", "", "Segredo12345", "Segredo12345"]
        for i, v in enumerate(vals):
            await inputs.nth(i).fill(v)
        await pg.get_by_role("button", name="Criar conta de administrador").click(); await pg.wait_for_timeout(2500)
        ok(await pg.locator("[data-testid=admin-link]").count() == 1, "configuração inicial pela interface cria o admin e entra")
        await ctx.close(); p2.send_signal(signal.SIGTERM)
        ok(not errs, f"sem erros JavaScript {errs[:2]}")
        await b.close()

asyncio.run(main())
p.send_signal(signal.SIGTERM)
fails = [m for c, m in results if not c]
print(f"\n{len(results) - len(fails)}/{len(results)} testes passaram")
sys.exit(1 if fails else 0)
