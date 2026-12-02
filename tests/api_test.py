"""Testes de segurança, níveis de acesso, registo de entradas e persistência (API)."""
import os, re, subprocess, sys, time, signal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _pg import connect, fresh_db
import requests

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DBURL = fresh_db("advento_test_api")
PORT = 3200
BASE = f"http://localhost:{PORT}/api"
FAKE_NOW = "2026-12-09T10:00:00Z"  # 9 de dezembro, 10:00 em Lisboa

results = []
def ok(cond, msg):
    results.append((bool(cond), msg))
    print(("PASS " if cond else "FAIL ") + msg, flush=True)

def start():
    env = dict(os.environ, DATABASE_URL=DBURL, PORT=str(PORT), APP_FAKE_NOW=FAKE_NOW, NODE_ENV="development")
    p = subprocess.Popen(["node", "build/index.js"], cwd=APP, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    out = ""
    t0 = time.time()
    while time.time() - t0 < 10:
        line = p.stdout.readline()
        out += line
        if "a correr" in line:
            break
    return p, out

def stop(p):
    p.send_signal(signal.SIGTERM); p.wait(5)

def S():
    s = requests.Session()
    s.headers["Origin"] = f"http://localhost:{PORT}"
    return s

p, log = start()
token = re.search(r"Código de configuração \(uso único\): (\S+)", log)
ok(token, "código de configuração gerado no arranque e escrito apenas no registo do servidor")
token = token.group(1)

anon = S()
ok(anon.get(f"{BASE}/calendar").status_code == 401, "sem sessão: calendário recusado (401)")
ok(anon.get(f"{BASE}/admin/overview").status_code == 401, "sem sessão: admin recusado (401)")
ok(anon.post(f"{BASE}/checkin", json={}).status_code == 401, "sem sessão: check-in recusado (401)")
ok(anon.get(f"{BASE}/setup/status").json()["needsSetup"] is True, "configuração inicial pendente")
ok(anon.post(f"{BASE}/auth/login", json={"identifier": "admin", "password": "admin"}).status_code == 401, "não existem credenciais pré-definidas (admin/admin)")

r = anon.post(f"{BASE}/setup", json={"token": "errado", "name": "Ana", "email": "ana@empresa.pt", "password": "Segredo12345"})
ok(r.status_code == 403, "configuração com código errado recusada")
admin = S()
r = admin.post(f"{BASE}/setup", json={"token": token, "name": "Ana Admin", "email": "ana@empresa.pt", "username": "ana", "password": "Segredo12345"})
ok(r.status_code == 201 and r.json()["user"]["role"] == "admin", "primeiro administrador criado com o código")
r = anon.post(f"{BASE}/setup", json={"token": token, "name": "Intruso", "email": "x@x.pt", "password": "Segredo12345"})
ok(r.status_code == 409, "configuração inicial não pode ser repetida")

# ---- gestão de contas
def create(name, email, pw="Natal2026abc", username=None, role="user"):
    return admin.post(f"{BASE}/admin/users", json={"name": name, "email": email, "username": username, "password": pw, "role": role})
ok(create("Rui Costa", "rui@empresa.pt", username="rui").status_code == 201, "admin cria utilizador")
ok(create("Marta Lopes", "marta@empresa.pt").status_code == 201, "admin cria 2.º utilizador")
ok(create("João Reis", "joao@empresa.pt").status_code == 201, "admin cria 3.º utilizador")
ok(create("Outro Rui", "RUI@empresa.pt").status_code == 409, "email duplicado recusado (sem distinguir maiúsculas)")
ok(create("Outro", "outro@empresa.pt", username="RUI").status_code == 409, "nome de utilizador duplicado recusado")
ok(create("Fraco", "fraco@empresa.pt", pw="curta").status_code == 400, "palavra-passe fraca recusada no servidor")
ok(create("Mau", "isto-nao-e-email").status_code == 400, "email inválido recusado no servidor")
ok(admin.post(f"{BASE}/admin/users", json={"name": "X", "email": "y@y.pt", "password": "Natal2026abc", "role": "root"}).status_code == 400, "perfil inválido recusado")

con = connect(DBURL)
hashes = [r[0] for r in con.execute("select password_hash from users")]
ok(all(h.startswith("scrypt$") for h in hashes) and not any("Natal2026abc" in h for h in hashes), "palavras-passe guardadas com hash scrypt (sem texto simples)")

# ---- login
u1 = S()
r1 = u1.post(f"{BASE}/auth/login", json={"identifier": "nao@existe.pt", "password": "qualquer1234"})
r2 = u1.post(f"{BASE}/auth/login", json={"identifier": "rui@empresa.pt", "password": "errada12345"})
ok(r1.status_code == 401 and r2.status_code == 401 and r1.json()["error"] == r2.json()["error"], "erro de login genérico (não revela se a conta existe)")
r = u1.post(f"{BASE}/auth/login", json={"identifier": "rui", "password": "Natal2026abc"})
ok(r.status_code == 200, "login com nome de utilizador")
cookie = u1.cookies.get("advento_sid")
sc = r.headers.get("set-cookie", "")
ok("HttpOnly" in sc and "SameSite=Lax" in sc, "cookie de sessão httpOnly + SameSite")
ok(cookie and not con.execute("select 1 from sessions where id = %s", (cookie,)).fetchone(), "token de sessão não é guardado em claro na base de dados")

# ---- permissões
ok(u1.get(f"{BASE}/admin/overview").status_code == 403, "utilizador comum não acede ao dashboard (403)")
ok(u1.get(f"{BASE}/admin/users").status_code == 403, "utilizador comum não lista utilizadores (403)")
ok(u1.post(f"{BASE}/admin/users", json={"name": "Hack", "email": "h@h.pt", "password": "Natal2026abc", "role": "admin"}).status_code == 403, "utilizador comum não cria contas (403)")
ok(u1.delete(f"{BASE}/admin/users/1").status_code == 403, "utilizador comum não elimina contas (403)")

# ---- calendário controlado pelo servidor (9 dez)
cal = u1.get(f"{BASE}/calendar?demo=1").json()
avail = [d for d in cal["doors"] if d["state"] != "locked"]
locked = [d for d in cal["doors"] if d["state"] == "locked"]
ok(cal["today"] == "2026-12-09" and cal["adventDay"] == 9, "servidor sabe que hoje é o dia 9 do advento")
ok(len(avail) == 9 and all("surprise" in d for d in avail), "dias 1–9 disponíveis com conteúdo")
ok(len(locked) == 15 and not any("surprise" in d for d in locked), "dias 10–24 fechados SEM conteúdo enviado (nem com ?demo=1)")
ok(u1.post(f"{BASE}/doors/9/open", json={}).status_code == 200, "abrir janela de hoje")
ok(u1.post(f"{BASE}/doors/12/open", json={"demo": True}).status_code == 403, "utilizador não abre janela futura, mesmo a pedir demo")
ok(admin.post(f"{BASE}/doors/12/open", json={"demo": True}).status_code == 200, "admin pode abrir janela futura em modo demo")
ok(sum(1 for d in u1.get(f"{BASE}/calendar").json()["doors"] if d["state"] == "opened") == 1, "progresso guardado por utilizador")

# ---- check-in
c1 = u1.post(f"{BASE}/checkin", json={}).json()
c2 = u1.post(f"{BASE}/checkin", json={}).json()
ok(c1["recorded"] and not c2["recorded"], "check-in registado; recarregar a página não duplica")
ok(c1["date"] == "2026-12-09" and c1["adventDay"] == 9 and re.match(r"\d\d:\d\d:\d\d", c1["time"]), "check-in guarda data, hora e dia do advento")
u1b = S(); u1b.post(f"{BASE}/auth/login", json={"identifier": "rui@empresa.pt", "password": "Natal2026abc"})
u1b.post(f"{BASE}/checkin", json={})
u2 = S(); u2.post(f"{BASE}/auth/login", json={"identifier": "marta@empresa.pt", "password": "Natal2026abc"})
u2.post(f"{BASE}/checkin", json={})
admin.post(f"{BASE}/checkin", json={})
ov = admin.get(f"{BASE}/admin/overview").json()
st = ov["stats"]
ok(st["accessesToday"] == 3 and st["uniqueToday"] == 2, f"hoje: 3 sessões, 2 pessoas diferentes (admin não conta) → {st['accessesToday']}/{st['uniqueToday']}")
ok(st["totalUsers"] == 3 and st["everAccessed"] == 2 and st["activeUsers"] == 3, "totais: 3 registados, 2 já acederam, 3 ativos")
entered = {e["email"] for e in ov["attendance"]["entered"]}
missing = {e["email"] for e in ov["attendance"]["missing"]}
ok(entered == {"rui@empresa.pt", "marta@empresa.pt"} and missing == {"joao@empresa.pt"}, "quem entrou / quem ainda não entrou")
d9 = [d for d in ov["daily"] if d["date"] == "2026-12-09"][0]
ok(d9["uniqueUsers"] == 2 and d9["sessions"] == 3, "série diária distingue únicos de sessões")
users = admin.get(f"{BASE}/admin/users").json()["users"]
rui = [u for u in users if u["email"] == "rui@empresa.pt"][0]
ok(rui["totalAccesses"] == 2 and rui["lastAccessDate"] == "2026-12-09" and rui["engagement"] in ("regular", "ocasional"), "tabela: último acesso, total e participação")
ok([u["email"] for u in admin.get(f"{BASE}/admin/users", params={"q": "mar"}).json()["users"]] == ["marta@empresa.pt"], "pesquisa de utilizadores")
ok(admin.get(f"{BASE}/admin/users", params={"q": "' OR 1=1 --"}).json()["users"] == [], "pesquisa resistente a injeção SQL")
hist = admin.get(f"{BASE}/admin/users/{rui['id']}/history").json()
ok(len(hist["entries"]) == 2 and hist["openedDoors"] == [9], "histórico individual")
ok(admin.get(f"{BASE}/admin/overview", params={"date": "2026-12-08"}).json()["attendance"]["entered"] == [], "filtro por data (8 dez: ninguém)")

# ---- classificação por pontos
rk = admin.get(f"{BASE}/admin/ranking").json()
by = {r["email"]: r for r in rk["rows"]}
ok(rk["elapsedDays"] == 9 and rk["maxPoints"] == 18, "classificação: 9 dias decorridos, máximo 18 pontos")
ok("ana@empresa.pt" not in by, "administradores fora da classificação")
ok(by["rui@empresa.pt"]["points"] == 2 and by["rui@empresa.pt"]["entries"] == 1 and by["rui@empresa.pt"]["cards"] == 1,
   "Rui: 1 ponto por entrar (2 sessões no mesmo dia contam 1) + 1 ponto pela card = 2")
ok(by["marta@empresa.pt"]["points"] == 1, "Marta: entrou sem abrir card = 1 ponto")
ok(by["joao@empresa.pt"]["points"] == 0, "João: não entrou = 0 pontos")
ok([r["rank"] for r in rk["rows"]] == [1, 2, 3], "ordenação por pontos")
joao = by["joao@empresa.pt"]["id"]
for d in range(1, 10):
    con.execute("insert into access_log (user_id, session_id, date, time, advent_day, created_at) values (%s,%s,%s,%s,%s,%s)",
                (joao, f"t-{d}", f"2026-12-{d:02d}", "09:00:00", d, "x"))
for d in (1, 2, 3):
    con.execute("insert into door_opens (user_id, day, opened_at) values (%s,%s,%s)", (joao, d, "x"))
con.execute("insert into access_log (user_id, session_id, date, time, advent_day, created_at) values (%s,%s,%s,%s,%s,%s)",
            (joao, "t-nov", "2026-11-30", "09:00:00", None, "x"))
con.commit()
rk = admin.get(f"{BASE}/admin/ranking").json(); by = {r["email"]: r for r in rk["rows"]}
j = by["joao@empresa.pt"]
ok(j["points"] == 12 and j["rank"] == 1 and j["allDays"], "9 dias + 3 cards = 12 pontos, 1.º lugar, «todos os dias» (entradas fora do advento não contam)")
ok([d["day"] for d in j["days"] if d["entered"] and d["card"]] == [1, 2, 3], "detalhe dia a dia (entrou + card)")
ok(not by["rui@empresa.pt"]["allDays"], "quem falhou dias não aparece como «todos os dias»")
con.execute("insert into door_opens (user_id, day, opened_at) values (%s,%s,%s)", (by["marta@empresa.pt"]["id"], 1, "x")); con.commit()
rk = admin.get(f"{BASE}/admin/ranking").json()
ok([r["rank"] for r in rk["rows"]][1:] == [2, 2], "empate partilha a posição (2, 2)")
csv = admin.get(f"{BASE}/admin/export/ranking.csv")
ok(csv.status_code == 200 and "Pontos" in csv.text and "João Reis" in csv.text, "exportação CSV da classificação")
ok(u1.get(f"{BASE}/admin/ranking").status_code == 403, "utilizador comum não vê a classificação (403)")

# ---- «Reiniciar» fecha as janelas no ecrã mas não apaga pontos
pts_before = {r["email"]: r["points"] for r in admin.get(f"{BASE}/admin/ranking").json()["rows"]}["rui@empresa.pt"]
ok(u1.delete(f"{BASE}/progress").status_code == 403, "colaborador não pode reiniciar (403)")
ok(any(d["state"] == "opened" for d in u1.get(f"{BASE}/calendar").json()["doors"]), "o histórico do colaborador mantém-se")
admin.post(f"{BASE}/doors/1/open", json={})
ok(admin.delete(f"{BASE}/progress").status_code == 200, "administrador pode reiniciar")
ok(all(d["state"] != "opened" for d in admin.get(f"{BASE}/calendar").json()["doors"]), "depois de reiniciar, as janelas do administrador aparecem fechadas")
pts_after = {r["email"]: r["points"] for r in admin.get(f"{BASE}/admin/ranking").json()["rows"]}["rui@empresa.pt"]
ok(pts_after == pts_before, f"a classificação não muda ({pts_before} → {pts_after})")

# ---- ativar/desativar não apaga o nome de utilizador
rid = [u for u in admin.get(f"{BASE}/admin/users").json()["users"] if u["email"] == "rui@empresa.pt"][0]["id"]
admin.patch(f"{BASE}/admin/users/{rid}", json={"active": False}); admin.patch(f"{BASE}/admin/users/{rid}", json={"active": True})
ok(con.execute("select username from users where id = %s", (rid,)).fetchone()[0] == "rui", "desativar e reativar mantém o nome de utilizador")

# ---- exportação CSV protegida contra fórmulas
admin.post(f"{BASE}/admin/users", json={"name": "=HYPERLINK(1)", "email": "formula@empresa.pt", "password": "Natal2026abc"})
csvtxt = admin.get(f"{BASE}/admin/export/ranking.csv").text
ok("\"'=HYPERLINK(1)\"" in csvtxt, "CSV: nomes que começam por = são exportados como texto")

# ---- desativar / palavra-passe / eliminar
marta_id = [u for u in users if u["email"] == "marta@empresa.pt"][0]["id"]
ok(admin.patch(f"{BASE}/admin/users/{marta_id}", json={"active": False}).status_code == 200, "desativar conta")
ok(u2.get(f"{BASE}/calendar").status_code == 401, "conta desativada perde a sessão imediatamente")
r = S().post(f"{BASE}/auth/login", json={"identifier": "marta@empresa.pt", "password": "Natal2026abc"})
ok(r.status_code == 403 and "desativada" in r.json()["error"], "conta desativada não consegue entrar")
admin.patch(f"{BASE}/admin/users/{marta_id}", json={"active": True})
ok(admin.put(f"{BASE}/admin/users/{rui['id']}/password", json={"password": "NovaSenha2027"}).status_code == 200, "admin define nova palavra-passe")
ok(u1.get(f"{BASE}/calendar").status_code == 401, "sessões antigas terminam após mudança de palavra-passe")
ok(S().post(f"{BASE}/auth/login", json={"identifier": "rui", "password": "NovaSenha2027"}).status_code == 200, "nova palavra-passe funciona")
admin_id = 1
ok(admin.patch(f"{BASE}/admin/users/{admin_id}", json={"active": False}).status_code == 400, "admin não se pode desativar a si próprio")
ok(admin.delete(f"{BASE}/admin/users/{admin_id}").status_code == 400, "admin não se pode eliminar a si próprio")
ok(admin.patch(f"{BASE}/admin/users/{rui['id']}", json={"email": "marta@empresa.pt"}).status_code == 409, "editar para email já usado é recusado")

# ---- recuperar palavra-passe
a = anon.post(f"{BASE}/auth/forgot", json={"identifier": "joao@empresa.pt"}).json()
b = anon.post(f"{BASE}/auth/forgot", json={"identifier": "ninguem@empresa.pt"}).json()
ok(a == b, "pedido de recuperação: mesma resposta exista ou não a conta")
reqs = admin.get(f"{BASE}/admin/reset-requests").json()["requests"]
ok(len(reqs) == 1 and reqs[0]["email"] == "joao@empresa.pt", "pedido aparece no painel do administrador")

# ---- CSRF e força bruta
evil = requests.post(f"{BASE}/checkin", json={}, cookies={"advento_sid": admin.cookies.get("advento_sid")}, headers={"Origin": "https://site-malicioso.example"})
ok(evil.status_code == 403, "pedido de outra origem bloqueado (CSRF)")
form = admin.post(f"{BASE}/admin/users", data="name=x", headers={"Content-Type": "application/x-www-form-urlencoded"})
ok(form.status_code == 415, "pedidos não-JSON recusados")
codes = [S().post(f"{BASE}/auth/login", json={"identifier": "joao@empresa.pt", "password": f"errada{i}xxxx"}).status_code for i in range(9)]
ok(codes[-1] == 429, f"força bruta travada após 8 tentativas ({codes[-3:]})")
ok(S().post(f"{BASE}/auth/login", json={"identifier": "joao@empresa.pt", "password": "Natal2026abc"}).status_code == 429, "conta bloqueada temporariamente mesmo com a palavra-passe certa")
ok(S().post(f"{BASE}/auth/login", json={"identifier": "rui", "password": "NovaSenha2027"}).status_code == 200,
   "os enganos de um colega não bloqueiam outra pessoa no mesmo IP (escritório/VPN)")

# ---- registo próprio dos colaboradores
st = anon.get(f"{BASE}/setup/status").json()
ok(st.get("signupEnabled") is True, "registo aberto anunciado no arranque")
nova = S()
r = nova.post(f"{BASE}/auth/register", json={"name": "Nova Pessoa", "email": "Nova@Empresa.pt", "password": "Natal2026abc", "role": "admin"})
ok(r.status_code == 201 and r.json()["user"]["role"] == "user", "registo cria conta SEMPRE como colaborador (ignora pedido de admin)")
ok(nova.get(f"{BASE}/calendar").status_code == 200, "após o registo já tem sessão e abre o calendário")
ok(nova.get(f"{BASE}/admin/overview").status_code == 403, "conta registada não acede à administração")
ok(S().post(f"{BASE}/auth/register", json={"name": "Outra", "email": "nova@empresa.pt", "password": "Natal2026abc"}).status_code == 409, "registo com email já existente é recusado")
ok(S().post(f"{BASE}/auth/register", json={"name": "Fraca", "email": "fraca@empresa.pt", "password": "curta"}).status_code == 400, "registo com palavra-passe fraca é recusado")
ok(S().post(f"{BASE}/auth/login", json={"identifier": "nova@empresa.pt", "password": "Natal2026abc"}).status_code == 200, "conta registada faz login")
row = [u for u in admin.get(f"{BASE}/admin/users").json()["users"] if u["email"] == "nova@empresa.pt"][0]
ok(row["selfRegistered"] is True and row["role"] == "user", "painel identifica «registo próprio»")
ok(admin.patch(f"{BASE}/admin/users/{row['id']}", json={"role": "admin"}).status_code == 200, "admin promove colaborador a administrador")
ok(nova.get(f"{BASE}/calendar").status_code == 401, "ao mudar o perfil, a sessão antiga termina")
nova2 = S(); nova2.post(f"{BASE}/auth/login", json={"identifier": "nova@empresa.pt", "password": "Natal2026abc"})
ok(nova2.get(f"{BASE}/admin/overview").status_code == 200, "na entrada seguinte já é administrador")
admin.patch(f"{BASE}/admin/users/{row['id']}", json={"role": "user"})
nova3 = S(); nova3.post(f"{BASE}/auth/login", json={"identifier": "nova@empresa.pt", "password": "Natal2026abc"})
ok(nova3.get(f"{BASE}/admin/overview").status_code == 403, "admin volta a pô-lo como colaborador")

# ---- persistência: reiniciar o servidor
joao_id = [u for u in users if u["email"] == "joao@empresa.pt"][0]["id"]
ok(admin.delete(f"{BASE}/admin/users/{joao_id}").status_code == 200, "eliminar conta")
before = admin.get(f"{BASE}/admin/overview").json()["stats"]
stop(p)
p, log2 = start()
ok("Código de configuração" not in log2, "após reiniciar não volta a pedir configuração inicial")
after = admin.get(f"{BASE}/admin/overview")
ok(after.status_code == 200, "sessão do admin continua válida após reinício")
ok(after.json()["stats"] == before, "dados e registos de acesso mantêm-se após reinício")
ok(S().post(f"{BASE}/auth/login", json={"identifier": "rui", "password": "NovaSenha2027"}).status_code == 200, "contas mantêm-se após reinício")
ok(admin.post(f"{BASE}/auth/logout", json={}).status_code == 200 and admin.get(f"{BASE}/auth/me").status_code == 401, "terminar sessão invalida o cookie no servidor")

stop(p)
fails = [m for c, m in results if not c]
print(f"\n{len(results) - len(fails)}/{len(results)} testes passaram")
sys.exit(1 if fails else 0)
