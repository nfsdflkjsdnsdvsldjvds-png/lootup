"""The database of the game: who owns which gifts and how much BRPT. All SQL is in this file.

Now it is SQLite, one file on the disk of the server: LOOTUP_DB, or data/lootup.db next to this program. The file is not encrypted and is never committed.
Neon (Postgres) is planned. The tables and queries are written so that both understand them; only what is marked "SQLite only" has to change, and the ? in the queries.

core.js counts with one object per player. Here its balance, gifts and item counter have their own columns and rows, everything else is JSON in players.rest.
"""
import json, os, sqlite3, time
from contextlib import contextmanager

VERSION = 1
TABLES = '''
CREATE TABLE IF NOT EXISTS players (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  username     TEXT NOT NULL DEFAULT '',
  lang         TEXT NOT NULL DEFAULT 'en',
  balance      BIGINT NOT NULL DEFAULT 0 CHECK (balance BETWEEN 0 AND 1000000000000),
  next_uid     BIGINT NOT NULL DEFAULT 1,
  blocked      INTEGER NOT NULL DEFAULT 0,
  last_request TEXT NOT NULL DEFAULT '',
  created_at   BIGINT NOT NULL,
  seen_at      BIGINT NOT NULL,
  rest         TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS gifts (
  player_id  TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  uid        BIGINT NOT NULL,
  gift_id    TEXT NOT NULL,
  model      TEXT NOT NULL,
  backdrop   INTEGER NOT NULL,
  k          DOUBLE PRECISION NOT NULL DEFAULT 1,
  state      TEXT NOT NULL CHECK (state IN ('owned', 'waiting', 'sent', 'sold', 'staked', 'removed')),
  withdrawal BIGINT,
  created_at BIGINT NOT NULL,
  changed_at BIGINT NOT NULL,
  PRIMARY KEY (player_id, uid)
);
CREATE INDEX IF NOT EXISTS gifts_by_state ON gifts (player_id, state);
CREATE TABLE IF NOT EXISTS ledger (
  player_id     TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  n             BIGINT NOT NULL,
  action        TEXT NOT NULL,
  amount        BIGINT NOT NULL,
  balance_after BIGINT NOT NULL,
  request_id    TEXT NOT NULL DEFAULT '',
  at            BIGINT NOT NULL,
  PRIMARY KEY (player_id, n)
);
CREATE TABLE IF NOT EXISTS payments (
  id          TEXT PRIMARY KEY,
  player_id   TEXT NOT NULL,
  stars       BIGINT NOT NULL CHECK (stars > 0),
  code        TEXT NOT NULL DEFAULT '',
  brpt        BIGINT NOT NULL DEFAULT 0,
  status      TEXT NOT NULL CHECK (status IN ('new', 'paid', 'refunded')),
  charge_id   TEXT UNIQUE,
  created_at  BIGINT NOT NULL,
  paid_at     BIGINT,
  refunded_at BIGINT
);
CREATE INDEX IF NOT EXISTS payments_by_player ON payments (player_id, created_at);
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
'''
LEFT = {'sell': 'sold', 'upgrade': 'staked', '!settle': 'sent'}      # why a gift is no longer the player's
PAY = ('id', 'player_id', 'stars', 'code', 'brpt', 'status', 'charge_id', 'created_at', 'paid_at', 'refunded_at')      # brpt: what was credited. charge_id: Telegram's number of the payment
GIFT = {'uid', 'id', 'lk', 'k'}
dump = lambda d: json.dumps(d, ensure_ascii=False, separators=(',', ':'))


class Db:
    def __init__(self, path=''):                          # SQLite only
        path = path or os.environ.get('LOOTUP_DB') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'lootup.db')
        if path != ':memory:':
            os.makedirs(os.path.dirname(os.path.abspath(path)), mode=0o700, exist_ok=True)
            os.close(os.open(path, os.O_CREAT | os.O_RDWR, 0o600))      # only this program's user may read it
        self.db = sqlite3.connect(path, isolation_level=None)
        self.db.execute('PRAGMA journal_mode = WAL')
        self.db.execute('PRAGMA foreign_keys = ON')
        self.db.executescript(TABLES)
        self.known = {}                                   # what meta already holds, so that only changes are written
        found = self.meta().get('schema')
        if found not in (None, VERSION):
            raise RuntimeError(f'the database has schema {found}, this program needs {VERSION}')
        with self.whole():
            self.put_meta({'schema': VERSION})

    def ask(self, sql, *args):
        return self.db.execute(sql, args)

    @contextmanager
    def whole(self):
        """Everything inside happens, or nothing"""
        known = dict(self.known)
        self.ask('BEGIN IMMEDIATE')                       # SQLite only: Postgres says BEGIN
        try:
            yield
            self.ask('COMMIT')
        except BaseException:
            self.known = known
            if self.db.in_transaction:
                self.ask('ROLLBACK')
            raise

    def close(self):
        self.db.close()

    # ------------------------------------------------------------ writing
    def write(self, players, meta, why=None, pays=()):
        """One transaction. players: {id: the player as in game.py, None: delete}. why: {id: (action, request)}, for the ledger and for gifts that are gone. pays: payments that are new or have changed"""
        now = int(time.time())
        with self.whole():
            for uid, p in players.items():
                if p is None:
                    self.ask('DELETE FROM players WHERE id = ?', uid)
                else:
                    self.put_player(uid, p, now, *(why or {}).get(uid, ('', '')))
            for pay in pays:
                self.put_payment(pay)
            self.put_meta(meta)

    def put_payment(self, pay):
        row = {'code': '', 'brpt': 0, 'charge_id': None, 'paid_at': None, 'refunded_at': None, **pay}
        self.ask(f'''INSERT INTO payments ({', '.join(PAY)}) VALUES ({', '.join('?' * len(PAY))}) ON CONFLICT (id) DO UPDATE SET
            stars = excluded.stars, brpt = excluded.brpt, status = excluded.status, charge_id = excluded.charge_id, paid_at = excluded.paid_at, refunded_at = excluded.refunded_at''', *(row[k] for k in PAY))

    def tidy(self, before):
        """Invoices nobody has paid"""
        self.ask("DELETE FROM payments WHERE status = 'new' AND created_at < ?", before)

    def put_meta(self, meta):
        for key, value in meta.items():
            text = dump(value)
            if self.known.get(key) != text:
                self.ask('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, text)
                self.known[key] = text

    def put_player(self, uid, p, now, action, request):
        s = p['s'] or {}
        balance, live = s.get('balance', 0), {}           # live: the gifts that are the player's now
        for g in s.get('gifts', []):
            live[g['uid']] = (g, 'owned', None)
        outs = []
        for o in s.get('outs', []):
            if o['st'] == 'wait':                         # these gifts are rows, not JSON: every gift is kept in one place
                for g in o['items']:
                    live[g['uid']] = (g, 'waiting', o['id'])
                o = {k: v for k, v in o.items() if k != 'items'}
            outs.append(o)
        rest = {k: v for k, v in s.items() if k not in ('balance', 'gifts', 'uid', 'outs')}
        if 'outs' in s:
            rest['outs'] = outs
        old = self.ask('SELECT balance FROM players WHERE id = ?', uid).fetchone()
        self.ask('''INSERT INTO players (id, name, username, lang, balance, next_uid, blocked, last_request, created_at, seen_at, rest) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET name = excluded.name, username = excluded.username, lang = excluded.lang, balance = excluded.balance, next_uid = excluded.next_uid,
            blocked = excluded.blocked, last_request = excluded.last_request, seen_at = excluded.seen_at, rest = excluded.rest''',
                 uid, p.get('n') or uid, p.get('u') or '', p.get('l') or 'en', balance, s.get('uid', 1), 1 if p.get('b') else 0, p.get('r') or '', p.get('c') or now, p.get('t') or now, dump(rest) if p['s'] else '')
        change = balance - (old[0] if old else 0)
        if change:
            self.ask('INSERT INTO ledger (player_id, n, action, amount, balance_after, request_id, at) SELECT ?, COALESCE(MAX(n), 0) + 1, ?, ?, ?, ?, ? FROM ledger WHERE player_id = ?',
                     uid, action.lstrip('!') or 'other', change, balance, request, now, uid)
        was = {r[0]: r[1:] for r in self.ask("SELECT uid, state, withdrawal FROM gifts WHERE player_id = ? AND state IN ('owned', 'waiting')", uid)}
        for n, (g, state, out) in live.items():
            if n not in was:
                if set(g) - GIFT or len(g['lk']) != 2:    # a new field in core.js needs a column here, otherwise it would get lost
                    raise ValueError(f'the table gifts has no place for {sorted(g)}')
                self.ask('INSERT INTO gifts (player_id, uid, gift_id, model, backdrop, k, state, withdrawal, created_at, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                         uid, n, g['id'], g['lk'][0], g['lk'][1], g.get('k') or 1, state, out, now, now)
            elif was[n] != (state, out):
                self.ask('UPDATE gifts SET state = ?, withdrawal = ?, changed_at = ? WHERE player_id = ? AND uid = ?', state, out, now, uid, n)
        for n in was.keys() - live.keys():
            self.ask('UPDATE gifts SET state = ?, changed_at = ? WHERE player_id = ? AND uid = ?', LEFT.get(action, 'removed'), now, uid, n)

    # ------------------------------------------------------------ reading
    def meta(self):
        self.known = dict(self.ask('SELECT key, value FROM meta').fetchall())
        return {k: json.loads(v) for k, v in self.known.items()}

    def empty(self):
        return self.ask('SELECT 1 FROM players LIMIT 1').fetchone() is None

    def players(self):
        """All players, the way game.py and core.js know them"""
        gifts = {}
        for uid, n, gift, model, backdrop, k, out in self.ask("""SELECT player_id, uid, gift_id, model, backdrop, k, withdrawal FROM gifts
                WHERE state IN ('owned', 'waiting') ORDER BY changed_at DESC, uid DESC"""):
            g = {'uid': n, 'id': gift, 'lk': [model, backdrop]}
            if k != 1:
                g['k'] = k
            gifts.setdefault((uid, out), []).append(g)
        all_ = {}
        for uid, name, username, lang, balance, next_uid, blocked, request, created, seen, rest in self.ask(
                'SELECT id, name, username, lang, balance, next_uid, blocked, last_request, created_at, seen_at, rest FROM players').fetchall():
            s = None
            if rest:
                s = {**json.loads(rest), 'balance': balance, 'uid': next_uid, 'gifts': gifts.get((uid, None), [])}
                for o in s.get('outs', []):
                    if o['st'] == 'wait':
                        o['items'] = gifts.get((uid, o['id']), [])
            p = all_[uid] = {'s': s, 'c': created, 'n': name, 'u': username, 'l': lang, 't': seen, 'saved': 1}
            if blocked:
                p['b'] = 1
            if request:
                p['r'] = request
        return all_

    def pay(self, where, *args):
        return [dict(zip(PAY, r)) for r in self.ask(f"SELECT {', '.join(PAY)} FROM payments WHERE {where}", *args).fetchall()]

    def payment(self, id_):
        return next(iter(self.pay('id = ?', id_)), None)

    def charged(self, charge):
        """The payment with this number of Telegram"""
        return next(iter(self.pay('charge_id = ?', charge)), None)

    def payments(self):
        """All real payments, for the backup"""
        return self.pay("status <> 'new' ORDER BY created_at, id")

    def received(self):
        """Payments, their Stars, and the Stars given back"""
        return self.ask("SELECT COUNT(*), COALESCE(SUM(stars), 0), COALESCE(SUM(CASE WHEN status = 'refunded' THEN stars ELSE 0 END), 0) FROM payments WHERE status <> 'new'").fetchone()
