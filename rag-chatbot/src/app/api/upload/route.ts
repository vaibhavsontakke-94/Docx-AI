import { errorResponse, getErrorMessage, json } from "@/lib/http";
import { resolveOwnerUid } from "@/lib/owner";
import {
  ingestDocumentFromBytes,
  uploadDocument,
  validateUploadFile,
} from "@/lib/rag/document-service";
import { isSupportedDocument } from "@/lib/rag/extract";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    if (!isSupabaseConfigured) {
      return errorResponse("Supabase is not configured", 503);
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const rawOwner = formData.get("ownerUid");
    const ownerUid = resolveOwnerUid(req, {
      ownerUid: typeof rawOwner === "string" ? rawOwner : undefined,
    });

    if (!(file instanceof File)) {
      return errorResponse("No file provided", 400);
    }

    if (!isSupportedDocument(file.name)) {
      return errorResponse("Unsupported file type. Upload a PDF, DOCX, or TXT file.", 400);
    }

    const sizeError = validateUploadFile(file);
    if (sizeError) {
      return errorResponse(sizeError, 400);
    }

    const document = await uploadDocument(file, ownerUid);
    if (document.inline) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const result = await ingestDocumentFromBytes(document.id, ownerUid, buffer, document.filename);
      return json({ documentId: document.id, ...document, ...result });
    }
    return json({ documentId: document.id, ...document });
  } catch (error: unknown) {
    return errorResponse(getErrorMessage(error), 500);
  }
}
