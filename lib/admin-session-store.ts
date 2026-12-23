// Node.js only. Open once when loading administrator configuration.
import { createHash, randomBytes } from "node:crypto"
import { closeSync, constants, lstatSync, mkdirSync, openSync, realpathSync } from "node:fs"
import { isIP } from "node:net"
import { isAbsolute, join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { validHash, verifyPassword } from "./admin-password.cjs"

const windowMs = 15 * 60_000
const lifetime = 24 * 60 * 60_000
const perIp = 5
const globalLimit = 50
let activeChecks = 0

const digest = (value: string) => createHash("sha256").update(value).digest("hex")
const isToken = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/.test(value)

function databasePath(root: string) {
  if (!isAbsolute(root)) throw new Error()
  const base = realpathSync(root)
  if (/(^|[\\/])(public|uploads)([\\/]|$)/i.test(base)) throw new Error()
  const dir = join(base, ".admin-auth")
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = join(dir, "sessions.sqlite")
  const directory = lstatSync(dir)
  const unsafe = (mode: number) => process.platform !== "win32" && (mode & 0o077) !== 0
  if (!directory.isDirectory() || unsafe(directory.mode)) throw new Error()
  closeSync(openSync(file, constants.O_CREAT | constants.O_RDWR | (constants.O_NOFOLLOW || 0), 0o600))
  const info = lstatSync(file)
  if (!info.isFile() || info.nlink !== 1 || unsafe(info.mode)) throw new Error()
  return file
}

function transaction<T>(db: DatabaseSync, run: () => T): T {
  db.exec("BEGIN IMMEDIATE")
  try {
    const result = run()
    db.exec("COMMIT")
    return result
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK")
    throw error
  }
}

function initialize(db: DatabaseSync, version: string) {
  db.exec("PRAGMA busy_timeout = 100")
  transaction(db, () => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS credentials (id INTEGER PRIMARY KEY CHECK(id=1), version TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (
        hash TEXT PRIMARY KEY, created INTEGER NOT NULL, expires INTEGER NOT NULL, version TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
      CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, ip TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS attempt_expiry ON attempts(expires);
      CREATE INDEX IF NOT EXISTS attempt_ip ON attempts(ip, expires);
    `)
    if (db.prepare("SELECT version FROM credentials WHERE id=1").get()?.version !== version) {
      db.exec("DELETE FROM sessions")
      db.prepare("INSERT OR REPLACE INTO credentials VALUES (1, ?)").run(version)
    }
  })
}

// Count in-flight checks as failures until successful. No SQLite lock spans await.
function reserve(db: DatabaseSync, ip: string, now: number) {
  return transaction(db, () => {
    db.prepare("DELETE FROM sessions WHERE rowid IN (SELECT rowid FROM sessions WHERE expires <= ? LIMIT 64)").run(now)
    db.prepare("DELETE FROM attempts WHERE id IN (SELECT id FROM attempts WHERE expires <= ? LIMIT 64)").run(now)
    const local = db.prepare("SELECT count(*) AS n, min(expires) AS until FROM attempts WHERE ip=? AND expires>?").get(ip, now)!
    const all = db.prepare("SELECT count(*) AS n, min(expires) AS until FROM attempts WHERE expires>?").get(now)!
    const until = Math.max(Number(local.n) >= perIp ? Number(local.until) : 0,
      Number(all.n) >= globalLimit ? Number(all.until) : 0)
    if (until > now) return { status: 429, retryAfter: Math.ceil((until - now) / 1000) } as const
    const { lastInsertRowid } = db.prepare("INSERT INTO attempts(ip, expires) VALUES (?, ?)").run(ip, now + windowMs)
    return { status: 200, id: lastInsertRowid } as const
  })
}

const unavailable = { status: 503 } as const

export function openAdminSessions(env: NodeJS.ProcessEnv = process.env, clock = Date.now) {
  const { ADMIN_USERNAME: username = "admin", ADMIN_PASSWORD_HASH: hash, CMS_STORAGE_DIR: root } = env
  let connection: DatabaseSync | undefined
  try {
    if (!root || !username || username.trim() !== username || /[\r\n\0]/.test(username) || !validHash(hash)) throw new Error()
    const version = digest(JSON.stringify([username, hash]))
    const db = connection = new DatabaseSync(databasePath(root))
    initialize(db, version)

    return {
      close: () => db.close(),

      // The caller must supply one verified address from a trusted proxy.
      async login(name: unknown, password: unknown, trustedIp: string) {
        if (typeof trustedIp !== "string" || !isIP(trustedIp) || trustedIp.includes("%")) return unavailable
        if (activeChecks >= 2) return { status: 429, retryAfter: 1 } as const
        activeChecks++
        try {
          const address = isIP(trustedIp) === 4 ? "::ffff:" + trustedIp : trustedIp
          const attempt = reserve(db, digest(new URL("http://[" + address + "]").hostname), clock())
          if (attempt.status === 429) return attempt
          if (!await verifyPassword(password, hash) || name !== username) return { status: 401 } as const
          return transaction(db, () => {
            if (db.prepare("SELECT version FROM credentials WHERE id=1").get()?.version !== version) return unavailable
            const created = clock()
            const expires = created + lifetime
            const token = randomBytes(32).toString("hex")
            db.prepare("DELETE FROM attempts WHERE id=?").run(attempt.id)
            db.prepare("INSERT INTO sessions VALUES (?, ?, ?, ?)").run(digest(token), created, expires, version)
            return { status: 200, token, expires } as const
          })
        } catch {
          return unavailable
        } finally {
          activeChecks--
        }
      },

      verify(token: unknown) {
        if (!isToken(token)) return { status: 401 } as const
        try {
          const found = db.prepare("SELECT 1 FROM sessions WHERE hash=? AND expires>? AND version=?")
            .get(digest(token), clock(), version)
          return found ? { status: 200, username } as const : { status: 401 } as const
        } catch {
          return unavailable
        }
      },

      revoke(token: unknown) {
        try {
          if (isToken(token)) db.prepare("DELETE FROM sessions WHERE hash=?").run(digest(token))
          return { status: 204 } as const
        } catch {
          return unavailable
        }
      },
    }
  } catch {
    connection?.close()
    return unavailable
  }
}
