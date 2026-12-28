import { createEmbeddings, EMBEDDING_DIMENSIONS } from "@/lib/rag/embeddings";
import { chunkText, type ChunkOptions } from "@/lib/rag/chunk";
import { extractTextFromFile, sanitizeText, sanitizeForPostgres } from "@/lib/rag/extract";
import { bucketName, ensureDocumentsBucket, supabaseServer } from "@/lib/supabase/server";

export const MAX_FILE_SIZE = 100 * 1024 * 1024;
const STORAGE_INLINE_THRESHOLD = 50 * 1024 * 1024;
const CHUNK_BATCH_SIZE = 200;

export interface UploadedDocument {
  id: string;
  filename: string;
  size: number | null;
  status: string;
  created_at: string;
  inline?: boolean;
}

function getChunkOptions(textLength: number): ChunkOptions {
  if (textLength > 5_000_000) return { chunkSize: 2048, chunkOverlap: 200 };
  if (textLength > 500_000) return { chunkSize: 1024, chunkOverlap: 100 };
  return { chunkSize: 512, chunkOverlap: 50 };
}

export async function uploadDocument(
  file: File,
  ownerUid: string
): Promise<UploadedDocument> {
  const inline = file.size > STORAGE_INLINE_THRESHOLD;
  let path: string | null = null;

  if (!inline) {
    await ensureDocumentsBucket();
    const safeName = sanitizeText(file.name).replace(/[^a-zA-Z0-9._-]/g, "_");
    const safeOwner = ownerUid.replace(/[^a-zA-Z0-9_-]/g, "_");
    path = `documents/${safeOwner}/${crypto.randomUUID()}-${safeName}`;

    const { error: storageError } = await supabaseServer.storage
      .from(bucketName)
      .upload(path, file, {
        upsert: false,
        contentType: file.type || "application/octet-stream",
      });

    if (storageError) {
      throw new Error(`Storage upload failed: ${storageError.message}`);
    }
  }

  const { data, error: dbError } = await supabaseServer
    .from("documents")
    .insert([
      {
        owner_uid: ownerUid,
        filename: sanitizeText(file.name),
        storage_path: path ?? "inline",
        size: file.size,
        status: "processing",
      },
    ])
    .select("id, filename, size, status, created_at")
    .single();

  if (dbError) {
    if (path) await supabaseServer.storage.from(bucketName).remove([path]);
    throw new Error(`Failed to save document record: ${dbError.message}`);
  }

  return { ...data, inline };
}

export async function ingestDocument(
  documentId: string,
  ownerUid: string
): Promise<{ documentId: string; chunkCount: number; status: "ready" | "failed" }> {
  const { data: doc, error: docError } = await supabaseServer
    .from("documents")
    .select("id, filename, storage_path, owner_uid")
    .eq("id", documentId)
    .eq("owner_uid", ownerUid)
    .single();

  if (docError || !doc) {
    throw new Error("Document not found or access denied");
  }

  if (doc.storage_path === "inline") {
    throw new Error("Large documents are ingested during upload");
  }

  try {
    const { data: fileData, error: downloadError } = await supabaseServer.storage
      .from(bucketName)
      .download(doc.storage_path);

    if (downloadError || !fileData) {
      throw new Error(`Failed to download document: ${downloadError?.message || "unknown error"}`);
    }

    const buffer = Buffer.from(await fileData.arrayBuffer());
    return await ingestBuffer(documentId, ownerUid, buffer, doc.filename, fileData.type);
  } catch (error: unknown) {
    await markFailed(documentId, ownerUid);
    throw error;
  }
}

export async function ingestDocumentFromBytes(
  documentId: string,
  ownerUid: string,
  buffer: Buffer,
  filename: string
): Promise<{ documentId: string; chunkCount: number; status: "ready" | "failed" }> {
  try {
    return await ingestBuffer(documentId, ownerUid, buffer, filename);
  } catch (error: unknown) {
    await markFailed(documentId, ownerUid);
    throw error;
  }
}

async function ingestBuffer(
  documentId: string,
  ownerUid: string,
  buffer: Buffer,
  filename: string,
  mimeType?: string
): Promise<{ documentId: string; chunkCount: number; status: "ready" | "failed" }> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const file = new File([buffer as any], sanitizeText(filename), {
      type: mimeType || "application/octet-stream",
    });

  const text = await extractTextFromFile(file);
  const chunks = chunkText(text, getChunkOptions(text.length));

  if (chunks.length === 0) {
    throw new Error("No extractable text found in document");
  }

  let totalInserted = 0;

  for (let offset = 0; offset < chunks.length; offset += CHUNK_BATCH_SIZE) {
    const slice = chunks.slice(offset, offset + CHUNK_BATCH_SIZE);
    const embeddings = await createEmbeddings(slice.map((chunk) => chunk.content));

    if (embeddings.length !== slice.length) {
      throw new Error("Embedding count does not match chunk count");
    }

    const chunkRows = slice.map((chunk, index) => {
      const position = offset + index + 1;
      const embedding = embeddings[index];
      if (!Array.isArray(embedding) || embedding.length !== EMBEDDING_DIMENSIONS) {
        throw new Error(`Invalid embedding dimension for chunk ${position}`);
      }
      return {
        document_id: documentId,
        content: sanitizeForPostgres(chunk.content),
        embedding,
        token_count: chunk.content.split(/\s+/).filter(Boolean).length,
        position,
        metadata: { position: sanitizeForPostgres(String(position)) },
      };
    });

    const { error: insertError } = await supabaseServer
      .from("document_chunks")
      .insert(chunkRows);

    if (insertError) {
      throw new Error(
        `Failed to store chunks: ${insertError.message}${insertError.details ? ` (${insertError.details})` : ""}`
      );
    }

    totalInserted += chunkRows.length;
  }

  const { error: updateError } = await supabaseServer
    .from("documents")
    .update({ status: "ready", updated_at: new Date().toISOString() })
    .eq("id", documentId)
    .eq("owner_uid", ownerUid);

  if (updateError) {
    throw new Error(`Failed to update document status: ${updateError.message}`);
  }

  return { documentId, chunkCount: totalInserted, status: "ready" };
}

async function markFailed(documentId: string, ownerUid: string): Promise<void> {
  await supabaseServer
    .from("documents")
    .update({ status: "failed", updated_at: new Date().toISOString() })
    .eq("id", documentId)
    .eq("owner_uid", ownerUid);

  await supabaseServer.from("document_chunks").delete().eq("document_id", documentId);
}

export function validateUploadFile(file: File): void | string {
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return "File must be between 1 byte and 100 MB";
  }
  return undefined;
}
