const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-owner-uid",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const EMBEDDING_DIMENSIONS = Number(Deno.env.get("EMBEDDING_DIMENSIONS") || 1536);

function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function localEmbed(text: string): number[] {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length >= 2);

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const features = [`w:${word}`, `b:${word}_${words[i + 1] || ""}`];
    for (let j = 0; j + 3 <= word.length; j++) features.push(`c:${word.slice(j, j + 3)}`);
    for (const feature of features) {
      const hash = fnv1a(feature);
      vector[hash % EMBEDDING_DIMENSIONS] += hash & 1 ? 1 : -1;
    }
  }

  let norm = 0;
  for (const value of vector) norm += value * value;
  if (norm > 0) {
    const scale = 1 / Math.sqrt(norm);
    for (let i = 0; i < vector.length; i++) vector[i] *= scale;
  }
  return vector;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    }

    const { text, chunkId } = await req.json();
    if (!text || !chunkId) {
      return new Response(JSON.stringify({ error: "text and chunkId are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const xaiKey = Deno.env.get("XAI_API_KEY");
    let embedding: number[] | null = null;

    if (xaiKey) {
      const embedResponse = await fetch("https://api.x.ai/v1/embeddings", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${xaiKey}` },
        body: JSON.stringify({
          model: Deno.env.get("XAI_EMBEDDING_MODEL") || "v1",
          input: `passage: ${text}`,
          dimensions: EMBEDDING_DIMENSIONS,
        }),
      });
      if (embedResponse.ok) {
        const json = await embedResponse.json();
        embedding = json.data?.[0]?.embedding ?? null;
      }
    }

    if (!Array.isArray(embedding)) embedding = localEmbed(text);

    const supabaseResponse = await fetch(
      `${supabaseUrl}/rest/v1/document_chunks?id=eq.${encodeURIComponent(chunkId)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
        body: JSON.stringify({ embedding }),
      }
    );

    if (!supabaseResponse.ok) {
      throw new Error(`Database update failed: ${await supabaseResponse.text()}`);
    }

    return new Response(JSON.stringify({ success: true, dimensions: embedding.length }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : String(error) }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
