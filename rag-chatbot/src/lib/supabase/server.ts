import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const bucketName = "documents";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && serviceRoleKey);

export const supabaseServer: SupabaseClient = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  serviceRoleKey || "placeholder-service-role-key",
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

export async function ensureDocumentsBucket(): Promise<void> {
  const { data, error } = await supabaseServer.storage.getBucket(bucketName);

  if (!error && data) return;

  if (error && !error.message.toLowerCase().includes("not found")) {
    throw error;
  }

  const { error: createError } = await supabaseServer.storage.createBucket(bucketName, {
    public: false,
  });

  if (
    createError &&
    !createError.message.toLowerCase().includes("already exists") &&
    !createError.message.toLowerCase().includes("duplicate")
  ) {
    throw createError;
  }
}
