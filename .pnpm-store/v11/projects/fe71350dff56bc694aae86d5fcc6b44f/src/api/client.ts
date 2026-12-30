import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";

const TOKEN_KEY = "koue_manager_token";

const resolveApiBaseUrl = () => {
  const configuredUrl = (process.env.EXPO_PUBLIC_API_URL as string | undefined) ??
    (Constants.expoConfig?.extra?.apiUrl as string | undefined);

  if (configuredUrl) return configuredUrl;

  // Sur un téléphone physique, 127.0.0.1 pointe vers le mobile lui-même.
  // On force donc l'IP locale du PC sur le même Wi‑Fi, avec un fallback compatible émulateur.
  return "http://192.168.1.80:8020/api/v1";
};

const API_URL = resolveApiBaseUrl();
const API_ORIGIN = API_URL.replace(/\/api\/v1\/?$/, "");

export function resolveApiAssetUrl(path?: string | null) {
  if (!path) return "";
  if (/^(https?|data|file|content|blob):/i.test(path)) return path;
  const route = path.startsWith("/storage/logos/") ? `/api/v1${path}` : path;
  return `${API_ORIGIN}/${route.replace(/^\/+/, "")}`;
}

export async function checkApiConnectivity() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${API_URL}/moi`, { method: "GET", headers: { Accept: "application/json" }, signal: controller.signal });
    return response.status > 0;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export class ApiError extends Error {
  status: number;
  response: unknown;

  constructor(message: string, status: number, response: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.response = response;
  }
}

export async function getToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function login(email: string, mot_de_passe: string) {
  return api<{ jeton: string; utilisateur: { id: number; nom: string; email: string } }>("connexion", {
    method: "POST",
    body: JSON.stringify({ identifiant: email, mot_de_passe, nom_appareil: "mobile-expo" }),
    skipAuth: true,
  });
}

export async function api<T>(path: string, options: RequestInit & { skipAuth?: boolean } = {}) {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (!(options.body instanceof FormData)) headers.set("Content-Type", "application/json");

  if (!options.skipAuth) {
    const token = await getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_URL}/${path}`, { ...options, headers });

  let json: any = {};
  try {
    json = await response.json();
  } catch {
    json = {};
  }

  if (!response.ok || json.statut === "erreur") {
    const firstValidationError = Object.values(json.errors ?? json.erreurs ?? {}).flat()[0];
    throw new ApiError(String(firstValidationError ?? json.message ?? `Erreur API (${response.status || "inconnue"})`), response.status, json);
  }
  return json as T & { statut: "ok" };
}

export async function getRoles() {
  return api<{ donnees: any[]; permissions: any[] }>("roles");
}

export async function createRole(data: { nom: string; description?: string; permissions?: number[] }) {
  return api("roles", { method: "POST", body: JSON.stringify(data) });
}

export async function updateRole(id: number, data: { nom: string; description?: string; permissions?: number[] }) {
  return api(`roles/${id}`, { method: "PUT", body: JSON.stringify(data) });
}

export async function deleteRole(id: number) {
  return api(`roles/${id}`, { method: "DELETE" });
}

export async function getPermissions() {
  return api<{ donnees: any[]; roles: any[] }>("permissions");
}

export async function createPermission(data: { nom: string; roles?: number[] }) {
  return api("permissions", { method: "POST", body: JSON.stringify(data) });
}

export async function updatePermission(id: number, data: { nom: string; roles?: number[] }) {
  return api(`permissions/${id}`, { method: "PUT", body: JSON.stringify(data) });
}

export async function deletePermission(id: number) {
  return api(`permissions/${id}`, { method: "DELETE" });
}
