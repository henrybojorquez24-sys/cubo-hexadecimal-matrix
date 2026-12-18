import { GoogleGenAI } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import {
  MAX_PROMPT_LENGTH,
  createEmptyMatrix,
  generateLocalDemoThought,
  isValidMatrix,
} from '@/lib/cubo-matrix';

export const runtime = 'nodejs';

const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
const hasGeminiKey = apiKey.length > 0;

const ai = hasGeminiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const audioAi = hasGeminiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const SYSTEM_INSTRUCTION =
  'Eres el asistente de análisis lógico del Cubo Hexadecimal Matrix (núcleo conceptual Solaris 1.618, bus simbólico de 77 bits). Respondes siempre en español de forma breve, clara y rigurosa sobre la estructura 4×4×4 de bits (0 y 1), su codificación hexadecimal y su entropía. No inventes métricas de hardware ni telemetría real. Si el usuario pide una configuración sugerida de bits (máxima entropía, simetría o proporción áurea), incluye un bloque ```json con una matriz exacta de 4 capas × 4 filas × 4 columnas de números 0 y 1.';

const MAX_IMAGE_BASE64_LENGTH = 2_000_000;

export async function GET() {
  return NextResponse.json({
    geminiConfigured: hasGeminiKey,
    textModel: hasGeminiKey ? 'gemini-helium' : 'demo-local-heuristic',
    ttsModel: hasGeminiKey ? 'gemini-3.8-flash-lite-tts' : 'browser-speechSynthesis-fallback',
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
    return NextResponse.json({ error: 'No se pudo parsear el JSON.' }, { status: 400 });
  }

  const safeMatrix = isValidMatrix(body.matrixState) ? body.matrixState : createEmptyMatrix();
  const prompt =
    typeof body.prompt === 'string' && body.prompt.trim().length > 0
      ? body.prompt.trim().slice(0, MAX_PROMPT_LENGTH)
      : undefined;
  const temperature =
    typeof body.temperature === 'number' && Number.isFinite(body.temperature)
      ? Math.min(1, Math.max(0, body.temperature))
      : 0.7;

  const rawImage =
    typeof body.image === 'string' && body.image.length > 0 ? body.image : null;
  if (rawImage && rawImage.length > MAX_IMAGE_BASE64_LENGTH) {
    return NextResponse.json(
      { error: 'La imagen capturada excede el tamaño máximo permitido.' },
      { status: 413 }
    );
  }

  if (!ai || !audioAi) {
    const demo = generateLocalDemoThought(safeMatrix, prompt, temperature);
    return NextResponse.json({
      text: demo.text,
      audio: null,
      audioMimeType: null,
      source: 'demo-local',
      ttsSource: 'browser-fallback',
      geminiConfigured: false,
      suggestedMatrix: demo.suggestedMatrix ?? null,
      warning:
        'GEMINI_API_KEY no configurada: ejecutando análisis heurístico local simulado y voz de respaldo del navegador.',
    });
  }

  const finalPrompt =
    prompt ||
    `Analiza brevemente este estado de matriz 4×4×4 (0 y 1): ${JSON.stringify(safeMatrix)}.`;

  let analysisText: string;

  try {
    const finalInputText = `${finalPrompt} (Nivel de exploración: ${temperature.toFixed(1)}/1.0).`;
    const inputParts: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; data: string; mime_type: string }
    > = [{ type: 'text', text: finalInputText }];

    if (rawImage) {
      inputParts.push({
        type: 'image',
        data: rawImage,
        mime_type: 'image/jpeg',
      });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputParts,
      system_instruction: SYSTEM_INSTRUCTION,
      store: false,
    });

    analysisText = interaction.output_text?.trim() || 'La matriz 4×4×4 se encuentra estable.';
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al consultar Gemini';
    const demo = generateLocalDemoThought(safeMatrix, prompt, temperature);
    return NextResponse.json({
      text: demo.text,
      audio: null,
      audioMimeType: null,
      source: 'demo-fallback',
      ttsSource: 'browser-fallback',
      geminiConfigured: true,
      suggestedMatrix: demo.suggestedMatrix ?? null,
      warning: `Gemini no respondió (${message.slice(0, 120)}). Se usó análisis heurístico local simulado.`,
    });
  }

  let base64Audio: string | null = null;
  let audioMimeType: string | null = null;
  let ttsSource: 'gemini' | 'browser-fallback' = 'browser-fallback';
  let warning: string | undefined;

  try {
    const spokenText = analysisText
      .replace(/```json[\s\S]*?```/gi, '')
      .replace(/\[\[\[[\s\S]*?\]\]\]/g, '')
      .trim()
      .slice(0, 600);

    if (spokenText.length > 0) {
      const ttsInteraction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: spokenText,
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'es-ES',
              voice: 'Kore',
            },
          ],
        },
        store: false,
      });

      const audioData = ttsInteraction.output_audio?.data;
      if (audioData) {
        base64Audio = audioData;
        audioMimeType = ttsInteraction.output_audio?.mime_type || 'audio/wav';
        ttsSource = 'gemini';
      }
    }
  } catch {
    warning = 'Texto generado con Gemini, pero TTS no estuvo disponible; se usa voz de respaldo del navegador.';
    ttsSource = 'browser-fallback';
  }

  return NextResponse.json({
    text: analysisText,
    audio: base64Audio,
    audioMimeType,
    source: 'gemini',
    ttsSource,
    geminiConfigured: true,
    warning,
  });
}
