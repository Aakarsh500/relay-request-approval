export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const reply = await res.json();
  if (!res.ok) throw new Error(reply.error?.message || "Request failed.");
  return reply;
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : "Please try again.";
}
