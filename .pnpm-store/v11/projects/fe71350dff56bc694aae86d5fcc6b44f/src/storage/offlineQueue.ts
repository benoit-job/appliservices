import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "koue_manager_offline_queue";
let activeOwnerId: number | null = null;

export function setOfflineQueueOwner(ownerId: number | null) {
  activeOwnerId = ownerId;
}

const storageKey = () => activeOwnerId === null ? KEY : `${KEY}:${activeOwnerId}`;

export type OfflineOperation = {
  id: string;
  path: string;
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  payload: unknown;
  permission?: string;
  createdAt: string;
  attempts: number;
  status: "pending" | "conflict";
  lastError?: string;
};

export type QueueSyncResult = {
  synced: number;
  pending: number;
  conflicts: OfflineOperation[];
  interrupted?: string;
};

type QueueApiError = Error & { status?: number };

export function createOperationId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
}

function normalizeOperation(value: Partial<OfflineOperation> & Record<string, unknown>, index: number): OfflineOperation | null {
  if (typeof value.path !== "string" || !["POST", "PUT", "PATCH", "DELETE"].includes(String(value.method))) return null;
  return {
    id: typeof value.id === "string" && value.id ? value.id : createOperationId(),
    path: value.path,
    method: value.method as OfflineOperation["method"],
    payload: value.payload,
    permission: typeof value.permission === "string" ? value.permission : undefined,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : new Date(Date.now() + index).toISOString(),
    attempts: typeof value.attempts === "number" ? value.attempts : 0,
    status: value.status === "conflict" ? "conflict" : "pending",
    lastError: typeof value.lastError === "string" ? value.lastError : undefined,
  };
}

async function saveQueue(queue: OfflineOperation[]) {
  await AsyncStorage.setItem(storageKey(), JSON.stringify(queue));
}

export async function getQueue(): Promise<OfflineOperation[]> {
  const raw = await AsyncStorage.getItem(storageKey());
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const normalized = parsed
      .map((operation, index) => normalizeOperation((operation ?? {}) as Partial<OfflineOperation> & Record<string, unknown>, index))
      .filter((operation): operation is OfflineOperation => operation !== null);
    if (JSON.stringify(parsed) !== JSON.stringify(normalized)) await saveQueue(normalized);
    return normalized;
  } catch {
    return [];
  }
}

export async function enqueueOperation(operation: Omit<OfflineOperation, "id" | "createdAt" | "attempts" | "status" | "lastError"> & Partial<Pick<OfflineOperation, "id" | "createdAt" | "attempts" | "status" | "lastError">>) {
  const queue = await getQueue();
  const id = operation.id ?? createOperationId();
  const existing = queue.find((item) => item.id === id);
  const next: OfflineOperation = {
    id,
    path: operation.path,
    method: operation.method,
    payload: operation.payload,
    permission: operation.permission,
    createdAt: operation.createdAt ?? new Date().toISOString(),
    attempts: operation.attempts ?? existing?.attempts ?? 0,
    status: operation.status ?? "pending",
    lastError: operation.lastError,
  };
  await saveQueue(existing ? queue.map((item) => item.id === id ? next : item) : [...queue, next]);
  return next;
}

export async function updateQueuedOperation(id: string, updates: Partial<Pick<OfflineOperation, "payload" | "status" | "lastError">>) {
  const queue = await getQueue();
  await saveQueue(queue.map((item) => item.id === id ? { ...item, ...updates } : item));
}

export async function removeQueuedOperation(id: string) {
  const queue = await getQueue();
  await saveQueue(queue.filter((item) => item.id !== id));
}

export async function flushQueue(api: (path: string, options: RequestInit) => Promise<unknown>, can?: (permission: string) => boolean): Promise<QueueSyncResult> {
  const queue = await getQueue();
  let remaining = [...queue];
  let synced = 0;
  let interrupted: string | undefined;

  for (const operation of queue) {
    if (operation.status === "conflict") continue;
    if (operation.permission && can && !can(operation.permission)) {
      const updated = { ...operation, status: "conflict" as const, lastError: "Permission required for this operation is no longer granted." };
      remaining = remaining.map((item) => item.id === operation.id ? updated : item);
      await saveQueue(remaining);
      continue;
    }
    try {
      const payload = operation.payload as Record<string, unknown> | null;
      const receipt = payload && typeof payload === "object" ? payload.justificatif as { uri?: string; name?: string; type?: string } | undefined : undefined;
      const fileUpload = payload && typeof payload === "object" ? payload.__fileUpload as { uri?: string; name?: string; type?: string; field?: string } | undefined : undefined;
      let body: BodyInit | undefined;
      if (operation.method !== "DELETE") {
        if ((receipt?.uri && receipt.name && receipt.type) || (fileUpload?.uri && fileUpload.name && fileUpload.type && fileUpload.field)) {
          const form = new FormData();
          Object.entries(payload ?? {}).forEach(([key, value]) => {
            if (key !== "justificatif" && key !== "__fileUpload" && value !== undefined && value !== null) form.append(key, Array.isArray(value) ? value.join(",") : String(value));
          });
          if (receipt?.uri && receipt.name && receipt.type) form.append("justificatif", { uri: receipt.uri, name: receipt.name, type: receipt.type } as unknown as Blob);
          else if (fileUpload?.uri && fileUpload.name && fileUpload.type && fileUpload.field) form.append(fileUpload.field, { uri: fileUpload.uri, name: fileUpload.name, type: fileUpload.type } as unknown as Blob);
          body = form;
        } else {
          body = JSON.stringify(operation.payload);
        }
      }
      await api(operation.path, {
        method: operation.method,
        headers: { "Idempotency-Key": operation.id },
        ...(body === undefined ? {} : { body }),
      });
      remaining = remaining.filter((item) => item.id !== operation.id);
      synced += 1;
      await saveQueue(remaining);
    } catch (error) {
      const failure = error as QueueApiError;
      const status = failure.status ?? 0;
      const isConflict = status === 403 || status === 409 || status === 422;
      const updated: OfflineOperation = {
        ...operation,
        attempts: operation.attempts + 1,
        status: isConflict ? "conflict" : "pending",
        lastError: failure.message || "Erreur de synchronisation",
      };
      remaining = remaining.map((item) => item.id === operation.id ? updated : item);
      await saveQueue(remaining);
      if (!isConflict) {
        interrupted = updated.lastError;
        break;
      }
    }
  }

  const conflicts = remaining.filter((item) => item.status === "conflict");
  return { synced, pending: remaining.filter((item) => item.status === "pending").length, conflicts, interrupted };
}
