import { Mp3Encoder } from "@breezystack/lamejs";

const BLOCK = 1152;

export function wavToMp3(wav, kbps = 128) {
  const { samples, sampleRate } = readMonoPcm(wav);
  const encoder = new Mp3Encoder(1, sampleRate, kbps);
  const parts = [];

  for (let i = 0; i < samples.length; i += BLOCK) {
    const chunk = encoder.encodeBuffer(samples.subarray(i, i + BLOCK));
    if (chunk.length > 0) parts.push(Buffer.from(chunk));
  }

  const end = encoder.flush();
  if (end.length > 0) parts.push(Buffer.from(end));
  return Buffer.concat(parts);
}

function readMonoPcm(wav) {
  if (wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") {
    return { samples: toSamples(wav), sampleRate: 24000 };
  }

  let offset = 12;
  let sampleRate = 24000;
  let channels = 1;
  let bits = 16;
  let data = null;

  while (offset + 8 <= wav.length) {
    const id = wav.toString("ascii", offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === "fmt " && start + 16 <= wav.length) {
      channels = wav.readUInt16LE(start + 2);
      sampleRate = wav.readUInt32LE(start + 4);
      bits = wav.readUInt16LE(start + 14);
    } else if (id === "data") {
      data = wav.subarray(start, Math.min(start + size, wav.length));
      break;
    }
    offset = start + size + (size % 2);
  }

  if (!data || bits !== 16 || channels !== 1) {
    throw new Error("এই অডিও MP3 করা যায়নি।");
  }

  return { samples: toSamples(data), sampleRate };
}

function toSamples(pcm) {
  const aligned = Buffer.from(pcm);
  return new Int16Array(aligned.buffer, aligned.byteOffset, Math.floor(aligned.length / 2));
}
