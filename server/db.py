"""The database of the game: who owns which gifts and how much Stars. All SQL is in this file.

With DATABASE_URL it is Postgres at Neon, that is the real one. Without it, it is SQLite, one file on this computer, for trying things out: LOOTUP_DB, or data/lootup.db next to this program.
Both understand the same tables and queries. Nothing here is async: game.py calls it in a thread of its own, one call after another.

core.js counts with one object per player. Here its balance, gifts and item counter have their own columns and rows, everything else is JSON in players.rest.
The server keeps all players in memory, so only one may write. The one that has read the data last signs in meta ("server"), and every transaction checks that signature first:
after a new version has started, the old one can't write over it.
"""
import json, os, secrets, sqlite3, time
from contextlib import contextmanager

import psycopg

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
  symbol     TEXT NOT NULL DEFAULT '',
  k          DOUBLE PRECISION NOT NULL DEFAULT 1,
  free       INTEGER NOT NULL DEFAULT 0,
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
# Came later than the others: an older database gets it with the next start. player_id has no reference, the row stays when a player is deleted
DEPOSITS = '''
CREATE TABLE IF NOT EXISTS deposits (
  id         TEXT PRIMARY KEY,
  player_id  TEXT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('ton', 'nft')),
  asset      TEXT NOT NULL DEFAULT '',
  amount     BIGINT NOT NULL DEFAULT 0,
  brpt       BIGINT NOT NULL DEFAULT 0,
  rate       DOUBLE PRECISION NOT NULL DEFAULT 0,
  status     TEXT NOT NULL CHECK (status IN ('new', 'paid', 'review', 'refused', 'old')),
  proof      TEXT UNIQUE,
  sender     TEXT NOT NULL DEFAULT '',
  details    TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  paid_at    BIGINT
);
CREATE INDEX IF NOT EXISTS deposits_by_status ON deposits (status, created_at);
'''
LEFT = {'sell': 'sold', 'upgrade': 'staked', '!settle': 'sent'}      # why a gift is no longer the player's
PAY = ('id', 'player_id', 'stars', 'code', 'brpt', 'status', 'charge_id', 'created_at', 'paid_at', 'refunded_at')      # brpt: what was credited. charge_id: Telegram's number of the payment
# kind: ton or nft. asset: the NFT. amount: nanoTON. rate: Stars for 1 TON. proof: the transaction or Telegram's message, see deposits.py
DEPOSIT = ('id', 'player_id', 'kind', 'asset', 'amount', 'brpt', 'rate', 'status', 'proof', 'sender', 'details', 'created_at', 'paid_at')
GIFT = {'uid', 'id', 'lk', 'k', 'f'}
dump = lambda d: json.dumps(d, ensure_ascii=False, separators=(',', ':'))


ERRORS = (sqlite3.Error, psycopg.Error)


class Taken(Exception):
    """Another server has read the data after this one"""


class Db:
    def __init__(self, path='', url=None):
        self.url, self.path = os.environ.get('DATABASE_URL', '').strip() if url is None and not path else url or '', path
        self.kind, self.db, self.inside, self.token = 'postgres' if self.url else 'sqlite', None, False, ''
        self.connect()
        self.known = {}                                   # what meta already holds, so that only changes are written
        if not self.url:
            self.db.executescript(TABLES + DEPOSITS)
        elif not self.ask("SELECT to_regclass('meta')").fetchone()[0]:      # the first start. Plain CREATE statements work through the pooler too, Neon's direct address isn't needed
            with self.db.transaction():
                self.db.execute(TABLES)
        if self.url and not self.ask("SELECT to_regclass('deposits')").fetchone()[0]:
            with self.db.transaction():
                self.db.execute(DEPOSITS)
        if not self.has_symbol():                         # came later too
            self.ask("ALTER TABLE gifts ADD COLUMN symbol TEXT NOT NULL DEFAULT ''")
        if not self.has('free'):                          # 1: bought or won with free Stars, can't be withdrawn
            self.ask('ALTER TABLE gifts ADD COLUMN free INTEGER NOT NULL DEFAULT 0')
        found = self.meta().get('schema')
        if found not in (None, VERSION):
            raise RuntimeError(f'the database has schema {found}, this program needs {VERSION}')
        with self.whole():
            self.put_meta({'schema': VERSION})

    def has_symbol(self):
        return self.has('symbol')

    def has(self, column):
        if self.url:
            return bool(self.ask("SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'gifts' AND column_name = ?", column).fetchone())
        return any(r[1] == column for r in self.ask('PRAGMA table_info(gifts)'))

    def connect(self):
        if self.url:                                      # through Neon's pooler, which doesn't keep prepared statements for one client
            if self.db:
                self.db.close()
            weak = psycopg.conninfo.conninfo_to_dict(self.url).get('sslmode') not in ('require', 'verify-ca', 'verify-full')      # never without encryption
            self.db = psycopg.connect(self.url, **({'sslmode': 'require'} if weak else {}), autocommit=True, prepare_threshold=None, connect_timeout=4, keepalives_idle=30, tcp_user_timeout=15000, application_name='lootup')
            return
        path = self.path or os.environ.get('LOOTUP_DB') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'lootup.db')
        if path != ':memory:':
            os.makedirs(os.path.dirname(os.path.abspath(path)), mode=0o700, exist_ok=True)
            os.close(os.open(path, os.O_CREAT | os.O_RDWR, 0o600))      # only this program's user may read it
        self.db = sqlite3.connect(path, isolation_level=None, check_same_thread=False)
        self.db.execute('PRAGMA journal_mode = WAL')
        self.db.execute('PRAGMA foreign_keys = ON')

    def ask(self, sql, *args):
        if not self.url:
            return self.db.execute(sql, args)
        sql = sql.replace('?', '%s')
        try:
            return self.db.execute(sql, args or None)
        except psycopg.OperationalError:                  # Neon sleeps when nobody plays, and the old connection is gone then
            if self.inside:                               # in the middle of a transaction nothing is repeated
                raise
            self.connect()
            return self.db.execute(sql, args or None)

    @contextmanager
    def whole(self):
        """Everything inside happens, or nothing"""
        known = dict(self.known)
        self.ask('BEGIN' if self.url else 'BEGIN IMMEDIATE')
        self.inside = True
        try:
            if self.token:
                now = self.ask("SELECT value FROM meta WHERE key = 'server'" + (' FOR UPDATE' if self.url else '')).fetchone()
                if not now or now[0] != self.token:
                    raise Taken
            yield
            self.ask('COMMIT')
        except BaseException:
            self.known = known
            try:
                self.ask('ROLLBACK')
            except ERRORS:        # already over, or the connection is gone and Postgres does it itself
                pass
            raise
        finally:
            self.inside = False

    def claim(self):
        """From now on only this server writes. Returns whether there are players"""
        self.token = ''
        mark = dump(secrets.token_hex(8))
        with self.whole():
            self.ask("INSERT INTO meta (key, value) VALUES ('server', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", mark)
        self.token = mark
        return self.ask('SELECT 1 FROM players LIMIT 1').fetchone() is not None

    def close(self):
        self.db.close()

    # ------------------------------------------------------------ writing
    @staticmethod
    def job(players, meta, why=None, pays=()):
        """What write() needs, as it is at this moment: the game goes on while it is written. p['s'] is never changed in place, only replaced"""
        return {k: p and dict(p) for k, p in players.items()}, {k: dump(v) for k, v in meta.items()}, why or {}, list(pays)

    def write(self, players, meta, why, pays):
        """One transaction, from job(). players: {id: the player as in game.py, None: delete}. why: {id: (action, request)}, for the ledger and for gifts that are gone. pays: payments that are new or have changed"""
        now = int(time.time())
        with self.whole():
            for uid, p in players.items():
                if p is None:
                    self.ask('DELETE FROM players WHERE id = ?', uid)
                else:
                    self.put_player(uid, p, now, *why.get(uid, ('', '')))
            for pay in pays:
                self.put_deposit(pay) if 'kind' in pay else self.put_payment(pay)
            self.put_texts(meta)

    def put_payment(self, pay):
        row = {'code': '', 'brpt': 0, 'charge_id': None, 'paid_at': None, 'refunded_at': None, **pay}
        self.ask(f'''INSERT INTO payments ({', '.join(PAY)}) VALUES ({', '.join('?' * len(PAY))}) ON CONFLICT (id) DO UPDATE SET
            stars = excluded.stars, brpt = excluded.brpt, status = excluded.status, charge_id = excluded.charge_id, paid_at = excluded.paid_at, refunded_at = excluded.refunded_at''', *(row[k] for k in PAY))

    def put_deposit(self, d):
        row = {'asset': '', 'amount': 0, 'brpt': 0, 'rate': 0, 'proof': None, 'sender': '', 'details': '', 'paid_at': None, **d}
        self.ask(f'''INSERT INTO deposits ({', '.join(DEPOSIT)}) VALUES ({', '.join('?' * len(DEPOSIT))}) ON CONFLICT (id) DO UPDATE SET amount = excluded.amount, brpt = excluded.brpt, rate = excluded.rate, created_at = excluded.created_at,
            status = excluded.status, proof = excluded.proof, sender = excluded.sender, details = excluded.details, paid_at = excluded.paid_at''', *(row[k] for k in DEPOSIT))

    def tidy(self, before):
        """Invoices nobody has paid"""
        self.ask("DELETE FROM payments WHERE status = 'new' AND created_at < ?", before)

    def put_meta(self, meta):
        self.put_texts({k: dump(v) for k, v in meta.items()})

    def put_texts(self, meta):
        for key, text in meta.items():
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
                if set(g) - GIFT or len(g['lk']) not in (2, 3):    # a new field in core.js needs a column here, otherwise it would get lost
                    raise ValueError(f'the table gifts has no place for {sorted(g)}')
                self.ask('INSERT INTO gifts (player_id, uid, gift_id, model, backdrop, symbol, k, free, state, withdrawal, created_at, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                         uid, n, g['id'], g['lk'][0], g['lk'][1], g['lk'][2] if len(g['lk']) > 2 else '', g.get('k') or 1, 1 if g.get('f') else 0, state, out, now, now)
            elif was[n] != (state, out):
                self.ask('UPDATE gifts SET state = ?, withdrawal = ?, changed_at = ? WHERE player_id = ? AND uid = ?', state, out, now, uid, n)
        for n in was.keys() - live.keys():
            self.ask('UPDATE gifts SET state = ?, changed_at = ? WHERE player_id = ? AND uid = ?', LEFT.get(action, 'removed'), now, uid, n)

    # ------------------------------------------------------------ reading
    def meta(self):
        self.known = dict(self.ask('SELECT key, value FROM meta').fetchall())
        return {k: json.loads(v) for k, v in self.known.items()}

    def players(self):
        """All players, the way game.py and core.js know them"""
        gifts = {}
        for uid, n, gift, model, backdrop, symbol, k, free, out in self.ask("""SELECT player_id, uid, gift_id, model, backdrop, symbol, k, free, withdrawal FROM gifts
                WHERE state IN ('owned', 'waiting') ORDER BY changed_at DESC, uid DESC"""):
            g = {'uid': n, 'id': gift, 'lk': [model, backdrop, symbol] if symbol else [model, backdrop]}
            if k != 1:
                g['k'] = k
            if free:
                g['f'] = 1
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
        """All real payments and deposits, for the backup"""
        return self.pay("status <> 'new' ORDER BY created_at, id") + self.deposits("proof IS NOT NULL ORDER BY created_at, id")

    def deposits(self, where, *args):
        return [dict(zip(DEPOSIT, r)) for r in self.ask(f"SELECT {', '.join(DEPOSIT)} FROM deposits WHERE {where}", *args).fetchall()]

    def proven(self, proof):
        """The deposit this proof was already used for"""
        return next(iter(self.deposits('proof = ?', proof)), None)

    def deposited(self):
        """{kind: (how many, nanoTON, Stars)}"""
        return {k: (int(n), int(a), int(b)) for k, n, a, b in self.ask("SELECT kind, COUNT(*), SUM(amount), SUM(brpt) FROM deposits WHERE status = 'paid' GROUP BY kind").fetchall()}

    def received(self):
        """Payments, their Stars, and the Stars given back"""
        return tuple(int(n) for n in self.ask("SELECT COUNT(*), COALESCE(SUM(stars), 0), COALESCE(SUM(CASE WHEN status = 'refunded' THEN stars ELSE 0 END), 0) FROM payments WHERE status <> 'new'").fetchone())
