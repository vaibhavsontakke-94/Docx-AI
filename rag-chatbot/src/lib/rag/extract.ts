import mammoth from "mammoth";
import { extractText } from "unpdf";

const SUPPORTED_EXTENSIONS = [".pdf", ".docx", ".txt", ".md", ".csv"];

export function isSupportedDocument(filename: string): boolean {
  const lower = filename.toLowerCase();
  return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function sanitizeText(input: string): string {
  let output = "";
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        output += input[i] + input[i + 1];
        i++;
      } else {
        output += " ";
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      output += " ";
    } else if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) {
      output += " ";
    } else {
      output += input[i];
    }
  }
  return output;
}

export function sanitizeForPostgres(input: string): string {
  let output = input.replace(/\u0000/g, "");
  try {
    output = output.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
  } catch {
    output = Array.from(output).join("");
  }
  return output;
}

export async function extractTextFromFile(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());

  if (lower.endsWith(".pdf")) {
    return sanitizeText(await extractTextFromPDF(buffer));
  }
  if (lower.endsWith(".docx")) {
    return sanitizeText(await extractTextFromDocx(buffer));
  }
  if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv")) {
    return sanitizeText(buffer.toString("utf8"));
  }

  throw new Error("Unsupported file type. Upload a PDF, DOCX, or TXT file.");
}

export async function extractTextFromPDF(data: Uint8Array | Buffer): Promise<string> {
  const result = await extractText(new Uint8Array(data), { mergePages: true });
  return result.text;
}

export async function extractTextFromDocx(data: Uint8Array | Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer: Buffer.from(data) });
  return result.value;
}
