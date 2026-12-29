// Kalıcı profil ve notlar: Mac'teki SQLite veritabanı.
import { memoryDb, type Profile, type MemoryItem } from './sql-memory.js';
export type { Profile, MemoryItem } from './sql-memory.js';

const MAX_PROFILE = 8000;
const MAX_NOTE = 300;

export function getProfile(): Profile {
  const p = memoryDb().getProfile();
  if (!p?.text.trim()) return { text: process.env.USER_ABOUT || "Türkiye'de yaşıyor, yazılımcı ve içerik üreticisi.", updated_at: null };
  return p;
}
export function saveProfile(text: string): Profile {
  return memoryDb().setProfile(String(text).replace(/\r\n/g, '\n').trim().slice(0, MAX_PROFILE));
}
export const getMemory = (): MemoryItem[] => memoryDb().notes();
export function addMemory(text: string): MemoryItem | null {
  const t = String(text).replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE);
  return t ? memoryDb().addNote(t) : null;
}
export const removeMemory = (id: string): MemoryItem | null => memoryDb().removeNote(id);
export const searchMemory = (query: string) => memoryDb().recall(query, true, true);

/** Always include recent notes plus relevant older ones; the database has no 200-note cap. */
export function memoryForPrompt(query = ''): string {
  const recent = memoryDb().recentNotes(20);
  const relevant = memoryDb().recall(query).notes;
  const list = [...new Map([...relevant, ...recent].map(n => [n.id, n])).values()];
  return list.length ? list.map(m => `- [${m.id}] ${m.text} (${m.at.slice(0, 10)})`).join('\n').slice(0, 9000) : '(henüz not yok)';
}
