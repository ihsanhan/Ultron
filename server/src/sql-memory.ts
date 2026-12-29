// Local SQLite store (Node 24+). No extra native npm module, no database service.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { StoredMessage } from './types.js';

export interface Profile { text: string; updated_at: string | null }
export interface MemoryItem { id: string; text: string; at: string }
const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');

export const foldMemory = (text: string) => text.toLocaleLowerCase('tr').normalize('NFKD')
  .replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const stop = new Set(['jarvis','kanka','bana','benim','bir','bunu','sunu','nasil','nedir','hatirla','hatirliyor','hatirliyorum','musun','hakkinda','olan','daha','icin','kadar','misin','neyi','eski','konustuk','soyle','lutfen']);
const terms = (text: string) => [...new Set(foldMemory(text).split(' ').filter(t => t.length >= 3 && !stop.has(t)))].slice(0, 12);

function readLegacy(file: string): unknown {
  if (!fs.existsSync(file)) return undefined;
  // A corrupt file should not silently become an empty migration.
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export class SqlMemory {
  readonly db: DatabaseSync;
  constructor(readonly dir = DATA) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = path.join(dir, 'jarvis-memory.sqlite');
    // Create private file BEFORE SQLite opens it (including first run).
    const fd = fs.openSync(file, 'a', 0o600);
    fs.closeSync(fd);
    fs.chmodSync(file, 0o600);
    this.db = new DatabaseSync(file);
    try {
      this.db.exec(`
        PRAGMA busy_timeout = 3000;
        PRAGMA journal_mode = WAL;
        PRAGMA secure_delete = ON;
        CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS profile (id INTEGER PRIMARY KEY CHECK(id=1), text TEXT NOT NULL, updated_at TEXT);
        CREATE TABLE IF NOT EXISTS memory_notes (
          id TEXT PRIMARY KEY, text TEXT NOT NULL, at TEXT NOT NULL, normalized TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS note_normalized ON memory_notes(normalized);
        CREATE TABLE IF NOT EXISTS chat_messages (
          seq INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT NOT NULL CHECK(role IN ('user','assistant')),
          text TEXT NOT NULL, at TEXT NOT NULL, normalized TEXT NOT NULL, payload TEXT NOT NULL
        );
      `);
      this.migrate();
    } catch (error) { this.db.close(); throw error; }
  }

  private migrate() {
    if (this.db.prepare("SELECT value FROM metadata WHERE key='json-v1'").get()) return;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const profile = readLegacy(path.join(this.dir, 'profile.json')) as Profile | undefined;
      const notes = readLegacy(path.join(this.dir, 'memory.json')) as MemoryItem[] | undefined;
      const state = readLegacy(path.join(this.dir, 'state.json')) as { messages?: StoredMessage[] } | undefined;
      if (profile !== undefined) {
        if (!profile || typeof profile.text !== 'string') throw new Error('Eski profil geçersiz');
        this.setProfile(profile.text, typeof profile.updated_at === 'string' ? profile.updated_at : null);
      }
      if (notes !== undefined) {
        if (!Array.isArray(notes)) throw new Error('Eski hafıza geçersiz');
        for (const n of notes) {
          if (!n || typeof n.id !== 'string' || typeof n.text !== 'string' || typeof n.at !== 'string') throw new Error('Eski hafıza notu geçersiz');
          this.db.prepare('INSERT OR IGNORE INTO memory_notes VALUES (?, ?, ?, ?)').run(n.id, n.text, n.at, foldMemory(n.text));
        }
      }
      if (state !== undefined) {
        if (!state || !Array.isArray(state.messages)) throw new Error('Eski konuşma geçmişi geçersiz');
        for (const m of state.messages) this.appendMessage(m);
      }
      this.db.prepare('INSERT INTO metadata VALUES (?, ?)').run('json-v1', new Date().toISOString());
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  close() { this.db.close(); }
  getProfile(): Profile | undefined {
    return this.db.prepare('SELECT text, updated_at FROM profile WHERE id=1').get() as unknown as Profile | undefined;
  }
  setProfile(text: string, at: string | null = new Date().toISOString()): Profile {
    this.db.prepare('INSERT INTO profile VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET text=excluded.text, updated_at=excluded.updated_at').run(text, at);
    return { text, updated_at: at };
  }
  notes(): MemoryItem[] {
    return this.db.prepare('SELECT id,text,at FROM memory_notes ORDER BY rowid').all() as unknown as MemoryItem[];
  }
  recentNotes(limit = 20): MemoryItem[] {
    return this.db.prepare('SELECT id,text,at FROM memory_notes ORDER BY rowid DESC LIMIT ?').all(limit) as unknown as MemoryItem[];
  }
  addNote(text: string): MemoryItem | null {
    const normalized = foldMemory(text);
    if (!normalized || this.db.prepare('SELECT id FROM memory_notes WHERE normalized=?').get(normalized)) return null;
    const item = { id: randomUUID(), text, at: new Date().toISOString() };
    this.db.prepare('INSERT INTO memory_notes VALUES (?, ?, ?, ?)').run(item.id, item.text, item.at, normalized);
    return item;
  }
  removeNote(id: string): MemoryItem | null {
    const n = this.db.prepare('SELECT id,text,at FROM memory_notes WHERE id=?').get(id) as unknown as MemoryItem | undefined;
    if (!n) return null;
    this.db.prepare('DELETE FROM memory_notes WHERE id=?').run(id);
    return n;
  }
  appendMessage(m: StoredMessage) {
    if (!m || !['user','assistant'].includes(m.role) || typeof m.text !== 'string' || typeof m.at !== 'string') throw new Error('Konuşma kaydı geçersiz');
    this.db.prepare('INSERT INTO chat_messages(role,text,at,normalized,payload) VALUES (?, ?, ?, ?, ?)')
      .run(m.role, m.text, m.at, foldMemory(m.text), JSON.stringify(m));
  }
  recentMessages(limit = 100): StoredMessage[] {
    return this.db.prepare('SELECT payload FROM chat_messages ORDER BY seq DESC LIMIT ?').all(limit)
      .reverse().map(r => JSON.parse(String(r.payload)) as StoredMessage);
  }
  clearMessages() {
    this.db.exec('DELETE FROM chat_messages;');
  }
  stats() {
    const row = this.db.prepare('SELECT (SELECT count(*) FROM memory_notes) AS notes, (SELECT count(*) FROM chat_messages) AS messages').get()!;
    return { storage: 'SQLite', notes: Number(row.notes), messages: Number(row.messages) };
  }
  /** Lexical recall, parameterized SQL. Limit both rows and text sent to the model. */
  recall(query: string, includeHistory = false, excludeNewest = false) {
    const t = terms(query);
    if (!t.length) return { notes: [] as MemoryItem[], history: [] as { text: string; at: string }[] };
    const where = t.map(() => 'instr(normalized, ?) > 0').join(' OR ');
    const score = t.map(() => '(instr(normalized, ?) > 0)').join(' + ');
    const n = this.db.prepare(`SELECT id,text,at FROM memory_notes WHERE ${where} ORDER BY ${score} DESC,rowid DESC LIMIT 20`).all(...t, ...t) as unknown as MemoryItem[];
    // Historical user text only; assistant hallucinations must not become remembered facts.
    const exclude = excludeNewest ? "AND seq < (SELECT MAX(seq) FROM chat_messages WHERE role='user')" : '';
    const h = includeHistory ? this.db.prepare(`SELECT substr(text,1,700) AS text,at FROM chat_messages WHERE role='user' AND (${where}) ${exclude} ORDER BY ${score} DESC,seq DESC LIMIT 8`).all(...t, ...t) as unknown as { text: string; at: string }[] : [];
    return { notes: n, history: h };
  }
}
let shared: SqlMemory | undefined;
export function memoryDb() { return shared ??= new SqlMemory(process.env.JARVIS_MEMORY_DIR || DATA); }
