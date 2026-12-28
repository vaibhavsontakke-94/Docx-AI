export const GUEST_OWNER_UID = "default-user";

const OWNER_UID_PATTERN = /^[a-zA-Z0-9:._@-]{1,128}$/;

export function normalizeOwnerUid(value?: string | null): string {
  if (!value || typeof value !== "string") return GUEST_OWNER_UID;
  const trimmed = value.trim();
  return OWNER_UID_PATTERN.test(trimmed) ? trimmed : GUEST_OWNER_UID;
}

export function resolveOwnerUid(
  req: Request,
  body?: Record<string, unknown> | null
): string {
  const header = req.headers.get("x-owner-uid");
  const url = new URL(req.url);
  const query = url.searchParams.get("ownerUid");
  const fromBody = typeof body?.ownerUid === "string" ? body.ownerUid : undefined;
  return normalizeOwnerUid(header ?? fromBody ?? query);
}
