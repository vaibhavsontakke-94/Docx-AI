export interface SourceCitation {
  id: string;
  documentId: string;
  filename: string;
  content: string;
  similarity: number;
  position: number | null;
}

export interface DocumentRecord {
  id: string;
  owner_uid: string;
  filename: string;
  storage_path: string;
  size: number | null;
  status: "processing" | "ready" | "failed";
  created_at: string;
  updated_at: string;
}

export interface ChatSession {
  id: string;
  owner_uid: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageRecord {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  sources: SourceCitation[];
  created_at: string;
}
