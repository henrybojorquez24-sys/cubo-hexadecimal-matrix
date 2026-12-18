'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Box, 
  Cpu, 
  Zap, 
  Terminal, 
  Layers, 
  Globe, 
  Radio, 
  Wifi, 
  Settings, 
  Activity, 
  Binary, 
  Scan,
  Database,
  ShieldCheck,
  Smartphone,
  QrCode,
  Lock,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Trash2,
  Share2,
  Info,
  Rotate3d,
  Hash,
  Grid3X3,
  Lightbulb,
  ArrowRightLeft,
  ChevronRight,
  Download,
  AlertCircle,
  CheckCircle2,
  History,
  SlidersHorizontal,
  FileJson,
  FileText,
  ChevronDown,
  ChevronUp,
  Loader2,
  Mic,
  MessageSquare,
  Maximize,
  Upload,
  Save,
  Volume2,
  VolumeX
} from 'lucide-react';
import { db, auth } from '@/lib/firebase';
import { 
  collection, 
  addDoc, 
  query, 
  where, 
  onSnapshot, 
  deleteDoc, 
  doc, 
  serverTimestamp 
} from 'firebase/firestore';
import { signInAnonymously, onAuthStateChanged, User } from 'firebase/auth';
import { HexAPI } from '@/lib/hex-api';
import {
  CUBO_FORMAT_ID,
  CORE_NAME,
  GRID_SIZE,
  buildExportPayload,
  computeHexSignature,
  countActiveBits,
  isValidMatrix,
  validateImportPayload,
  type Bit,
  type ExportHistoryEntry,
  type MatrixState,
  type SavedThought,
  type StorageMeta,
  type ThoughtSource,
} from '@/lib/cubo-matrix';
import dynamic from 'next/dynamic';

const LS_THOUGHTS_KEY = 'cubo_matrix_thoughts_v1';
const LS_EXPORTS_KEY = 'cubo_matrix_export_history_v1';

const LOADING_STORAGE_META: StorageMeta = {
  mode: 'server-memory',
  durableAcrossRestarts: false,
  label: 'Conectando con /api/memory...',
  description:
    'Consultando la API del servidor y sincronizando con el respaldo local del navegador.',
};

const DEFAULT_LOCAL_STORAGE_META: StorageMeta = {
  mode: 'local-only',
  durableAcrossRestarts: false,
  label: 'Solo navegador (localStorage)',
  description:
    'La API del servidor no respondió; los pensamientos e historial se guardan únicamente en este navegador.',
};

const GoldenHexClock = dynamic(() => import('@/components/GoldenHexClock').then(mod => mod.GoldenHexClock), { 
  ssr: false,
  loading: () => (
    <div className="flex flex-col items-center justify-center p-4 bg-[#0b1120] border border-[#38bdf8]/20 rounded-2xl shadow-[0_0_20px_rgba(56,189,248,0.1)] opacity-50">
      <div className="text-[10px] text-[#64748b] font-mono mb-2 tracking-[0.3em] uppercase">Cargando Reloj...</div>
      <div className="flex gap-3 items-center">
        <div className="text-2xl font-black text-[#38bdf8] font-mono tracking-tighter">0x--</div>
        <div className="w-1 h-1 rounded-full bg-[#f59e0b] animate-pulse" />
        <div className="text-2xl font-black text-[#38bdf8] font-mono tracking-tighter">0x--</div>
        <div className="w-1 h-1 rounded-full bg-[#f59e0b] animate-pulse" />
        <div className="text-2xl font-black text-[#f59e0b] font-mono tracking-tighter">0x--</div>
      </div>
    </div>
  )
});

const Matrix3DBackground = dynamic(() => import('@/components/Matrix3DBackground'), {
  ssr: false,
});

export default function CuboMatrixPage() {
  // --- State ---
  const [matrix, setMatrix] = useState<MatrixState>(() => 
    Array(GRID_SIZE).fill(0).map(() => 
      Array(GRID_SIZE).fill(0).map(() => 
        Array(GRID_SIZE).fill(0).map(() => 0 as Bit)
      )
    )
  );

  const [rotation, setRotation] = useState({ x: -20, y: 35 });
  const [zoom, setZoom] = useState(1);
  const [activeLayer, setActiveLayer] = useState<number | null>(null);
  const [showHexOverlay, setShowHexOverlay] = useState(true);
  const [viewMode, setViewMode] = useState<'3d' | 'layers'>('3d');
  const [thought, setThought] = useState<string | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [phiMode, setPhiMode] = useState(false);
  const [fibMode, setFibMode] = useState(false);
  const [curiosities, setCuriosities] = useState<{ id: number; x: number; y: number }[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  const [user, setUser] = useState<User | null>(null);
  const [vaultNodes, setVaultNodes] = useState<any[]>([]);
  const [newVaultData, setNewVaultData] = useState("");
  const [isVaultLoading, setIsVaultLoading] = useState(false);

  // --- Advanced Operational State ---
  const [logs, setLogs] = useState<{ id: string; type: 'system' | 'hex' | 'brain'; msg: string; timestamp: number }[]>(() => [
    { id: 'init', type: 'system', msg: 'REALTIME LINK ESTABLISHED: CUBO.MATRIX [v1.0.hex]', timestamp: 0 }
  ]);
  const nextId = useRef(0);
  const getStableId = () => {
    nextId.current += 1;
    return `${Date.now()}-${nextId.current}`;
  };

  const [params, setParams] = useState({ temperature: 0.7, depth: 4, complexity: 'high' });
  const [toasts, setToasts] = useState<{ id: string; type: 'success' | 'error' | 'info'; msg: string }[]>([]);
  const [showTerminal, setShowTerminal] = useState(false);
  const [isOverclocked, setIsOverclocked] = useState(false);
  const [terminalMode, setTerminalMode] = useState<'standard' | 'solaris'>('standard');
  const [isAutoAnimating, setIsAutoAnimating] = useState(false);
  const [solarisLogs, setSolarisLogs] = useState<string[]>([]);
  const [loadProgress, setLoadProgress] = useState(0);
  const [speechTranscript, setSpeechTranscript] = useState("");
  const [ripples, setRipples] = useState<{ id: string; l: number; r: number; c: number }[]>([]);
  const [hoveredBit, setHoveredBit] = useState<{ l: number; r: number; c: number } | null>(null);
  const [isSuggesting, setIsSuggesting] = useState(false);

  // --- Learning Memory, Export/Import & TTS State ---
  const [savedThoughts, setSavedThoughts] = useState<SavedThought[]>([]);
  const [exportHistory, setExportHistory] = useState<ExportHistoryEntry[]>([]);
  const [storageMeta, setStorageMeta] = useState<StorageMeta>(LOADING_STORAGE_META);
  const [isMemoryLoading, setIsMemoryLoading] = useState(true);
  const [isSavingThought, setIsSavingThought] = useState(false);
  const [manualThoughtInput, setManualThoughtInput] = useState('');
  const [thoughtSource, setThoughtSource] = useState<ThoughtSource | null>(null);
  const [brainWarning, setBrainWarning] = useState<string | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [ttsStatus, setTtsStatus] = useState<'idle' | 'gemini' | 'browser' | 'unavailable'>('idle');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [lastAudioBase64, setLastAudioBase64] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragMovedRef = useRef(false);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const hasFirebaseConfig = Boolean(db && auth);

  const ethChars = useMemo(() => ['ሀ', 'ለ', 'ሐ', 'መ', 'ሠ', 'ረ', 'ሰ'], []);

  const addLog = useCallback((type: 'system' | 'hex' | 'brain', msg: string) => {
    setLogs(prev => [{ id: getStableId(), type, msg, timestamp: Date.now() }, ...prev.slice(0, 49)]);
  }, []);

  const addToast = useCallback((type: 'success' | 'error' | 'info', msg: string) => {
    const id = getStableId();
    setToasts(prev => [...prev, { id, type, msg }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 5000);
  }, []);

  const persistLocalBackup = useCallback(
    (thoughts: SavedThought[], history: ExportHistoryEntry[]) => {
      try {
        localStorage.setItem(LS_THOUGHTS_KEY, JSON.stringify(thoughts.slice(0, 100)));
        localStorage.setItem(LS_EXPORTS_KEY, JSON.stringify(history.slice(0, 100)));
      } catch {
        // Ignorar si localStorage está lleno o bloqueado
      }
    },
    []
  );

  // Hydrate memory from /api/memory + synchronized localStorage backup
  useEffect(() => {
    let cancelled = false;

    const loadLocalBackup = (): { thoughts: SavedThought[]; history: ExportHistoryEntry[] } => {
      try {
        const rawT = localStorage.getItem(LS_THOUGHTS_KEY);
        const rawH = localStorage.getItem(LS_EXPORTS_KEY);
        return {
          thoughts: rawT ? (JSON.parse(rawT) as SavedThought[]) : [],
          history: rawH ? (JSON.parse(rawH) as ExportHistoryEntry[]) : [],
        };
      } catch {
        return { thoughts: [], history: [] };
      }
    };

    const hydrate = async () => {
      const local = loadLocalBackup();
      const fetchMemoryWithRetry = async () => {
        try {
          const res = await fetch('/api/memory', { cache: 'no-store' });
          if (res.ok) return res;
        } catch {
          // Reintentar una vez por si next dev está compilando en frío
        }
        await new Promise((resolve) => setTimeout(resolve, 1200));
        return fetch('/api/memory', { cache: 'no-store' });
      };

      try {
        const [memRes, brainRes] = await Promise.all([
          fetchMemoryWithRetry(),
          fetch('/api/brain', { cache: 'no-store' }).catch(() => null),
        ]);

        if (!cancelled && brainRes && brainRes.ok) {
          const brainInfo = await brainRes.json();
          setGeminiConfigured(Boolean(brainInfo.geminiConfigured));
        }

        if (!memRes.ok) throw new Error('API memoria no disponible');
        const serverData = await memRes.json();
        const serverThoughts: SavedThought[] = Array.isArray(serverData.thoughts)
          ? serverData.thoughts
          : [];
        const serverHistory: ExportHistoryEntry[] = Array.isArray(serverData.exportHistory)
          ? serverData.exportHistory
          : [];

        const tIds = new Set(serverThoughts.map((t) => t.id));
        const mergedThoughts = [
          ...serverThoughts,
          ...local.thoughts.filter((t) => t && typeof t.id === 'string' && !tIds.has(t.id)),
        ].slice(0, 100);

        const hIds = new Set(serverHistory.map((h) => h.id));
        const mergedHistory = [
          ...serverHistory,
          ...local.history.filter((h) => h && typeof h.id === 'string' && !hIds.has(h.id)),
        ].slice(0, 100);

        if (!cancelled) {
          setSavedThoughts(mergedThoughts);
          setExportHistory(mergedHistory);
          if (serverData.storage) {
            setStorageMeta(serverData.storage as StorageMeta);
          }
          persistLocalBackup(mergedThoughts, mergedHistory);
          if (mergedThoughts.length > 0) {
            setThought((prev) => prev || mergedThoughts[0].text);
            setThoughtSource((prev) => prev || mergedThoughts[0].source);
          }
        }
      } catch {
        if (!cancelled) {
          setSavedThoughts(local.thoughts);
          setExportHistory(local.history);
          setStorageMeta(DEFAULT_LOCAL_STORAGE_META);
          if (local.thoughts.length > 0) {
            setThought((prev) => prev || local.thoughts[0].text);
            setThoughtSource((prev) => prev || local.thoughts[0].source);
          }
        }
      } finally {
        if (!cancelled) {
          setIsMemoryLoading(false);
          if (typeof window !== 'undefined' && !('speechSynthesis' in window)) {
            setTtsStatus('unavailable');
          }
        }
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [persistLocalBackup]);

  const saveThoughtToMemory = useCallback(
    async (
      text: string,
      source: ThoughtSource,
      prompt?: string,
      matrixSnapshot?: MatrixState,
      silent = false
    ) => {
      const cleanText = text.trim();
      if (!cleanText) {
        if (!silent) addToast('error', 'No hay pensamiento para guardar.');
        return;
      }

      const targetMatrix = matrixSnapshot ?? matrix;
      const activeBits = countActiveBits(targetMatrix);
      const hexSignature = computeHexSignature(targetMatrix);
      setIsSavingThought(true);

      try {
        const res = await fetch('/api/memory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_thought',
            text: cleanText,
            prompt,
            source,
            matrix: targetMatrix,
            activeBits,
            hexSignature,
          }),
        });

        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Error del servidor al guardar memoria.');
        }

        const data = await res.json();
        const nextThoughts: SavedThought[] = Array.isArray(data.thoughts) ? data.thoughts : [];
        const nextHistory: ExportHistoryEntry[] = Array.isArray(data.exportHistory)
          ? data.exportHistory
          : exportHistory;
        setSavedThoughts(nextThoughts);
        if (data.storage) setStorageMeta(data.storage as StorageMeta);
        persistLocalBackup(nextThoughts, nextHistory);
        if (!silent) {
          addToast('success', 'Pensamiento guardado en servidor y respaldo local.');
          addLog('system', `MEMORIA GUARDADA: ${hexSignature}`);
        }
      } catch {
        const fallbackEntry: SavedThought = {
          id: getStableId(),
          text: cleanText,
          prompt,
          source,
          createdAt: new Date().toISOString(),
          activeBits,
          hexSignature,
          matrix: targetMatrix,
        };
        setSavedThoughts((prev) => {
          const next = [fallbackEntry, ...prev].slice(0, 100);
          persistLocalBackup(next, exportHistory);
          return next;
        });
        setStorageMeta(DEFAULT_LOCAL_STORAGE_META);
        if (!silent) {
          addToast('info', 'Servidor no disponible: pensamiento guardado en localStorage.');
        }
      } finally {
        setIsSavingThought(false);
      }
    },
    [matrix, exportHistory, persistLocalBackup, addToast, addLog]
  );

  const deleteSavedThought = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/memory?kind=thought&id=${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        if (res.ok) {
          const data = await res.json();
          const nextThoughts: SavedThought[] = Array.isArray(data.thoughts)
            ? data.thoughts
            : savedThoughts.filter((t) => t.id !== id);
          setSavedThoughts(nextThoughts);
          if (data.storage) setStorageMeta(data.storage as StorageMeta);
          persistLocalBackup(nextThoughts, exportHistory);
          addToast('info', 'Pensamiento eliminado del historial.');
          return;
        }
      } catch {
        // Fallback local
      }
      setSavedThoughts((prev) => {
        const next = prev.filter((t) => t.id !== id);
        persistLocalBackup(next, exportHistory);
        return next;
      });
      addToast('info', 'Pensamiento eliminado del respaldo local.');
    },
    [savedThoughts, exportHistory, persistLocalBackup, addToast]
  );

  // --- Animation Cycle ---
  useEffect(() => {
    let rotationInterval: NodeJS.Timeout;
    let pulseInterval: NodeJS.Timeout;

    if (isAutoAnimating) {
      setTimeout(() => {
        addToast('info', 'ANIMATION CYCLE: ACTIVE [LIVE DATA STREAM]');
        addLog('system', 'HEURISTIC SCANNER ENGAGED: ROTATION + BIT_PULSE ACTIVE');
      }, 0);

      rotationInterval = setInterval(() => {
        setRotation(prev => ({
          x: prev.x + (Math.random() - 0.5) * 5,
          y: prev.y + 2
        }));
      }, 50);

      pulseInterval = setInterval(() => {
        const l = Math.floor(Math.random() * GRID_SIZE);
        const r = Math.floor(Math.random() * GRID_SIZE);
        const c = Math.floor(Math.random() * GRID_SIZE);
        
        setMatrix(prev => {
          const next = [...prev];
          next[l] = [...next[l]];
          next[l][r] = [...next[l][r]];
          next[l][r][c] = next[l][r][c] === 0 ? 1 : 0;
          return next;
        });

        if (Math.random() > 0.7) {
          const char = ethChars[Math.floor(Math.random() * ethChars.length)];
          addLog('hex', `SYNC_PULSE: ${char} [0x${Math.floor(Math.random() * 0xFF).toString(16)}]`);
        }
      }, 800);
    }

    return () => {
      clearInterval(rotationInterval);
      clearInterval(pulseInterval);
    };
  }, [isAutoAnimating, addLog, addToast, ethChars]);

  const handleWheel = (e: React.WheelEvent) => {
    if (viewMode === '3d') {
      setZoom(prev => Math.min(Math.max(prev - e.deltaY * 0.001, 0.5), 3));
    }
  };

  const startVoiceLink = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      addToast('error', 'VOICE LINK: NOT SUPPORTED BY HARDWARE');
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();

    recognition.lang = 'es-ES';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
      setIsListening(true);
      addToast('info', 'VOICE LINK: LISTENING...');
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setSpeechTranscript(transcript);
      addLog('brain', `VOICE_CMD: ${transcript.toUpperCase()}`);
      addToast('success', 'VOICE_CMD: TRANSMITTED');
      
      // Auto-trigger thinking with the transcript
      syncBrain(transcript);
    };

    recognition.onerror = (event: any) => {
      setIsListening(false);
      addToast('error', `VOICE_LINK ERROR: ${event.error}`);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.start();
  };

  const solarisBoot = [
    'solaris@kernel-1.618:~# RUN DTRACE',
    'mdb -k',
    'zpool status',
    'kstat -p',
    'help',
    '[02:24:59.161] solaris@kernel:~# sysdef | grep solaris_kernel',
    '--- Solaris Kernel 1.618 Hex Boot System ---',
    'Kernel version: Solaris 1.618-GEN-E64',
    'Host ID: 0x16180BCA3',
    'Memory segments: 0x7FFF00000000 - 0x7FFFFFFFFFFF [ACTIVE]',
    'Slab Alignment: phi-coefficient-optimized (1.618)',
    '--- TIME CAPSULE DETECTED ---',
    'Target: 144,000 Heuristic Nodes Synchronization',
    'Status: VAULT_LOCKED_PENDING_PHI',
    '[02:25:00.041] solaris@kernel:~# dtrace -n "syscall:::entry"',
    '2 142 write:entry [Thread: 0x16B76, PC: 0x7FFF162199F0]',
    '1 325 ioctl:entry [Thread: 0x170B7, PC: 0x7FFF1623C437]',
    '2 156 close:entry [Thread: 0x16FE2, PC: 0x7FFF16198A5D]',
    '3 361 zfs_ioctl:entry [Thread: 0x168F0, PC: 0x7FFF16211461]',
    '2 386 read:entry [Thread: 0x1669B, PC: 0x7FFF16191772]',
    '3 374 forkall:entry [Thread: 0x163E9, PC: 0x7FFF1620E11C]',
    '1 128 write:entry [Thread: 0x16500, PC: 0x7FFF161B5657]',
    '0 336 open:entry [Thread: 0x163C7, PC: 0x7FFF16205568]',
    '0 146 read:entry [Thread: 0x169A3, PC: 0x7FFF1618F81A]',
    '1 415 open:entry [Thread: 0x16A1A, PC: 0x7FFF161FAF22]',
    '2 164 write:entry [Thread: 0x16AD2, PC: 0x7FFF16185448]',
    '0 167 write:entry [Thread: 0x169ED, PC: 0x7FFF161D1E24]',
    '2 468 write:entry [Thread: 0x164B1, PC: 0x7FFF161BF67B]',
    '1 243 close:entry [Thread: 0x1649C, PC: 0x7FFF1625D93F]',
    '0 421 forkall:entry [Thread: 0x16BDD, PC: 0x7FFF162328A6]',
    '0 298 write:entry [Thread: 0x16D3B, PC: 0x7FFF1625B677]',
    '2 130 write:entry [Thread: 0x16AEA, PC: 0x7FFF16249EA1]',
    '3 222 zfs_ioctl:entry [Thread: 0x169B2, PC: 0x7FFF161E4EC4]',
    '1 142 pollsys:entry [Thread: 0x16D3E, PC: 0x7FFF161E4E0C]',
    '0 493 yield:entry [Thread: 0x16EDB, PC: 0x7FFF16247EEA]',
    '2 126 read:entry [Thread: 0x16EF5, PC: 0x7FFF161C2069]',
    '1 157 zfs_ioctl:entry [Thread: 0x165B3, PC: 0x7FFF161C482B]',
    '2 163 sysevent:entry [Thread: 0x16FA4, PC: 0x7FFF161D20D2]',
    '0 130 ioctl:entry [Thread: 0x1619D, PC: 0x7FFF16227B22]',
    '1 428 open:entry [Thread: 0x167BB, PC: 0x7FFF161ABB64]',
    '2 405 forkall:entry [Thread: 0x1683E, PC: 0x7FFF16267569]',
    '0 117 pollsys:entry [Thread: 0x16D5D, PC: 0x7FFF161BBC6A]',
    '3 241 ioctl:entry [Thread: 0x1699F, PC: 0x7FFF1626995C]',
    '2 123 forkall:entry [Thread: 0x16785, PC: 0x7FFF16242AA0]',
    '0 403 sysevent:entry [Thread: 0x17008, PC: 0x7FFF1626002C]',
    '1 363 sysevent:entry [Thread: 0x161CD, PC: 0x7FFF1625DBBF]',
    '1 312 read:entry [Thread: 0x161DF, PC: 0x7FFF16259C9C]',
    '1 422 zfs_ioctl:entry [Thread: 0x16B8E, PC: 0x7FFF1625D632]',
    '2 143 ioctl:entry [Thread: 0x16CDB, PC: 0x7FFF161A5096]',
    '0 238 yield:entry [Thread: 0x16A42, PC: 0x7FFF161B181F]',
    '2 195 zfs_ioctl:entry [Thread: 0x163DA, PC: 0x7FFF161F7023]',
    '0 462 forkall:entry [Thread: 0x16FA9, PC: 0x7FFF161D0B23]',
    '2 252 read:entry [Thread: 0x16D93, PC: 0x7FFF16193349]',
    '3 170 zfs_ioctl:entry [Thread: 0x16E17, PC: 0x7FFF1618A773]',
    '3 412 forkall:entry [Thread: 0x16C56, PC: 0x7FFF16239BB6]',
  ];

  const handleOverclock = () => {
    setIsOverclocked(!isOverclocked);
    if (!isOverclocked) {
      addToast('info', 'OVERCLOCK PROTOCOL ENGAGED');
      addLog('system', 'WARNING: SYSTEM TEMPERATURE RISING - CORE OVERCLOCK ACTIVE');
      setParams(prev => ({ ...prev, temperature: 1.0, complexity: 'high' }));
      setTerminalMode('solaris');
      setShowTerminal(true);
      // Simulate slow boot
      let i = 0;
      const interval = setInterval(() => {
        if (i < solarisBoot.length) {
          setSolarisLogs(prev => [...prev, solarisBoot[i]]);
          i++;
        } else {
          clearInterval(interval);
        }
      }, 50);
    } else {
      addToast('info', 'SHUTDOWN: OVERCLOCK DISABLED');
      setParams(prev => ({ ...prev, temperature: 0.7, complexity: 'medium' }));
      setTerminalMode('standard');
      setSolarisLogs([]);
    }
  };

  // --- Firebase Auth & Subscription ---
  useEffect(() => {
    if (!auth) return;
    if (process.env.NEXT_PUBLIC_FIREBASE_API_KEY) {
      signInAnonymously(auth).catch(console.error);
    }
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!user || !db) return;
    const q = query(collection(db, "secure_nodes"), where("owner_id", "==", user.uid));
    const unsub = onSnapshot(q, (snapshot) => {
      const nodes = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setVaultNodes(nodes);
    });
    return () => unsub();
  }, [user]);

  // --- Logic ---
  const saveToVault = async () => {
    if (!user || !newVaultData || !db) return;
    setIsVaultLoading(true);
    try {
      const hex = HexAPI.encodeToHex(newVaultData);
      await addDoc(collection(db, "secure_nodes"), {
        owner_id: user.uid,
        data_hex: hex,
        type: '77-bit-node',
        metadata: {
          bit_depth: 77
        },
        created_at: serverTimestamp()
      });
      setNewVaultData("");
      syncBrain("Nuevo nodo de información QRL asegurado en la bóveda de 77 bits.");
    } catch (e) {
      console.error(e);
      addToast('error', 'Fallo al guardar en la bóveda');
    } finally {
      setIsVaultLoading(false);
    }
  };

  const deleteFromVault = async (id: string) => {
    if (!db) return;
    try {
      await deleteDoc(doc(db, "secure_nodes", id));
      addToast('success', 'Nodo eliminado de la bóveda');
    } catch (e) {
      console.error(e);
      addToast('error', 'Fallo al eliminar nodo');
    }
  };
  const startCamera = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        addToast('error', 'La cámara no está disponible en este navegador o contexto.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraActive(true);
        addToast('success', 'Cámara activada para análisis visual.');
      }
    } catch (err) {
      console.error("Camera access error:", err);
      addToast('error', 'Permiso de cámara denegado o dispositivo no encontrado.');
    }
  };

  const captureAndReason = async (prompt?: string) => {
    setIsThinking(true);
    let imageBase64 = null;

    if (cameraActive && videoRef.current && canvasRef.current) {
      const context = canvasRef.current.getContext('2d');
      if (context) {
        context.drawImage(videoRef.current, 0, 0, 320, 240);
        imageBase64 = canvasRef.current.toDataURL('image/jpeg').split(',')[1];
      }
    }

    try {
      const response = await fetch('/api/brain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          matrixState: matrix,
          image: imageBase64,
          prompt: prompt || "Observa y razona."
        }),
      });
      const data = await response.json();
      if (data.text) {
        const src: ThoughtSource =
          data.source === 'gemini' || data.source === 'demo-fallback' || data.source === 'demo-local'
            ? data.source
            : 'demo-local';
        setThought(data.text);
        setThoughtSource(src);
        setBrainWarning(data.warning || null);
        if (typeof data.geminiConfigured === 'boolean') {
          setGeminiConfigured(data.geminiConfigured);
        }
        setLastAudioBase64(data.audio || null);
        if (data.audio) {
          playAudio(data.audio, data.text);
        } else {
          speakWithBrowserFallback(data.text);
        }
        void saveThoughtToMemory(data.text, src, prompt || 'Observa y razona.', matrix, true);
      } else if (data.error) {
        setThought(`Error: ${data.error}`);
        addToast('error', data.error);
      }
    } catch {
      setThought("Fallo en la visión o pensamiento.");
      addToast('error', 'No se pudo conectar con /api/brain.');
    } finally {
      setIsThinking(false);
    }
  };

  const toggleSpeech = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setThought("Navegador no soporta voz a texto.");
      return;
    }

    if (isListening) {
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'es-ES';
    recognition.continuous = false;
    
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    
    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      syncBrain(transcript);
    };

    recognition.start();
  };

  const randomizeMatrix = () => {
    const newMatrix = matrix.map((layer) => 
      layer.map((row) => 
        row.map(() => (Math.random() > 0.5 ? 1 : 0) as Bit)
      )
    );
    setMatrix(newMatrix);
  };

  const applyPhiCore = () => {
    setPhiMode(true);
    setFibMode(false);
    // Arrange bits in a "Golden" pattern (Fibonacci-like or 1.618 based distribution)
    const newMatrix = matrix.map((layer, l) => 
      layer.map((row, r) => 
        row.map((_, c) => {
          // A pseudo-random golden distribution
          const val = (l * 1.618 + r * 1.618 + c * 1.618) % 2;
          return val > 1 ? 1 : 0 as Bit;
        })
      )
    );
    setMatrix(newMatrix);
    syncBrain("Sincronización Áurea (Phi) completada. Analiza la resonancia.");
  };

  const applyFibonacciCore = () => {
    setFibMode(true);
    setPhiMode(false);
    
    // Fibonacci sequence for 4x4x4 (64 cells)
    const fib = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144];
    const newMatrix = matrix.map((layer, l) => 
      layer.map((row, r) => 
        row.map((_, c) => {
          const index = l * 16 + r * 4 + c;
          // Use Fibonacci numbers mod 2 to populate bits
          const fibVal = fib[index % fib.length];
          return (fibVal % 2 === 0 ? 1 : 0) as Bit;
        })
      )
    );
    setMatrix(newMatrix);
    syncBrain("Secuencia Fibonacci expandida aplicada. Detecta patrones en la base binaria.");
  };
  const stopSpeech = useCallback(() => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speakWithBrowserFallback = useCallback(
    (rawText: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setTtsStatus('unavailable');
        setIsSpeaking(false);
        return;
      }

      const cleanText = rawText
        .replace(/```json[\s\S]*?```/gi, '')
        .replace(/\[\[\[[\s\S]*?\]\]\]/g, '')
        .trim();

      if (!cleanText) return;

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(cleanText.slice(0, 600));
        utterance.lang = 'es-ES';
        utterance.rate = 1.0;
        const voices = window.speechSynthesis.getVoices();
        const spanishVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith('es-es')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('es'));
        if (spanishVoice) utterance.voice = spanishVoice;

        utterance.onstart = () => {
          setTtsStatus('browser');
          setIsSpeaking(true);
        };
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        setTtsStatus('browser');
        window.speechSynthesis.speak(utterance);
      } catch {
        setTtsStatus('unavailable');
        setIsSpeaking(false);
      }
    },
    []
  );

  const playAudio = (base64Data: string, fallbackText?: string) => {
    try {
      stopSpeech();
      const binaryString = atob(base64Data);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      const arrayBuffer = bytes.buffer;
      
      // Check if it's raw PCM (typical for these API modality outputs if not specified otherwise)
      // Skill says 24kHz. We'll treat as Float32 or Int16 depending on response.
      // Most GenAI TTS returns a wav-like header or raw PCM. 
      // For simplicity and safety, we'll use a Blob approach which handles headers if present.
      const blob = new Blob([arrayBuffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      activeAudioRef.current = audio;
      setTtsStatus('gemini');
      setIsSpeaking(true);
      audio.onended = () => {
        setIsSpeaking(false);
        URL.revokeObjectURL(url);
      };
      audio.play().catch(() => {
        // Fallback: la TTS de Gemini devuelve PCM crudo de 16 bits a 24 kHz sin cabecera WAV, que el navegador no puede decodificar desde un Blob. Reproducirlo con AudioContext.
        try {
          const pcmData = new Int16Array(arrayBuffer);
          const buffer = audioContext.createBuffer(1, pcmData.length, 24000);
          const channelData = buffer.getChannelData(0);
          for (let i = 0; i < pcmData.length; i++) {
            channelData[i] = pcmData[i] / 32768;
          }
          const source = audioContext.createBufferSource();
          source.buffer = buffer;
          source.connect(audioContext.destination);
          void audioContext.resume();
          source.onended = () => setIsSpeaking(false);
          source.start();
          setTtsStatus('gemini');
        } catch (e) {
          console.error("Audio playback error:", e);
          setIsSpeaking(false);
          if (fallbackText) speakWithBrowserFallback(fallbackText);
        } finally {
          URL.revokeObjectURL(url);
        }
      });
    } catch (e) {
      console.error("Audio playback error:", e);
      setIsSpeaking(false);
      if (fallbackText) speakWithBrowserFallback(fallbackText);
    }
  };

  const syncBrain = useCallback(async (customPrompt?: string) => {
    setIsThinking(true);
    setBrainWarning(null);
    setThought(customPrompt ? "Procesando curiosidad..." : "Sincronizando pensamientos...");
    setLoadProgress(10);
    addLog('system', customPrompt ? `CONSULTA: ${customPrompt}` : 'ANÁLISIS HEURÍSTICO INICIADO');
    
    try {
      setLoadProgress(40);
      const response = await fetch('/api/brain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          matrixState: matrix,
          prompt: customPrompt,
          temperature: params.temperature
        }),
      });
      setLoadProgress(80);
      const data = await response.json();
      if (!response.ok && data.error) {
        throw new Error(data.error);
      }

      if (data.text) {
        const src: ThoughtSource =
          data.source === 'gemini' || data.source === 'demo-fallback' || data.source === 'demo-local'
            ? data.source
            : 'demo-local';
        setThought(data.text);
        setThoughtSource(src);
        setBrainWarning(data.warning || null);
        if (typeof data.geminiConfigured === 'boolean') {
          setGeminiConfigured(data.geminiConfigured);
        }

        let nextMatrixForSave = matrix;
        if (isValidMatrix(data.suggestedMatrix)) {
          nextMatrixForSave = data.suggestedMatrix;
          setMatrix(data.suggestedMatrix);
          addLog('brain', 'SISTEMA: CONFIGURACIÓN 4×4×4 APLICADA');
          addToast('success', 'Matriz 4×4×4 actualizada con la configuración sugerida.');
        } else {
          const jsonMatch =
            data.text.match(/```json\s*([\s\S]*?)```/i) || data.text.match(/\[\[\[[\s\S]*?\]\]\]/);
          if (jsonMatch) {
            try {
              const rawJson = jsonMatch[1] || jsonMatch[0];
              const possibleMatrix = JSON.parse(rawJson);
              if (isValidMatrix(possibleMatrix)) {
                nextMatrixForSave = possibleMatrix;
                setMatrix(possibleMatrix);
                addLog('brain', 'SISTEMA: CONFIGURACIÓN SUGERIDA APLICADA');
                addToast('success', 'Estructura de matriz sincronizada.');
              }
            } catch {
              // Bloque JSON no corresponde a una matriz válida
            }
          }
        }

        setLastAudioBase64(data.audio || null);
        if (data.audio) {
          playAudio(data.audio, data.text);
        } else {
          speakWithBrowserFallback(data.text);
        }

        addLog(
          'brain',
          `[${src === 'gemini' ? 'GEMINI' : 'DEMO LOCAL'}] ${data.text.substring(0, 60)}...`
        );
        addToast(
          src === 'gemini' ? 'success' : 'info',
          src === 'gemini'
            ? 'Análisis Gemini completado.'
            : 'Análisis heurístico local simulado (sin GEMINI_API_KEY o respaldo).'
        );

        void saveThoughtToMemory(data.text, src, customPrompt, nextMatrixForSave, true);
      }
      setLoadProgress(100);
    } catch (err) {
      console.error(err);
      addLog('system', 'ERROR: FALLO DE ANÁLISIS');
      addToast('error', 'Error de conexión con /api/brain.');
    } finally {
      setTimeout(() => {
        setIsThinking(false);
        setLoadProgress(0);
      }, 500);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matrix, params.temperature, addLog, addToast, saveThoughtToMemory, speakWithBrowserFallback]);

  const suggestConfiguration = async (goal: 'entropy' | 'symmetry' | 'phi') => {
    if (isSuggesting) return;
    setIsSuggesting(true);
    
    const goalPrompt = {
      entropy: "Genera una configuración 4x4x4 de bits (0 y 1) para MÁXIMA ENTROPÍA. Responde con un bloque JSON [][][] y un breve comentario.",
      symmetry: "Genera una configuración 4x4x4 de bits (0 y 1) para SIMETRÍA PERFECTA. Responde con un bloque JSON [][][] y un breve comentario.",
      phi: "Genera una configuración 4x4x4 de bits (0 y 1) basada en la PROPORCIÓN ÁUREA. Responde con un bloque JSON [][][] y un breve comentario."
    };

    try {
      await syncBrain(goalPrompt[goal]);
    } finally {
      setIsSuggesting(false);
    }
  };

  const exportData = async (format: 'json' | 'txt' | 'csv') => {
    let content = '';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    let filename = `cubo_matrix_${stamp}`;
    let mime = 'text/plain;charset=utf-8';
    const activeBits = countActiveBits(matrix);
    const hexSignature = computeHexSignature(matrix);

    if (format === 'json') {
      const payload = buildExportPayload({
        matrix,
        thought,
        thoughts: savedThoughts,
        exportHistory,
        logs,
        params,
      });
      content = JSON.stringify(payload, null, 2);
      filename += '.cubo.matrix.json';
      mime = 'application/json;charset=utf-8';
    } else if (format === 'txt') {
      content = `CUBO.MATRIX EXPORT (${CORE_NAME} · 77-bit conceptual)\n`;
      content += `FECHA: ${new Date().toISOString()}\n`;
      content += `FIRMA HEX: ${hexSignature}\n`;
      content += `BITS ACTIVOS: ${activeBits}/64\n`;
      content += `PENSAMIENTO ACTUAL: ${thought || 'N/A'}\n\n`;
      content += `PENSAMIENTOS GUARDADOS (${savedThoughts.length}):\n`;
      content += savedThoughts
        .map((t) => `[${t.createdAt}] (${t.source}) ${t.text}`)
        .join('\n');
      content += `\n\nLOGS:\n${logs.map((l) => `[${new Date(l.timestamp).toLocaleTimeString()}] ${l.type}: ${l.msg}`).join('\n')}`;
      filename += '.txt';
    } else {
      content = `ID,Tipo,Mensaje,Timestamp\n`;
      content += logs
        .map((l) => `${l.id},${l.type},"${l.msg.replace(/"/g, '""')}",${l.timestamp}`)
        .join('\n');
      filename += '.csv';
      mime = 'text/csv;charset=utf-8';
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    try {
      const res = await fetch('/api/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'record_export',
          format,
          filename,
          thoughtCount: savedThoughts.length,
          activeBits,
          hexSignature,
          schemaFormat: format === 'json' ? CUBO_FORMAT_ID : format.toUpperCase(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const nextHistory: ExportHistoryEntry[] = Array.isArray(data.exportHistory)
          ? data.exportHistory
          : exportHistory;
        setExportHistory(nextHistory);
        if (data.storage) setStorageMeta(data.storage as StorageMeta);
        persistLocalBackup(savedThoughts, nextHistory);
      } else {
        throw new Error('offline');
      }
    } catch {
      const entry: ExportHistoryEntry = {
        id: getStableId(),
        format,
        filename,
        createdAt: new Date().toISOString(),
        thoughtCount: savedThoughts.length,
        activeBits,
        hexSignature,
        schemaFormat: format === 'json' ? CUBO_FORMAT_ID : format.toUpperCase(),
      };
      setExportHistory((prev) => {
        const next = [entry, ...prev].slice(0, 100);
        persistLocalBackup(savedThoughts, next);
        return next;
      });
    }

    addToast(
      'success',
      format === 'json'
        ? `Exportado ${CUBO_FORMAT_ID} JSON: ${filename}`
        : `Exportación ${format.toUpperCase()} completada`
    );
    addLog('system', `EXPORTACIÓN ${format.toUpperCase()}: ${filename}`);
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportError(null);
    setImportSuccess(null);

    if (file.size > 2_000_000) {
      const msg = 'Archivo demasiado grande (máximo 2 MB).';
      setImportError(msg);
      addToast('error', msg);
      return;
    }

    let parsed: unknown;
    try {
      const text = await file.text();
      parsed = JSON.parse(text);
    } catch {
      const msg = 'JSON inválido: verifica que el archivo esté bien formado.';
      setImportError(msg);
      addToast('error', msg);
      return;
    }

    const validation = validateImportPayload(parsed);
    if (!validation.ok) {
      setImportError(validation.error);
      addToast('error', validation.error);
      return;
    }

    const imported = validation.data;
    setMatrix(imported.matrix);
    setParams(imported.params);
    if (imported.thought !== null) {
      setThought(imported.thought);
      setThoughtSource('imported');
    }
    if (imported.logs.length > 0) {
      setLogs(imported.logs);
    }

    try {
      const res = await fetch('/api/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'merge_import',
          thoughts: imported.thoughts,
          exportHistory: imported.exportHistory,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const nextT: SavedThought[] = Array.isArray(data.thoughts) ? data.thoughts : imported.thoughts;
        const nextH: ExportHistoryEntry[] = Array.isArray(data.exportHistory)
          ? data.exportHistory
          : imported.exportHistory;
        setSavedThoughts(nextT);
        setExportHistory(nextH);
        if (data.storage) setStorageMeta(data.storage as StorageMeta);
        persistLocalBackup(nextT, nextH);
      } else {
        throw new Error('offline');
      }
    } catch {
      setSavedThoughts((prev) => {
        const seen = new Set(prev.map((t) => t.id));
        const merged = [...imported.thoughts.filter((t) => !seen.has(t.id)), ...prev].slice(0, 100);
        persistLocalBackup(merged, exportHistory);
        return merged;
      });
      setExportHistory((prev) => {
        const seen = new Set(prev.map((e) => e.id));
        const merged = [...imported.exportHistory.filter((e) => !seen.has(e.id)), ...prev].slice(
          0,
          100
        );
        persistLocalBackup(savedThoughts, merged);
        return merged;
      });
    }

    const okMsg = `Importado ${imported.format} v${imported.version} (${imported.core}): ${countActiveBits(imported.matrix)}/64 bits, ${imported.thoughts.length} pensamientos y ${imported.exportHistory.length} exportaciones.`;
    setImportSuccess(okMsg);
    addToast('success', 'Archivo CUBO.MATRIX importado y restaurado.');
    addLog('system', `IMPORTACIÓN OK: ${file.name}`);
  };

  // Visual-only curiosity dots (does not auto-call Gemini API or trigger TTS without user action)
  useEffect(() => {
    const interval = setInterval(() => {
      if (Math.random() > 0.7 && !isThinking) {
        setCuriosities(prev => [
          ...prev.slice(-4),
          { id: performance.now(), x: (Math.random() - 0.5) * 100, y: (Math.random() - 0.5) * 100 }
        ]);
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [isThinking]);

  const toggleBit = (l: number, r: number, c: number) => {
    if (dragMovedRef.current) return;
    const newMatrix = [...matrix];
    newMatrix[l] = [...newMatrix[l]];
    newMatrix[l][r] = [...newMatrix[l][r]];
    newMatrix[l][r][c] = newMatrix[l][r][c] === 0 ? 1 : 0;
    setMatrix(newMatrix);

    const id = getStableId();
    setRipples(prev => [...prev, { id, l, r, c }]);
    setTimeout(() => {
      setRipples(prev => prev.filter(r => r.id !== id));
    }, 1000);
  };

  const calculateHex = (bits: Bit[]) => {
    const binaryStr = bits.join('');
    const decimal = parseInt(binaryStr, 2);
    return decimal.toString(16).toUpperCase();
  };

  const layerHexValues = useMemo(() => {
    return matrix.map(layer => 
      layer.map(row => calculateHex(row))
    );
  }, [matrix]);

  // --- Rendering Helpers ---
  const render3DCube = () => {
    return (
      <div 
        className="relative w-80 h-80 preserve-3d transition-transform duration-150 ease-out cursor-grab active:cursor-grabbing select-none touch-none"
        onWheel={handleWheel}
        style={{ 
          transform: `rotateX(${rotation.x}deg) rotateY(${rotation.y}deg) scale(${zoom})`,
        }}
        onMouseDown={(e) => {
          const startX = e.pageX;
          const startY = e.pageY;
          const initialX = rotation.x;
          const initialY = rotation.y;
          dragMovedRef.current = false;

          const handleMouseMove = (moveEvent: MouseEvent) => {
            const deltaX = moveEvent.pageX - startX;
            const deltaY = moveEvent.pageY - startY;
            if (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4) {
              dragMovedRef.current = true;
            }
            setRotation({
              x: initialX - deltaY * 0.5,
              y: initialY + deltaX * 0.5
            });
          };

          const handleMouseUp = () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
            setTimeout(() => {
              dragMovedRef.current = false;
            }, 0);
          };

          document.addEventListener('mousemove', handleMouseMove);
          document.addEventListener('mouseup', handleMouseUp);
        }}
        onTouchStart={(e) => {
          const touch = e.touches[0];
          if (!touch) return;
          const startX = touch.pageX;
          const startY = touch.pageY;
          const initialX = rotation.x;
          const initialY = rotation.y;
          dragMovedRef.current = false;

          const handleTouchMove = (moveEvent: TouchEvent) => {
            const t = moveEvent.touches[0];
            if (!t) return;
            const deltaX = t.pageX - startX;
            const deltaY = t.pageY - startY;
            if (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5) {
              dragMovedRef.current = true;
            }
            setRotation({
              x: initialX - deltaY * 0.5,
              y: initialY + deltaX * 0.5
            });
          };

          const handleTouchEnd = () => {
            document.removeEventListener('touchmove', handleTouchMove);
            document.removeEventListener('touchend', handleTouchEnd);
            setTimeout(() => {
              dragMovedRef.current = false;
            }, 0);
          };

          document.addEventListener('touchmove', handleTouchMove, { passive: true });
          document.addEventListener('touchend', handleTouchEnd);
        }}
      >
        {matrix.map((layer, lIdx) => (
          <div 
            key={`layer-${lIdx}`}
            className="absolute inset-0 preserve-3d"
            style={{ 
              transform: `translateZ(${(lIdx - (GRID_SIZE - 1) / 2) * 50}px)`,
              opacity: activeLayer !== null && activeLayer !== lIdx ? 0.2 : 1,
              transition: 'opacity 0.3s'
            }}
          >
            {layer.map((row, rIdx) => (
              <div key={`row-${rIdx}`} className="flex gap-2 mb-2 preserve-3d">
                {row.map((bit, cIdx) => {
                  const isHovered = hoveredBit?.l === lIdx && hoveredBit?.r === rIdx && hoveredBit?.c === cIdx;
                  const isNeighbor = hoveredBit && (
                    (hoveredBit.l === lIdx && Math.abs(hoveredBit.r - rIdx) + Math.abs(hoveredBit.c - cIdx) === 1) ||
                    (hoveredBit.r === rIdx && hoveredBit.c === cIdx && Math.abs(hoveredBit.l - lIdx) === 1)
                  );

                  return (
                    <motion.div
                      key={`cell-${lIdx}-${rIdx}-${cIdx}`}
                      whileHover={{ scale: 1.15 }}
                      whileTap={{ scale: 0.9 }}
                      onMouseEnter={() => setHoveredBit({ l: lIdx, r: rIdx, c: cIdx })}
                      onMouseLeave={() => setHoveredBit(null)}
                      onClick={() => toggleBit(lIdx, rIdx, cIdx)}
                      className={`
                        relative w-10 h-10 flex items-center justify-center border-2 rounded-md
                        cursor-pointer transition-all duration-200 text-xs font-mono font-bold overflow-hidden
                        ${bit === 1 
                          ? 'bg-[#38bdf8] border-[#38bdf8] text-black shadow-[0_0_15px_rgba(56,189,248,0.6)]' 
                          : 'bg-[#0b1120] border-[#1e293b] text-[#38bdf8]/40 hover:border-[#38bdf8]/40'}
                        ${isNeighbor ? 'border-[#38bdf8] shadow-[0_0_10px_rgba(56,189,248,0.3)] !opacity-100' : ''}
                        ${isHovered ? 'z-20 border-white ring-2 ring-[#38bdf8]/50' : ''}
                      `}
                    >
                      {bit}
                      <AnimatePresence>
                        {ripples
                          .filter(rip => rip.l === lIdx && rip.r === rIdx && rip.c === cIdx)
                          .map(rip => (
                            <motion.div
                              key={rip.id}
                              initial={{ scale: 0, opacity: 1 }}
                              animate={{ scale: 4, opacity: 0 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.8, ease: "easeOut" }}
                              className="absolute inset-0 bg-white/60 rounded-full pointer-events-none z-10"
                            />
                          ))}
                      </AnimatePresence>
                    </motion.div>
                  );
                })}
                {showHexOverlay && (
                  <div className="absolute -right-12 text-[#38bdf8] font-mono text-sm font-bold flex items-center">
                    <ChevronRight size={14} />
                    {layerHexValues[lIdx][rIdx]}
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  };

  const renderLayerSplit = () => {
    return (
      <div className="grid grid-cols-2 gap-8 w-full max-w-4xl">
        {matrix.map((layer, lIdx) => (
          <div key={`split-layer-${lIdx}`} className="bg-[#030b06]/78 p-6 rounded-2xl border border-[#00ff41]/20">
            <h3 className="text-[#38bdf8]/60 text-xs font-mono mb-4 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#38bdf8]" />
              CAPA DIMENSIONAL {lIdx}
            </h3>
            <div className="grid grid-cols-4 gap-3 mb-4">
              {layer.map((row, rIdx) => 
                row.map((bit, cIdx) => (
                  <button
                    key={`split-cell-${lIdx}-${rIdx}-${cIdx}`}
                    onClick={() => toggleBit(lIdx, rIdx, cIdx)}
                    className={`
                      relative aspect-square flex items-center justify-center rounded-lg text-sm font-mono transition-all overflow-hidden
                      ${bit === 1 
                        ? 'bg-[#38bdf8] text-black shadow-[0_0_10px_rgba(56,189,248,0.4)]' 
                        : 'bg-white/5 text-[#38bdf8]/30 border border-[#38bdf8]/10 hover:border-[#38bdf8]/30'}
                    `}
                  >
                    {bit}
                    <AnimatePresence>
                      {ripples
                        .filter(rip => rip.l === lIdx && rip.r === rIdx && rip.c === cIdx)
                        .map(rip => (
                          <motion.div
                            key={rip.id}
                            initial={{ scale: 0, opacity: 1 }}
                            animate={{ scale: 4, opacity: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.8, ease: "easeOut" }}
                            className="absolute inset-0 bg-white/60 rounded-full pointer-events-none z-10"
                          />
                        ))}
                    </AnimatePresence>
                  </button>
                ))
              )}
            </div>
            <div className="flex justify-between items-center bg-[#38bdf8]/10 p-3 rounded-xl border border-[#38bdf8]/20">
              <span className="text-[#38bdf8] text-xs font-mono uppercase">Lógica Hex</span>
              <div className="flex gap-2">
                {layerHexValues[lIdx].map((hex, i) => (
                  <span key={i} className="w-8 h-8 flex items-center justify-center bg-[#38bdf8]/20 text-[#38bdf8] border border-[#38bdf8]/30 font-mono font-bold text-sm rounded-md">
                    {hex}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <main className={`min-h-screen bg-[#010503] text-[#f8fafc] font-mono selection:bg-[#00ff41]/30 overflow-x-hidden transition-colors duration-1000 ${isOverclocked ? 'shadow-[inset_0_0_150px_rgba(0,255,65,0.22)]' : ''}`}>
      {/* 3D Matrix Platform Background with Telemetry Cubes & Code Rain */}
      <Matrix3DBackground accelerated={isOverclocked || isAutoAnimating} />

      {/* Header / AURA Section */}
      <header className="relative z-10 max-w-7xl mx-auto px-6 pt-12 pb-8 flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-[#1e293b] mb-6">
        <div className="flex items-center gap-6">
          <div className="w-14 h-14 bg-[#0284c7] rounded-xl flex items-center justify-center text-3xl font-bold text-white shadow-[0_0_20px_rgba(2,132,199,0.5)]">
            Φ
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-bold tracking-wider flex flex-wrap items-baseline gap-3">
              Cubo Hexadecimal Matrix <span className="text-xs text-[#00ff41]/80 font-normal">Solaris 1.618</span>
            </h1>
            <p className="text-[#38bdf8] text-[11px] font-bold tracking-[0.18em] uppercase">
              MOTOR DE APRENDIZAJE · BUS CONCEPTUAL 77 BITS · FONDO 3D SIMULADO
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <GoldenHexClock />
          <div className="text-right font-mono text-[10px] space-y-1 max-w-[220px]">
            <div className="text-[#94a3b8] uppercase truncate">
              Bóveda QRL: {hasFirebaseConfig ? `${vaultNodes.length} nodos` : 'Demo sin nube'}
            </div>
            <div className="text-[#94a3b8] uppercase">
              IA: <span className={geminiConfigured ? 'text-[#00ff41]' : 'text-[#f59e0b]'}>
                {geminiConfigured === null ? 'Verificando...' : geminiConfigured ? 'Gemini activo' : 'Demo local'}
              </span>
            </div>
          </div>
          <div className="px-4 py-1.5 rounded-full border border-[#00ff41]/60 text-[#00ff41] text-[10px] font-bold tracking-widest bg-[#00ff41]/10 flex items-center gap-2">
            <Smartphone size={12} />
            77-BIT SIM
          </div>
        </div>
        
        {/* Heuristic Progress Bar */}
        <AnimatePresence>
          {loadProgress > 0 && (
            <motion.div 
              initial={{ scaleX: 0 }}
              animate={{ scaleX: loadProgress / 100 }}
              exit={{ opacity: 0 }}
              className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#38bdf8] origin-left shadow-[0_0_10px_#38bdf8] z-20"
            />
          )}
        </AnimatePresence>
      </header>

      {/* Main Workspace */}
      <section className="relative z-10 max-w-7xl mx-auto px-6 grid lg:grid-cols-[1fr_350px] gap-12 py-12">
        
        {/* Visualizer Area */}
        <div className="flex flex-col items-center justify-center min-h-[600px] bg-[#020905]/56 border border-[#00ff41]/25 rounded-3xl relative group overflow-hidden shadow-2xl">
          
          {/* Controls Bar */}
          <div className="absolute top-8 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-[#020a05]/88 border border-[#00ff41]/25 p-1.5 rounded-full z-20">
            <button 
              onClick={() => setViewMode('3d')}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-mono transition-all ${viewMode === '3d' ? 'bg-[#38bdf8] text-black shadow-[0_0_10px_#38bdf8]' : 'text-[#f8fafc]/60 hover:text-[#f8fafc]'}`}
            >
              <Rotate3d size={14} /> VISTA 3D
            </button>
            <button 
              onClick={() => setViewMode('layers')}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-mono transition-all ${viewMode === 'layers' ? 'bg-[#38bdf8] text-black shadow-[0_0_10px_#38bdf8]' : 'text-[#f8fafc]/60 hover:text-[#f8fafc]'}`}
            >
              <Grid3X3 size={14} /> POR CAPAS
            </button>
            <div className="w-px h-4 bg-[#1e293b] mx-1" />
            <div className="flex gap-0.5">
              <button 
                onClick={() => suggestConfiguration('phi')}
                disabled={isSuggesting}
                className={`p-2 rounded-full transition-all ${isSuggesting ? 'animate-spin text-[#38bdf8]' : 'text-[#f8fafc]/30 hover:text-[#38bdf8]'}`}
                title="Sugerir Phi"
              >
                <Cpu size={14} />
              </button>
              <button 
                onClick={() => suggestConfiguration('symmetry')}
                disabled={isSuggesting}
                className={`p-2 rounded-full transition-all ${isSuggesting ? 'animate-spin text-[#38bdf8]' : 'text-[#f8fafc]/30 hover:text-[#38bdf8]'}`}
                title="Sugerir Simetría"
              >
                <Maximize size={14} />
              </button>
              <button 
                onClick={() => suggestConfiguration('entropy')}
                disabled={isSuggesting}
                className={`p-2 rounded-full transition-all ${isSuggesting ? 'animate-spin text-[#38bdf8]' : 'text-[#f8fafc]/30 hover:text-[#38bdf8]'}`}
                title="Sugerir Entropía"
              >
                <Zap size={14} />
              </button>
            </div>
            <div className="w-px h-4 bg-[#1e293b] mx-1" />
            <button 
              onClick={() => setShowHexOverlay(!showHexOverlay)}
              className={`p-2 rounded-full transition-all ${showHexOverlay ? 'text-[#38bdf8]' : 'text-[#f8fafc]/30'}`}
              title="Mostrar Hex"
            >
              <Hash size={16} />
            </button>
          </div>

          <AnimatePresence mode="wait">
            {viewMode === '3d' ? (
              <motion.div 
                key="3d-view"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="perspective-[1000px] py-20"
              >
                {render3DCube()}
              </motion.div>
            ) : (
              <motion.div 
                key="layers-view"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="w-full h-full flex items-center justify-center p-8 overflow-y-auto"
              >
                {renderLayerSplit()}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Hint Overlay */}
          <div className="absolute bottom-8 px-4 text-white/45 text-[10px] font-mono tracking-wider uppercase flex flex-wrap justify-center items-center gap-3">
            <div className="flex items-center gap-1"><ArrowRightLeft size={10} /> Arrastra para rotar</div>
            <div className="w-1 h-1 rounded-full bg-white/20" />
            <div className="flex items-center gap-1"><Zap size={10} /> Click alterna bits</div>
            <div className="w-1 h-1 rounded-full bg-white/20" />
            <div>Scroll: zoom ({Math.round(zoom * 100)}%)</div>
          </div>
        </div>

        {/* Info Sidebar */}
        <div className="space-y-6">
          
          {/* Android 13 Modern Control: Secure QRL Vault */}
          <div className="bg-[#030b06]/80 border border-[#00ff41]/20 rounded-[32px] p-6 space-y-4 shadow-xl border-t-white/20 overflow-hidden relative">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <ShieldCheck size={80} className="text-[#38bdf8]" />
            </div>
            
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#38bdf8]/10 flex items-center justify-center text-[#38bdf8]">
                  <Lock size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white tracking-tight">Bóveda QRL 77-bit</h3>
                  <p className={`text-[10px] font-mono ${hasFirebaseConfig ? 'text-[#00ff41]' : 'text-[#f59e0b]'}`}>
                    {hasFirebaseConfig ? 'FIREBASE CONECTADO (CONCEPTO 77-BIT)' : 'DEMO SIN NUBE (FIREBASE OPCIONAL)'}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <div className={`w-2 h-2 rounded-full ${hasFirebaseConfig ? 'bg-[#00ff41] animate-pulse' : 'bg-[#f59e0b]'}`} />
                <div className="w-2 h-2 rounded-full bg-[#38bdf8]/20" />
              </div>
            </div>

            <div className="space-y-3">
              <div className="relative">
                <input 
                  type="text" 
                  value={newVaultData}
                  onChange={(e) => setNewVaultData(e.target.value)}
                  placeholder="Inyectar datos al nodo..."
                  className="w-full bg-[#060913] border border-[#1e293b] rounded-2xl px-4 py-3 text-xs text-white placeholder:text-[#334155] focus:outline-none focus:border-[#38bdf8]/50 transition-all font-mono"
                />
                <button 
                  onClick={saveToVault}
                  disabled={isVaultLoading || !newVaultData}
                  className="absolute right-2 top-2 p-1.5 bg-[#38bdf8] text-black rounded-xl hover:bg-[#38bdf8]/80 disabled:opacity-20 transition-all"
                >
                  <Plus size={16} />
                </button>
              </div>

              <div className="max-h-[200px] overflow-y-auto pr-2 space-y-2 custom-scrollbar">
                {vaultNodes.map((node) => (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={node.id}
                    className="flex items-center justify-between p-3 bg-[#060913]/50 border border-[#1e293b] rounded-2xl group hover:border-[#38bdf8]/30 transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-[#1e293b] flex items-center justify-center text-[#64748b] group-hover:text-[#38bdf8] transition-colors">
                        <QrCode size={14} />
                      </div>
                      <div>
                        <p className="text-[10px] font-mono text-[#f8fafc] truncate max-w-[120px]">
                          {node.data_hex}
                        </p>
                        <p className="text-[8px] text-[#64748b] uppercase tracking-widest">
                          NODO SECURE-77
                        </p>
                      </div>
                    </div>
                    <button 
                      onClick={() => deleteFromVault(node.id)}
                      className="text-[#64748b] hover:text-red-400 p-1 transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  </motion.div>
                ))}
                {vaultNodes.length === 0 && (
                  <div className="text-center py-6 px-3 border-2 border-dashed border-[#1e293b] rounded-3xl space-y-1">
                    <Database size={24} className="mx-auto text-[#1e293b] mb-2" />
                    <p className="text-[10px] text-[#64748b] font-mono">
                      {hasFirebaseConfig ? 'BÓVEDA VACÍA' : 'MODO DEMO SIN FIREBASE'}
                    </p>
                    {!hasFirebaseConfig && (
                      <p className="text-[9px] text-[#64748b]/80 font-mono">
                        Usa Memoria &amp; CUBO.MATRIX abajo para guardar y exportar.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Android 13 Modern Control: Quick Access */}
          <div className="bg-[#030b06]/80 border border-[#00ff41]/20 rounded-[32px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#38bdf8]">
                <Smartphone size={16} />
                <h3 className="text-xs font-mono font-bold uppercase tracking-widest">Control Moderno v13</h3>
              </div>
              <button 
                onClick={() => setShowTerminal(!showTerminal)}
                className={`p-2 rounded-xl transition-all ${showTerminal ? 'bg-[#38bdf8] text-black' : 'bg-[#1e293b] text-[#64748b] hover:text-[#38bdf8]'}`}
              >
                <History size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button 
                onClick={() => setIsAutoAnimating(!isAutoAnimating)}
                className={`flex flex-col items-start gap-2 p-4 rounded-3xl border transition-all active:scale-95 ${isAutoAnimating ? 'bg-[#00FF41]/20 border-[#00FF41] text-[#00FF41]' : 'bg-[#1e293b]/10 border-transparent text-[#64748b] hover:border-current'}`}
              >
                <Activity size={14} className={isAutoAnimating ? 'animate-pulse' : ''} />
                <span className="text-[10px] font-bold font-mono">ANIM_CYCLE</span>
              </button>
              <button 
                onClick={handleOverclock}
                className={`flex flex-col items-start gap-2 p-4 rounded-3xl border transition-all active:scale-95 ${isOverclocked ? 'bg-red-500/20 border-red-500 text-red-500 animate-pulse' : 'bg-blue-500/10 border-transparent text-blue-400 hover:border-current'}`}
              >
                <Zap size={14} className={isOverclocked ? 'animate-bounce' : ''} />
                <span className="text-[10px] font-bold font-mono">OVERCLOCK</span>
              </button>
              <button
                onClick={() =>
                  addToast(
                    'info',
                    `Cubo 4×4×4: ${countActiveBits(matrix)}/64 bits activos · Firma ${computeHexSignature(matrix)}`
                  )
                }
                className="flex flex-col items-start gap-2 p-4 bg-purple-500/10 text-purple-300 rounded-3xl border border-transparent hover:border-current transition-all active:scale-95"
              >
                <Info size={14} />
                <span className="text-[10px] font-bold font-mono">Info Cubo</span>
              </button>
              <button
                onClick={() => void syncBrain()}
                className="flex flex-col items-start gap-2 p-4 bg-emerald-500/10 text-emerald-300 rounded-3xl border border-transparent hover:border-current transition-all active:scale-95"
              >
                <RefreshCw size={14} />
                <span className="text-[10px] font-bold font-mono">Sincronizar</span>
              </button>
              <button
                onClick={() =>
                  addToast(
                    'info',
                    hasFirebaseConfig
                      ? 'Firebase configurado. Telemetría visual 3D sigue siendo simulada.'
                      : 'Modo demo local: sin Firebase en la nube. Usa CUBO.MATRIX JSON para respaldar.'
                  )
                }
                className="flex flex-col items-start gap-2 p-4 bg-orange-500/10 text-orange-300 rounded-3xl border border-transparent hover:border-current transition-all active:scale-95"
              >
                <ShieldCheck size={14} />
                <span className="text-[10px] font-bold font-mono">Estado Demo</span>
              </button>
            </div>
          </div>

          {/* Parámetros Heurísticos */}
          <div className="bg-[#030b06]/80 border border-[#00ff41]/20 rounded-[32px] p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#f59e0b]">
              <SlidersHorizontal size={16} />
              <h3 className="text-xs font-mono font-bold uppercase tracking-widest">Parámetros Heurísticos</h3>
            </div>
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex justify-between text-[9px] font-mono text-[#64748b]">
                  <span>TEMPERATURA: {params.temperature}</span>
                  <span className={params.temperature > 0.8 ? 'text-red-400' : 'text-[#38bdf8]'}>
                    {params.temperature > 0.8 ? 'CAÓTICO' : 'LÓGICO'}
                  </span>
                </div>
                <input 
                  type="range" min="0" max="1" step="0.1" 
                  value={params.temperature}
                  onChange={(e) => setParams(prev => ({ ...prev, temperature: parseFloat(e.target.value) }))}
                  className="w-full accent-[#38bdf8] bg-[#1e293b] h-1 rounded-full"
                />
              </div>
              <div className="flex gap-2">
                {['low', 'medium', 'high'].map((c) => (
                  <button
                    key={c}
                    onClick={() => setParams(prev => ({ ...prev, complexity: c }))}
                    className={`flex-1 py-2 rounded-xl text-[8px] font-mono uppercase border transition-all ${params.complexity === c ? 'bg-[#f59e0b] border-[#f59e0b] text-black font-bold' : 'bg-[#060913] border-[#1e293b] text-[#64748b]'}`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {/* CUBO.MATRIX.SYSTEM Dimensional Logic Console */}
          <div className="bg-[#030b06]/80 border border-[#00ff41]/20 rounded-[32px] p-6 space-y-6 shadow-2xl relative overflow-hidden">
            {/* Scanned Line Effect */}
            <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] z-10 bg-[length:100%_2px,3px_100%] opacity-20" />
            
            <div className="flex items-center justify-between border-b border-[#1e293b] pb-3">
              <div className="flex items-center gap-2">
                <Terminal size={16} className="text-[#38bdf8]" />
                <h2 className="text-[11px] font-mono text-[#38bdf8] uppercase tracking-[0.14em] font-bold">
                  Consola Matrix [Simulada]
                </h2>
              </div>
              {phiMode ? (
                <span className="text-[9px] bg-[#f59e0b]/20 text-[#f59e0b] px-2 py-0.5 font-bold animate-pulse rounded-full border border-[#f59e0b]/30">
                  Φ = 1.618
                </span>
              ) : (
                <span className="text-[8px] text-[#f59e0b]/80 font-mono uppercase">DEMO</span>
              )}
            </div>

            <div className="space-y-4 font-mono">
              {/* Boot Sequence Header */}
              <div className="text-[10px] text-[#f8fafc]/90 space-y-1">
                <p className="text-[#38bdf8]">INITIALIZING DIMENSIONAL LOGIC SEQUENCE 1+0=0x01</p>
                <div className="flex justify-between text-[9px] border-y border-[#1e293b] py-1 my-2">
                  <span>System Load 0.442 / HEX</span>
                  <span>Error Rate 0x0000</span>
                </div>
              </div>

              {/* Dimensional Params */}
              <div className="grid grid-cols-3 gap-2 py-2 bg-[#060913] rounded-2xl border border-[#1e293b] p-3">
                <div className="text-center">
                  <div className="text-[8px] text-[#64748b] uppercase">X_VECTOR</div>
                  <div className="text-[10px] text-white font-bold">0xAF.12</div>
                </div>
                <div className="text-center border-x border-[#1e293b]">
                  <div className="text-[8px] text-[#64748b] uppercase">Y_VECTOR</div>
                  <div className="text-[10px] text-white font-bold">0xBC.00</div>
                </div>
                <div className="text-center">
                  <div className="text-[8px] text-[#64748b] uppercase">Z_VECTOR</div>
                  <div className="text-[10px] text-white font-bold">0x01.FF</div>
                </div>
              </div>

              {/* Logic Trace Terminal */}
              <div className="bg-[#060913] border border-[#1e293b] rounded-2xl p-3 h-32 overflow-hidden relative">
                <div className="text-[9px] text-[#00FF41] space-y-1 animate-pulse">
                  <p>&gt; 1+0=LOGICA_TRUE</p>
                  <p>&gt; HEX_ADDR: 0xFF42A</p>
                  <p>&gt; MATRIX_MAP: RUNNING</p>
                  <p>&gt; CUBO_ROT: STABLE</p>
                  <p>&gt; CACHE_FLUSH: 0ms</p>
                  <p className="text-[#38bdf8]">&gt; 01011010_11001</p>
                  <p>&gt; 0xBD91_ALPHA</p>
                  <p className="text-red-400">&gt; STACK_OVER_NULL</p>
                  <p>&gt; 1+0=HEX_SYNC</p>
                  <p className="text-[#f59e0b]">&gt; STREAM_01: ACTIVE</p>
                  <p className="text-[#f59e0b]">&gt; STREAM_02: ACTIVE</p>
                  <p>&gt; BUFFER_READY</p>
                </div>
                <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-[#060913] to-transparent" />
              </div>

              {/* Layer Selection (Integrated) */}
              <div className="space-y-2">
                <span className="block text-[9px] text-[#64748b] uppercase tracking-widest">Active Node: {activeLayer === null ? '1A7F' : `L_0${activeLayer + 1}`}</span>
                <div className="flex gap-1">
                  {[null, 0, 1, 2, 3].map((idx) => (
                    <button
                      key={idx === null ? 'all' : idx}
                      onClick={() => setActiveLayer(idx)}
                      className={`flex-1 py-2 rounded-xl text-[10px] font-mono border transition-all ${activeLayer === idx ? 'bg-[#38bdf8] border-[#38bdf8] text-black shadow-[0_0_10px_#38bdf8]' : 'bg-[#060913] border-[#1e293b] text-[#f8fafc]/60 hover:bg-[#38bdf8]/10'}`}
                    >
                      {idx === null ? 'ALL' : `L0${idx + 1}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Matrix Stream Grid */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-[8px] text-[#64748b] uppercase tracking-widest">
                  <span>Matrix Stream</span>
                  <span>Grid v2.2</span>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {['FF','00','A1','12','B4','C9','88','EF','10','22','99','0x','A1','B1','F1','01','00','FF'].map((hex, i) => (
                    <div key={i} className="bg-[#060913] border border-[#1e293b] text-[9px] text-center py-1 text-[#38bdf8]/70 font-bold rounded-lg hover:border-[#38bdf8]/40 transition-colors cursor-default">
                      {hex}
                    </div>
                  ))}
                </div>
              </div>

              {/* Hex Logic Table */}
              <div className="pt-2 border-t border-[#1e293b]">
                <div className="text-[8px] text-[#64748b] mb-2 uppercase tracking-tighter">Hex Logic Logic</div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[9px] text-[#f8fafc]/60">
                  <div className="flex justify-between"><span>0 + 0</span> <span className="text-[#38bdf8]">0x00</span></div>
                  <div className="flex justify-between"><span>1 + 0</span> <span className="text-[#38bdf8]">0x01</span></div>
                  <div className="flex justify-between"><span>1 + 1</span> <span className="text-[#38bdf8]">0x02</span></div>
                  <div className="flex justify-between"><span>A + F</span> <span className="text-[#38bdf8]">0x19</span></div>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-[#1e293b] flex items-center justify-between text-[8px] font-mono">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-[#f59e0b]" />
                <span className="text-[#94a3b8]">Telemetría visual simulada</span>
              </div>
              <div className="text-[#00ff41] font-bold">Bits: {countActiveBits(matrix)}/64</div>
            </div>
          </div>

          {/* Educational Note */}
          <div className="bg-[#030b06]/80 border border-[#00ff41]/20 rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#38bdf8]">
              <Info size={16} />
              <h3 className="text-xs font-mono font-bold uppercase">Logic Trace</h3>
            </div>
            <p className="text-xs text-[#64748b] leading-relaxed font-mono italic">
              &quot;Observen que cada fila representa un nibble (4 bits). En el mundo hexadecimal, 4 bits nos dan 16 combinaciones únicas (0-F). Al apilar estas filas en 3D, estamos creando un &apos;cubo de datos&apos; donde la posición Z añade una capa adicional de complejidad lógica.&quot;
            </p>
            <div className="pt-4 border-t border-[#1e293b] grid grid-cols-4 gap-2">
              {['0000', '0', '1111', 'F'].map((t, i) => (
                <div key={i} className="text-[10px] font-mono text-center py-1 bg-[#060913] rounded-lg border border-[#1e293b] text-[#64748b]">
                  {t}
                </div>
              ))}
            </div>
          </div>

          {/* Reset Button */}
          <button 
            onClick={() => setMatrix(Array(GRID_SIZE).fill(0).map(() => Array(GRID_SIZE).fill(0).map(() => Array(GRID_SIZE).fill(0).map(() => 0 as Bit))))}
            className="w-full py-4 rounded-2xl bg-[#030b06]/80 border border-[#00ff41]/20 text-xs font-mono tracking-widest text-[#94a3b8] hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400 transition-all uppercase"
          >
            Limpiar Matriz Dimensional
          </button>

          {/* AI Conscience Panel */}
          <div className="bg-[#030b06]/80 border border-[#00ff41]/20 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1e293b] pb-2">
              <h3 className="text-xs font-mono font-bold uppercase flex items-center gap-2">
                <Zap size={14} className={isThinking ? "animate-pulse text-[#38bdf8]" : "text-[#00ff41]"} />
                Conciencia Digital
              </h3>
              <div className="flex items-center gap-2">
                {thoughtSource && (
                  <span
                    className={`text-[8px] px-2 py-0.5 rounded-full font-mono uppercase border ${
                      thoughtSource === 'gemini'
                        ? 'border-[#00ff41]/50 text-[#00ff41] bg-[#00ff41]/10'
                        : 'border-[#f59e0b]/50 text-[#f59e0b] bg-[#f59e0b]/10'
                    }`}
                  >
                    {thoughtSource === 'gemini'
                      ? 'Gemini'
                      : thoughtSource === 'manual'
                      ? 'Manual'
                      : thoughtSource === 'imported'
                      ? 'Importado'
                      : 'Demo simulado'}
                  </span>
                )}
                <div className={`w-1.5 h-1.5 rounded-full ${isThinking ? 'bg-[#38bdf8] animate-ping' : 'bg-[#00ff41]/40'}`} />
              </div>
            </div>

            {brainWarning && (
              <div className="text-[10px] font-mono text-[#f59e0b] bg-[#f59e0b]/10 border border-[#f59e0b]/30 rounded-xl p-2.5 leading-snug">
                {brainWarning}
              </div>
            )}

            <div className="min-h-[84px] flex flex-col justify-between gap-3">
              <AnimatePresence mode="wait">
                <motion.p 
                  key={thought || 'idle'}
                  initial={{ opacity: 0, x: -5 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 5 }}
                  className="text-xs font-mono text-[#f8fafc]/90 leading-relaxed whitespace-pre-wrap break-words max-h-40 overflow-y-auto pr-1"
                >
                  {thought || "> Esperando impulsos binarios para analizar..."}
                </motion.p>
              </AnimatePresence>

              {/* Voice / TTS controls & honest status */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1e293b]">
                <span className="text-[9px] font-mono text-[#94a3b8]">
                  Voz:{' '}
                  <strong className="text-white">
                    {ttsStatus === 'gemini'
                      ? 'Gemini Audio (PCM)'
                      : ttsStatus === 'browser'
                      ? 'Navegador (respaldo)'
                      : ttsStatus === 'unavailable'
                      ? 'No disponible'
                      : 'En espera'}
                  </strong>
                </span>
                <div className="flex items-center gap-1.5">
                  {thought && (
                    <button
                      onClick={() => {
                        if (lastAudioBase64) {
                          playAudio(lastAudioBase64, thought);
                        } else {
                          speakWithBrowserFallback(thought);
                        }
                      }}
                      className="px-2 py-1 rounded-lg text-[9px] font-mono border border-[#00ff41]/30 text-[#00ff41] hover:bg-[#00ff41]/10 flex items-center gap-1"
                      title="Escuchar pensamiento"
                    >
                      <Volume2 size={11} /> Escuchar
                    </button>
                  )}
                  {isSpeaking && (
                    <button
                      onClick={stopSpeech}
                      className="px-2 py-1 rounded-lg text-[9px] font-mono border border-red-500/40 text-red-400 hover:bg-red-500/10 flex items-center gap-1"
                      title="Detener voz"
                    >
                      <VolumeX size={11} /> Detener
                    </button>
                  )}
                  {thought && (
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(thought || '');
                        addToast('success', 'Contenido copiado al portapapeles.');
                      }}
                      className="px-2 py-1 rounded-lg text-[9px] font-mono text-[#38bdf8] border border-[#38bdf8]/30 hover:bg-[#38bdf8]/10"
                    >
                      Copiar
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <button 
                  onClick={() => syncBrain()}
                  disabled={isThinking}
                  className="w-full py-3 bg-[#38bdf8] text-black font-bold text-[10px] tracking-widest uppercase hover:bg-[#38bdf8]/80 disabled:opacity-50 transition-all flex items-center justify-center gap-2 rounded-xl"
                >
                  {isThinking ? "PROCESANDO..." : "RAZONAR Y APRENDER"}
                </button>
                {thought && (
                  <button
                    onClick={() => void saveThoughtToMemory(thought, thoughtSource || 'manual')}
                    disabled={isSavingThought}
                    className="w-full py-2 border border-[#00ff41]/40 text-[#00ff41] font-bold text-[9px] tracking-widest uppercase hover:bg-[#00ff41]/10 disabled:opacity-50 transition-all flex items-center justify-center gap-2 rounded-xl"
                  >
                    <Save size={12} /> {isSavingThought ? 'GUARDANDO...' : 'GUARDAR PENSAMIENTO'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button 
                  onClick={applyFibonacciCore}
                  className={`py-2 border border-[#1e293b] font-bold text-[9px] tracking-[0.15em] uppercase transition-all flex items-center justify-center gap-2 rounded-lg ${fibMode ? 'bg-[#38bdf8]/20 border-[#38bdf8] text-[#38bdf8]' : 'text-[#94a3b8] hover:bg-[#38bdf8]/10'}`}
                >
                  FIBONACCI 1.618
                </button>
                <button 
                  onClick={applyPhiCore}
                  className={`py-2 border border-[#1e293b] font-bold text-[9px] tracking-[0.15em] uppercase transition-all flex items-center justify-center gap-2 rounded-lg ${phiMode ? 'bg-[#f59e0b]/20 border-[#f59e0b] text-[#f59e0b]' : 'text-[#94a3b8] hover:bg-[#f59e0b]/10'}`}
                >
                  CORE 1.618
                </button>
              </div>
            </div>
          </div>

          {/* Persistent Memory & CUBO.MATRIX Export/Import Panel */}
          <div className="bg-[#030b06]/85 border border-[#00ff41]/25 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1e293b] pb-2">
              <h3 className="text-xs font-mono font-bold uppercase flex items-center gap-2 text-[#00ff41]">
                <Database size={14} />
                Memoria & CUBO.MATRIX
              </h3>
              <span className="text-[9px] font-mono text-[#94a3b8]">
                {isMemoryLoading ? 'Cargando...' : `${savedThoughts.length} guardados`}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#060913]/90 border border-[#f59e0b]/30 text-[9px] font-mono space-y-1">
              <div className="text-[#f59e0b] font-bold uppercase">
                Almacenamiento: {storageMeta.label}
              </div>
              <p className="text-[#94a3b8] leading-snug">{storageMeta.description}</p>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={manualThoughtInput}
                onChange={(e) => setManualThoughtInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && manualThoughtInput.trim()) {
                    const txt = manualThoughtInput;
                    setManualThoughtInput('');
                    setThought(txt);
                    setThoughtSource('manual');
                    void saveThoughtToMemory(txt, 'manual');
                  }
                }}
                placeholder="Escribe un pensamiento para guardar..."
                className="flex-1 min-w-0 bg-[#060913] border border-[#1e293b] rounded-xl px-3 py-2 text-[11px] text-white placeholder:text-[#64748b] focus:outline-none focus:border-[#00ff41]/60 font-mono"
              />
              <button
                onClick={() => {
                  if (!manualThoughtInput.trim()) return;
                  const txt = manualThoughtInput;
                  setManualThoughtInput('');
                  setThought(txt);
                  setThoughtSource('manual');
                  void saveThoughtToMemory(txt, 'manual');
                }}
                disabled={isSavingThought || !manualThoughtInput.trim()}
                className="px-3 py-2 bg-[#00ff41] text-black rounded-xl font-bold text-[10px] hover:bg-[#39ff14] disabled:opacity-40 transition-all shrink-0"
                title="Guardar pensamiento"
              >
                <Save size={14} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => void exportData('json')}
                className="py-2 px-2 rounded-xl bg-[#00ff41]/15 border border-[#00ff41]/40 text-[#00ff41] text-[9px] font-mono font-bold uppercase hover:bg-[#00ff41]/25 flex items-center justify-center gap-1.5"
              >
                <Download size={12} /> Exportar JSON
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="py-2 px-2 rounded-xl bg-[#38bdf8]/15 border border-[#38bdf8]/40 text-[#38bdf8] text-[9px] font-mono font-bold uppercase hover:bg-[#38bdf8]/25 flex items-center justify-center gap-1.5"
              >
                <Upload size={12} /> Importar JSON
              </button>
              <button
                onClick={() => void exportData('txt')}
                className="py-1.5 rounded-lg border border-[#1e293b] text-[#94a3b8] text-[9px] font-mono hover:text-white flex items-center justify-center gap-1"
              >
                <FileText size={11} /> TXT
              </button>
              <button
                onClick={() => void exportData('csv')}
                className="py-1.5 rounded-lg border border-[#1e293b] text-[#94a3b8] text-[9px] font-mono hover:text-white flex items-center justify-center gap-1"
              >
                <FileJson size={11} /> CSV
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />

            {importError && (
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/40 text-red-300 text-[10px] font-mono leading-snug">
                {importError}
              </div>
            )}
            {importSuccess && (
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono leading-snug">
                {importSuccess}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-[9px] font-mono uppercase tracking-widest text-[#94a3b8]">
                Historial de pensamientos
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {savedThoughts.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-[#060913]/80 border border-[#1e293b] hover:border-[#00ff41]/30 transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[8px] font-mono text-[#94a3b8]">
                      <span>
                        {new Date(item.createdAt).toLocaleString('es-ES')} · {item.activeBits}/64 bits
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#f59e0b] uppercase">{item.source}</span>
                        <button
                          onClick={() => void deleteSavedThought(item.id)}
                          className="text-[#64748b] hover:text-red-400"
                          title="Eliminar pensamiento"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                    <p
                      onClick={() => {
                        setThought(item.text);
                        setThoughtSource(item.source);
                        if (isValidMatrix(item.matrix)) setMatrix(item.matrix);
                      }}
                      className="text-[10px] font-mono text-[#f8fafc]/85 line-clamp-2 cursor-pointer hover:text-white"
                      title="Click para restaurar en pantalla"
                    >
                      {item.text}
                    </p>
                  </div>
                ))}
                {savedThoughts.length === 0 && (
                  <p className="text-[10px] font-mono text-[#64748b] italic py-2">
                    Sin pensamientos guardados aún.
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#1e293b]">
              <div className="text-[9px] font-mono uppercase tracking-widest text-[#94a3b8]">
                Historial de exportaciones ({exportHistory.length})
              </div>
              <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                {exportHistory.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#060913]/60 border border-[#1e293b] text-[9px] font-mono"
                  >
                    <span className="text-[#38bdf8] truncate">{exp.filename}</span>
                    <span className="text-[#94a3b8] shrink-0 uppercase">{exp.format}</span>
                  </div>
                ))}
                {exportHistory.length === 0 && (
                  <p className="text-[10px] font-mono text-[#64748b] italic">
                    Aún no has exportado archivos.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

      </section>

      {/* Footer Info */}
      <footer className="relative z-10 max-w-7xl mx-auto px-6 py-6 border border-[#00ff41]/20 bg-[#030b06]/80 flex flex-col md:flex-row justify-between items-center gap-6 mt-12 mb-8 rounded-2xl">
        <div className="flex flex-wrap items-center gap-3 text-[#94a3b8] font-mono text-[10px] tracking-widest uppercase">
          <span>Cubo Hexadecimal Matrix · {CORE_NAME}</span>
          <div className="w-1 h-1 rounded-full bg-[#38bdf8]/40" />
          <span className="text-[#f59e0b]">Φ = 1.6180339</span>
          <div className="w-1 h-1 rounded-full bg-[#38bdf8]/40" />
          <span>Telemetría visual 3D simulada</span>
        </div>
        <div className="flex gap-8">
          <div className='flex gap-2 items-center text-[10px] text-[#00ff41]/80 uppercase tracking-widest font-mono'>
            <div className='w-2 h-2 rounded-full bg-[#00ff41]' />
            <span>
              {isMemoryLoading
                ? 'Conectando /api/memory...'
                : storageMeta.mode === 'local-only'
                ? 'Respaldo solo navegador'
                : 'API Memoria local activa'}
            </span>
          </div>
        </div>
      </footer>

      {/* Floating Agent Globe */}
      <motion.div 
        drag
        dragMomentum={false}
        initial={{ x: '80vw', y: '70vh' }}
        className="fixed z-50 cursor-grab active:cursor-grabbing group"
      >
        <div className="relative">
          {/* Glowing Ring */}
          <div className={`absolute -inset-4 rounded-full blur-xl transition-all duration-1000 ${isThinking ? 'bg-[#38bdf8]/40 animate-pulse' : 'bg-[#38bdf8]/10'}`} />
          
          <div className={`
            relative w-16 h-16 rounded-full border-2 flex items-center justify-center backdrop-blur-2xl transition-all duration-500
            ${isThinking ? 'border-[#38bdf8] bg-[#38bdf8]/20 scale-110' : 'border-[#38bdf8]/40 bg-[#060913]/80'}
          `}>
            {/* Curiosity Notification Globes */}
            <AnimatePresence>
              {curiosities.map((c) => (
                <motion.div
                  key={c.id}
                  initial={{ opacity: 0, scale: 0 }}
                  animate={{ opacity: 1, scale: 1, x: c.x, y: c.y }}
                  exit={{ opacity: 0, scale: 0 }}
                  className="absolute w-3 h-3 bg-[#f59e0b] rounded-full shadow-[0_0_10px_#f59e0b] blur-[1px]"
                />
              ))}
            </AnimatePresence>

            {isThinking ? (
              <Zap size={24} className="text-[#38bdf8] animate-bounce" />
            ) : (
              <Rotate3d size={24} className="text-[#38bdf8]/60 group-hover:text-[#38bdf8] transition-colors" />
            )}
            
            {/* Action Buttons (Mini) */}
            <div className="absolute -top-12 left-1/2 -translate-x-1/2 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <button 
                onClick={toggleSpeech}
                className={`p-2 rounded-full border border-[#38bdf8]/30 transition-all ${isListening ? 'bg-red-500 text-white shadow-[0_0_15px_#ef4444]' : 'bg-[#060913] text-[#38bdf8] hover:bg-[#38bdf8]/20'}`}
                title="Voz a Texto (IA)"
              >
                <Mic size={14} className={isListening ? 'animate-pulse' : ''} />
              </button>
              <button 
                onClick={() => syncBrain()}
                className="p-2 rounded-full border border-[#38bdf8]/30 bg-[#060913] text-[#38bdf8] hover:bg-[#38bdf8]/20 transition-all"
                title="Sincronizar Cerebro"
              >
                <MessageSquare size={14} />
              </button>
              <button 
                onClick={cameraActive ? () => captureAndReason() : startCamera}
                className={`p-2 rounded-full border border-[#38bdf8]/30 transition-all ${cameraActive ? 'bg-[#38bdf8]/20 text-[#38bdf8]' : 'bg-[#060913] text-[#38bdf8] hover:bg-[#38bdf8]/20'}`}
                title="Visión"
              >
                <Grid3X3 size={14} />
              </button>
            </div>
          </div>

          {/* Thought Bubble */}
          <AnimatePresence>
            {thought && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.8, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.8, y: 10 }}
                className="absolute bottom-20 right-0 w-48 p-3 bg-[#060913]/90 border border-[#38bdf8]/40 rounded-2xl rounded-br-none text-[10px] font-mono leading-tight text-[#38bdf8] shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
              >
                {thought}
                <div className="absolute bottom-[-1px] right-[-1px] w-4 h-4 bg-[#060913] border-r border-b border-[#38bdf8]/40 rotate-45 transform origin-bottom-right" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Hidden Vision Elements */}
      <div className="fixed opacity-0 pointer-events-none">
        <video ref={videoRef} autoPlay playsInline width="320" height="240" />
        <canvas ref={canvasRef} width="320" height="240" />
      </div>

      {/* Terminal de Logs Dinámicos */}
      <AnimatePresence>
        {showTerminal && (
          <motion.div 
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed bottom-0 left-0 right-0 bg-[#060913]/95 border-t border-[#1e293b] backdrop-blur-xl z-[100] h-64 flex flex-col shadow-[0_-20px_50px_rgba(0,0,0,0.5)]"
          >
            <div className="flex items-center justify-between px-6 py-3 border-b border-[#1e293b] bg-[#0b1120]/50">
              <div className="flex items-center gap-3">
                <div className="flex gap-1">
                  <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50" />
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-500/20 border border-amber-500/50" />
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/20 border border-emerald-500/50" />
                </div>
                <div className="w-px h-4 bg-[#1e293b] mx-1" />
                <div className="flex items-center gap-2">
                  <Terminal size={14} className="text-[#38bdf8]" />
                  <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#38bdf8]">
                    {terminalMode === 'solaris'
                      ? 'Consola DTrace simulada (demo visual)'
                      : 'Log de Operaciones Local'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-[9px] font-mono text-[#f59e0b]">
                  <Activity size={12} />
                  <span>DEMO / BUS CONCEPTUAL 77-BIT</span>
                </div>
                <button 
                  onClick={() => setShowTerminal(false)}
                  className="p-1.5 hover:bg-white/5 rounded-lg text-[#64748b] hover:text-white transition-all"
                >
                  <ChevronDown size={20} />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-6 font-mono text-[10px] space-y-1 scrollbar-thin scrollbar-thumb-[#1e293b]">
              {terminalMode === 'solaris' ? (
                <div className="space-y-0.5">
                  {solarisLogs.map((line, i) => (
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.1 }}
                      key={i} 
                      className={`
                        ${line.includes('solaris@kernel') ? 'text-[#00FF41]' : ''}
                        ${line.includes('ERROR') || line.includes('WARNING') ? 'text-red-400' : ''}
                        ${line.includes('ACTIVE') ? 'text-[#38bdf8]' : ''}
                        ${!line.includes('solaris@kernel') && !line.includes('ERROR') && !line.includes('ACTIVE') ? 'text-[#f8fafc]/80' : ''}
                      `}
                    >
                      {line}
                    </motion.div>
                  ))}
                  <motion.div 
                    animate={{ opacity: [0, 1] }} 
                    transition={{ repeat: Infinity, duration: 0.8 }}
                    className="inline-block w-2 h-4 bg-[#00FF41] ml-1 align-middle"
                  />
                </div>
              ) : (
                <>
                  {logs.length === 0 && <p className="text-[#334155] italic">&gt; No hay registros en el buffer actual...</p>}
                  {logs.map((log) => (
                    <motion.div 
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      key={log.id} 
                      className="flex gap-4 group"
                    >
                      <span className="text-[#334155] shrink-0">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                      <span className={`shrink-0 uppercase w-16 font-bold ${log.type === 'system' ? 'text-blue-400' : log.type === 'hex' ? 'text-amber-400' : 'text-purple-400'}`}>
                        {log.type}
                      </span>
                      <span className="text-[#f8fafc]/80 group-hover:text-white transition-colors">{log.msg}</span>
                    </motion.div>
                  ))}
                </>
              )}
              <div className="h-4" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Toasts */}
      <div className="fixed bottom-24 right-8 z-[110] flex flex-col gap-2 pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, x: 50, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
              className={`pointer-events-auto p-4 rounded-2xl border shadow-[0_20px_40px_rgba(0,0,0,0.4)] flex items-center gap-4 min-w-[280px] backdrop-blur-xl ${
                t.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-400' : 
                t.type === 'error' ? 'bg-red-500/10 border-red-500/50 text-red-400' : 
                'bg-[#0b1120]/90 border-[#38bdf8]/50 text-[#38bdf8]'
              }`}
            >
              <div className={`p-2 rounded-xl ${
                t.type === 'success' ? 'bg-emerald-500/20' : 
                t.type === 'error' ? 'bg-red-500/20' : 
                'bg-[#38bdf8]/20'
              }`}>
                {t.type === 'success' ? <CheckCircle2 size={20} /> : 
                 t.type === 'error' ? <AlertCircle size={20} /> : 
                 <Info size={20} />}
              </div>
              <div className="flex flex-col flex-1">
                <span className="text-[9px] font-mono font-bold uppercase tracking-[0.2em] opacity-60 mb-0.5">{t.type}</span>
                <span className="text-xs font-bold leading-tight">{t.msg}</span>
              </div>
              <button 
                onClick={() => setToasts(prev => prev.filter(toast => toast.id !== t.id))}
                className="p-1 hover:bg-white/5 rounded-md opacity-40 hover:opacity-100 transition-all pointer-events-auto"
              >
                <Trash2 size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <style jsx global>{`
        .preserve-3d {
          transform-style: preserve-3d;
        }
        .perspective-[1000px] {
          perspective: 1000px;
        }
      `}</style>
    </main>
  );
}
