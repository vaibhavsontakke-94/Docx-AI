import { z } from "zod";
import { errorResponse, getErrorMessage, json } from "@/lib/http";
import { resolveOwnerUid } from "@/lib/owner";
import { bucketName, isSupabaseConfigured, supabaseServer } from "@/lib/supabase/server";

const deleteSchema = z.object({
  id: z.string().uuid(),
  ownerUid: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    if (!isSupabaseConfigured) {
      return errorResponse("Supabase is not configured", 503);
    }

    const ownerUid = resolveOwnerUid(req);
    const { data, error } = await supabaseServer
      .from("documents")
      .select("id, owner_uid, filename, size, status, created_at, updated_at")
      .eq("owner_uid", ownerUid)
      .order("created_at", { ascending: false });

    if (error) {
      return errorResponse(error.message, 500);
    }

    return json({ documents: data || [] });
  } catch (error: unknown) {
    return errorResponse(getErrorMessage(error), 500);
  }
}

export async function DELETE(req: Request) {
  try {
    if (!isSupabaseConfigured) {
      return errorResponse("Supabase is not configured", 503);
    }

    const url = new URL(req.url);
    const parsed = deleteSchema.safeParse({
      id: url.searchParams.get("id"),
      ownerUid: url.searchParams.get("ownerUid") || undefined,
    });

    if (!parsed.success) {
      return errorResponse("A valid document id is required", 400);
    }

    const ownerUid = resolveOwnerUid(req, parsed.data);
    const { data: doc, error: fetchError } = await supabaseServer
      .from("documents")
      .select("id, storage_path")
      .eq("id", parsed.data.id)
      .eq("owner_uid", ownerUid)
      .single();

    if (fetchError || !doc) {
      return errorResponse("Document not found", 404);
    }

    const { error: storageError } = await supabaseServer.storage
      .from(bucketName)
      .remove([doc.storage_path]);

    if (storageError) {
      return errorResponse(`Failed to remove file from storage: ${storageError.message}`, 500);
    }

    const { error: deleteError } = await supabaseServer
      .from("documents")
      .delete()
      .eq("id", doc.id)
      .eq("owner_uid", ownerUid);

    if (deleteError) {
      return errorResponse(`Failed to delete document record: ${deleteError.message}`, 500);
    }

    return json({ success: true, id: doc.id });
  } catch (error: unknown) {
    return errorResponse(getErrorMessage(error), 500);
  }
}
