import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { wavToMp3 } from "./mp3.js";
import { VOICE_IDS, VOICES } from "./voices.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

const PORT = Number(process.env.PORT) || 4000;
const GEMINI_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";
const MODEL = "gemini-3.8-flash-tts";
const MAX_CHARS = 4000;

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    hasKey: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.get("/api/voices", (_req, res) => {
  res.json({ voices: VOICES });
});

app.post("/api/speak", async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const voice = typeof req.body?.voice === "string" ? req.body.voice : "";
  const style = typeof req.body?.style === "string" ? req.body.style.trim() : "";

  if (!text) {
    res.status(400).json({ error: "বাংলা টেক্সট লিখুন।" });
    return;
  }
  if (text.length > MAX_CHARS) {
    res.status(400).json({
      error: `টেক্সট ${MAX_CHARS} অক্ষরের মধ্যে রাখুন।`,
    });
    return;
  }
  if (!VOICE_IDS.has(voice)) {
    res.status(400).json({ error: "একটা ভয়েস বেছে নিন।" });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    res.status(500).json({
      error:
        "server/.env ফাইলে GEMINI_API_KEY বসানো নেই। নতুন কী বসিয়ে সার্ভার আবার চালু করুন।",
    });
    return;
  }

  const textBlock = { type: "text", text };
  if (style) {
    textBlock.annotations = [{ type: "speech_metadata", style }];
  }

  try {
    const geminiRes = await fetch(GEMINI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        model: MODEL,
        input: [
          {
            type: "user_input",
            content: [textBlock],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [{ voice }],
        },
      }),
      signal: AbortSignal.timeout(120000),
    });

    const payload = await geminiRes.json().catch(() => null);
    if (!geminiRes.ok) {
      const message =
        payload?.error?.message ||
        "Gemini থেকে অডিও আসেনি। কী, কোটা, বা মডেল এক্সেস দেখে নিন।";
      res.status(geminiRes.status).json({ error: message });
      return;
    }

    const audioBase64 = extractAudioBase64(payload);
    if (!audioBase64) {
      res.status(502).json({ error: "উত্তরে অডিও পাওয়া যায়নি।" });
      return;
    }

    const wav = ensureWav(Buffer.from(audioBase64, "base64"));
    const mp3 = wavToMp3(wav);
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    res.send(mp3);
  } catch (error) {
    const timedOut = error?.name === "TimeoutError";
    res.status(504).json({
      error: timedOut
        ? "অডিও বানাতে বেশি সময় লেগেছে। টেক্সট একটু ছোট করে আবার চেষ্টা করুন।"
        : "সার্ভার Gemini-তে পৌঁছাতে পারেনি।",
    });
  }
});

app.listen(PORT, () => {
  console.log(`text-voice server http://localhost:${PORT}`);
});

function extractAudioBase64(payload) {
  const steps = Array.isArray(payload?.steps) ? payload.steps : [];
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const content = steps[i]?.content;
    if (!Array.isArray(content)) continue;
    for (let j = content.length - 1; j >= 0; j -= 1) {
      const block = content[j];
      if (
        block?.type === "audio" &&
        typeof block.data === "string" &&
        block.data.length > 0
      ) {
        return block.data;
      }
    }
  }
  if (typeof payload?.output_audio?.data === "string") {
    return payload.output_audio.data;
  }
  return null;
}

function ensureWav(buffer) {
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF") {
    return buffer;
  }
  return pcmToWav(buffer, 24000);
}

function pcmToWav(pcm, sampleRate) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
