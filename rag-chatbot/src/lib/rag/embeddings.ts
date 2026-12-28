export const EMBEDDING_DIMENSIONS = Number(process.env.EMBEDDING_DIMENSIONS || 1536);
const XAI_BASE_URL = "https://api.x.ai/v1";
const XAI_EMBEDDING_MODEL = process.env.XAI_EMBEDDING_MODEL || "v1";

function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function tokenize(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length >= 2);

  const features: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    features.push(`w:${word}`);
    if (i + 1 < words.length) features.push(`b:${word}_${words[i + 1]}`);
    for (let j = 0; j + 3 <= word.length; j++) {
      features.push(`c:${word.slice(j, j + 3)}`);
    }
  }
  return features;
}

export function localEmbed(
  text: string,
  dimensions = EMBEDDING_DIMENSIONS,
  maxFeatures?: number
): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  for (const feature of tokenize(text)) {
    const hash = fnv1a(feature);
    const index = hash % dimensions;
    vector[index] += hash & 1 ? 1 : -1;
  }

  if (maxFeatures && maxFeatures > 0 && maxFeatures < dimensions) {
    const top = vector
      .map((value, index) => ({ index, magnitude: Math.abs(value) }))
      .filter((entry) => entry.magnitude > 0)
      .sort((a, b) => b.magnitude - a.magnitude)
      .slice(0, maxFeatures);
    const sparse = new Array<number>(dimensions).fill(0);
    for (const entry of top) sparse[entry.index] = vector[entry.index];
    vector.splice(0, dimensions, ...sparse);
  }

  let norm = 0;
  for (const value of vector) norm += value * value;
  if (norm > 0) {
    const scale = 1 / Math.sqrt(norm);
    for (let i = 0; i < vector.length; i++) vector[i] *= scale;
  }
  return vector;
}

async function xaiEmbeddings(inputs: string[]): Promise<number[][] | null> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return null;

  try {
    const response = await fetch(`${XAI_BASE_URL}/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: XAI_EMBEDDING_MODEL,
        input: inputs,
        dimensions: EMBEDDING_DIMENSIONS,
      }),
    });
    if (!response.ok) return null;
    const json = (await response.json()) as { data?: Array<{ index: number; embedding: number[] }> };
    if (!Array.isArray(json.data) || json.data.length !== inputs.length) return null;
    return json.data
      .slice()
      .sort((a, b) => a.index - b.index)
      .map((entry) => entry.embedding);
  } catch {
    return null;
  }
}

export async function createEmbeddings(inputs: string[]): Promise<number[][]> {
  if (inputs.length <= 100) {
    const neural = await xaiEmbeddings(inputs);
    if (neural) return neural;
  } else {
    const neural: number[][] = [];
    for (let offset = 0; offset < inputs.length; offset += 100) {
      const batch = await xaiEmbeddings(inputs.slice(offset, offset + 100));
      if (!batch) {
        neural.length = 0;
        break;
      }
      neural.push(...batch);
    }
    if (neural.length === inputs.length) return neural;
  }

  const maxFeatures = inputs.length > 2_000 ? 128 : undefined;
  return inputs.map((text) => localEmbed(text, EMBEDDING_DIMENSIONS, maxFeatures));
}

export async function createEmbedding(input: string): Promise<number[]> {
  const [embedding] = await createEmbeddings([input]);
  if (!embedding) throw new Error("Embedding provider returned no vector");
  return embedding;
}
