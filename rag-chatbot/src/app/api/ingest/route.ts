import { z } from "zod";
import { errorResponse, getErrorMessage, json, readJsonBody } from "@/lib/http";
import { resolveOwnerUid } from "@/lib/owner";
import {
  ingestDocument,
  uploadDocument,
  validateUploadFile,
} from "@/lib/rag/document-service";
import { isSupportedDocument } from "@/lib/rag/extract";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const maxDuration = 60;

const ingestSchema = z.object({
  documentId: z.string().uuid().optional(),
  ownerUid: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    if (!isSupabaseConfigured) {
      return errorResponse("Supabase is not configured", 503);
    }

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const rawDocumentId = formData.get("documentId");
      const rawOwner = formData.get("ownerUid");
      const ownerUid = resolveOwnerUid(req, {
        ownerUid: typeof rawOwner === "string" ? rawOwner : undefined,
      });

      let documentId = typeof rawDocumentId === "string" ? rawDocumentId : "";

      if (!documentId && file instanceof File) {
        if (!isSupportedDocument(file.name)) {
          return errorResponse("Unsupported file type. Upload a PDF, DOCX, or TXT file.", 400);
        }
        const sizeError = validateUploadFile(file);
        if (sizeError) return errorResponse(sizeError, 400);
        const uploaded = await uploadDocument(file, ownerUid);
        documentId = uploaded.id;
      }

      if (!documentId) {
        return errorResponse("documentId or file is required", 400);
      }

      const parsed = ingestSchema.safeParse({ documentId, ownerUid });
      if (!parsed.success) {
        return errorResponse("Invalid documentId", 400);
      }

      const result = await ingestDocument(parsed.data.documentId, ownerUid);
      return json({ success: true, ...result });
    }

    const body = await readJsonBody(req);
    const parsed = ingestSchema.safeParse(body);
    if (!parsed.success || !parsed.data.documentId) {
      return errorResponse("A valid documentId is required", 400);
    }

    const ownerUid = resolveOwnerUid(req, parsed.data);
    const result = await ingestDocument(parsed.data.documentId, ownerUid);
    return json({ success: true, ...result });
  } catch (error: unknown) {
    const message = getErrorMessage(error);
    const status = message.includes("not found") || message.includes("access denied") ? 403 : 500;
    return errorResponse(message, status);
  }
}
