import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  CORE_NAME,
  CUBO_FORMAT_ID,
  MAX_HISTORY_ITEMS,
  MAX_PROMPT_LENGTH,
  MAX_TEXT_LENGTH,
  computeHexSignature,
  countActiveBits,
  isValidMatrix,
  cloneMatrix,
  type ExportHistoryEntry,
  type SavedThought,
  type StorageMeta,
  type ThoughtSource,
} from '@/lib/cubo-matrix';

export const runtime = 'nodejs';

interface MemoryStoreData {
  version: string;
  core: string;
  updatedAt: string;
  thoughts: SavedThought[];
  exportHistory: ExportHistoryEntry[];
}

const STORE_DIR = path.resolve(process.cwd(), '.cubo-memory');
const STORE_FILE = path.resolve(STORE_DIR, 'store.json');

if (!STORE_FILE.startsWith(STORE_DIR + path.sep)) {
  throw new Error('Ruta de almacenamiento inválida fuera del directorio permitido.');
}

const globalForMemory = globalThis as typeof globalThis & {
  __cuboMemoryStore?: MemoryStoreData;
};

if (!globalForMemory.__cuboMemoryStore) {
  globalForMemory.__cuboMemoryStore = {
    version: '1.0.0',
    core: CORE_NAME,
    updatedAt: new Date().toISOString(),
    thoughts: [],
    exportHistory: [],
  };
}

let inMemoryStore: MemoryStoreData = globalForMemory.__cuboMemoryStore;

function makeStorageMeta(mode: 'server-file' | 'server-memory'): StorageMeta {
  if (mode === 'server-file') {
    return {
      mode,
      durableAcrossRestarts: false,
      label: 'Servidor local (.cubo-memory) + respaldo localStorage',
      description:
        'Los datos persisten al recargar la página mientras este servidor esté activo, pero no se garantiza durabilidad tras reinicios o redespliegues del contenedor.',
    };
  }
  return {
    mode,
    durableAcrossRestarts: false,
    label: 'Memoria RAM del servidor + respaldo localStorage',
    description:
      'El sistema de archivos no está disponible para escritura; el estado vive en la RAM del servidor mientras dure el proceso y se respalda en tu navegador.',
  };
}

async function readStore(): Promise<{ data: MemoryStoreData; mode: 'server-file' | 'server-memory' }> {
  try {
    await fs.mkdir(STORE_DIR, { recursive: true });
    const raw = await fs.readFile(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<MemoryStoreData>;
    const data: MemoryStoreData = {
      version: typeof parsed.version === 'string' ? parsed.version : '1.0.0',
      core: CORE_NAME,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      thoughts: Array.isArray(parsed.thoughts) ? parsed.thoughts.slice(0, MAX_HISTORY_ITEMS) : [],
      exportHistory: Array.isArray(parsed.exportHistory)
        ? parsed.exportHistory.slice(0, MAX_HISTORY_ITEMS)
        : [],
    };
    inMemoryStore = data;
    globalForMemory.__cuboMemoryStore = data;
    return { data, mode: 'server-file' };
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      return { data: inMemoryStore, mode: 'server-file' };
    }
    return { data: inMemoryStore, mode: 'server-memory' };
  }
}

async function writeStore(data: MemoryStoreData): Promise<'server-file' | 'server-memory'> {
  inMemoryStore = {
    ...data,
    updatedAt: new Date().toISOString(),
    thoughts: data.thoughts.slice(0, MAX_HISTORY_ITEMS),
    exportHistory: data.exportHistory.slice(0, MAX_HISTORY_ITEMS),
  };
  globalForMemory.__cuboMemoryStore = inMemoryStore;

  try {
    await fs.mkdir(STORE_DIR, { recursive: true });
    const tmpFile = path.resolve(STORE_DIR, `store.${crypto.randomUUID()}.tmp`);
    if (!tmpFile.startsWith(STORE_DIR + path.sep)) {
      return 'server-memory';
    }
    await fs.writeFile(tmpFile, JSON.stringify(inMemoryStore, null, 2), 'utf8');
    await fs.rename(tmpFile, STORE_FILE);
    return 'server-file';
  } catch {
    return 'server-memory';
  }
}

const VALID_SOURCES = new Set<ThoughtSource>([
  'gemini',
  'demo-local',
  'demo-fallback',
  'manual',
  'imported',
]);

export async function GET() {
  const { data, mode } = await readStore();
  return NextResponse.json({
    format: CUBO_FORMAT_ID,
    core: CORE_NAME,
    updatedAt: data.updatedAt,
    thoughts: data.thoughts,
    exportHistory: data.exportHistory,
    storage: makeStorageMeta(mode),
  });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    const raw = await req.json();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
    }
    body = raw as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'No se pudo parsear el JSON de la solicitud.' },
      { status: 400 }
    );
  }

  const action = body.action;
  const { data } = await readStore();

  if (action === 'save_thought') {
    if (typeof body.text !== 'string' || body.text.trim().length === 0) {
      return NextResponse.json({ error: 'El pensamiento no puede estar vacío.' }, { status: 400 });
    }

    const sourceRaw = typeof body.source === 'string' ? (body.source as ThoughtSource) : 'manual';
    const source: ThoughtSource = VALID_SOURCES.has(sourceRaw) ? sourceRaw : 'manual';
    const matrix = isValidMatrix(body.matrix) ? cloneMatrix(body.matrix) : undefined;
    const entry: SavedThought = {
      id: crypto.randomUUID(),
      text: body.text.trim().slice(0, MAX_TEXT_LENGTH),
      prompt:
        typeof body.prompt === 'string' && body.prompt.trim().length > 0
          ? body.prompt.trim().slice(0, MAX_PROMPT_LENGTH)
          : undefined,
      source,
      createdAt: new Date().toISOString(),
      activeBits: matrix
        ? countActiveBits(matrix)
        : typeof body.activeBits === 'number' && Number.isFinite(body.activeBits)
        ? Math.max(0, Math.min(64, Math.round(body.activeBits)))
        : 0,
      hexSignature: matrix
        ? computeHexSignature(matrix)
        : typeof body.hexSignature === 'string' && body.hexSignature.length > 0
        ? body.hexSignature.slice(0, 80)
        : '0000-0000-0000-0000',
      matrix,
    };

    const nextThoughts = [entry, ...data.thoughts].slice(0, MAX_HISTORY_ITEMS);
    const mode = await writeStore({ ...data, thoughts: nextThoughts });

    return NextResponse.json(
      {
        ok: true,
        entry,
        thoughts: nextThoughts,
        exportHistory: data.exportHistory,
        storage: makeStorageMeta(mode),
      },
      { status: 201 }
    );
  }

  if (action === 'record_export') {
    const format =
      body.format === 'json' || body.format === 'txt' || body.format === 'csv'
        ? body.format
        : null;
    if (!format) {
      return NextResponse.json(
        { error: 'Formato de exportación inválido (usa json, txt o csv).' },
        { status: 400 }
      );
    }

    const entry: ExportHistoryEntry = {
      id: crypto.randomUUID(),
      format,
      filename:
        typeof body.filename === 'string' && body.filename.trim().length > 0
          ? body.filename.trim().slice(0, 140)
          : `cubo_matrix.${format}`,
      createdAt: new Date().toISOString(),
      thoughtCount:
        typeof body.thoughtCount === 'number' && Number.isFinite(body.thoughtCount)
          ? Math.max(0, Math.min(10000, Math.round(body.thoughtCount)))
          : data.thoughts.length,
      activeBits:
        typeof body.activeBits === 'number' && Number.isFinite(body.activeBits)
          ? Math.max(0, Math.min(64, Math.round(body.activeBits)))
          : 0,
      hexSignature:
        typeof body.hexSignature === 'string' && body.hexSignature.length > 0
          ? body.hexSignature.slice(0, 80)
          : '0000-0000-0000-0000',
      schemaFormat:
        typeof body.schemaFormat === 'string' ? body.schemaFormat.slice(0, 40) : CUBO_FORMAT_ID,
    };

    const nextHistory = [entry, ...data.exportHistory].slice(0, MAX_HISTORY_ITEMS);
    const mode = await writeStore({ ...data, exportHistory: nextHistory });

    return NextResponse.json(
      {
        ok: true,
        entry,
        thoughts: data.thoughts,
        exportHistory: nextHistory,
        storage: makeStorageMeta(mode),
      },
      { status: 201 }
    );
  }

  if (action === 'merge_import') {
    const incomingThoughts = Array.isArray(body.thoughts)
      ? body.thoughts.slice(0, MAX_HISTORY_ITEMS)
      : [];
    const incomingHistory = Array.isArray(body.exportHistory)
      ? body.exportHistory.slice(0, MAX_HISTORY_ITEMS)
      : [];

    const existingThoughtIds = new Set(data.thoughts.map((t) => t.id));
    const mergedThoughts = [...data.thoughts];
    for (const raw of incomingThoughts) {
      if (!raw || typeof raw !== 'object') continue;
      const t = raw as Partial<SavedThought>;
      if (typeof t.text !== 'string' || !t.text.trim()) continue;
      const id =
        typeof t.id === 'string' && t.id.trim().length > 0
          ? t.id.slice(0, 80)
          : crypto.randomUUID();
      if (existingThoughtIds.has(id)) continue;
      existingThoughtIds.add(id);
      mergedThoughts.unshift({
        id,
        text: t.text.slice(0, MAX_TEXT_LENGTH),
        prompt: typeof t.prompt === 'string' ? t.prompt.slice(0, MAX_PROMPT_LENGTH) : undefined,
        source: VALID_SOURCES.has(t.source as ThoughtSource)
          ? (t.source as ThoughtSource)
          : 'imported',
        createdAt:
          typeof t.createdAt === 'string' && !Number.isNaN(Date.parse(t.createdAt))
            ? t.createdAt
            : new Date().toISOString(),
        activeBits:
          typeof t.activeBits === 'number' && Number.isFinite(t.activeBits)
            ? Math.max(0, Math.min(64, Math.round(t.activeBits)))
            : 0,
        hexSignature:
          typeof t.hexSignature === 'string' ? t.hexSignature.slice(0, 80) : '0000-0000-0000-0000',
        matrix: isValidMatrix(t.matrix) ? cloneMatrix(t.matrix) : undefined,
      });
    }

    const existingExportIds = new Set(data.exportHistory.map((e) => e.id));
    const mergedHistory = [...data.exportHistory];
    for (const raw of incomingHistory) {
      if (!raw || typeof raw !== 'object') continue;
      const e = raw as Partial<ExportHistoryEntry>;
      if (e.format !== 'json' && e.format !== 'txt' && e.format !== 'csv') continue;
      const id =
        typeof e.id === 'string' && e.id.trim().length > 0
          ? e.id.slice(0, 80)
          : crypto.randomUUID();
      if (existingExportIds.has(id)) continue;
      existingExportIds.add(id);
      mergedHistory.unshift({
        id,
        format: e.format,
        filename: typeof e.filename === 'string' ? e.filename.slice(0, 140) : `cubo.${e.format}`,
        createdAt:
          typeof e.createdAt === 'string' && !Number.isNaN(Date.parse(e.createdAt))
            ? e.createdAt
            : new Date().toISOString(),
        thoughtCount:
          typeof e.thoughtCount === 'number' && Number.isFinite(e.thoughtCount)
            ? Math.max(0, Math.min(10000, Math.round(e.thoughtCount)))
            : 0,
        activeBits:
          typeof e.activeBits === 'number' && Number.isFinite(e.activeBits)
            ? Math.max(0, Math.min(64, Math.round(e.activeBits)))
            : 0,
        hexSignature:
          typeof e.hexSignature === 'string' ? e.hexSignature.slice(0, 80) : '0000-0000-0000-0000',
        schemaFormat: typeof e.schemaFormat === 'string' ? e.schemaFormat.slice(0, 40) : undefined,
      });
    }

    const sortedThoughts = mergedThoughts
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, MAX_HISTORY_ITEMS);
    const sortedHistory = mergedHistory
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, MAX_HISTORY_ITEMS);

    const mode = await writeStore({
      ...data,
      thoughts: sortedThoughts,
      exportHistory: sortedHistory,
    });

    return NextResponse.json({
      ok: true,
      thoughts: sortedThoughts,
      exportHistory: sortedHistory,
      storage: makeStorageMeta(mode),
    });
  }

  return NextResponse.json({ error: 'Acción no válida en /api/memory.' }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const kind = searchParams.get('kind');
  const id = searchParams.get('id');

  if (kind !== 'thought' || !id || id.length > 80) {
    return NextResponse.json(
      { error: 'Parámetros inválidos. Se requiere kind=thought y un id válido.' },
      { status: 400 }
    );
  }

  const { data } = await readStore();
  const nextThoughts = data.thoughts.filter((t) => t.id !== id);
  if (nextThoughts.length === data.thoughts.length) {
    return NextResponse.json({ error: 'Pensamiento no encontrado.' }, { status: 404 });
  }

  const mode = await writeStore({ ...data, thoughts: nextThoughts });
  return NextResponse.json({
    ok: true,
    thoughts: nextThoughts,
    exportHistory: data.exportHistory,
    storage: makeStorageMeta(mode),
  });
}
