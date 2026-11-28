import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { CustomEventDef, ScoreEntry } from './types.js';

const DATA_DIR = path.join(process.cwd(), 'data');
const SCORES_FILE = path.join(DATA_DIR, 'scores.json');
const EVENTS_FILE = path.join(DATA_DIR, 'events.json');

async function readJSON<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

async function writeJSON(file: string, data: unknown): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
}

export const scoreStore = {
  async list(): Promise<ScoreEntry[]> {
    const list = await readJSON<ScoreEntry[]>(SCORES_FILE, []);
    return list.sort((a, b) => b.score - a.score).slice(0, 25);
  },
  async add(entry: { initials: string; score: number; summary: string }): Promise<ScoreEntry[]> {
    const list = await readJSON<ScoreEntry[]>(SCORES_FILE, []);
    list.push({ ...entry, date: new Date().toISOString() });
    const sorted = list.sort((a, b) => b.score - a.score).slice(0, 25);
    await writeJSON(SCORES_FILE, sorted);
    return sorted;
  },
};

export const eventStore = {
  async list(): Promise<CustomEventDef[]> {
    return readJSON<CustomEventDef[]>(EVENTS_FILE, []);
  },
  async add(e: Omit<CustomEventDef, 'id' | 'created'>): Promise<CustomEventDef[]> {
    const list = await this.list();
    list.push({ ...e, id: randomUUID(), created: new Date().toISOString() });
    await writeJSON(EVENTS_FILE, list);
    return list;
  },
  async remove(id: string): Promise<CustomEventDef[]> {
    const list = (await this.list()).filter((e) => e.id !== id);
    await writeJSON(EVENTS_FILE, list);
    return list;
  },
};
