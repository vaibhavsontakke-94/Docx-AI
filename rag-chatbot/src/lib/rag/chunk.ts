import { sanitizeText, sanitizeForPostgres } from "./extract";

export interface TextChunk {
  content: string;
  metadata: { position: number };
}

export interface ChunkOptions {
  chunkSize?: number;
  chunkOverlap?: number;
}

const ensureSurrogatePair = (text: string, end: number): number => {
  if (end < text.length) {
    const code = text.charCodeAt(end);
    if (code >= 0xDC00 && code <= 0xDFFF) {
      return end + 1;
    }
  }
  return end;
};

export const chunkText = (
  text: string,
  options: ChunkOptions = {}
): TextChunk[] => {
  const chunkSize = Math.max(1, options.chunkSize ?? 512);
  const chunkOverlap = Math.min(
    chunkSize - 1,
    Math.max(0, options.chunkOverlap ?? 50)
  );

  const normalized = sanitizeText(text).replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const chunks: TextChunk[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + chunkSize, normalized.length);

    if (end < normalized.length) {
      const breakPoint = normalized.lastIndexOf("\n", end);
      if (breakPoint > start + Math.floor(chunkSize / 2)) {
        end = breakPoint + 1;
      }
    }

    end = ensureSurrogatePair(normalized, end);

    const content = normalized.slice(start, end).trim();
    const sanitizedContent = sanitizeForPostgres(content);
    if (sanitizedContent) {
      chunks.push({ content: sanitizedContent, metadata: { position: chunks.length + 1 } });
    }

    if (end >= normalized.length) break;
    start = Math.max(end - chunkOverlap, start + 1);
  }

  return chunks;
};
