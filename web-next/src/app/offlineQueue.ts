export type WebOfflineOperation = {
  id: string;
  path: string;
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  payload?: unknown;
  permission?: string;
  createdAt: string;
  status: "pending" | "conflict";
  lastError?: string;
};

const queueKey = (userId: number) => `koue_offline_queue:${userId}`;

export function getOfflineQueue(userId: number): WebOfflineOperation[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(queueKey(userId)) ?? "[]");
    return Array.isArray(value) ? value as WebOfflineOperation[] : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(userId: number, queue: WebOfflineOperation[]) {
  localStorage.setItem(queueKey(userId), JSON.stringify(queue));
}

export function makeOfflineOperation(path: string, method: WebOfflineOperation["method"], payload: unknown, permission?: string): WebOfflineOperation {
  return { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`, path, method, payload, permission, createdAt: new Date().toISOString(), status: "pending" };
}

export async function flushOfflineQueue(
  userId: number,
  api: (path: string, options?: RequestInit) => Promise<unknown>,
  can: (permission: string) => boolean,
) {
  const queue = getOfflineQueue(userId);
  let remaining = [...queue];
  let interrupted: string | undefined;
  for (const operation of queue) {
    if (operation.status === "conflict") continue;
    if (operation.permission && !can(operation.permission)) {
      const updated = { ...operation, status: "conflict" as const, lastError: "La permission requise n’est plus accordée." };
      remaining = remaining.map((item) => item.id === operation.id ? updated : item);
      saveOfflineQueue(userId, remaining);
      continue;
    }
    try {
      const payload = operation.payload as Record<string, unknown> | null;
      const receipt = payload && typeof payload === "object" ? payload.justificatif as { dataUrl?: string; name?: string; type?: string } | undefined : undefined;
      const fileUpload = payload && typeof payload === "object" ? payload.__fileUpload as { dataUrl?: string; name?: string; type?: string; field?: string } | undefined : undefined;
      let body: BodyInit | undefined;
      if (operation.method !== "DELETE") {
        if ((receipt?.dataUrl && receipt.name && receipt.type) || (fileUpload?.dataUrl && fileUpload.name && fileUpload.type && fileUpload.field)) {
          const form = new FormData();
          Object.entries(payload ?? {}).forEach(([key, value]) => {
            if (key !== "justificatif" && key !== "__fileUpload" && value !== undefined && value !== null) form.append(key, typeof value === "string" ? value : JSON.stringify(value));
          });
          if (operation.method === "PUT") form.append("_method", "PUT");
          if (receipt?.dataUrl && receipt.name && receipt.type) {
            const response = await fetch(receipt.dataUrl);
            form.append("justificatif", new File([await response.blob()], receipt.name, { type: receipt.type }));
          } else if (fileUpload?.dataUrl && fileUpload.name && fileUpload.type && fileUpload.field) {
            const response = await fetch(fileUpload.dataUrl);
            form.append(fileUpload.field, new File([await response.blob()], fileUpload.name, { type: fileUpload.type }));
          }
          body = form;
        } else body = JSON.stringify(operation.payload ?? {});
      }
      const method = receipt?.dataUrl && operation.method === "PUT" ? "POST" : operation.method;
      await api(operation.path, { method, headers: { "Idempotency-Key": operation.id }, ...(body === undefined ? {} : { body }) });
      remaining = remaining.filter((item) => item.id !== operation.id);
      saveOfflineQueue(userId, remaining);
    } catch (error) {
      const failure = error as Error & { status?: number };
      const conflict = [403, 409, 422].includes(failure.status ?? 0);
      const updated = { ...operation, status: conflict ? "conflict" as const : "pending" as const, lastError: failure.message };
      remaining = remaining.map((item) => item.id === operation.id ? updated : item);
      saveOfflineQueue(userId, remaining);
      if (!conflict) { interrupted = failure.message; break; }
    }
  }
  return { queue: getOfflineQueue(userId), interrupted };
}
