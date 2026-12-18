export type Bit = 0 | 1;
export type MatrixState = Bit[][][]; // [layer][row][col] -> 4x4x4

export type ThoughtSource = 'gemini' | 'demo-local' | 'demo-fallback' | 'manual' | 'imported';

export interface SavedThought {
  id: string;
  text: string;
  prompt?: string;
  source: ThoughtSource;
  createdAt: string;
  activeBits: number;
  hexSignature: string;
  matrix?: MatrixState;
}

export interface ExportHistoryEntry {
  id: string;
  format: 'json' | 'txt' | 'csv';
  filename: string;
  createdAt: string;
  thoughtCount: number;
  activeBits: number;
  hexSignature: string;
  schemaFormat?: string;
}

export interface MatrixLogEntry {
  id: string;
  type: 'system' | 'hex' | 'brain';
  msg: string;
  timestamp: number;
}

export interface MatrixParams {
  temperature: number;
  depth: number;
  complexity: string;
}

export interface StorageMeta {
  mode: 'server-file' | 'server-memory' | 'local-only';
  durableAcrossRestarts: boolean;
  label: string;
  description: string;
}

export interface CuboMatrixExportV1 {
  format: typeof CUBO_FORMAT_ID;
  version: typeof CUBO_SCHEMA_VERSION;
  createdAt: string;
  core: typeof CORE_NAME;
  bitBus: typeof BIT_BUS_WIDTH;
  simulatedTelemetry: true;
  matrix: MatrixState;
  thought: string | null;
  thoughts: SavedThought[];
  exportHistory: ExportHistoryEntry[];
  logs: MatrixLogEntry[];
  params: MatrixParams;
  metrics: {
    activeBits: number;
    totalBits: number;
    entropyEstimate: number;
    hexSignature: string;
    layerHex: string[][];
  };
}

export const GRID_SIZE = 4;
export const CUBO_FORMAT_ID = 'CUBO.MATRIX' as const;
export const CUBO_SCHEMA_VERSION = '1.0.0' as const;
export const CORE_NAME = 'Solaris 1.618' as const;
export const BIT_BUS_WIDTH = 77 as const;

export const MAX_TEXT_LENGTH = 4000;
export const MAX_PROMPT_LENGTH = 1000;
export const MAX_HISTORY_ITEMS = 100;

export function createEmptyMatrix(): MatrixState {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () =>
      Array.from({ length: GRID_SIZE }, () => 0 as Bit)
    )
  );
}

export function isValidMatrix(value: unknown): value is MatrixState {
  if (!Array.isArray(value) || value.length !== GRID_SIZE) return false;
  for (let l = 0; l < GRID_SIZE; l++) {
    const layer = value[l];
    if (!Array.isArray(layer) || layer.length !== GRID_SIZE) return false;
    for (let r = 0; r < GRID_SIZE; r++) {
      const row = layer[r];
      if (!Array.isArray(row) || row.length !== GRID_SIZE) return false;
      for (let c = 0; c < GRID_SIZE; c++) {
        if (row[c] !== 0 && row[c] !== 1) return false;
      }
    }
  }
  return true;
}

export function cloneMatrix(matrix: MatrixState): MatrixState {
  return matrix.map((layer) => layer.map((row) => [...row] as Bit[]));
}

export function countActiveBits(matrix: MatrixState): number {
  let count = 0;
  for (let l = 0; l < GRID_SIZE; l++) {
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (matrix[l][r][c] === 1) count++;
      }
    }
  }
  return count;
}

export function rowToHex(bits: Bit[]): string {
  const value = parseInt(bits.join(''), 2);
  return Number.isNaN(value) ? '0' : value.toString(16).toUpperCase();
}

export function computeLayerHex(matrix: MatrixState): string[][] {
  return matrix.map((layer) => layer.map((row) => rowToHex(row)));
}

export function computeHexSignature(matrix: MatrixState): string {
  const layers = computeLayerHex(matrix);
  return layers.map((rows) => rows.join('')).join('-');
}

export function computeShannonEntropy(matrix: MatrixState): number {
  const total = GRID_SIZE * GRID_SIZE * GRID_SIZE;
  const ones = countActiveBits(matrix);
  if (ones === 0 || ones === total) return 0;
  const p1 = ones / total;
  const p0 = 1 - p1;
  const entropy = -(p1 * Math.log2(p1) + p0 * Math.log2(p0));
  return Number(entropy.toFixed(4));
}

function buildBalancedEntropyMatrix(): MatrixState {
  const raw = [
    [
      [1, 0, 1, 0],
      [0, 1, 1, 0],
      [1, 1, 0, 0],
      [0, 0, 1, 1],
    ],
    [
      [0, 1, 0, 1],
      [1, 0, 0, 1],
      [0, 0, 1, 1],
      [1, 1, 0, 0],
    ],
    [
      [1, 1, 0, 0],
      [0, 0, 1, 1],
      [0, 1, 1, 0],
      [1, 0, 0, 1],
    ],
    [
      [0, 0, 1, 1],
      [1, 1, 0, 0],
      [1, 0, 0, 1],
      [0, 1, 1, 0],
    ],
  ] as MatrixState;
  return cloneMatrix(raw);
}

export function generateSuggestedMatrix(goal: 'entropy' | 'symmetry' | 'phi'): MatrixState {
  if (goal === 'entropy') return buildBalancedEntropyMatrix();

  if (goal === 'symmetry') {
    const m = createEmptyMatrix();
    for (let l = 0; l < 2; l++) {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          const bit: Bit = (l + r + c) % 2 === 0 ? 1 : 0;
          m[l][r][c] = bit;
          m[l][r][3 - c] = bit;
          m[l][3 - r][c] = bit;
          m[l][3 - r][3 - c] = bit;
          m[3 - l][r][c] = bit;
          m[3 - l][r][3 - c] = bit;
          m[3 - l][3 - r][c] = bit;
          m[3 - l][3 - r][3 - c] = bit;
        }
      }
    }
    return m;
  }

  const phi = 1.6180339887;
  return Array.from({ length: GRID_SIZE }, (_, l) =>
    Array.from({ length: GRID_SIZE }, (_, r) =>
      Array.from({ length: GRID_SIZE }, (_, c) => {
        const idx = l * 16 + r * 4 + c + 1;
        const frac = (idx * phi) % 1;
        return (frac > 0.381966 ? 1 : 0) as Bit;
      })
    )
  );
}

export function generateLocalDemoThought(
  matrix: MatrixState,
  prompt?: string,
  temperature = 0.7
): { text: string; suggestedMatrix?: MatrixState } {
  const safeMatrix = isValidMatrix(matrix) ? matrix : createEmptyMatrix();
  const active = countActiveBits(safeMatrix);
  const total = GRID_SIZE * GRID_SIZE * GRID_SIZE;
  const density = Math.round((active / total) * 100);
  const entropy = computeShannonEntropy(safeMatrix);
  const hexSig = computeHexSignature(safeMatrix);
  const layerCounts = safeMatrix.map((layer) =>
    layer.reduce<number>((acc, row) => acc + row.reduce<number>((ra, b) => ra + b, 0), 0)
  );
  const balancedLayers = layerCounts.every((c) => c === layerCounts[0]);
  const lowerPrompt = (prompt || '').toLowerCase();

  let goal: 'entropy' | 'symmetry' | 'phi' | null = null;
  if (lowerPrompt.includes('entropía') || lowerPrompt.includes('entropia')) {
    goal = 'entropy';
  } else if (lowerPrompt.includes('simetría') || lowerPrompt.includes('simetria')) {
    goal = 'symmetry';
  } else if (
    lowerPrompt.includes('áurea') ||
    lowerPrompt.includes('aurea') ||
    lowerPrompt.includes('phi') ||
    lowerPrompt.includes('configuración') ||
    lowerPrompt.includes('configuracion')
  ) {
    goal = 'phi';
  }

  if (goal) {
    const suggested = generateSuggestedMatrix(goal);
    const sugActive = countActiveBits(suggested);
    const sugEntropy = computeShannonEntropy(suggested);
    const sugHex = computeHexSignature(suggested);
    const goalLabel =
      goal === 'entropy'
        ? 'máxima entropía'
        : goal === 'symmetry'
        ? 'simetría axial'
        : 'distribución áurea Φ=1.618';
    return {
      suggestedMatrix: suggested,
      text: `[Análisis heurístico local simulado] Configuración sugerida para ${goalLabel}: ${sugActive}/64 bits activos, entropía de Shannon H=${sugEntropy}, firma HEX ${sugHex}.\n\`\`\`json\n${JSON.stringify(suggested)}\n\`\`\``,
    };
  }

  const promptNote = prompt ? ` Consulta recibida: "${prompt.slice(0, 120)}".` : '';
  const symmetryNote = balancedLayers
    ? 'Las 4 capas mantienen la misma carga binaria.'
    : `Distribución por capa: [${layerCounts.join(', ')}] bits.`;

  return {
    text: `[Análisis heurístico local simulado · Solaris 1.618 / Bus conceptual 77-bit] ${active}/${total} bits activos (${density}%), entropía H=${entropy}, firma ${hexSig}. ${symmetryNote} Temp=${temperature.toFixed(1)}.${promptNote}`,
  };
}

export function buildExportPayload(input: {
  matrix: MatrixState;
  thought: string | null;
  thoughts: SavedThought[];
  exportHistory: ExportHistoryEntry[];
  logs: MatrixLogEntry[];
  params: MatrixParams;
}): CuboMatrixExportV1 {
  const safeMatrix = isValidMatrix(input.matrix) ? cloneMatrix(input.matrix) : createEmptyMatrix();
  const activeBits = countActiveBits(safeMatrix);
  const layerHex = computeLayerHex(safeMatrix);
  const hexSignature = layerHex.map((rows) => rows.join('')).join('-');

  return {
    format: CUBO_FORMAT_ID,
    version: CUBO_SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    core: CORE_NAME,
    bitBus: BIT_BUS_WIDTH,
    simulatedTelemetry: true,
    matrix: safeMatrix,
    thought: typeof input.thought === 'string' ? input.thought.slice(0, MAX_TEXT_LENGTH) : null,
    thoughts: input.thoughts.slice(0, MAX_HISTORY_ITEMS),
    exportHistory: input.exportHistory.slice(0, MAX_HISTORY_ITEMS),
    logs: input.logs.slice(0, MAX_HISTORY_ITEMS),
    params: {
      temperature:
        typeof input.params.temperature === 'number' && Number.isFinite(input.params.temperature)
          ? Math.min(1, Math.max(0, input.params.temperature))
          : 0.7,
      depth:
        typeof input.params.depth === 'number' && Number.isFinite(input.params.depth)
          ? Math.min(8, Math.max(1, Math.round(input.params.depth)))
          : 4,
      complexity: ['low', 'medium', 'high'].includes(input.params.complexity)
        ? input.params.complexity
        : 'high',
    },
    metrics: {
      activeBits,
      totalBits: GRID_SIZE * GRID_SIZE * GRID_SIZE,
      entropyEstimate: computeShannonEntropy(safeMatrix),
      hexSignature,
      layerHex,
    },
  };
}

const VALID_SOURCES: ThoughtSource[] = [
  'gemini',
  'demo-local',
  'demo-fallback',
  'manual',
  'imported',
];

function sanitizeThoughtEntry(raw: unknown, fallbackId: string): SavedThought | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  if (typeof item.text !== 'string' || item.text.trim().length === 0) return null;
  const source: ThoughtSource = VALID_SOURCES.includes(item.source as ThoughtSource)
    ? (item.source as ThoughtSource)
    : 'imported';
  const matrix = isValidMatrix(item.matrix) ? cloneMatrix(item.matrix) : undefined;
  return {
    id: typeof item.id === 'string' && item.id.trim().length > 0 ? item.id.slice(0, 80) : fallbackId,
    text: item.text.slice(0, MAX_TEXT_LENGTH),
    prompt: typeof item.prompt === 'string' ? item.prompt.slice(0, MAX_PROMPT_LENGTH) : undefined,
    source,
    createdAt:
      typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
        ? item.createdAt
        : new Date().toISOString(),
    activeBits:
      typeof item.activeBits === 'number' && Number.isFinite(item.activeBits)
        ? Math.max(0, Math.min(64, Math.round(item.activeBits)))
        : matrix
        ? countActiveBits(matrix)
        : 0,
    hexSignature:
      typeof item.hexSignature === 'string' && item.hexSignature.length > 0
        ? item.hexSignature.slice(0, 80)
        : matrix
        ? computeHexSignature(matrix)
        : '0000-0000-0000-0000',
    matrix,
  };
}

function sanitizeExportEntry(raw: unknown, fallbackId: string): ExportHistoryEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const format = item.format === 'txt' || item.format === 'csv' || item.format === 'json' ? item.format : null;
  if (!format) return null;
  return {
    id: typeof item.id === 'string' && item.id.trim().length > 0 ? item.id.slice(0, 80) : fallbackId,
    format,
    filename:
      typeof item.filename === 'string' && item.filename.trim().length > 0
        ? item.filename.slice(0, 140)
        : `cubo_matrix.${format}`,
    createdAt:
      typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
        ? item.createdAt
        : new Date().toISOString(),
    thoughtCount:
      typeof item.thoughtCount === 'number' && Number.isFinite(item.thoughtCount)
        ? Math.max(0, Math.min(10000, Math.round(item.thoughtCount)))
        : 0,
    activeBits:
      typeof item.activeBits === 'number' && Number.isFinite(item.activeBits)
        ? Math.max(0, Math.min(64, Math.round(item.activeBits)))
        : 0,
    hexSignature:
      typeof item.hexSignature === 'string' ? item.hexSignature.slice(0, 80) : '0000-0000-0000-0000',
    schemaFormat: typeof item.schemaFormat === 'string' ? item.schemaFormat.slice(0, 40) : undefined,
  };
}

export type ImportValidationResult =
  | {
      ok: true;
      data: {
        format: string;
        version: string;
        createdAt: string;
        core: string;
        bitBus: number;
        matrix: MatrixState;
        thought: string | null;
        thoughts: SavedThought[];
        exportHistory: ExportHistoryEntry[];
        logs: MatrixLogEntry[];
        params: MatrixParams;
      };
    }
  | { ok: false; error: string };

export function validateImportPayload(raw: unknown): ImportValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      error: 'El archivo no contiene un objeto JSON válido de CUBO.MATRIX.',
    };
  }

  const obj = raw as Record<string, unknown>;

  if (obj.format !== CUBO_FORMAT_ID) {
    return {
      ok: false,
      error: `Formato no reconocido: se esperaba "format": "${CUBO_FORMAT_ID}".`,
    };
  }

  if (typeof obj.version !== 'string' || !/^1\.\d+\.\d+$/.test(obj.version)) {
    return {
      ok: false,
      error: 'Versión incompatible o ausente (se admite serie 1.x.x).',
    };
  }

  if (!isValidMatrix(obj.matrix)) {
    return {
      ok: false,
      error: 'La matriz "matrix" es inválida: debe ser exactamente un cubo 4×4×4 de valores 0 y 1.',
    };
  }

  const thought =
    obj.thought === null || obj.thought === undefined
      ? null
      : typeof obj.thought === 'string'
      ? obj.thought.slice(0, MAX_TEXT_LENGTH)
      : null;

  const thoughtsRaw = Array.isArray(obj.thoughts) ? obj.thoughts.slice(0, MAX_HISTORY_ITEMS) : [];
  const thoughts: SavedThought[] = [];
  for (let i = 0; i < thoughtsRaw.length; i++) {
    const sanitized = sanitizeThoughtEntry(thoughtsRaw[i], `imp-thought-${i}`);
    if (sanitized) thoughts.push(sanitized);
  }

  const historyRaw = Array.isArray(obj.exportHistory)
    ? obj.exportHistory.slice(0, MAX_HISTORY_ITEMS)
    : [];
  const exportHistory: ExportHistoryEntry[] = [];
  for (let i = 0; i < historyRaw.length; i++) {
    const sanitized = sanitizeExportEntry(historyRaw[i], `imp-export-${i}`);
    if (sanitized) exportHistory.push(sanitized);
  }

  const logsRaw = Array.isArray(obj.logs) ? obj.logs.slice(0, MAX_HISTORY_ITEMS) : [];
  const logs: MatrixLogEntry[] = [];
  for (let i = 0; i < logsRaw.length; i++) {
    const item = logsRaw[i] as Record<string, unknown>;
    if (item && typeof item === 'object' && typeof item.msg === 'string') {
      const type = item.type === 'hex' || item.type === 'brain' || item.type === 'system' ? item.type : 'system';
      logs.push({
        id: typeof item.id === 'string' ? item.id.slice(0, 80) : `imp-log-${i}`,
        type,
        msg: item.msg.slice(0, 300),
        timestamp:
          typeof item.timestamp === 'number' && Number.isFinite(item.timestamp)
            ? item.timestamp
            : Date.now(),
      });
    }
  }

  const rawParams = obj.params && typeof obj.params === 'object' ? (obj.params as Record<string, unknown>) : {};
  const params: MatrixParams = {
    temperature:
      typeof rawParams.temperature === 'number' && Number.isFinite(rawParams.temperature)
        ? Math.min(1, Math.max(0, rawParams.temperature))
        : 0.7,
    depth:
      typeof rawParams.depth === 'number' && Number.isFinite(rawParams.depth)
        ? Math.min(8, Math.max(1, Math.round(rawParams.depth)))
        : 4,
    complexity:
      typeof rawParams.complexity === 'string' && ['low', 'medium', 'high'].includes(rawParams.complexity)
        ? rawParams.complexity
        : 'high',
  };

  return {
    ok: true,
    data: {
      format: CUBO_FORMAT_ID,
      version: obj.version,
      createdAt:
        typeof obj.createdAt === 'string' && !Number.isNaN(Date.parse(obj.createdAt))
          ? obj.createdAt
          : new Date().toISOString(),
      core: typeof obj.core === 'string' ? obj.core.slice(0, 60) : CORE_NAME,
      bitBus:
        typeof obj.bitBus === 'number' && Number.isFinite(obj.bitBus) ? obj.bitBus : BIT_BUS_WIDTH,
      matrix: cloneMatrix(obj.matrix),
      thought,
      thoughts,
      exportHistory,
      logs,
      params,
    },
  };
}
