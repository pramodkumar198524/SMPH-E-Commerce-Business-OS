import type { IncomingMessage, Server as HttpServer } from 'http';
import type { Duplex } from 'stream';
import { GoogleGenAI, type LiveServerMessage, Modality } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';

// Dedicated module-scope Live API client on v1beta (required for BidiGenerateContent)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_VOICES = new Set(['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir']);
const ALLOWED_LANG_CODES = new Set([
  'hi',
  'en',
  'bn',
  'mr',
  'ta',
  'te',
  'gu',
  'kn',
  'ml',
  'pa',
  'ur',
  'es',
  'fr',
  'de',
  'ar',
  'ja',
]);

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === 1 /* OPEN */) {
    ws.send(JSON.stringify(payload));
  }
}

async function handleLiveVoiceConnection(clientWs: WebSocket, reqUrl: URL) {
  if (!process.env.GEMINI_API_KEY) {
    safeSend(clientWs, {
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    clientWs.close();
    return;
  }

  const requestedVoice = reqUrl.searchParams.get('voice') || 'Zephyr';
  const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Zephyr';
  const rawCustomPrompt = (reqUrl.searchParams.get('prompt') || '').trim().slice(0, 600);
  const rawVoiceStyle = (reqUrl.searchParams.get('style') || '').trim().slice(0, 240);
  const baseInstruction =
    rawCustomPrompt ||
    'You are the friendly real-time voice assistant for VyaparBazaar, an Indian e-commerce storefront and retail Business OS. Speak clearly, concisely, and naturally in the user’s language (Hindi, Hinglish, or English). Help shoppers with orders, products, GST invoices, Khata ledger, and help store owners with billing, inventory, delivery tracking, and customer follow-ups.';
  const finalSystemInstruction = rawVoiceStyle
    ? `${baseInstruction}\n\nVoice style & tone instruction: ${rawVoiceStyle}`
    : baseInstruction;

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let closed = false;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    try {
      session?.close();
    } catch {
      // ignore close errors
    }
    session = null;
  };

  clientWs.on('close', cleanup);
  clientWs.on('error', cleanup);

  try {
    session = await liveAi.live.connect({
      model: 'gemini-4-live',
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName } },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: finalSystemInstruction,
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            safeSend(clientWs, {
              inputTranscript: content.inputTranscription.text,
            });
          }
          if (content?.outputTranscription?.text) {
            safeSend(clientWs, {
              outputTranscript: content.outputTranscription.text,
            });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              safeSend(clientWs, { audio: part.inlineData.data });
            }
          }
          if (content?.interrupted) {
            safeSend(clientWs, { interrupted: true });
          }
          if (content?.turnComplete) {
            safeSend(clientWs, { turnComplete: true });
          }
        },
        onerror: (err: unknown) => {
          const msg =
            err instanceof Error ? err.message : 'Live voice session encountered an error.';
          safeSend(clientWs, { error: msg });
        },
        onclose: () => {
          safeSend(clientWs, { closed: true });
          cleanup();
        },
      },
    });

    safeSend(clientWs, { ready: true, voiceName });

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (typeof msg.audio === 'string' && msg.audio.length > 0) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (typeof msg.text === 'string' && msg.text.trim().length > 0) {
          session.sendRealtimeInput({
            text: msg.text.trim().slice(0, 600),
          });
        }
      } catch {
        // ignore malformed frames
      }
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Could not connect to Live Voice API.';
    safeSend(clientWs, { error: msg });
    cleanup();
    clientWs.close();
  }
}

async function handleLiveTranslateConnection(clientWs: WebSocket, reqUrl: URL) {
  if (!process.env.GEMINI_API_KEY) {
    safeSend(clientWs, {
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    clientWs.close();
    return;
  }

  const rawLang = (reqUrl.searchParams.get('target') || 'hi').toLowerCase();
  const targetLanguageCode = ALLOWED_LANG_CODES.has(rawLang) ? rawLang : 'hi';
  const requestedVoice = reqUrl.searchParams.get('voice') || 'mirror';
  const usePresetVoice = ALLOWED_VOICES.has(requestedVoice);

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let closed = false;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    try {
      session?.close();
    } catch {
      // ignore close errors
    }
    session = null;
  };

  clientWs.on('close', cleanup);
  clientWs.on('error', cleanup);

  try {
    session = await liveAi.live.connect({
      model: 'gemini-4-live-translate',
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        translationConfig: {
          targetLanguageCode,
          echoTargetLanguage: false,
        },
        ...(usePresetVoice
          ? {
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: requestedVoice } },
              },
            }
          : {}),
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            safeSend(clientWs, {
              inputTranscript: content.inputTranscription.text,
            });
          }
          if (content?.outputTranscription?.text) {
            safeSend(clientWs, {
              outputTranscript: content.outputTranscription.text,
            });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              safeSend(clientWs, { audio: part.inlineData.data });
            }
          }
          if (content?.interrupted) {
            safeSend(clientWs, { interrupted: true });
          }
        },
        onerror: (err: unknown) => {
          const msg =
            err instanceof Error ? err.message : 'Live translation session error.';
          safeSend(clientWs, { error: msg });
        },
        onclose: () => {
          safeSend(clientWs, { closed: true });
          cleanup();
        },
      },
    });

    safeSend(clientWs, { ready: true, targetLanguageCode });

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string };
        // gemini-4-live-translate accepts 16kHz PCM audio input only (no text/video)
        if (typeof msg.audio === 'string' && msg.audio.length > 0) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch {
        // ignore malformed frames
      }
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Could not connect to Live Translate API.';
    safeSend(clientWs, { error: msg });
    cleanup();
    clientWs.close();
  }
}

export function attachGeminiLiveWebSockets(server: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    try {
      const host = req.headers.host || 'localhost:3000';
      const url = new URL(req.url || '/', `http://${host}`);

      if (url.pathname === '/ws/live-voice') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          void handleLiveVoiceConnection(ws, url);
        });
      } else if (url.pathname === '/ws/live-translate') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          void handleLiveTranslateConnection(ws, url);
        });
      }
    } catch {
      socket.destroy();
    }
  });
}
