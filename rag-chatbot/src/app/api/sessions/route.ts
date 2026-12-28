import { z } from "zod";
import { errorResponse, getErrorMessage, json, readJsonBody } from "@/lib/http";
import { resolveOwnerUid } from "@/lib/owner";
import { isSupabaseConfigured, supabaseServer } from "@/lib/supabase/server";

const createSchema = z.object({
  title: z.string().trim().max(120).optional(),
  ownerUid: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    if (!isSupabaseConfigured) {
      return errorResponse("Supabase is not configured", 503);
    }

    const ownerUid = resolveOwnerUid(req);
    const { data, error } = await supabaseServer
      .from("chat_sessions")
      .select("id, owner_uid, title, created_at, updated_at")
      .eq("owner_uid", ownerUid)
      .order("updated_at", { ascending: false });

    if (error) {
      return errorResponse(error.message, 500);
    }

    return json({ sessions: data || [] });
  } catch (error: unknown) {
    return errorResponse(getErrorMessage(error), 500);
  }
}

export async function POST(req: Request) {
  try {
    if (!isSupabaseConfigured) {
      return errorResponse("Supabase is not configured", 503);
    }

    const body = await readJsonBody(req);
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse("Invalid session payload", 400);
    }

    const ownerUid = resolveOwnerUid(req, parsed.data);
    const { data, error } = await supabaseServer
      .from("chat_sessions")
      .insert([
        {
          owner_uid: ownerUid,
          title: parsed.data.title || "New Chat",
        },
      ])
      .select("id, owner_uid, title, created_at, updated_at")
      .single();

    if (error || !data) {
      return errorResponse(`Failed to create session: ${error?.message}`, 500);
    }

    return json({ session: data }, 201);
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
    const id = url.searchParams.get("id");
    const parsed = z.string().uuid().safeParse(id);
    if (!parsed.success) {
      return errorResponse("A valid session id is required", 400);
    }

    const ownerUid = resolveOwnerUid(req);
    const { error } = await supabaseServer
      .from("chat_sessions")
      .delete()
      .eq("id", parsed.data)
      .eq("owner_uid", ownerUid);

    if (error) {
      return errorResponse(error.message, 500);
    }

    return json({ success: true, id: parsed.data });
  } catch (error: unknown) {
    return errorResponse(getErrorMessage(error), 500);
  }
}
