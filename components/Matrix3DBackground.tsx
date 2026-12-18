'use client';

import React, { useEffect, useRef } from 'react';

interface Matrix3DBackgroundProps {
  accelerated?: boolean;
}

const MATRIX_GLYPHS = '0123456789ABCDEFΦアイウエオカキクケコサシスセソタチツテトナニヌネノ';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Projected {
  x: number;
  y: number;
  scale: number;
  depth: number;
}

const UNIT_CUBE_VERTS: Vec3[] = [
  { x: -1, y: -1, z: -1 },
  { x: 1, y: -1, z: -1 },
  { x: 1, y: 1, z: -1 },
  { x: -1, y: 1, z: -1 },
  { x: -1, y: -1, z: 1 },
  { x: 1, y: -1, z: 1 },
  { x: 1, y: 1, z: 1 },
  { x: -1, y: 1, z: 1 },
];

// Faces wound outward (CCW when facing camera in right-handed space, projected Y-down)
const CUBE_FACES: { idx: [number, number, number, number]; role: 'front' | 'back' | 'top' | 'bottom' | 'left' | 'right' }[] = [
  { idx: [4, 5, 6, 7], role: 'front' },
  { idx: [1, 0, 3, 2], role: 'back' },
  { idx: [3, 7, 6, 2], role: 'top' },
  { idx: [0, 1, 5, 4], role: 'bottom' },
  { idx: [0, 4, 7, 3], role: 'left' },
  { idx: [5, 1, 2, 6], role: 'right' },
];

const CUBE_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

interface PlatformTile {
  x: number;
  z: number;
  halfW: number;
  baseH: number;
  amp: number;
  phase: number;
  variant: 'white' | 'green' | 'obsidian';
}

interface HeroCube {
  id: string;
  addr: string;
  label: string;
  x: number;
  y: number;
  z: number;
  size: number;
  rxSpeed: number;
  rySpeed: number;
  bobAmp: number;
  phase: number;
  variant: 'white' | 'green';
  hudSide: 'left' | 'right' | 'top';
}

interface RainDrop {
  xNorm: number;
  yNorm: number;
  speed: number;
  len: number;
  layer: 0 | 1 | 2;
  seed: number;
}

interface Mote {
  x: number;
  y: number;
  z: number;
  speed: number;
  isWhite: boolean;
  size: number;
}

function rotatePoint(p: Vec3, rx: number, ry: number, rz: number): Vec3 {
  // Rotate X
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y1 = p.y * cx - p.z * sx;
  const z1 = p.y * sx + p.z * cx;
  // Rotate Y
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x2 = p.x * cy + z1 * sy;
  const z2 = -p.x * sy + z1 * cy;
  // Rotate Z
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  return {
    x: x2 * cz - y1 * sz,
    y: x2 * sz + y1 * cz,
    z: z2,
  };
}

export default function Matrix3DBackground({ accelerated = false }: Matrix3DBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const acceleratedRef = useRef(accelerated);

  useEffect(() => {
    acceleratedRef.current = accelerated;
  }, [accelerated]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Deterministic seeded helper for crisp stable layout
    const hash = (n: number) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    };

    // Build 3D Matrix Platform Cubes (12 x 8 architectural white & neon-green tiles)
    const floorY = -6.2;
    const tiles: PlatformTile[] = [];
    const cols = 12;
    const rows = 8;
    for (let gx = 0; gx < cols; gx++) {
      for (let gz = 0; gz < rows; gz++) {
        const x = (gx - (cols - 1) / 2) * 4.4;
        const z = 8 + gz * 5.2;
        const centerDist = Math.abs(gx - (cols - 1) / 2);
        const edgeBoost = Math.min(1, centerDist / 4.2);
        const pattern = (gx * 5 + gz * 3) % 7;
        const variant: PlatformTile['variant'] =
          pattern === 0 || pattern === 4
            ? 'white'
            : pattern === 1 || pattern === 2 || pattern === 5
            ? 'green'
            : 'obsidian';

        tiles.push({
          x,
          z,
          halfW: 1.45 + (hash(gx * 13 + gz) * 0.25),
          baseH: 0.7 + edgeBoost * (1.9 + hash(gx * 7 + gz * 11) * 2.2),
          amp: 0.45 + edgeBoost * 0.9,
          phase: gx * 0.6 + gz * 0.75,
          variant,
        });
      }
    }

    // Build 8 Hero Rotating 3D Telemetry Cubes framing the workspace
    const heroCubes: HeroCube[] = [
      {
        id: 'NODE-01',
        addr: '0x7FFF1618',
        label: 'PHI CORE',
        x: -13.5,
        y: 4.8,
        z: 18,
        size: 1.95,
        rxSpeed: 0.28,
        rySpeed: 0.46,
        bobAmp: 0.65,
        phase: 0.0,
        variant: 'green',
        hudSide: 'right',
      },
      {
        id: 'NODE-02',
        addr: '0x00FF41A2',
        label: 'BUS 77-BIT',
        x: 13.8,
        y: 5.4,
        z: 19,
        size: 1.85,
        rxSpeed: -0.24,
        rySpeed: -0.42,
        bobAmp: 0.58,
        phase: 1.5,
        variant: 'white',
        hudSide: 'left',
      },
      {
        id: 'NODE-03',
        addr: '0x16180BCA',
        label: 'GRID SYNC',
        x: -17.5,
        y: -1.2,
        z: 24,
        size: 1.65,
        rxSpeed: 0.2,
        rySpeed: 0.36,
        bobAmp: 0.5,
        phase: 2.8,
        variant: 'white',
        hudSide: 'top',
      },
      {
        id: 'NODE-04',
        addr: '0xA7E290F1',
        label: 'VAULT QRL',
        x: 17.8,
        y: -1.0,
        z: 25,
        size: 1.7,
        rxSpeed: -0.22,
        rySpeed: 0.34,
        bobAmp: 0.52,
        phase: 4.1,
        variant: 'green',
        hudSide: 'top',
      },
      {
        id: 'NODE-05',
        addr: '0x4E89B100',
        label: 'MATRIX 3D',
        x: -8.6,
        y: 9.2,
        z: 31,
        size: 2.1,
        rxSpeed: 0.16,
        rySpeed: -0.28,
        bobAmp: 0.72,
        phase: 0.9,
        variant: 'white',
        hudSide: 'top',
      },
      {
        id: 'NODE-06',
        addr: '0x99FA003C',
        label: 'STREAM RX',
        x: 9.0,
        y: 9.6,
        z: 33,
        size: 2.0,
        rxSpeed: -0.18,
        rySpeed: 0.3,
        bobAmp: 0.68,
        phase: 3.4,
        variant: 'green',
        hudSide: 'top',
      },
      {
        id: 'NODE-07',
        addr: '0xFF001618',
        label: 'TELEMETRIA',
        x: 0.0,
        y: 11.2,
        z: 40,
        size: 2.45,
        rxSpeed: 0.14,
        rySpeed: 0.24,
        bobAmp: 0.8,
        phase: 5.1,
        variant: 'white',
        hudSide: 'top',
      },
      {
        id: 'NODE-08',
        addr: '0x0C34D9E2',
        label: 'CORE SYNC',
        x: -2.4,
        y: -0.2,
        z: 35,
        size: 1.45,
        rxSpeed: 0.3,
        rySpeed: -0.38,
        bobAmp: 0.42,
        phase: 2.1,
        variant: 'green',
        hudSide: 'right',
      },
    ];

    // Build 3-layer depth-scaled Matrix code rain streams
    const rainDrops: RainDrop[] = [];
    const totalStreams = 54;
    for (let i = 0; i < totalStreams; i++) {
      const layer = (i % 3) as 0 | 1 | 2;
      rainDrops.push({
        xNorm: hash(i * 19.3),
        yNorm: hash(i * 41.7) * 1.4 - 0.4,
        speed: (layer === 0 ? 0.065 : layer === 1 ? 0.105 : 0.155) * (0.75 + hash(i * 7.1) * 0.55),
        len: layer === 0 ? 10 : layer === 1 ? 14 : 18,
        layer,
        seed: i * 17,
      });
    }

    // Build floating 3D white & neon-green digital motes
    const motes: Mote[] = [];
    for (let i = 0; i < 90; i++) {
      motes.push({
        x: (hash(i * 3.7) - 0.5) * 46,
        y: floorY + hash(i * 9.1) * 20,
        z: 8 + hash(i * 15.3) * 38,
        speed: 0.65 + hash(i * 23.1) * 1.1,
        isWhite: i % 3 === 0,
        size: i % 5 === 0 ? 2.4 : 1.5,
      });
    }

    // Subtle pointer parallax
    const pointer = { tx: 0, ty: 0, cx: 0, cy: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / Math.max(1, width)) * 2 - 1;
      pointer.ty = (e.clientY / Math.max(1, height)) * 2 - 1;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let elapsed = 0;
    let lastTime = performance.now();
    let rafId = 0;

    const project = (wx: number, wy: number, wz: number, camX: number, camY: number): Projected | null => {
      const rx = wx - camX;
      const ry = wy - camY;
      const rz = wz;
      if (rz <= 1.2) return null;
      const fov = Math.min(width, height) * 0.92;
      const scale = fov / rz;
      return {
        x: width * 0.5 + rx * scale,
        y: height * 0.52 - ry * scale,
        scale,
        depth: rz,
      };
    };

    const drawQuad = (pts: Projected[], fill: string, stroke?: string, lineWidth = 1) => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
    };

    const drawMatrixFloor = (t: number, camX: number, camY: number) => {
      const minX = -32;
      const maxX = 32;
      const minZ = 6;
      const maxZ = 56;
      const stepX = 3.2;
      const stepZ = 3.2;
      const scrollZ = (t * 2.1) % stepZ;

      // Subtle horizon glow plane
      const horizonPt = project(0, floorY, maxZ, camX, camY);
      if (horizonPt) {
        const grad = ctx.createRadialGradient(
          width * 0.5,
          horizonPt.y,
          10,
          width * 0.5,
          horizonPt.y,
          width * 0.62
        );
        grad.addColorStop(0, 'rgba(0, 255, 65, 0.16)');
        grad.addColorStop(0.45, 'rgba(0, 255, 65, 0.05)');
        grad.addColorStop(1, 'rgba(1, 5, 3, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, horizonPt.y - 180, width, 420);
      }

      // Vertical receding grid lines (Z direction)
      for (let x = minX; x <= maxX; x += stepX) {
        const p1 = project(x, floorY, minZ, camX, camY);
        const p2 = project(x, floorY, maxZ, camX, camY);
        if (!p1 || !p2) continue;
        const isMajor = Math.abs(Math.round(x / stepX)) % 2 === 0;
        const grad = ctx.createLinearGradient(p1.x, p1.y, p2.x, p2.y);
        if (isMajor) {
          grad.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
          grad.addColorStop(0.35, 'rgba(0, 255, 65, 0.42)');
          grad.addColorStop(1, 'rgba(0, 255, 65, 0.0)');
        } else {
          grad.addColorStop(0, 'rgba(0, 255, 65, 0.22)');
          grad.addColorStop(1, 'rgba(0, 255, 65, 0.0)');
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = isMajor ? 1.3 : 0.8;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      // Horizontal perspective lines (X direction, scrolling forward)
      for (let z = minZ; z <= maxZ; z += stepZ) {
        const zz = z - scrollZ;
        if (zz < 4.5) continue;
        const p1 = project(minX, floorY, zz, camX, camY);
        const p2 = project(maxX, floorY, zz, camX, camY);
        if (!p1 || !p2) continue;
        const fade = Math.max(0, 1 - (zz - minZ) / (maxZ - minZ));
        const isBright = Math.round(z / stepZ) % 3 === 0;
        ctx.strokeStyle = isBright
          ? `rgba(232, 255, 240, ${(fade * 0.36).toFixed(3)})`
          : `rgba(0, 255, 65, ${(fade * 0.32).toFixed(3)})`;
        ctx.lineWidth = isBright ? 1.2 : 0.85;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      // Crisp white intersection nodes on the foreground deck
      ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      for (let x = -19.2; x <= 19.2; x += stepX * 2) {
        for (let z = minZ + stepZ; z <= 32; z += stepZ * 2) {
          const zz = z - scrollZ;
          const p = project(x, floorY, zz, camX, camY);
          if (!p || p.x < -20 || p.x > width + 20) continue;
          const fade = Math.max(0, 1 - (zz - minZ) / 30);
          ctx.fillStyle = `rgba(255, 255, 255, ${(fade * 0.72).toFixed(3)})`;
          ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
        }
      }
    };

    const drawCodeRain = (t: number, dt: number, speedMult: number) => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < rainDrops.length; i++) {
        const drop = rainDrops[i];
        drop.yNorm += drop.speed * dt * speedMult;
        if (drop.yNorm - drop.len * 0.025 > 1.25) {
          drop.yNorm = -0.15 - hash(drop.seed + t) * 0.25;
        }

        const fontSize = drop.layer === 0 ? 10 : drop.layer === 1 ? 13 : 16;
        const charGap = fontSize * 1.18;
        const x = drop.xNorm * width + pointer.cx * -(drop.layer + 1) * 10;
        const headY = drop.yNorm * height;
        const layerAlpha = drop.layer === 0 ? 0.34 : drop.layer === 1 ? 0.52 : 0.7;

        ctx.font = `bold ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;

        for (let k = 0; k < drop.len; k++) {
          const cy = headY - k * charGap;
          if (cy < -charGap || cy > height + charGap) continue;
          const charIdx = Math.floor(drop.seed + k * 7 + t * (4 + drop.layer * 2)) % MATRIX_GLYPHS.length;
          const ch = MATRIX_GLYPHS[Math.abs(charIdx)];

          if (k === 0) {
            ctx.fillStyle = `rgba(255, 255, 255, ${(layerAlpha * 1.25).toFixed(3)})`;
            ctx.fillText(ch, x, cy);
          } else if (k === 1) {
            ctx.fillStyle = `rgba(210, 255, 224, ${(layerAlpha * 0.96).toFixed(3)})`;
            ctx.fillText(ch, x, cy);
          } else {
            const fade = Math.max(0.05, 1 - k / drop.len);
            ctx.fillStyle = `rgba(0, 255, 65, ${(fade * layerAlpha).toFixed(3)})`;
            ctx.fillText(ch, x, cy);
          }
        }
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    };

    const drawPlatformTiles = (t: number, camX: number, camY: number) => {
      // Sort back to front (painter's algorithm)
      const sorted = [...tiles].sort((a, b) => b.z - a.z);

      for (let i = 0; i < sorted.length; i++) {
        const tile = sorted[i];
        const wave = Math.sin(t * 1.2 + tile.phase) * 0.6 + Math.cos(t * 0.8 + tile.x * 0.18) * 0.4;
        const h = Math.max(0.35, tile.baseH + wave * tile.amp);
        const topY = floorY + h;
        const hw = tile.halfW;
        const fade = Math.max(0.14, 1 - (tile.z - 8) / 48);

        // Compute 8 corners
        const b0 = project(tile.x - hw, floorY, tile.z - hw, camX, camY);
        const b1 = project(tile.x + hw, floorY, tile.z - hw, camX, camY);
        const b2 = project(tile.x + hw, floorY, tile.z + hw, camX, camY);
        const b3 = project(tile.x - hw, floorY, tile.z + hw, camX, camY);
        const t0 = project(tile.x - hw, topY, tile.z - hw, camX, camY);
        const t1 = project(tile.x + hw, topY, tile.z - hw, camX, camY);
        const t2 = project(tile.x + hw, topY, tile.z + hw, camX, camY);
        const t3 = project(tile.x - hw, topY, tile.z + hw, camX, camY);
        if (!b0 || !b1 || !b2 || !b3 || !t0 || !t1 || !t2 || !t3) continue;

        let frontFill: string;
        let sideFill: string;
        let topFill: string;
        let strokeCol: string;

        if (tile.variant === 'white') {
          frontFill = `rgba(218, 255, 230, ${(0.2 * fade).toFixed(3)})`;
          sideFill = `rgba(140, 220, 175, ${(0.14 * fade).toFixed(3)})`;
          topFill = `rgba(255, 255, 255, ${(0.42 * fade).toFixed(3)})`;
          strokeCol = `rgba(255, 255, 255, ${(0.55 * fade).toFixed(3)})`;
        } else if (tile.variant === 'green') {
          frontFill = `rgba(0, 255, 65, ${(0.16 * fade).toFixed(3)})`;
          sideFill = `rgba(0, 145, 42, ${(0.18 * fade).toFixed(3)})`;
          topFill = `rgba(57, 255, 20, ${(0.34 * fade).toFixed(3)})`;
          strokeCol = `rgba(0, 255, 65, ${(0.62 * fade).toFixed(3)})`;
        } else {
          frontFill = `rgba(4, 24, 12, ${(0.52 * fade).toFixed(3)})`;
          sideFill = `rgba(2, 14, 8, ${(0.48 * fade).toFixed(3)})`;
          topFill = `rgba(8, 48, 22, ${(0.52 * fade).toFixed(3)})`;
          strokeCol = `rgba(0, 255, 65, ${(0.28 * fade).toFixed(3)})`;
        }

        // Front face (facing camera toward -Z)
        drawQuad([b0, b1, t1, t0], frontFill, strokeCol, 0.85);
        // Side face visible depending on camera offset
        if (tile.x > camX) {
          drawQuad([b3, b0, t0, t3], sideFill, strokeCol, 0.75);
        } else {
          drawQuad([b1, b2, t2, t1], sideFill, strokeCol, 0.75);
        }
        // Top cap face (brightest)
        drawQuad([t0, t1, t2, t3], topFill, strokeCol, 1.0);
      }
    };

    const drawTelemetryHudCard = (
      anchorX: number,
      anchorY: number,
      cube: HeroCube,
      t: number,
      fade: number
    ) => {
      const cardW = Math.max(106, Math.min(138, 134 * (22 / cube.z)));
      const cardH = Math.round(cardW * 0.44);
      let cx = anchorX;
      let cy = anchorY;

      if (cube.hudSide === 'right') {
        cx = anchorX + cardW * 0.14;
        cy = anchorY - cardH * 0.5;
      } else if (cube.hudSide === 'left') {
        cx = anchorX - cardW * 1.14;
        cy = anchorY - cardH * 0.5;
      } else {
        cx = anchorX - cardW * 0.5;
        cy = anchorY - cardH - 12;
      }

      // Clamp gracefully inside viewport margins
      cx = Math.max(10, Math.min(width - cardW - 10, cx));
      cy = Math.max(10, Math.min(height - cardH - 10, cy));

      const isWhite = cube.variant === 'white';
      const primary = isWhite ? `rgba(255, 255, 255, ${(0.95 * fade).toFixed(3)})` : `rgba(0, 255, 65, ${(0.95 * fade).toFixed(3)})`;
      const accent = isWhite ? `rgba(0, 255, 65, ${(0.92 * fade).toFixed(3)})` : `rgba(255, 255, 255, ${(0.92 * fade).toFixed(3)})`;

      // Connector hairline
      ctx.strokeStyle = isWhite ? `rgba(255, 255, 255, ${(0.38 * fade).toFixed(3)})` : `rgba(0, 255, 65, ${(0.42 * fade).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.lineTo(cx + cardW * 0.5, cy + cardH * 0.5);
      ctx.stroke();

      // Card fill (crisp translucent obsidian-emerald)
      ctx.fillStyle = `rgba(1, 10, 5, ${(0.82 * fade).toFixed(3)})`;
      ctx.fillRect(cx, cy, cardW, cardH);

      // Hairline border & top white/green indicator bar
      ctx.strokeStyle = isWhite ? `rgba(255, 255, 255, ${(0.62 * fade).toFixed(3)})` : `rgba(0, 255, 65, ${(0.68 * fade).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.strokeRect(cx, cy, cardW, cardH);

      ctx.fillStyle = primary;
      ctx.fillRect(cx, cy, 26, 2.5);

      // Node ID + ticking percentage
      const pct = (95.8 + Math.sin(t * 1.1 + cube.phase) * 3.8).toFixed(1);
      ctx.font = 'bold 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = primary;
      ctx.fillText(cube.id, cx + 6, cy + 13);
      ctx.textAlign = 'right';
      ctx.fillStyle = accent;
      ctx.fillText(`${pct}%`, cx + cardW - 6, cy + 13);
      ctx.textAlign = 'left';

      // Address + label
      ctx.font = '8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = `rgba(232, 255, 240, ${(0.82 * fade).toFixed(3)})`;
      ctx.fillText(cube.addr, cx + 6, cy + 25);

      // Live animated mini telemetry bars
      const bars = 10;
      const barStartX = cx + 6;
      const barW = (cardW - 12 - (bars - 1) * 2) / bars;
      const baseBarY = cy + cardH - 13;
      for (let b = 0; b < bars; b++) {
        const val = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.7 + cube.phase + b * 0.62));
        const bh = Math.max(2, val * 11);
        ctx.fillStyle = b % 3 === 0 ? primary : accent;
        ctx.fillRect(barStartX + b * (barW + 2), baseBarY - bh, barW, bh);
      }

      // Bottom hex tick & Phi value
      const hexTick = Math.floor((t * 36 + cube.phase * 100) % 0xffff)
        .toString(16)
        .toUpperCase()
        .padStart(4, '0');
      ctx.font = '7.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = `rgba(0, 255, 65, ${(0.8 * fade).toFixed(3)})`;
      ctx.fillText(`0x${hexTick}`, cx + 6, cy + cardH - 4);
      ctx.textAlign = 'right';
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.72 * fade).toFixed(3)})`;
      ctx.fillText('Φ1.618', cx + cardW - 6, cy + cardH - 4);
      ctx.textAlign = 'left';
    };

    const drawHeroCube = (cube: HeroCube, t: number, camX: number, camY: number) => {
      const cy = cube.y + Math.sin(t * 0.9 + cube.phase) * cube.bobAmp;
      const fade = Math.max(0.32, 1 - (cube.z - 16) / 42);
      const isWhite = cube.variant === 'white';

      // Vertical telemetry tether down to the Matrix floor
      const tetherTop = project(cube.x, cy - cube.size * 1.15, cube.z, camX, camY);
      const tetherBot = project(cube.x, floorY, cube.z, camX, camY);
      if (tetherTop && tetherBot) {
        const tg = ctx.createLinearGradient(tetherTop.x, tetherTop.y, tetherBot.x, tetherBot.y);
        tg.addColorStop(0, isWhite ? `rgba(255, 255, 255, ${(0.4 * fade).toFixed(3)})` : `rgba(0, 255, 65, ${(0.45 * fade).toFixed(3)})`);
        tg.addColorStop(1, 'rgba(0, 255, 65, 0.04)');
        ctx.strokeStyle = tg;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(tetherTop.x, tetherTop.y);
        ctx.lineTo(tetherBot.x, tetherBot.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const rx = t * cube.rxSpeed + cube.phase;
      const ry = t * cube.rySpeed + cube.phase * 0.7;
      const rz = Math.sin(t * 0.35 + cube.phase) * 0.16;

      // Project outer cube vertices
      const outerProj: (Projected | null)[] = UNIT_CUBE_VERTS.map((v) => {
        const r = rotatePoint(v, rx, ry, rz);
        return project(
          cube.x + r.x * cube.size,
          cy + r.y * cube.size,
          cube.z + r.z * cube.size,
          camX,
          camY
        );
      });

      // Project inner counter-rotating core cube vertices
      const innerScale = cube.size * 0.54;
      const innerProj: (Projected | null)[] = UNIT_CUBE_VERTS.map((v) => {
        const r = rotatePoint(v, -rx * 1.35, -ry * 1.2, -rz);
        return project(
          cube.x + r.x * innerScale,
          cy + r.y * innerScale,
          cube.z + r.z * innerScale,
          camX,
          camY
        );
      });

      // Draw translucent shaded outer faces sorted back-to-front
      const faceList = CUBE_FACES.map((f) => {
        const pts = f.idx.map((idx) => outerProj[idx]);
        if (pts.some((p) => !p)) return null;
        const validPts = pts as Projected[];
        const avgDepth = (validPts[0].depth + validPts[1].depth + validPts[2].depth + validPts[3].depth) * 0.25;
        return { pts: validPts, avgDepth, role: f.role };
      })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => b.avgDepth - a.avgDepth);

      // Draw inner core wireframe first so it glows inside the translucent outer shell
      ctx.strokeStyle = isWhite
        ? `rgba(0, 255, 65, ${(0.85 * fade).toFixed(3)})`
        : `rgba(255, 255, 255, ${(0.88 * fade).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      for (const [a, b] of CUBE_EDGES) {
        const p1 = innerProj[a];
        const p2 = innerProj[b];
        if (!p1 || !p2) continue;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      // Draw outer cube faces (white & neon-green tinted translucent glass planes)
      for (const f of faceList) {
        const isLit = f.role === 'top' || f.role === 'front' || f.role === 'right';
        const fill = isWhite
          ? isLit
            ? `rgba(255, 255, 255, ${(0.18 * fade).toFixed(3)})`
            : `rgba(195, 255, 215, ${(0.1 * fade).toFixed(3)})`
          : isLit
          ? `rgba(0, 255, 65, ${(0.17 * fade).toFixed(3)})`
          : `rgba(2, 60, 22, ${(0.16 * fade).toFixed(3)})`;
        drawQuad(f.pts, fill);
      }

      // Glowing crisp outer cube wireframe edges
      ctx.strokeStyle = isWhite
        ? `rgba(255, 255, 255, ${(0.92 * fade).toFixed(3)})`
        : `rgba(0, 255, 65, ${(0.95 * fade).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      for (const [a, b] of CUBE_EDGES) {
        const p1 = outerProj[a];
        const p2 = outerProj[b];
        if (!p1 || !p2) continue;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      // Crisp corner anchor squares
      ctx.fillStyle = isWhite ? '#00ff41' : '#ffffff';
      for (const p of outerProj) {
        if (!p) continue;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }

      // Orbital ring around each hero cube
      const center = project(cube.x, cy, cube.z, camX, camY);
      if (center) {
        const radius = cube.size * 1.48 * center.scale;
        ctx.save();
        ctx.translate(center.x, center.y);
        ctx.rotate(Math.sin(t * 0.4 + cube.phase) * 0.35);
        ctx.strokeStyle = isWhite
          ? `rgba(0, 255, 65, ${(0.45 * fade).toFixed(3)})`
          : `rgba(255, 255, 255, ${(0.42 * fade).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(0, 0, radius, radius * 0.3, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Attached crisp telemetry readout card
        const hudAnchorX = cube.hudSide === 'right' ? center.x + radius * 0.7 : cube.hudSide === 'left' ? center.x - radius * 0.7 : center.x;
        const hudAnchorY = cube.hudSide === 'top' ? center.y - radius * 0.62 : center.y;
        drawTelemetryHudCard(hudAnchorX, hudAnchorY, cube, t, fade);
      }
    };

    const drawMotes = (dt: number, speedMult: number, camX: number, camY: number) => {
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.y += m.speed * dt * speedMult;
        if (m.y > 14.5) m.y = floorY;
        const p = project(m.x, m.y, m.z, camX, camY);
        if (!p || p.x < -10 || p.x > width + 10 || p.y < -10 || p.y > height + 10) continue;
        const fade = Math.max(0.15, 1 - m.z / 48);
        ctx.fillStyle = m.isWhite
          ? `rgba(255, 255, 255, ${(fade * 0.85).toFixed(3)})`
          : `rgba(57, 255, 20, ${(fade * 0.78).toFixed(3)})`;
        const s = Math.max(1, m.size * (p.scale / 22));
        ctx.fillRect(p.x - s * 0.5, p.y - s * 0.5, s, s);
      }
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const speedMult = prefersReducedMotion ? 0 : acceleratedRef.current ? 1.85 : 1.0;
      elapsed += dt * speedMult;

      // Smooth pointer parallax
      pointer.cx += (pointer.tx - pointer.cx) * Math.min(1, dt * 3.5);
      pointer.cy += (pointer.ty - pointer.cy) * Math.min(1, dt * 3.5);
      const camX = pointer.cx * 2.8 + Math.sin(elapsed * 0.16) * 1.1;
      const camY = 3.2 - pointer.cy * 1.4 + Math.cos(elapsed * 0.19) * 0.45;

      // Pitch-black obsidian-emerald void
      ctx.fillStyle = '#010503';
      ctx.fillRect(0, 0, width, height);

      // Far depth Matrix code rain
      drawCodeRain(elapsed, prefersReducedMotion ? 0 : dt, speedMult);

      // 3D Perspective Matrix Platform Floor
      drawMatrixFloor(elapsed, camX, camY);

      // 3D Rising White & Neon-Green Platform Cubes
      drawPlatformTiles(elapsed, camX, camY);

      // Floating digital motes
      drawMotes(prefersReducedMotion ? 0 : dt, speedMult, camX, camY);

      // Hero composite 3D telemetry cubes (sorted back to front)
      const sortedHero = [...heroCubes].sort((a, b) => b.z - a.z);
      for (const cube of sortedHero) {
        drawHeroCube(cube, elapsed, camX, camY);
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#010503]"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(1, 5, 3, 0.08) 0%, rgba(1, 5, 3, 0.56) 100%)',
        }}
      />
    </div>
  );
}
