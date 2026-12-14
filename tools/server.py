"""Forma — postavljanje i održavanje servera (Supabase), bez Supabase CLI.

Privatno (nije u repozitorijumu), folder %USERPROFILE%\\.forma\\:
  supabase-token.txt  lični pristupni token (Account → Access Tokens) — nikad se ne ispisuje
  server.json         ref projekta, šifra baze, VAPID ključevi, tajna za okidače
  nalog.txt           privremena šifra (pravi je setup / password)

Komande:
  py tools/server.py create            napravi novi Supabase projekat „Forma" (Frankfurt)
  py tools/server.py setup <ime>       sve: šema, tajne, funkcija, cron, nalog, js/config.js
  py tools/server.py deploy            samo funkcija „forma"
  py tools/server.py schema            samo šema baze (bezbedno ponoviti, podaci ostaju)
  py tools/server.py users             spisak naloga
  py tools/server.py password <ime>    nova privremena šifra
  py tools/server.py tick              ručno pokreni minutnu proveru
  py tools/server.py logs              poslednji zapisi funkcije
  py tools/server.py sql "<upit>"      SQL upit
"""
import base64, json, os, pathlib, re, secrets, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request, uuid

sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
PRIV = pathlib.Path(os.environ['USERPROFILE']) / '.forma'
STATE_FILE = PRIV / 'server.json'
API = 'https://api.supabase.com/v1'
APP_URL = 'https://tr1fa.github.io/Forma/'
UA = 'forma-setup/1.0'
FN = 'forma'
WORDS = ['sunce', 'reka', 'planina', 'jabuka', 'zvezda', 'oblak', 'lipa', 'more', 'kruska', 'breza', 'leptir', 'vetar']
DOMAINS = ['nalog.forma', 'forma.example.com', 'example.com']


def token():
    for f in (PRIV / 'supabase-token.txt', PRIV.parent / '.tabledata' / 'supabase-token.txt'):
        if f.exists():
            return f.read_text(encoding='utf-8-sig').strip()
    sys.exit('Nema tokena: napravi ga na supabase.com → Account → Access Tokens i sačuvaj u ' + str(PRIV / 'supabase-token.txt'))


def state():
    return json.loads(STATE_FILE.read_text(encoding='utf-8')) if STATE_FILE.exists() else {}


def save_state(s):
    PRIV.mkdir(exist_ok=True)
    STATE_FILE.write_text(json.dumps(s, indent=2, ensure_ascii=False), encoding='utf-8')


def http(method, url, body=None, headers=None, raw=None):
    h = {'User-Agent': UA, **(headers or {})}
    data = raw
    if body is not None:
        data = json.dumps(body).encode()
        h['Content-Type'] = 'application/json'
    req = urllib.request.Request(url, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            t = r.read().decode('utf-8', 'replace')
            return r.status, (json.loads(t) if t.strip().startswith(('{', '[')) else t)
    except urllib.error.HTTPError as e:
        t = e.read().decode('utf-8', 'replace')
        try:
            return e.code, json.loads(t)
        except Exception:
            return e.code, t


def mgmt(method, path, body=None, ok=(200, 201, 204)):
    st, res = http(method, API + path, body, {'Authorization': 'Bearer ' + token()})
    if st not in ok:
        raise RuntimeError(f'{method} {path} → {st}: {str(res)[:400]}')
    return res


def sql(q):
    return mgmt('POST', f'/projects/{state()["ref"]}/database/query', {'query': q})


def lit(s):
    return "'" + str(s).replace("'", "''") + "'"


def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def slug(name):
    n = name.strip().lower().replace('đ', 'dj')
    n = unicodedata.normalize('NFD', n)
    return ''.join(c for c in n if 'a' <= c <= 'z' or '0' <= c <= '9')


# ------------------------------------------------------------------ projekat
def create():
    s = state()
    if s.get('ref'):
        print('Projekat već postoji:', s['ref'])
        return
    orgs = mgmt('GET', '/organizations')
    if len(orgs) != 1:
        sys.exit('Više organizacija — upiši "org" u ' + str(STATE_FILE))
    s['db_pass'] = secrets.token_urlsafe(24)
    p = mgmt('POST', '/projects', {'name': 'Forma', 'organization_id': orgs[0]['id'], 'db_pass': s['db_pass'],
                                   'region': 'eu-central-1', 'plan': 'free'})
    s['ref'] = p.get('id') or p.get('ref')
    save_state(s)
    print('Napravljen projekat Forma:', s['ref'], p.get('region'), p.get('status'))


def wait_healthy(ref):
    for _ in range(90):
        p = mgmt('GET', f'/projects/{ref}')
        if p.get('status') == 'ACTIVE_HEALTHY':
            return
        print('  projekat:', p.get('status'), '— čekam…')
        time.sleep(10)
    sys.exit('Projekat nije spreman.')


def api_keys(ref):
    keys = mgmt('GET', f'/projects/{ref}/api-keys?reveal=true')

    def pick(types, names):
        for k in keys:
            v = k.get('api_key') or ''
            if (k.get('type') in types or k.get('name') in names) and v and '·' not in v and '*' not in v:
                return v
        return None
    client = pick(('publishable',), ()) or pick((), ('anon',))
    server = pick(('secret',), ()) or pick((), ('service_role',))
    if not client or not server:
        sys.exit('Nisam dobio API ključeve projekta.')
    return client, server


def auth_headers(key):
    h = {'apikey': key}
    if not key.startswith('sb_'):
        h['Authorization'] = 'Bearer ' + key
    return h


# ------------------------------------------------------------------ funkcija
def bundle():
    d = ROOT / 'supabase' / 'functions' / FN
    wp = (d / 'webpush.ts').read_text(encoding='utf-8')
    idx = (d / 'index.ts').read_text(encoding='utf-8')
    idx = '\n'.join(l for l in idx.splitlines() if not l.startswith('import { send') or './webpush.ts' not in l)
    return f'// GENERISANO iz webpush.ts + index.ts (tools/server.py)\n{wp}\n{idx}\n'


def deploy(ref):
    src = bundle().encode('utf-8')
    meta = json.dumps({'entrypoint_path': 'index.ts', 'name': FN, 'verify_jwt': False})
    b = '----forma' + uuid.uuid4().hex
    body = (f'--{b}\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n{meta}\r\n'
            f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="index.ts"\r\nContent-Type: application/typescript\r\n\r\n').encode() + src + f'\r\n--{b}--\r\n'.encode()
    st, res = http('POST', f'{API}/projects/{ref}/functions/deploy?slug={FN}', raw=body,
                   headers={'Authorization': 'Bearer ' + token(), 'Content-Type': f'multipart/form-data; boundary={b}'})
    if st not in (200, 201):
        sys.exit(f'Deploy funkcije nije uspeo: {st} {str(res)[:400]}')
    print(f'  funkcija {FN}:', res.get('status', 'ok'), 'v', res.get('version', '?'))


# ------------------------------------------------------------------ nalog
def new_password():
    return f'{secrets.choice(WORDS)}-{secrets.randbelow(9000) + 1000}'


def ensure_user(s, url, key, name, reset=False):
    st, res = http('GET', f'{url}/auth/v1/admin/users?per_page=200', headers=auth_headers(key))
    if st != 200:
        sys.exit(f'auth users: {st} {str(res)[:300]}')
    users = {u['email']: u for u in (res.get('users', res) if isinstance(res, dict) else res)}
    sl = slug(name)
    domains = [s['domain']] if s.get('domain') else DOMAINS
    u = next((users[f'{sl}@{d}'] for d in domains if f'{sl}@{d}' in users), None)
    pw = None
    if not u:
        pw = new_password()
        for d in domains:
            st, res = http('POST', f'{url}/auth/v1/admin/users', {'email': f'{sl}@{d}', 'password': pw, 'email_confirm': True,
                                                                 'user_metadata': {'name': name, 'must_change': True}}, auth_headers(key))
            if st in (200, 201):
                u = res.get('user', res)
                if not s.get('domain'):
                    s['domain'] = d
                    save_state(s)
                break
            print(f'  {name}: {d} → {st} {str(res)[:160]}')
        if not u:
            sys.exit('Nalog nije napravljen.')
        print(f'  novi nalog: {name}')
    elif reset:
        pw = new_password()
        st, res = http('PUT', f'{url}/auth/v1/admin/users/{u["id"]}', {'password': pw, 'user_metadata': {'name': name, 'must_change': True}}, auth_headers(key))
        if st != 200:
            sys.exit(f'Šifra nije promenjena: {st} {res}')
        print(f'  nova privremena šifra: {name}')
    sql(f"insert into public.members (id, name) values ({lit(u['id'])}, {lit(name)}) on conflict (id) do update set name = excluded.name")
    if pw:
        (PRIV / 'nalog.txt').write_text(f'Forma — {APP_URL}\nIme: {name}\nPrivremena šifra (menja se pri prvoj prijavi): {pw}\n', encoding='utf-8')
        print(f'  šifra: {PRIV / "nalog.txt"}')


# ------------------------------------------------------------------ setup
def setup(name):
    PRIV.mkdir(exist_ok=True)
    s = state()
    ref = s.get('ref') or sys.exit('Prvo: py tools/server.py create')
    wait_healthy(ref)
    url = f'https://{ref}.supabase.co'
    client_key, server_key = api_keys(ref)
    if 'vapid_private' not in s:
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.hazmat.primitives import serialization
        k = ec.generate_private_key(ec.SECP256R1())
        s['vapid_private'] = b64u(k.private_numbers().private_value.to_bytes(32, 'big'))
        s['vapid_public'] = b64u(k.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint))
    s.setdefault('push_secret', secrets.token_urlsafe(32))
    save_state(s)

    print('1/7 šema baze')
    sql((ROOT / 'supabase' / 'schema.sql').read_text(encoding='utf-8'))
    fn_url = f'{url}/functions/v1/{FN}'
    sql(f"insert into public.app_secrets (name, value) values ('fn_url', {lit(fn_url)}), ('push_secret', {lit(s['push_secret'])}) "
        f"on conflict (name) do update set value = excluded.value")

    print('2/7 tajne funkcije')
    mgmt('POST', f'/projects/{ref}/secrets', [
        {'name': 'FORMA_SERVICE_KEY', 'value': server_key}, {'name': 'FORMA_PUSH_SECRET', 'value': s['push_secret']},
        {'name': 'FORMA_VAPID_PUBLIC', 'value': s['vapid_public']}, {'name': 'FORMA_VAPID_PRIVATE', 'value': s['vapid_private']},
        {'name': 'FORMA_APP_URL', 'value': APP_URL}])

    print('3/7 funkcija')
    deploy(ref)

    print('4/7 minutna provera (pg_cron)')
    try:
        sql('create extension if not exists pg_cron with schema pg_catalog')
    except RuntimeError:
        sql('create extension if not exists pg_cron')
    sql("select cron.unschedule(jobid) from cron.job where jobname = 'forma-tick'")
    sql("""select cron.schedule('forma-tick', '* * * * *', $job$
      select net.http_post(
        url := (select value from public.app_secrets where name = 'fn_url'),
        body := '{"type":"tick"}'::jsonb,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-forma-secret', (select value from public.app_secrets where name = 'push_secret')),
        timeout_milliseconds := 8000)
    $job$)""")

    print('5/7 prijava: bez javne registracije')
    try:
        mgmt('PATCH', f'/projects/{ref}/config/auth', {'disable_signup': True, 'site_url': APP_URL, 'password_min_length': 8})
    except RuntimeError as e:
        print('  upozorenje:', e)

    print('6/7 nalog')
    ensure_user(s, url, server_key, name)

    print('7/7 js/config.js')
    (ROOT / 'js' / 'config.js').write_text(
        '// Javne vrednosti za vezu sa serverom (bezbedno za javni repozitorijum: podatke štite nalog i pravila u bazi).\n'
        f'export const CLOUD = {json.dumps({"url": url, "key": client_key, "vapid": s["vapid_public"], "domain": s["domain"], "fn": FN}, indent=2)};\n',
        encoding='utf-8')
    save_state(s)
    print('Gotovo.')


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'create':
        return create()
    if cmd == 'setup':
        return setup(sys.argv[2]) if len(sys.argv) > 2 else sys.exit('Upotreba: py tools/server.py setup <ime>')
    s = state()
    if not s.get('ref'):
        sys.exit('Prvo: py tools/server.py create')
    url = f'https://{s["ref"]}.supabase.co'
    if cmd == 'deploy':
        deploy(s['ref'])
    elif cmd == 'schema':
        sql((ROOT / 'supabase' / 'schema.sql').read_text(encoding='utf-8'))
        print('Šema baze je ažurirana.')
    elif cmd == 'users':
        for r in sql('select m.name, m.last_seen, (select count(*) from public.push_subs p where p.user_id = m.id) as uredjaja, '
                     '(select count(*) from public.days d where d.user_id = m.id) as dana from public.members m order by m.created_at'):
            print(f"  {r['name']:<12} dana: {r['dana']}  uređaja: {r['uredjaja']}  poslednji put: {r['last_seen'] or '-'}")
    elif cmd == 'password' and len(sys.argv) > 2:
        ensure_user(s, url, api_keys(s['ref'])[1], sys.argv[2], reset=True)
    elif cmd == 'tick':
        print(http('POST', f'{url}/functions/v1/{FN}', {'type': 'tick'}, {'x-forma-secret': s['push_secret']}))
    elif cmd == 'logs':
        q = "select timestamp, event_message from logs where event_message like '%/functions/v1/%' order by timestamp desc limit 40"
        now = time.time()
        iso = lambda t: time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(t))
        res = mgmt('GET', f'/projects/{s["ref"]}/analytics/endpoints/logs?sql={urllib.parse.quote(q)}&iso_timestamp_start={iso(now - 3600 * 6)}&iso_timestamp_end={iso(now + 60)}')
        for r in reversed(res.get('result', [])):
            print(str(r['timestamp'])[:19], re.sub(r'(t=[0-9a-f]{6})[0-9a-f]+', lambda m: m.group(1) + '…', r['event_message'])[:300])
    elif cmd == 'sql' and len(sys.argv) > 2:
        print(json.dumps(sql(sys.argv[2]), indent=1, ensure_ascii=False, default=str))
    else:
        print(__doc__)


if __name__ == '__main__':
    main()
