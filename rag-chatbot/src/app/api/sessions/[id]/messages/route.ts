import { z } from "zod";
import { errorResponse, getErrorMessage, json } from "@/lib/http";
import { resolveOwnerUid } from "@/lib/owner";
import { isSupabaseConfigured, supabaseServer } from "@/lib/supabase/server";

interface Context {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, context: Context) {
  try {
    if (!isSupabaseConfigured) {
      return errorResponse("Supabase is not configured", 503);
    }

    const { id } = await context.params;
    const parsed = z.string().uuid().safeParse(id);
    if (!parsed.success) {
      return errorResponse("Invalid session id", 400);
    }

    const ownerUid = resolveOwnerUid(req);
    const { data: session, error: sessionError } = await supabaseServer
      .from("chat_sessions")
      .select("id")
      .eq("id", parsed.data)
      .eq("owner_uid", ownerUid)
      .single();

    if (sessionError || !session) {
      return errorResponse("Session not found", 404);
    }

    const { data: messages, error } = await supabaseServer
      .from("chat_messages")
      .select("id, session_id, role, content, sources, created_at")
      .eq("session_id", parsed.data)
      .order("created_at", { ascending: true });

    if (error) {
      return errorResponse(error.message, 500);
    }

    return json({ messages: messages || [] });
  } catch (error: unknown) {
    return errorResponse(getErrorMessage(error), 500);
  }
}
