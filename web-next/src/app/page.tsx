"use client";

import { CSSProperties, FormEvent, ReactNode, isValidElement, useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import ReactSelect from "react-select";
import { type Language, getTranslation } from "./translations";
import { ChartGrid } from "../components/ChartPanel";
import { ChartFiltersBar, defaultChartFilters, filtersToQuery } from "../components/ChartFilters";
import type { ChartFilters, Graphique } from "../types/charts";
import { ThemePicker } from "../components/ThemePicker";
import { applyTheme, DEFAULT_THEME_ID, THEME_STORAGE_KEY, themes, type ThemeId } from "./themes";
import { flushOfflineQueue, getOfflineQueue, makeOfflineOperation, saveOfflineQueue, type WebOfflineOperation } from "./offlineQueue";


type ApiResponse<T> = T & { statut: "ok" | "erreur"; message?: string };
type ConnectionSummary = { minutes_since_connection: number; weekly_expenses: number; activities_total: number; connected_users: number; users_total: number; receivedAt: number };
type Permission = { id: number; nom: string; slug: string; roles?: Role[] };
type Role = { id: number; nom: string; slug?: string; description?: string; permissions?: Permission[] };
type User = { id: number; role_id?: number; nom: string; email: string; telephone?: string; statut?: string; select_values?: Record<string, string[]> | null; derniere_connexion?: string; role?: { nom: string; slug?: string; permissions?: Permission[] }; plateforme?: { id?: number; nom?: string; slug?: string; email_contact?: string; telephone_contact?: string; adresse?: string; image_url?: string | null; statut?: string; limite_utilisateurs?: number; limite_activites?: number } };
type Resume = { activites: number; revenus: number; decaissements: number; resultat: number; retards: number; inventaire: number };
type TypeActivite = { id: number; nom: string; slug: string; a_versement_recurrent: boolean; frequence_versement: string; schema_champs?: Record<string, string> | null; icone?: string; couleur?: string; actif: boolean; activites_count?: number };
type Activite = { id: number; type_activite_id?: number; gerant_utilisateur_id?: number; nom: string; code: string; statut: string; montant_versement: string | number; jours_versement?: string[] | null; date_demarrage?: string; attributs?: Record<string, unknown>; type_activite?: { nom: string; couleur?: string }; gerant?: { nom: string; email: string } };
type Transaction = { id: number; activite_id?: number; categorie_id?: number; echeance_id?: number; type: "revenu" | "decaissement"; montant: string | number; date_transaction: string; mode_paiement: string; statut_validation?: string; note?: string; activite?: { nom: string; code: string }; categorie?: { nom: string }; auteur?: { nom: string } };
type Echeance = { id: number; debut_periode: string; fin_periode: string; montant_attendu: string | number; montant_paye: string | number; statut: string; activite?: { nom: string; code: string } };
type Article = { id: number; activite_id?: number; nom: string; type_article: string; quantite: string | number; unite: string; valeur_unitaire: string | number; seuil_alerte?: string | number | null; attributs?: Record<string, unknown>; activite?: { nom: string; code: string } };
type NotificationItem = { id: number; titre: string; message: string; type_notification: string; lu: boolean; created_at?: string };
type AuditLog = { id: number; action: string; entite: string; entite_id?: number; adresse_ip?: string; created_at?: string; utilisateur?: { nom: string; email: string } };
type RapportActivite = { id: number; code: string; nom: string; type_activite?: string; revenus: number; decaissements: number; resultat: number };
type Rapport = { periode?: { debut: string; fin: string }; totaux?: { revenus: number; decaissements: number; resultat: number }; activites?: RapportActivite[] };
type RapportInstantane = { id: number; plateforme_id?: number | null; periode_debut: string; periode_fin: string; donnees: Rapport; genere_par?: number | null };
type CompteComptable = { id: number; code: string; nom: string; classe: string; description?: string | null; actif: boolean; solde?: number; categories_count?: number; categories?: Array<{ id: number; nom: string }> };
type Budget = { id: number; annee: number; mois?: number | null; montant_prevu: string | number; consomme?: number; solde?: number; libelle?: string | null; activite_id?: number | null; categorie_id?: number | null; activite?: { nom: string } | null; categorie?: { id: number; nom: string } | null; categories?: Array<{ id: number; nom: string }>; compte?: { code: string; nom: string } | null };
type RapportFinancier = { periode: { debut: string; fin: string }; totaux: { revenus: number; depenses: number; resultat: number; transactions: number }; mensuel: Array<{ periode: string; revenus: number; depenses: number }>; activites: Array<{ id: number; nom: string; revenus: number; depenses: number }>; utilisateurs: Array<{ id: number | null; nom: string; nombre: number; revenus: number; depenses: number }>; comptes: Array<{ id: number | null; code: string; nom: string; revenus: number; depenses: number }> };
type Parametre = { cle: string; valeur: string; description: string };
type ActivityPaymentDays = { id: number; nom: string; code: string; jours_versement?: string[] | null };
type Named = { id: number; nom: string };
type References = { types_activites: TypeActivite[]; categories_transactions: Array<Named & { nature: string }>; activites: Array<Named & { code: string }>; utilisateurs: User[]; roles: Role[] };

const fileToDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Lecture du fichier impossible"));
  reader.onerror = () => reject(new Error("Lecture du fichier impossible"));
  reader.readAsDataURL(file);
});

function platformImageUrl(path?: string | null) {
  if (!path) return "";
  if (/^(https?|blob|data):/i.test(path)) return path;
  const apiOrigin = (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8020").replace(/\/api\/v1\/?$/, "").replace(/\/$/, "");
  const route = path.startsWith("/storage/logos/") ? `/api/v1${path}` : path;
  return `${apiOrigin}/${route.replace(/^\/+/, "")}`;
}

const routes = [
  ["tableau-bord", "dashboard", "▦"],
  ["vue-ensemble", "overview", "◫"],
  ["activites", "activities", "▣"],
  ["versements", "installments", "◉"],
  ["depenses", "expenses", "◍"],
  ["inventaire", "inventory", "▤"],
  ["rapports", "reports", "▥"],
  ["types-activites", "typeActivities", "◧"],
  ["comptabilite", "accounting", "▤"],
  ["utilisateurs", "users", "◎"],
  ["notifications", "notifications", "◌"],
  ["audit", "audit", "◷"],
  ["infos", "infos", "ℹ"],
  ["parametres", "settings", "⚙"],
] as const;

const PAYMENT_WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"] as const;

export default function Home() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [route, setRoute] = useState("tableau-bord");
  const [accountingMenuOpen, setAccountingMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [infoMenuOpen, setInfoMenuOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingPlatform, setEditingPlatform] = useState(false);
  const [profileForm, setProfileForm] = useState({ nom: "", email: "", telephone: "", statut: "actif" });
  const [platformForm, setPlatformForm] = useState({ nom: "", slug: "", email_contact: "", telephone_contact: "", adresse: "" });
  const [platformImagePreview, setPlatformImagePreview] = useState<string | null>(null);
  const [platformSaving, setPlatformSaving] = useState(false);
  const [platformLogoSaving, setPlatformLogoSaving] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);
  const [connectionAvailable, setConnectionAvailable] = useState(true);
  const isDisconnected = offlineMode || !connectionAvailable;
  const connectionAvailableRef = useRef(true);
  const [offlineQueue, setOfflineQueue] = useState<WebOfflineOperation[]>([]);
  const [connectionSummary, setConnectionSummary] = useState<ConnectionSummary | null>(null);
  const [connectionSummaryClock, setConnectionSummaryClock] = useState(Date.now());
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [userSubmitting, setUserSubmitting] = useState(false);
  const [accountSubmitting, setAccountSubmitting] = useState(false);
  const [budgetSubmitting, setBudgetSubmitting] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editingActivity, setEditingActivity] = useState<Activite | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [recordSubmitting, setRecordSubmitting] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<string | null>(null);
  const [refs, setRefs] = useState<References>({ types_activites: [], categories_transactions: [], activites: [], utilisateurs: [], roles: [] });
  const [dashboard, setDashboard] = useState<{ resume?: Resume; activites?: Activite[]; transactions?: Transaction[]; echeances?: Echeance[]; graphiques?: Graphique[] }>({});
  const [vueEnsemble, setVueEnsemble] = useState<Graphique[]>([]);
  const [chartFilters, setChartFilters] = useState<ChartFilters>(defaultChartFilters);
  const [chartFiltersDraft, setChartFiltersDraft] = useState<ChartFilters>(defaultChartFilters);
  const [activites, setActivites] = useState<Activite[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [echeances, setEcheances] = useState<Echeance[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [rapport, setRapport] = useState<Rapport | null>(null);
  const [comptesComptables, setComptesComptables] = useState<CompteComptable[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [rapportFinancier, setRapportFinancier] = useState<RapportFinancier | null>(null);
  const [financeFilters, setFinanceFilters] = useState({ annee: String(new Date().getFullYear()), mois: "", activite_id: "", utilisateur_id: "" });
  const [accountDraft, setAccountDraft] = useState({ code: "", nom: "", classe: "depense", description: "" });
  const [editingAccount, setEditingAccount] = useState<CompteComptable | null>(null);
  const [accountFormOpen, setAccountFormOpen] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [accountClassFilter, setAccountClassFilter] = useState("all");
  const accountImportRef = useRef<HTMLInputElement>(null);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [budgetSearch, setBudgetSearch] = useState("");
  const [budgetActivityFilter, setBudgetActivityFilter] = useState("");
  const [budgetFormOpen, setBudgetFormOpen] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState({ annee: String(new Date().getFullYear()), mois: "", activite_id: "", categorie_id: "", montant_prevu: "", libelle: "" });
  const [rapportsArchives, setRapportsArchives] = useState<RapportInstantane[]>([]);
  const [utilisateurs, setUtilisateurs] = useState<User[]>([]);
  const [typesActivites, setTypesActivites] = useState<TypeActivite[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [roleDraft, setRoleDraft] = useState<{ id?: number; nom: string; description: string; permissions: number[] } | null>(null);
  const [permissionDraft, setPermissionDraft] = useState<{ id?: number; nom: string; roles: number[] } | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [parametres, setParametres] = useState<Parametre[]>([]);
  const [paymentDayActivities, setPaymentDayActivities] = useState<ActivityPaymentDays[]>([]);
  const [clientPaymentActivities, setClientPaymentActivities] = useState<ActivityPaymentDays[]>([]);
  const [paymentDayDraft, setPaymentDayDraft] = useState<Record<string, string[]>>({});
  const [selectedPaymentActivityIds, setSelectedPaymentActivityIds] = useState<number[]>([]);
  const [selectedPaymentDays, setSelectedPaymentDays] = useState<string[]>([]);
  const [applyingPaymentDays, setApplyingPaymentDays] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showUserPassword, setShowUserPassword] = useState(false);
  
  const [lang, setLang] = useState<Language>("fr");
  const [usersMenuOpen, setUsersMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifPopupOpen, setNotifPopupOpen] = useState(false);
  const notifPopoverRef = useRef<HTMLDivElement>(null);
  const userPopoverRef = useRef<HTMLDivElement>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(lang, key);
  const can = (slug: string) => ["proprietaire", "super-admin-plateformes"].includes(user?.role?.slug ?? "") || Boolean(user?.role?.permissions?.some((permission) => permission.slug === slug));
  const canDeleteUsers = ["proprietaire", "super-admin-plateformes"].includes(user?.role?.slug ?? "");
  const canAny = (...slugs: string[]) => slugs.some(can);
  const routePermissions: Record<string, string[]> = {
    "tableau-bord": ["voir-tableau-de-bord"], "vue-ensemble": ["voir-graphiques"],
    activites: ["voir-activites", "gerer-les-activites"], versements: ["voir-echeances", "gerer-les-echeances", "saisir-des-transactions"],
    depenses: ["voir-transactions", "saisir-des-transactions", "valider-des-transactions", "gerer-les-transactions"],
    inventaire: ["voir-inventaire", "gerer-l-inventaire"], rapports: ["voir-rapports"],
    "types-activites": ["voir-types-activites", "gerer-les-types-d-activites"], utilisateurs: ["voir-utilisateurs", "gerer-les-utilisateurs", "gerer-les-roles-et-permissions"],
    roles: ["gerer-les-roles-et-permissions"], permissions: ["gerer-les-roles-et-permissions"], notifications: ["voir-notifications"],
    audit: ["voir-audit"], parametres: ["voir-parametres", "gerer-les-parametres"], "info-plateforme": ["voir-plateformes", "gerer-les-plateformes"],
    infos: ["voir-plateformes", "gerer-les-plateformes"], "plan-comptable": ["voir-plan-comptable", "gerer-plan-comptable"], budgets: ["voir-budgets", "gerer-budgets"], "rapports-financiers": ["voir-rapports-financiers"],
  };
  const canOpenRoute = (key: string) => !routePermissions[key] || canAny(...routePermissions[key]);

  const api = useMemo(() => {
    return async <T,>(path: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers);
      headers.set("Accept", "application/json");
      if (!(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
      if (token) headers.set("Authorization", `Bearer ${token}`);
      const response = await fetch(`/api/v1/${path}`, { ...options, headers });
      const json = (await response.json()) as ApiResponse<T> & { errors?: Record<string, string[]>; erreurs?: Record<string, string[]> };
      if (!response.ok || json.statut === "erreur") {
        const firstValidationError = Object.values(json.errors ?? json.erreurs ?? {}).flat()[0];
        const error = new Error(formatUserSaveError(firstValidationError ?? json.message ?? "Erreur API", t)) as Error & { status: number };
        error.status = response.status;
        throw error;
      }
      return json;
    };
  }, [token, lang]);

  useEffect(() => {
    setMounted(true);
    queueMicrotask(() => {
      const savedToken = localStorage.getItem("koue_token");
      const savedUser = localStorage.getItem("koue_user");
      const savedLang = localStorage.getItem("koue_lang") as Language | null;
      if (savedLang) setLang(savedLang);
      // Restore saved theme on mount
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) as ThemeId | null;
      const themeId = savedTheme && themes.some((theme) => theme.id === savedTheme) ? savedTheme : DEFAULT_THEME_ID;
      applyTheme(themeId);
      if (savedToken && savedUser) {
        setToken(savedToken);
        const parsedUser = JSON.parse(savedUser) as User;
        setUser(parsedUser);
        setOfflineQueue(getOfflineQueue(parsedUser.id));
      }
      void runLoader(() => Promise.resolve());
    });
  }, []);

  useEffect(() => {
    let active = true;
    let checking = false;
    const updateConnection = async () => {
      if (checking) return;
      checking = true;
      try {
        let available = navigator.onLine;
        if (available) {
          const controller = new AbortController();
          const timeout = window.setTimeout(() => controller.abort(), 4500);
          try {
            const response = await fetch("/api/v1/moi", { cache: "no-store", signal: controller.signal, headers: { Accept: "application/json" } });
            available = response.status < 500;
          } catch { available = false; }
          finally { window.clearTimeout(timeout); }
        }
        if (active && connectionAvailableRef.current !== available) {
          connectionAvailableRef.current = available;
          setConnectionAvailable(available);
          showToast(t(available ? "connectionOnline" : "connectionOffline"));
          if (available && !offlineMode && user) void chargerBase(true);
          else if (!available) void runLoader(async () => { await new Promise((resolve) => window.setTimeout(resolve, 400)); });
        }
      } finally {
        checking = false;
      }
    };
    void updateConnection();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    const interval = window.setInterval(() => { void updateConnection(); }, 12000);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, [lang, token, user?.id, offlineMode]);

  useEffect(() => {
    if (token) void chargerBase();
  }, [token]);

  useEffect(() => {
    if (user) {
      setProfileForm({
        nom: user.nom ?? "",
        email: user.email ?? "",
        telephone: user.telephone ?? "",
        statut: user.statut ?? "actif",
      });
      setPlatformForm({
        nom: user.plateforme?.nom ?? "",
        slug: user.plateforme?.slug ?? "",
        email_contact: user.plateforme?.email_contact ?? "",
        telephone_contact: user.plateforme?.telephone_contact ?? "",
        adresse: user.plateforme?.adresse ?? "",
      });
      setPlatformImagePreview(user.plateforme?.image_url ?? null);
    }
  }, [user]);

  useEffect(() => {
    if (token) void chargerRoute(route);
  }, [route, token]);

  const showConnectionSummary = ["parametres", "tableau-bord", "activites", "audit", "info-plateforme"].includes(route);
  useEffect(() => {
    if (!token || !user || !showConnectionSummary) return;
    const key = `koue_connection_summary:${user.id}`;
    let active = true;
    const refreshSummary = async () => {
      if (isDisconnected) {
        try {
          const cached = localStorage.getItem(key);
          if (cached && active) setConnectionSummary(JSON.parse(cached) as ConnectionSummary);
        } catch { /* Keep the last in-memory summary when cached data is malformed. */ }
        return;
      }
      try {
        const response = await api<{ donnees: Omit<ConnectionSummary, "receivedAt"> }>("synthese-connexion");
        if (!active) return;
        const summary = { ...response.donnees, receivedAt: Date.now() };
        setConnectionSummary(summary);
        localStorage.setItem(key, JSON.stringify(summary));
      } catch { /* The bar keeps its last successful snapshot. */ }
    };
    void refreshSummary();
    const poll = window.setInterval(() => { void refreshSummary(); }, 60_000);
    const clock = window.setInterval(() => setConnectionSummaryClock(Date.now()), 60_000);
    return () => { active = false; window.clearInterval(poll); window.clearInterval(clock); };
  }, [token, user?.id, route, isDisconnected, lang]);

  async function runLoader(work: () => Promise<void>) {
    setLoading(true);
    setProgress(0);
    const timer = window.setInterval(() => setProgress((value) => Math.min(94, value + Math.ceil(Math.random() * 9))), 70);
    try {
      await work();
      setProgress(100);
    } finally {
      window.clearInterval(timer);
      setLoading(false);
    }
  }

  async function toggleOfflineMode() {
    if (!offlineMode) {
      setOfflineMode(true);
      await runLoader(async () => { await new Promise((resolve) => window.setTimeout(resolve, 400)); });
      showToast(t("connectionOffline"));
      return;
    }
    setOfflineMode(false);
    if (connectionAvailable && user) {
      await chargerBase(true);
      showToast(t("connectionOnline"));
    } else {
      await runLoader(async () => { await new Promise((resolve) => window.setTimeout(resolve, 400)); });
      showToast(t("connectionOffline"));
    }
  }

  function queueOfflineWrite(path: string, method: WebOfflineOperation["method"], payload: unknown, permission?: string) {
    if (!user) return;
    const next = [...getOfflineQueue(user.id), makeOfflineOperation(path, method, payload, permission)];
    saveOfflineQueue(user.id, next);
    setOfflineQueue(next);
    showToast(t("operationQueued"));
  }

  function isNetworkFailure(error: unknown) {
    return error instanceof TypeError;
  }

  async function reviewOfflineConflict(operation: WebOfflineOperation) {
    if (!user) return;
    const choice = await Swal.fire({
      title: t("syncConflictTitle"),
      text: `${operation.path} · ${operation.createdAt}\n${operation.lastError ?? t("syncError")}`,
      showDenyButton: true,
      showCancelButton: true,
      confirmButtonText: t("retrySync"),
      denyButtonText: t("delete"),
      cancelButtonText: t("cancel"),
      background: "var(--surface)", color: "var(--text)", width: 380,
    });
    if (choice.isDenied) {
      const queue = getOfflineQueue(user.id).filter((item) => item.id !== operation.id);
      saveOfflineQueue(user.id, queue); setOfflineQueue(queue);
    } else if (choice.isConfirmed) {
      const queue = getOfflineQueue(user.id).map((item) => item.id === operation.id ? { ...item, status: "pending" as const, lastError: undefined } : item);
      saveOfflineQueue(user.id, queue); setOfflineQueue(queue);
      const result = await flushOfflineQueue(user.id, api, can);
      setOfflineQueue(result.queue);
      if (result.queue.some((item) => item.status === "conflict")) {
        const nextConflict = result.queue.find((item) => item.status === "conflict");
        if (nextConflict) await reviewOfflineConflict(nextConflict);
      }
    }
  }

  async function chargerBase(forceOnline = false) {
    await runLoader(async () => {
      if (user && (forceOnline || (connectionAvailable && !offlineMode))) {
        const result = await flushOfflineQueue(user.id, api, can);
        setOfflineQueue(result.queue);
        if (result.interrupted) showToast(result.interrupted);
        const conflict = result.queue.find((item) => item.status === "conflict");
        if (conflict) await reviewOfflineConflict(conflict);
      }
      const me = await api<{ utilisateur: User }>("moi");
      setUser(me.utilisateur);
      localStorage.setItem("koue_user", JSON.stringify(me.utilisateur));
      const [references, alertes] = await Promise.all([
        api<References>("references"),
        me.utilisateur.role?.permissions?.some((permission) => permission.slug === "voir-notifications")
          ? api<{ donnees: NotificationItem[] }>("notifications")
          : Promise.resolve({ donnees: [] }),
      ]);
      setRefs(references);
      setNotifications(alertes.donnees ?? []);
      await chargerRoute(route);
    });
  }

  async function chargerRoute(nextRoute: string) {
    if (!canOpenRoute(nextRoute)) return;
    await runLoader(async () => {
      if ((nextRoute === "info-plateforme" || nextRoute === "infos") && user?.plateforme?.id) {
        const response = await api<{ donnees: NonNullable<User["plateforme"]> & { activites?: ActivityPaymentDays[] } }>(`plateformes/${user.plateforme.id}`);
        setClientPaymentActivities(response.donnees.activites ?? []);
        const { activites: _activites, ...plateforme } = response.donnees;
        const updatedUser = { ...user, plateforme };
        setUser(updatedUser);
        localStorage.setItem("koue_user", JSON.stringify(updatedUser));
      }
      if (nextRoute === "tableau-bord") setDashboard(await api("tableau-bord"));
      if (nextRoute === "vue-ensemble") {
        const query = filtersToQuery(chartFilters);
        const response = await api<{ graphiques: Graphique[]; filtres: ChartFilters }>(`graphiques/vue-ensemble?${query}`);
        setVueEnsemble(response.graphiques ?? []);
        if (response.filtres) {
          setChartFilters((prev) => ({
            ...prev,
            ...response.filtres,
            activite_id: response.filtres.activite_id ?? [],
            type_transaction: response.filtres.type_transaction ?? [],
          }));
        }
      }
      if (nextRoute === "activites") setActivites((await api<{ donnees: Activite[] }>("activites")).donnees);
      if (nextRoute === "versements") {
        const [deadlines, paid] = await Promise.all([
          api<{ donnees: { data: Echeance[] } }>("echeances-versements"),
          api<{ donnees: { data: Transaction[] } }>("transactions?type=revenu"),
        ]);
        setEcheances(deadlines.donnees.data);
        setTransactions(paid.donnees.data);
      }
      if (nextRoute === "depenses") setTransactions((await api<{ donnees: { data: Transaction[] } }>("transactions?type=decaissement")).donnees.data);
      if (nextRoute === "inventaire") setArticles((await api<{ donnees: { data: Article[] } }>("inventaire")).donnees.data);
      if (nextRoute === "rapports") {
        const [bilan, archives] = await Promise.all([
          api<{ donnees: Rapport }>("rapports/bilan"),
          api<{ donnees: { data: RapportInstantane[] } }>("rapports/instantanes"),
        ]);
        setRapport(bilan.donnees);
        setRapportsArchives(archives.donnees.data);
      }
      if (nextRoute === "plan-comptable") setComptesComptables((await api<{ donnees: CompteComptable[] }>("comptabilite/plan")).donnees);
      if (nextRoute === "budgets") setBudgets((await api<{ donnees: Budget[] }>(`comptabilite/budgets?annee=${financeFilters.annee}${financeFilters.mois ? `&mois=${financeFilters.mois}` : ""}`)).donnees);
      if (nextRoute === "rapports-financiers") await chargerRapportFinancier();
      if (nextRoute === "types-activites") setTypesActivites((await api<{ donnees: TypeActivite[] }>("types-activites")).donnees);
      if (nextRoute === "utilisateurs") setUtilisateurs((await api<{ donnees: User[] }>("utilisateurs")).donnees);
      if (nextRoute === "roles") {
        const res = await api<{ donnees: Role[]; permissions: Permission[] }>("roles");
        setRoles(res.donnees);
        setPermissions(res.permissions);
      }
      if (nextRoute === "permissions") {
        const res = await api<{ donnees: Permission[]; roles: Role[] }>("permissions");
        setPermissions(res.donnees);
        setRoles(res.roles);
      }
      if (nextRoute === "notifications") setNotifications((await api<{ donnees: NotificationItem[] }>("notifications")).donnees);
      if (nextRoute === "audit") setAuditLogs((await api<{ donnees: { data: AuditLog[] } }>("audit")).donnees.data);
      if (nextRoute === "parametres") {
        const response = await api<{ donnees: Parametre[]; activites: ActivityPaymentDays[] }>("parametres");
        setParametres(response.donnees);
        setPaymentDayActivities(response.activites ?? []);
        setPaymentDayDraft(Object.fromEntries((response.activites ?? []).map((item) => [String(item.id), item.jours_versement ?? []])));
        setSelectedPaymentActivityIds([]);
        setSelectedPaymentDays([]);
      }
    });
  }

  async function chargerRapportFinancier() {
    const params = new URLSearchParams(Object.fromEntries(Object.entries(financeFilters).filter(([, value]) => value)));
    setRapportFinancier((await api<{ donnees: RapportFinancier }>(`comptabilite/rapports?${params}`)).donnees);
  }

  async function sauvegarderCompte(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!can("gerer-plan-comptable") || accountSubmitting) return;
    setAccountSubmitting(true);
    const form = event.currentTarget;
    const formData = new FormData(form);
    const categoriesValue = formData.get("categorie_ids");
    const categorieIds = typeof categoriesValue === "string" && categoriesValue ? categoriesValue.split(",").map(Number).filter(Number.isFinite) : [];
    const payload = { ...Object.fromEntries(formData), categorie_ids: categorieIds };
    try {
      if (isDisconnected) { queueOfflineWrite(editingAccount ? `comptabilite/plan/${editingAccount.id}` : "comptabilite/plan", editingAccount ? "PUT" : "POST", { ...payload, actif: editingAccount?.actif ?? true }, "gerer-plan-comptable"); showToast(t("operationQueued")); }
      else { await api(editingAccount ? `comptabilite/plan/${editingAccount.id}` : "comptabilite/plan", { method: editingAccount ? "PUT" : "POST", body: JSON.stringify({ ...payload, actif: editingAccount?.actif ?? true }) }); showToast(t("saved")); }
      if (!isDisconnected) setComptesComptables((await api<{ donnees: CompteComptable[] }>("comptabilite/plan")).donnees);
      setEditingAccount(null);
      setAccountFormOpen(false);
      form.reset();
    } catch (error) { showToast(error instanceof Error ? error.message : t("saveFailed")); }
    finally { setAccountSubmitting(false); }
  }

  async function sauvegarderBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!can("gerer-budgets") || budgetSubmitting) return;
    setBudgetSubmitting(true);
    const form = event.currentTarget;
    const formData = new FormData(form);
    const raw = Object.fromEntries(formData);
    const categoriesValue = formData.get("categorie_ids");
    const categorieIds = typeof categoriesValue === "string" && categoriesValue ? categoriesValue.split(",").map(Number).filter(Number.isFinite) : [];
    const payload = { ...raw, annee: Number(raw.annee), mois: raw.mois ? Number(raw.mois) : null, activite_id: raw.activite_id ? Number(raw.activite_id) : null, categorie_id: categorieIds[0] ?? null, categorie_ids: categorieIds, montant_prevu: Number(raw.montant_prevu) };
    try {
      if (isDisconnected) { queueOfflineWrite(editingBudget ? `comptabilite/budgets/${editingBudget.id}` : "comptabilite/budgets", editingBudget ? "PUT" : "POST", payload, "gerer-budgets"); showToast(t("operationQueued")); }
      else { await api(editingBudget ? `comptabilite/budgets/${editingBudget.id}` : "comptabilite/budgets", { method: editingBudget ? "PUT" : "POST", body: JSON.stringify(payload) }); showToast(t("saved")); }
      if (!isDisconnected) setBudgets((await api<{ donnees: Budget[] }>(`comptabilite/budgets?annee=${financeFilters.annee}`)).donnees);
      setEditingBudget(null);
      setBudgetFormOpen(false);
      form.reset();
    } catch (error) { showToast(error instanceof Error ? error.message : t("saveFailed")); }
    finally { setBudgetSubmitting(false); }
  }

  async function importerPlanComptable(file?: File) {
    if (!file || !can("gerer-plan-comptable")) return;
    const lines = (await file.text()).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const rows = lines.slice(/^\s*(code|numero|num[eé]ro)\s*[,;]/i.test(lines[0] ?? "") ? 1 : 0);
    let imported = 0;
    for (const row of rows) {
      const [code = "", nom = "", classe = "depense"] = row.split(/[;,]/).map((value) => value.trim().replace(/^\"|\"$/g, ""));
      if (!code || !nom) continue;
      const payload = { code, nom, classe: ["actif", "passif", "capital", "revenu", "depense"].includes(classe.toLowerCase()) ? classe.toLowerCase() : "depense", actif: true };
      if (isDisconnected) queueOfflineWrite("comptabilite/plan", "POST", payload, "gerer-plan-comptable");
      else await api("comptabilite/plan", { method: "POST", body: JSON.stringify(payload) });
      imported++;
    }
    if (!isDisconnected) setComptesComptables((await api<{ donnees: CompteComptable[] }>("comptabilite/plan")).donnees);
    else setOfflineQueue(getOfflineQueue(user!.id));
    showToast(`${imported} ${t("accountsImported")}`);
    if (accountImportRef.current) accountImportRef.current.value = "";
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loginSubmitting) return;
    setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const startedAt = Date.now();
    setLoginSubmitting(true);
    try {
      const response = await fetch("/api/v1/connexion", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ ...data, nom_appareil: "web-next" }),
      });
      const json = await response.json();
      if (!response.ok || json.statut === "erreur") throw new Error(json.message ?? "Connexion impossible");
      await new Promise((resolve) => window.setTimeout(resolve, Math.max(0, 4000 - (Date.now() - startedAt))));
      localStorage.setItem("koue_token", json.jeton);
      localStorage.setItem("koue_user", JSON.stringify(json.utilisateur));
      setArticles([]);
      setDashboard({});
      setToken(json.jeton);
      setUser(json.utilisateur);
      setOfflineQueue(getOfflineQueue(json.utilisateur.id));
    } catch (err) {
      await new Promise((resolve) => window.setTimeout(resolve, Math.max(0, 4000 - (Date.now() - startedAt))));
      setError(err instanceof Error ? err.message : "Connexion impossible");
    } finally {
      setLoginSubmitting(false);
    }
  }

  function changeLanguage(nextLang: Language) {
    setLang(nextLang);
    localStorage.setItem("koue_lang", nextLang);
  }

  async function logout() {
    try {
      if (token) await api("deconnexion", { method: "POST", body: "{}" });
    } finally {
      localStorage.removeItem("koue_token");
      localStorage.removeItem("koue_user");
      setToken(null);
      setUser(null);
      setArticles([]);
      setDashboard({});
      setRoute("tableau-bord");
      setMobileMenuOpen(false);
      setSidebarCollapsed(false);
    }
  }

  async function handleLogout() {
    setUserMenuOpen(false);
    const result = await Swal.fire({
      title: t("logoutConfirmTitle") as string || "Confirmation",
      text: t("logoutConfirmText") as string || "Voulez-vous vraiment vous déconnecter ?",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--red)',
      cancelButtonColor: 'var(--muted)',
      confirmButtonText: t("logout") as string || 'Déconnexion',
      cancelButtonText: t("cancel") as string || 'Annuler',
      background: 'var(--surface)',
      color: 'var(--text)'
    });
    
    if (result.isConfirmed) {
      logout();
    }
  }

  async function saveProfile() {
    if (!user) return;

    const payload = {
      nom: profileForm.nom,
      email: profileForm.email,
      telephone: profileForm.telephone,
    };

    if (isDisconnected) {
      queueOfflineWrite("moi", "PUT", payload);
      setEditingProfile(false);
      return;
    }

    await api("moi", { method: "PUT", body: JSON.stringify({ nom: profileForm.nom, email: profileForm.email, telephone: profileForm.telephone }) });
    const response = await api<{ utilisateur: User }>("moi");
    localStorage.setItem("koue_user", JSON.stringify(response.utilisateur));
    setUser(response.utilisateur);
    setEditingProfile(false);
    showToast(t("profileSaved"));
  }

  async function savePlatform() {
    if (!user?.plateforme?.id) return;
    if (!can("gerer-les-plateformes")) { showToast(t("permissionDenied")); return; }
    if (isDisconnected) { showToast(t("recordsOnlineOnly")); return; }
    setPlatformSaving(true);
    const payload = new FormData();
    payload.append("nom", platformForm.nom);
    payload.append("slug", platformForm.slug);
    payload.append("email_contact", platformForm.email_contact);
    payload.append("telephone_contact", platformForm.telephone_contact);
    payload.append("adresse", platformForm.adresse);
    payload.append("statut", user.plateforme.statut ?? "actif");
    payload.append("limite_utilisateurs", String(user.plateforme.limite_utilisateurs ?? 10));
    payload.append("limite_activites", String(user.plateforme.limite_activites ?? 25));
    if (isDisconnected) {
      queueOfflineWrite(`plateformes/${user.plateforme.id}`, "PUT", Object.fromEntries(payload.entries()), "gerer-les-plateformes");
      setEditingPlatform(false);
      return;
    }
    try {
      await api(`plateformes/${user.plateforme.id}`, { method: "POST", body: payload, headers: { "X-HTTP-Method-Override": "PUT" } });
      const response = await api<{ utilisateur: User }>("moi");
      localStorage.setItem("koue_user", JSON.stringify(response.utilisateur));
      setUser(response.utilisateur);
      setEditingPlatform(false);
      showToast(t("platformSaved"));
    } catch (err) {
      if (isNetworkFailure(err)) { queueOfflineWrite(`plateformes/${user.plateforme.id}`, "PUT", Object.fromEntries(payload.entries()), "gerer-les-plateformes"); setEditingPlatform(false); return; }
      await Swal.fire({ title: t("saveError"), text: err instanceof Error ? err.message : t("syncError"), icon: "error", width: 360, background: "var(--surface)", color: "var(--text)" });
    } finally { setPlatformSaving(false); }
  }

  async function uploadPlatformLogo(file: File) {
    if (!can("gerer-les-plateformes")) { showToast(t("permissionDenied")); return; }
    if (!user?.plateforme?.id) return;
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const allowedExtensions = ["jpg", "jpeg", "png", "webp", "heic", "heif", "avif"];
    const allowedMime = /^image\/(jpeg|png|webp|heic|heif|avif)(-sequence)?$/i.test(file.type);
    if ((!allowedMime && !allowedExtensions.includes(extension)) || file.size > 8 * 1024 * 1024) {
      await Swal.fire({ title: t("platformLogo"), text: t("dropLogo"), icon: "warning", width: 360, background: "var(--surface)", color: "var(--text)" });
      return;
    }
    if (isDisconnected) {
      queueOfflineWrite(`plateformes/${user.plateforme.id}/logo`, "POST", { __fileUpload: { field: "image", dataUrl: await fileToDataUrl(file), name: file.name, type: file.type || `image/${extension === "jpg" ? "jpeg" : extension}` } }, "gerer-les-plateformes");
      setPlatformImagePreview(URL.createObjectURL(file));
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setPlatformImagePreview(previewUrl);
    setPlatformLogoSaving(true);
    const payload = new FormData(); payload.append("image", file);
    try {
      await api(`plateformes/${user.plateforme.id}/logo`, { method: "POST", body: payload });
      const response = await api<{ utilisateur: User }>("moi");
      localStorage.setItem("koue_user", JSON.stringify(response.utilisateur));
      setUser(response.utilisateur);
      setPlatformImagePreview(response.utilisateur.plateforme?.image_url ?? null);
      showToast(t("logoSaved"));
    } catch (err) {
      if (isNetworkFailure(err)) {
        queueOfflineWrite(`plateformes/${user.plateforme.id}/logo`, "POST", { __fileUpload: { field: "image", dataUrl: await fileToDataUrl(file), name: file.name, type: file.type || `image/${extension === "jpg" ? "jpeg" : extension}` } }, "gerer-les-plateformes");
        return;
      }
      URL.revokeObjectURL(previewUrl);
      setPlatformImagePreview(user.plateforme.image_url ?? null);
      await Swal.fire({ title: t("saveError"), text: err instanceof Error ? err.message : t("syncError"), icon: "error", width: 360, background: "var(--surface)", color: "var(--text)" });
    } finally { setPlatformLogoSaving(false); }
  }

  async function removePlatformLogo() {
    if (!can("gerer-les-plateformes")) { showToast(t("permissionDenied")); return; }
    if (!user?.plateforme?.id) { showToast(t("permissionDenied")); return; }
    const confirmation = await Swal.fire({ title: t("removeLogoTitle"), text: t("removeLogoText"), icon: "warning", showCancelButton: true, confirmButtonText: t("delete"), cancelButtonText: t("cancel"), confirmButtonColor: "var(--red)", background: "var(--surface)", color: "var(--text)", width: 360 });
    if (!confirmation.isConfirmed) return;
    if (isDisconnected) {
      queueOfflineWrite(`plateformes/${user.plateforme.id}/logo`, "DELETE", null, "gerer-les-plateformes");
      setPlatformImagePreview(null);
      return;
    }
    setPlatformLogoSaving(true);
    try {
      await api(`plateformes/${user.plateforme.id}/logo`, { method: "DELETE" });
      const response = await api<{ utilisateur: User }>("moi");
      localStorage.setItem("koue_user", JSON.stringify(response.utilisateur));
      setUser(response.utilisateur);
      setPlatformImagePreview(null);
      showToast(t("logoRemoved"));
    } catch (err) {
      if (isNetworkFailure(err)) { queueOfflineWrite(`plateformes/${user.plateforme.id}/logo`, "DELETE", null, "gerer-les-plateformes"); setPlatformImagePreview(null); return; }
      await Swal.fire({ title: t("deleteError"), text: err instanceof Error ? err.message : t("syncError"), icon: "error", width: 360, background: "var(--surface)", color: "var(--text)" });
    } finally { setPlatformLogoSaving(false); }
  }

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast((current) => current === message ? null : current), 3200);
  }

  function toggleNavigation() {
    if (window.matchMedia("(max-width: 760px)").matches) {
      setMobileMenuOpen((open) => !open);
      return;
    }

    setSidebarCollapsed((collapsed) => !collapsed);
  }

  function openRoute(nextRoute: string) {
    if (!canOpenRoute(nextRoute)) { showToast(t("permissionDenied") as string); return; }
    setRoute(nextRoute);
    setInfoMenuOpen(false);
    setUsersMenuOpen(false);
    setMobileMenuOpen(false);
  }

  async function submitActivite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!can("gerer-les-activites")) { await Swal.fire({ title: t("permissionDenied"), icon: "warning", width: 360 }); return; }
    if (recordSubmitting) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const editing = editingActivity;
    const payload = { ...data, attributs: parseJsonObject(data.attributs), statut: data.statut || "actif" };
    if (isDisconnected) {
      queueOfflineWrite(editing ? `activites/${editing.id}` : "activites", editing ? "PUT" : "POST", payload, "gerer-les-activites");
      form.reset(); setEditingActivity(null); return;
    }
    setRecordSubmitting(true);
    try {
      await api(editing ? `activites/${editing.id}` : "activites", { method: editing ? "PUT" : "POST", body: JSON.stringify(payload) });
      form.reset(); setEditingActivity(null);
      await chargerRoute("activites");
      showToast(t(editing ? "activityUpdated" : "activityCreated"));
    } catch (err) {
      if (isNetworkFailure(err)) { queueOfflineWrite(editing ? `activites/${editing.id}` : "activites", editing ? "PUT" : "POST", payload, "gerer-les-activites"); form.reset(); setEditingActivity(null); return; }
      await Swal.fire({ title: t("saveError"), text: err instanceof Error ? err.message : "Erreur API", icon: "error", width: 360 });
    }
    finally { setRecordSubmitting(false); }
  }

  async function submitTransaction(event: FormEvent<HTMLFormElement>, type: "revenu" | "decaissement") {
    event.preventDefault();
    if (editingTransaction ? !can("gerer-les-transactions") : !can("saisir-des-transactions")) { await Swal.fire({ title: t("permissionDenied"), icon: "warning", width: 360 }); return; }
    if (recordSubmitting) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("type", type);
    const justificatif = data.get("justificatif");
    if (justificatif instanceof File && justificatif.size === 0) data.delete("justificatif");
    const editing = editingTransaction;
    const file = data.get("justificatif");
    if (isDisconnected && file instanceof File && file.size > 3 * 1024 * 1024) {
      await Swal.fire({ title: t("offline"), text: t("receiptOfflineTooLarge"), icon: "warning", width: 360 }); return;
    }
    if (isDisconnected) {
      const payload: Record<string, unknown> = Object.fromEntries(data.entries());
      if (file instanceof File && file.size > 0) payload.justificatif = { dataUrl: await fileToDataUrl(file), name: file.name, type: file.type || "application/octet-stream" };
      queueOfflineWrite(editing ? `transactions/${editing.id}` : "transactions", editing ? "PUT" : "POST", payload, editing ? "gerer-les-transactions" : "saisir-des-transactions");
      form.reset(); setEditingTransaction(null); return;
    }
    setRecordSubmitting(true);
    try {
      if (editing) {
        data.append("_method", "PUT");
        await api(`transactions/${editing.id}`, { method: "POST", body: data });
      } else await api("transactions", { method: "POST", body: data });
      form.reset(); setEditingTransaction(null);
      await chargerRoute(type === "revenu" ? "versements" : "depenses");
      showToast(t(editing ? "transactionUpdated" : "transactionCreated"));
    } catch (err) {
      if (isNetworkFailure(err)) {
        const queuedPayload: Record<string, unknown> = Object.fromEntries(data.entries());
        if (file instanceof File && file.size > 0) queuedPayload.justificatif = { dataUrl: await fileToDataUrl(file), name: file.name, type: file.type || "application/octet-stream" };
        queueOfflineWrite(editing ? `transactions/${editing.id}` : "transactions", editing ? "PUT" : "POST", queuedPayload, editing ? "gerer-les-transactions" : "saisir-des-transactions");
        form.reset(); setEditingTransaction(null); return;
      }
      await Swal.fire({ title: t("saveError"), text: err instanceof Error ? err.message : "Erreur API", icon: "error", width: 360 });
    }
    finally { setRecordSubmitting(false); }
  }

  async function submitArticle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!can("gerer-l-inventaire")) { await Swal.fire({ title: t("permissionDenied"), icon: "warning", width: 360 }); return; }
    if (recordSubmitting) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const editing = editingArticle;
    const payload = { ...data, attributs: editing?.attributs ?? {} };
    if (isDisconnected) {
      queueOfflineWrite(editing ? `inventaire/${editing.id}` : "inventaire", editing ? "PUT" : "POST", payload, "gerer-l-inventaire");
      form.reset(); setEditingArticle(null); return;
    }
    setRecordSubmitting(true);
    try {
      await api(editing ? `inventaire/${editing.id}` : "inventaire", { method: editing ? "PUT" : "POST", body: JSON.stringify(payload) });
      form.reset(); setEditingArticle(null);
      await chargerRoute("inventaire");
      showToast(t(editing ? "articleUpdated" : "articleCreated"));
    } catch (err) {
      if (isNetworkFailure(err)) { queueOfflineWrite(editing ? `inventaire/${editing.id}` : "inventaire", editing ? "PUT" : "POST", payload, "gerer-l-inventaire"); form.reset(); setEditingArticle(null); return; }
      await Swal.fire({ title: t("saveError"), text: err instanceof Error ? err.message : "Erreur API", icon: "error", width: 360 });
    }
    finally { setRecordSubmitting(false); }
  }

  async function deleteRecord(kind: "activites" | "transactions" | "inventaire", id: number) {
    const permission = kind === "activites" ? "gerer-les-activites" : kind === "transactions" ? "gerer-les-transactions" : "gerer-l-inventaire";
    if (!can(permission)) { showToast(t("permissionDenied")); return; }
    if (deletingRecord) return;
    const key = `${kind}-${id}`;
    const result = await Swal.fire({ title: t("deleteRecordTitle"), text: t("deleteRecordText"), icon: "warning", showCancelButton: true, confirmButtonColor: "var(--red)", cancelButtonColor: "var(--muted)", confirmButtonText: t("delete"), cancelButtonText: t("cancel"), width: 360, padding: "14px", customClass: { popup: "user-confirm-swal" }, background: "var(--surface)", color: "var(--text)" });
    if (!result.isConfirmed) return;
    if (isDisconnected) {
      queueOfflineWrite(`${kind}/${id}`, "DELETE", null, kind === "activites" ? "gerer-les-activites" : kind === "transactions" ? "gerer-les-transactions" : "gerer-l-inventaire");
      return;
    }
    setDeletingRecord(key);
    try {
      await api(`${kind}/${id}`, { method: "DELETE" });
      await chargerRoute(route);
      showToast(t("recordDeleted"));
    } catch (err) {
      if (isNetworkFailure(err)) { queueOfflineWrite(`${kind}/${id}`, "DELETE", null, permission); return; }
      await Swal.fire({ title: t("deleteError"), text: err instanceof Error ? err.message : "Erreur API", icon: "error", width: 360 });
    }
    finally { setDeletingRecord(null); }
  }

  async function deleteAccountingRecord(kind: "comptabilite/plan" | "comptabilite/budgets", id: number) {
    const permission = kind.endsWith("plan") ? "gerer-plan-comptable" : "gerer-budgets";
    if (!can(permission)) return;
    const result = await Swal.fire({ title: t("deleteRecordTitle"), text: t("deleteRecordText"), icon: "warning", showCancelButton: true, confirmButtonText: t("delete"), cancelButtonText: t("cancel"), width: 360, background: "var(--surface)", color: "var(--text)" });
    if (!result.isConfirmed) return;
    if (isDisconnected) { queueOfflineWrite(`${kind}/${id}`, "DELETE", null, permission); showToast(t("operationQueued")); return; }
    try { await api(`${kind}/${id}`, { method: "DELETE" }); await chargerRoute(route); showToast(t("recordDeleted")); }
    catch (error) { showToast(error instanceof Error ? error.message : t("deleteError")); }
  }

  async function submitMouvementArticle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!can("gerer-l-inventaire")) { showToast(t("permissionDenied")); return; }
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const articleIds = String(data.article_id ?? "").split(",").filter(Boolean);
    const articleId = articleIds[0];
    if (isDisconnected) {
      queueOfflineWrite(`inventaire/${articleId}/mouvements`, "POST", { ...data, article_inventaire_id: articleIds }, "gerer-l-inventaire");
      form.reset();
      return;
    }
    try {
      await api(`inventaire/${articleId}/mouvements`, { method: "POST", body: JSON.stringify({ ...data, article_inventaire_id: articleIds }) });
    } catch (err) {
      if (isNetworkFailure(err)) { queueOfflineWrite(`inventaire/${articleId}/mouvements`, "POST", { ...data, article_inventaire_id: articleIds }, "gerer-l-inventaire"); form.reset(); return; }
      await Swal.fire({ title: t("saveError"), text: err instanceof Error ? err.message : "Erreur API", icon: "error", width: 360 }); return;
    }
    form.reset();
    await chargerRoute("inventaire");
  }

  async function submitTypeActivite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!can("gerer-les-types-d-activites")) { showToast(t("permissionDenied")); return; }
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const payload = { ...data, a_versement_recurrent: data.a_versement_recurrent === "on", actif: true, schema_champs: parseSchema(String(data.schema_champs ?? "")) };
    if (isDisconnected) {
      queueOfflineWrite("types-activites", "POST", payload, "gerer-les-types-d-activites");
      form.reset(); return;
    }
    try { await api("types-activites", { method: "POST", body: JSON.stringify(payload) }); }
    catch (err) {
      if (isNetworkFailure(err)) { queueOfflineWrite("types-activites", "POST", payload, "gerer-les-types-d-activites"); form.reset(); return; }
      await Swal.fire({ title: t("saveError"), text: err instanceof Error ? err.message : "Erreur API", icon: "error", width: 360 }); return;
    }
    form.reset();
    await chargerBase();
    await chargerRoute("types-activites");
  }

  async function submitUtilisateur(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (userSubmitting) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const roleId = String(data.role_id ?? "").trim();
    const nom = String(data.nom ?? "").trim();
    const email = String(data.email ?? "").trim();
    const password = String(data.mot_de_passe ?? "");
    if (!roleId || !nom || !email || (!editingUser && !password)) {
      await Swal.fire({ title: t("userMissingTitle"), text: t("userRequired"), icon: "warning", width: 360, padding: "14px", customClass: { popup: "user-confirm-swal" } });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      await Swal.fire({ title: t("userEmailInvalidTitle"), text: t("userEmailInvalid"), icon: "warning", width: 360, padding: "14px", customClass: { popup: "user-confirm-swal" } });
      return;
    }
    if (password && password.length < 8) {
      await Swal.fire({ title: t("userPasswordShortTitle"), text: t("userPasswordShort"), icon: "warning", width: 360, padding: "14px", customClass: { popup: "user-confirm-swal" } });
      return;
    }

    setUserSubmitting(true);
    try {
      const isEditing = Boolean(editingUser);
      const payload = { ...data, role_id: Number(roleId), nom, email, mot_de_passe: password || null, select_values: editingUser?.select_values ?? undefined };
      if (isDisconnected) {
        queueOfflineWrite(isEditing ? `utilisateurs/${editingUser!.id}` : "utilisateurs", isEditing ? "PUT" : "POST", payload, "gerer-les-utilisateurs");
        form.reset();
        setEditingUser(null);
        return;
      }
      await api(isEditing ? `utilisateurs/${editingUser!.id}` : "utilisateurs", {
        method: isEditing ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      form.reset();
      setEditingUser(null);
      await chargerBase();
      await chargerRoute("utilisateurs");
      showToast(isEditing ? t("userUpdated") : t("userSaved"));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Impossible d’enregistrer l’utilisateur.";
      if (isNetworkFailure(err)) {
        const isEditing = Boolean(editingUser);
        queueOfflineWrite(isEditing ? `utilisateurs/${editingUser!.id}` : "utilisateurs", isEditing ? "PUT" : "POST", { ...data, role_id: Number(roleId), nom, email, mot_de_passe: password || null, select_values: editingUser?.select_values ?? undefined }, "gerer-les-utilisateurs");
        form.reset(); setEditingUser(null); return;
      }
      await Swal.fire({ title: "Enregistrement impossible", text: formatUserSaveError(message, t), icon: "error", width: 360, padding: "14px", customClass: { popup: "user-confirm-swal" } });
    } finally {
      setUserSubmitting(false);
    }
  }

  async function changerStatutUtilisateur(utilisateur: User) {
    const actif = utilisateur.statut === "actif";
    const statut = actif ? "desactive" : "actif";
    const action = actif ? t("userDisable") : t("userEnable");
    const confirmation = await Swal.fire({
      title: (actif ? t("userConfirmDisable") : t("userConfirmEnable")).replace("{{name}}", utilisateur.nom),
      text: t("userStatusText").replace("{{name}}", utilisateur.nom).replace("{{status}}", actif ? t("userInactive") : t("userActive")),
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: action,
      cancelButtonText: t("cancel"),
      confirmButtonColor: actif ? "#c0392b" : "#176b50",
      background: "var(--surface)",
      color: "var(--text)",
      width: 360,
      padding: "14px",
      customClass: { popup: "user-confirm-swal" },
    });
    if (!confirmation.isConfirmed) return;
    const payload = {
      role_id: utilisateur.role_id ?? null,
      nom: utilisateur.nom,
      email: utilisateur.email,
      mot_de_passe: null,
      telephone: utilisateur.telephone ?? "",
      statut,
      select_values: utilisateur.select_values ?? undefined,
    };
    if (isDisconnected) {
      queueOfflineWrite(`utilisateurs/${utilisateur.id}`, "PUT", payload, "gerer-les-utilisateurs");
      return;
    }

    try {
      await api(`utilisateurs/${utilisateur.id}`, { method: "PUT", body: JSON.stringify(payload) });
      await chargerBase();
      await chargerRoute("utilisateurs");
      showToast(t("userStatusText").replace("{{name}}", utilisateur.nom).replace("{{status}}", actif ? t("userInactive") : t("userActive")));
    } catch (err) {
      if (isNetworkFailure(err)) { queueOfflineWrite(`utilisateurs/${utilisateur.id}`, "PUT", payload, "gerer-les-utilisateurs"); return; }
      await Swal.fire({ title: "Changement impossible", text: err instanceof Error ? err.message : "Erreur API", icon: "error", width: 360, padding: "14px", customClass: { popup: "user-confirm-swal" } });
    }
  }

  async function supprimerUtilisateur(utilisateur: User) {
    if (utilisateur.id === user?.id) {
      await Swal.fire({ title: "Action impossible", text: t("userDeleteSelf"), icon: "warning", width: 360, padding: "14px", customClass: { popup: "user-confirm-swal" } });
      return;
    }
    const confirmation = await Swal.fire({
      title: t("userDeleteTitle"),
      text: t("userDeleteText").replace("{{name}}", utilisateur.nom),
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: t("userDeleteConfirm"),
      cancelButtonText: t("cancel"),
      confirmButtonColor: "#c0392b",
      background: "var(--surface)",
      color: "var(--text)",
      width: 360,
      padding: "14px",
      customClass: { popup: "user-confirm-swal" },
    });
    if (!confirmation.isConfirmed) return;
    if (isDisconnected) {
      queueOfflineWrite(`utilisateurs/${utilisateur.id}`, "DELETE", null, "gerer-les-utilisateurs");
      return;
    }

    try {
      await api(`utilisateurs/${utilisateur.id}`, { method: "DELETE" });
      await chargerBase();
      await chargerRoute("utilisateurs");
      showToast(t("userDeleted"));
    } catch (err) {
      if (isNetworkFailure(err)) { queueOfflineWrite(`utilisateurs/${utilisateur.id}`, "DELETE", null, "gerer-les-utilisateurs"); return; }
      await Swal.fire({ title: "Suppression impossible", text: err instanceof Error ? err.message : "Erreur API", icon: "error", width: 360, padding: "14px", customClass: { popup: "user-confirm-swal" } });
    }
  }

  async function submitParametres(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!can("gerer-les-parametres")) { showToast(t("permissionDenied")); return; }
    if (isDisconnected) { showToast(t("recordsOnlineOnly")); return; }
    const data = new FormData(event.currentTarget);
    const payload = parametres.map((parametre) => ({
      cle: parametre.cle,
      valeur: String(data.get(`valeur:${parametre.cle}`) ?? ""),
      description: String(data.get(`description:${parametre.cle}`) ?? ""),
    }));
    if (isDisconnected) {
      queueOfflineWrite("parametres", "PUT", { parametres: payload, jours_versement: paymentDayDraft }, "gerer-les-parametres");
      setParametres((current) => current.map((item) => ({ ...item, valeur: payload.find((value) => value.cle === item.cle)?.valeur ?? item.valeur })));
      return;
    }
    setSettingsSaving(true);
    try {
      const response = await api<{ donnees: Parametre[]; activites: ActivityPaymentDays[] }>("parametres", { method: "PUT", body: JSON.stringify({ parametres: payload, jours_versement: paymentDayDraft }) });
      setParametres(response.donnees);
      setPaymentDayActivities(response.activites ?? []);
      setPaymentDayDraft(Object.fromEntries((response.activites ?? []).map((item) => [String(item.id), item.jours_versement ?? []])));
      showToast(t("settingsSaved"));
    } catch (err) {
      if (isNetworkFailure(err)) {
        queueOfflineWrite("parametres", "PUT", { parametres: payload, jours_versement: paymentDayDraft }, "gerer-les-parametres");
        setParametres((current) => current.map((item) => ({ ...item, valeur: payload.find((value) => value.cle === item.cle)?.valeur ?? item.valeur })));
        return;
      }
      await Swal.fire({ title: t("saveError"), text: err instanceof Error ? err.message : t("syncError"), icon: "error", width: 360, background: "var(--surface)", color: "var(--text)" });
    } finally { setSettingsSaving(false); }
  }

  function togglePaymentActivity(activityId: number) {
    const next = selectedPaymentActivityIds.includes(activityId)
      ? selectedPaymentActivityIds.filter((id) => id !== activityId)
      : [...selectedPaymentActivityIds, activityId];
    setSelectedPaymentActivityIds(next);
    const sourceId = next.includes(activityId) ? activityId : next[0];
    setSelectedPaymentDays(sourceId ? [...(paymentDayDraft[String(sourceId)] ?? [])] : []);
  }

  async function applyPaymentDaysToSelectedActivities() {
    if (!selectedPaymentActivityIds.length || applyingPaymentDays) return;
    setApplyingPaymentDays(true);
    const days = [...selectedPaymentDays];
    setPaymentDayDraft((current) => Object.fromEntries([
      ...Object.entries(current),
      ...selectedPaymentActivityIds.map((id) => [String(id), days]),
    ]));
    await new Promise((resolve) => window.setTimeout(resolve, 300));
    setApplyingPaymentDays(false);
  }

  async function filtrerRapport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isDisconnected) { showToast(t("reportOnlineOnly")); return; }
    const query = new URLSearchParams(Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>).toString();
    setRapport((await api<{ donnees: Rapport }>(`rapports/bilan?${query}`)).donnees);
  }

  async function figerRapport() {
    if (isDisconnected || !can("figer-les-rapports")) { showToast(isDisconnected ? t("reportOnlineOnly") : t("permissionDenied")); return; }
    const query = rapport?.periode ? new URLSearchParams(rapport.periode).toString() : "";
    await api("rapports/figer" + (query ? `?${query}` : ""), { method: "POST", body: "{}" });
    showToast(t("reportArchived"));
    await chargerRoute("rapports");
  }

  function exporterRapportExcel() {
    if (!rapport?.activites) return;
    const rows = [
      [t("code"), t("activities"), t("type"), t("income"), t("decaissements"), t("result")],
      ...rapport.activites.map((activity) => [activity.code, activity.nom, activity.type_activite ?? "", activity.revenus, activity.decaissements, activity.resultat]),
      ["", t("total"), "", rapport.totaux?.revenus ?? 0, rapport.totaux?.decaissements ?? 0, rapport.totaux?.resultat ?? 0],
    ];
    const csv = String.fromCharCode(65279) + rows.map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll("\"", "\"\"")}"`).join(";")).join(String.fromCharCode(13, 10));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `bilan_${rapport.periode?.debut ?? "periode"}_${rapport.periode?.fin ?? ""}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exporterRapportPdf() {
    if (!rapport?.activites) return;
    const popup = window.open("", "_blank", "width=900,height=700");
    if (!popup) { showToast(t("reportPopupBlocked")); return; }
    popup.opener = null;
    const colors = getComputedStyle(document.documentElement);
    const blue = colors.getPropertyValue("--blue").trim() || "#0757a6";
    const surface = colors.getPropertyValue("--surface").trim() || "#fff";
    const textColor = colors.getPropertyValue("--text").trim() || "#162033";
    const font = getComputedStyle(document.body).fontFamily;
    const escape = (value: unknown) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
    const table = rapport.activites.map((activity) => `<tr><td>${escape(activity.code)}</td><td>${escape(activity.nom)}</td><td>${escape(activity.type_activite)}</td><td>${escape(money(activity.revenus))}</td><td>${escape(money(activity.decaissements))}</td><td>${escape(money(activity.resultat))}</td></tr>`).join("");
    popup.document.write(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${escape(t("reports"))}</title><style>body{font-family:${font};color:${textColor};padding:28px}h1{color:${blue}}.meta{color:#708094;margin-bottom:22px}.cards{display:flex;gap:12px;margin:18px 0}.card{border:1px solid #dde5ef;border-radius:10px;padding:12px;flex:1;background:${surface}}table{width:100%;border-collapse:collapse}th{background:${blue};color:#fff;text-align:left}td,th{padding:9px;border:1px solid #dde5ef}tr:nth-child(even){background:#f5f7fb}@media print{body{padding:0}}</style></head><body><h1>${escape(t("reports"))}</h1><div class="meta">${escape(t("start"))}: ${escape(rapport.periode?.debut)} · ${escape(t("end"))}: ${escape(rapport.periode?.fin)}</div><div class="cards"><div class="card">${escape(t("income"))}: ${escape(money(rapport.totaux?.revenus))}</div><div class="card">${escape(t("decaissements"))}: ${escape(money(rapport.totaux?.decaissements))}</div><div class="card">${escape(t("result"))}: ${escape(money(rapport.totaux?.resultat))}</div></div><table><thead><tr><th>${escape(t("code"))}</th><th>${escape(t("activities"))}</th><th>${escape(t("type"))}</th><th>${escape(t("income"))}</th><th>${escape(t("decaissements"))}</th><th>${escape(t("result"))}</th></tr></thead><tbody>${table}</tbody></table><script>window.onload=()=>window.print()</script></body></html>`);
    popup.document.close();
  }

  async function marquerNotificationLue(notificationId: number) {
    await api(`notifications/${notificationId}/lue`, { method: "PATCH", body: "{}" });
    await chargerRoute("notifications");
  }

  async function validerTransaction(id: number, statut: "valide" | "rejete") {
    if (isDisconnected) {
      setError(t("transactionValidationOnlineOnly"));
      return;
    }
    if (!can("valider-des-transactions")) {
      setError(t("permissionDenied"));
      return;
    }
    try {
      await api(`transactions/${id}/validation`, { method: "PATCH", body: JSON.stringify({ statut_validation: statut }) });
      await chargerRoute("depenses");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action impossible");
    }
  }

  async function submitRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roleDraft) return;
    try {
      const isNew = !roleDraft.id;
      const url = isNew ? "roles" : `roles/${roleDraft.id}`;
      const method = isNew ? "POST" : "PUT";
      if (isDisconnected) {
        queueOfflineWrite(url, method, roleDraft, "gerer-les-roles-et-permissions");
        setRoleDraft(null);
        return;
      }

      await api(url, { method, body: JSON.stringify(roleDraft) });
      setRoleDraft(null);
      await chargerRoute("roles");
      showToast(t(isNew ? "roleCreated" : "roleUpdated"));
    } catch (err) {
      if (isNetworkFailure(err)) { queueOfflineWrite(roleDraft.id ? `roles/${roleDraft.id}` : "roles", roleDraft.id ? "PUT" : "POST", roleDraft, "gerer-les-roles-et-permissions"); setRoleDraft(null); return; }
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  async function deleteRole(role: Role) {
    const result = await Swal.fire({
      title: t("deleteRoleConfirm") as string,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--red)',
      cancelButtonColor: 'var(--muted)',
      confirmButtonText: t("delete") as string || 'Supprimer',
      cancelButtonText: t("cancel") as string || 'Annuler',
      background: 'var(--surface)',
      color: 'var(--text)'
    });
    
    if (result.isConfirmed) {
      try {
        if (isDisconnected) {
          queueOfflineWrite(`roles/${role.id}`, "DELETE", null, "gerer-les-roles-et-permissions");
          return;
        }
        await api(`roles/${role.id}`, { method: "DELETE" });
        await chargerRoute("roles");
        showToast(t("roleDeleted"));
      } catch (err) {
        if (isNetworkFailure(err)) { queueOfflineWrite(`roles/${role.id}`, "DELETE", null, "gerer-les-roles-et-permissions"); return; }
        Swal.fire({
          title: "Erreur",
          text: err instanceof Error ? err.message : "Erreur",
          icon: 'error',
          background: 'var(--surface)',
          color: 'var(--text)'
        });
      }
    }
  }

  async function submitPermission(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!permissionDraft) return;
    try {
      const isNew = !permissionDraft.id;
      const url = isNew ? "permissions" : `permissions/${permissionDraft.id}`;
      const method = isNew ? "POST" : "PUT";
      if (isDisconnected) {
        queueOfflineWrite(url, method, permissionDraft, "gerer-les-roles-et-permissions");
        setPermissionDraft(null);
        return;
      }

      await api(url, { method, body: JSON.stringify(permissionDraft) });
      setPermissionDraft(null);
      await chargerRoute("permissions");
      showToast(t(isNew ? "permissionCreated" : "permissionUpdated"));
    } catch (err) {
      if (isNetworkFailure(err)) { queueOfflineWrite(permissionDraft.id ? `permissions/${permissionDraft.id}` : "permissions", permissionDraft.id ? "PUT" : "POST", permissionDraft, "gerer-les-roles-et-permissions"); setPermissionDraft(null); return; }
      setError(err instanceof Error ? err.message : "Erreur");
    }
  }

  async function deletePermission(permission: Permission) {
    const result = await Swal.fire({
      title: t("deletePermissionConfirm") as string,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "var(--red)",
      cancelButtonColor: "var(--muted)",
      confirmButtonText: t("delete") as string || "Supprimer",
      cancelButtonText: t("cancel") as string || "Annuler",
      background: "var(--surface)",
      color: "var(--text)"
    });

    if (result.isConfirmed) {
      try {
        if (isDisconnected) {
          queueOfflineWrite(`permissions/${permission.id}`, "DELETE", null, "gerer-les-roles-et-permissions");
          return;
        }
        await api(`permissions/${permission.id}`, { method: "DELETE" });
        await chargerRoute("permissions");
        showToast(t("permissionDeleted"));
      } catch (err) {
        if (isNetworkFailure(err)) { queueOfflineWrite(`permissions/${permission.id}`, "DELETE", null, "gerer-les-roles-et-permissions"); return; }
        Swal.fire({
          title: "Erreur",
          text: err instanceof Error ? err.message : "Erreur",
          icon: "error",
          background: "var(--surface)",
          color: "var(--text)"
        });
      }
    }
  }

  async function appliquerFiltresGraphiques() {
    setChartFilters(chartFiltersDraft);
    await runLoader(async () => {
      const query = filtersToQuery(chartFiltersDraft);
      const response = await api<{ graphiques: Graphique[] }>(`graphiques/vue-ensemble?${query}`);
      setVueEnsemble(response.graphiques ?? []);
    });
  }

  useEffect(() => {
    if (token && route === "vue-ensemble") {
      queueMicrotask(() => setChartFiltersDraft(chartFilters));
    }
  }, [chartFilters, route, token]);

  useEffect(() => {
    if (!notifPopupOpen && !userMenuOpen) return;
    function closeOutside(event: PointerEvent) {
      const target = event.target as Node;
      if (!notifPopoverRef.current?.contains(target)) setNotifPopupOpen(false);
      if (!userPopoverRef.current?.contains(target)) setUserMenuOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [notifPopupOpen, userMenuOpen]);
  async function genererEcheances() {
    await api("echeances-versements/generer", { method: "POST", body: "{}" });
    await chargerRoute("versements");
  }

  if (!mounted) return null;

  if (!token || !user) {
    return (
      <>
        <Loader visible={loading} progress={progress} />
        <main className="login-screen">
          <svg className="login-watermark" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <defs><pattern id="login-zigzag-pattern" width="240" height="150" patternUnits="userSpaceOnUse"><path d="M28 30h72L52 75h78L66 120h98" /></pattern></defs>
            <rect width="100%" height="100%" fill="url(#login-zigzag-pattern)" />
          </svg>
          <div className="login-layout">
            <section className="login-hero">
              <div className="login-brand-row">
                <div className="login-brand-mark" aria-label="KOUECONSOLIDATED">
                  <svg viewBox="0 0 40 40" role="img" aria-hidden="true"><path d="M7 9h13L10 20h14L13 31h17" /></svg>
                </div>
                <div className="login-brand-copy">
                  <strong>KOUE MANAGER</strong>
                  <span>KOUECONSOLIDATED</span>
                </div>
              </div>
              <div className="login-copy">
                <span className="login-kicker">{t("loginKicker")}</span>
                <h1>{t("loginWelcome")}</h1>
                <p>{t("loginSubtitle")}</p>
              </div>
              <div className="login-feature-grid" aria-label={t("loginKicker")}>
                <article>
                  <span aria-hidden="true">◈</span>
                  <div><strong>{t("loginFeatureActivities")}</strong><small>{t("loginFeatureActivitiesDesc")}</small></div>
                </article>
                <article>
                  <span aria-hidden="true">↗</span>
                  <div><strong>{t("loginFeatureFinance")}</strong><small>{t("loginFeatureFinanceDesc")}</small></div>
                </article>
                <article>
                  <span aria-hidden="true">⇄</span>
                  <div><strong>{t("loginFeatureOffline")}</strong><small>{t("loginFeatureOfflineDesc")}</small></div>
                </article>
              </div>
            </section>
            <section className="login-panel" aria-labelledby="login-heading">
            <div className="login-card-head">
              <span className="secure-pill">{t("secureAccess")}</span>
              <div className="login-trust-points">
                <span><i aria-hidden="true">✓</i>{t("loginTrustProtected")}</span>
                <span><i aria-hidden="true">⌁</i>{t("loginTrustAccount")}</span>
                <span><i aria-hidden="true">↻</i>{t("loginTrustOffline")}</span>
              </div>
              <h2 id="login-heading">{t("loginHeading")}</h2>
              <p>{t("loginHelp")}</p>
            </div>
            <form className="form login-form" onSubmit={login}>
              {error && <div className="alert">{error}</div>}
              <label>
                {t("emailAddress")}
                <input name="identifiant" type="email" defaultValue="admin@kouemanager.local" autoComplete="email" required />
              </label>
              <label className="login-password-field">
                {t("password")}
                <input name="mot_de_passe" type={showLoginPassword ? "text" : "password"} defaultValue="Admin@1234" autoComplete="current-password" required />
                <button type="button" className="password-toggle" onClick={() => setShowLoginPassword(!showLoginPassword)} aria-label={t(showLoginPassword ? "hidePassword" : "showPassword")}>{showLoginPassword ? "🙈" : "👁️"}</button>
              </label>
              <button className="btn primary login-submit" type="submit" disabled={loginSubmitting} aria-busy={loginSubmitting}>
                {loginSubmitting && <span className="login-button-spinner" aria-hidden="true" />}
                <span>{loginSubmitting ? t("loginLoading") : t("signIn")}</span>
              </button>
              <div className="login-footnote"><span>Sanctum</span></div>
              <p className="login-offline-note">{t("offlineReady")}</p>
            </form>
            </section>
          </div>
        </main>
        <ThemePicker t={t} lang={lang} onLanguageChange={changeLanguage} loginMode />
      </>
    );
  }

  return (
    <>
      <Loader visible={loading} progress={progress} />
      <main className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""} ${mobileMenuOpen ? "mobile-menu-open" : ""}`}>
        <aside className="sidebar">
          <div className="brand"><img src="/logo-koue.svg" alt="" /><strong>KOUE</strong></div>
          <nav>
            {routes.filter(([key]) => canOpenRoute(key)).map(([key, label, icon]) => {
              const isUsersRoot = key === "utilisateurs";
              const isAccountingRoot = key === "comptabilite";
              const usersActive = route === "utilisateurs" || route === "roles" || route === "permissions";
              return (
              <div key={key} className={key === "infos" || isUsersRoot || isAccountingRoot ? "nav-item-with-popover" : undefined}>
                <button className={`${(route === key || (isUsersRoot && usersActive)) ? "active" : ""} ${(isUsersRoot || key === "infos") ? "nav-parent" : ""}`} onClick={() => {
                  if (isAccountingRoot) { setAccountingMenuOpen((value) => !value); return; }
                  if (isUsersRoot) {
                    setUsersMenuOpen((value) => !value);
                    return;
                  }
                  if (key === "infos") {
                    setInfoMenuOpen((value) => !value);
                    return;
                  }
                  openRoute(key);
                }} title={t(label)} aria-label={t(label)} aria-expanded={isUsersRoot ? usersMenuOpen : key === "infos" ? infoMenuOpen : isAccountingRoot ? accountingMenuOpen : undefined}><span>{icon}</span><span className="nav-label">{t(label as any)}</span>{(isUsersRoot || key === "infos" || isAccountingRoot) && <span className={`nav-chevron ${(isUsersRoot ? usersMenuOpen : key === "infos" ? infoMenuOpen : accountingMenuOpen) ? "is-open" : ""}`} aria-hidden="true" />}</button>
                {isAccountingRoot && accountingMenuOpen && <div className="subnav" role="menu" aria-label={t("accounting")}>
                  {([["plan-comptable", "chartOfAccounts"], ["budgets", "budgets"], ["rapports-financiers", "financialReports"]] as const).filter(([child]) => canOpenRoute(child)).map(([child, labelKey]) => <button type="button" key={child} className={route === child ? "active" : ""} onClick={() => { setAccountingMenuOpen(false); openRoute(child); }}>{t(labelKey)}</button>)}
                </div>}
                {isUsersRoot && usersMenuOpen && (
                  <div className="subnav" role="menu" aria-label={t("usersMenu")}>
                    <button type="button" className={route === "utilisateurs" ? "active" : ""} onClick={() => openRoute("utilisateurs")}>{t("users")}</button>
                    <button type="button" className={route === "roles" ? "active" : ""} onClick={() => openRoute("roles")}>{t("roles")}</button>
                    <button type="button" className={route === "permissions" ? "active" : ""} onClick={() => openRoute("permissions")}>{t("permissions")}</button>
                  </div>
                )}
                {key === "infos" && infoMenuOpen && (
                  <div className="subnav" role="menu" aria-label="Sous-menu Infos">
                    <button type="button" className={route === "info-plateforme" ? "active" : ""} onClick={() => { setRoute("info-plateforme"); setInfoMenuOpen(false); }}>{t("platform")}</button>
                    <button type="button" className={route === "info-compte" ? "active" : ""} onClick={() => { setRoute("info-compte"); setInfoMenuOpen(false); }}>{t("myAccount")}</button>
                  </div>
                )}
              </div>
            )})}
          </nav>
          <small>KOUECONSOLIDATED<br />Groupe multi-activités</small>
        </aside>
        <button className="sidebar-backdrop" type="button" aria-label="Fermer le menu" onClick={() => setMobileMenuOpen(false)} />
        <section className="main-area">
          <header className="topbar">
            <button className="icon-button menu-button" type="button" onClick={toggleNavigation} aria-label="Ouvrir ou fermer le menu" aria-expanded={mobileMenuOpen || !sidebarCollapsed}>☰</button>
            <label className="search platform-search">
              <span className="platform-search-logo" aria-hidden="true">
                {user?.plateforme?.image_url ? <img src={platformImageUrl(user.plateforme.image_url)} alt="" /> : <span>K</span>}
              </span>
              <input placeholder={t("search")} aria-label={t("search")} />
            </label>
            <div className="top-actions">
              <button className={`icon-button refresh-button${loading ? " is-refreshing" : ""}`} type="button" onClick={() => void chargerBase()} disabled={loading} title={t("refresh")} aria-label={t("refresh")}>
                <svg className="refresh-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2" /></svg>
              </button>
              <button className="icon-button" type="button" onClick={() => { if (!document.fullscreenElement) void document.documentElement.requestFullscreen(); else void document.exitFullscreen(); }} title="Plein écran">▦</button>
              <button
                className={`icon-button connection-status${isDisconnected ? " connection-offline" : " connection-online"}`}
                type="button"
                onClick={() => void toggleOfflineMode()}
                title={isDisconnected ? t("connectionOffline") : t("connectionOnline")}
                aria-label={isDisconnected ? t("connectionOffline") : t("connectionOnline")}
                aria-pressed={isDisconnected}
              >
                {isDisconnected ? "↯" : "⇄"}
              </button>
              <button className="icon-button" type="button" disabled={!offlineQueue.length} title={`${t("pendingOperations")}: ${offlineQueue.length}`} aria-label={`${t("pendingOperations")}: ${offlineQueue.length}`} onClick={async () => {
                if (!user) return;
                const conflict = offlineQueue.find((item) => item.status === "conflict");
                if (conflict) { await reviewOfflineConflict(conflict); return; }
                if (offlineMode) { void toggleOfflineMode(); return; }
                if (!connectionAvailable) {
                  showToast(t("connectionOffline"));
                  return;
                }
                await chargerBase(true);
              }}>⇧ {offlineQueue.length}</button>
              
              <div ref={notifPopoverRef} style={{ position: "relative" }}>
                <button className="badge-dot red" type="button" onClick={() => { setUserMenuOpen(false); setNotifPopupOpen((value) => !value); }} title="Notifications">{notifications.filter((item) => !item.lu).length}</button>
                {notifPopupOpen && (
                  <div className="dropdown-menu" style={{ position: "absolute", top: 35, right: 0, width: 300, background: "#1c2128", border: "1px solid #30363d", borderRadius: 8, padding: 15, zIndex: 1000, display: "flex", flexDirection: "column", gap: 10, boxShadow: "0 10px 25px rgba(0,0,0,0.5)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <h4 style={{ margin: 0, color: "#e6edf3", fontSize: 14 }}>{t("notifications")}</h4>
                    </div>
                    {notifications.length === 0 ? (
                      <p style={{ color: "#8b949e", fontSize: 13, margin: 0 }}>{t("noNotifications")}</p>
                    ) : (
                      <p style={{ color: "#8b949e", fontSize: 13, margin: 0 }}>Vous avez {notifications.length} notification(s).</p>
                    )}
                  </div>
                )}
              </div>

              <div ref={userPopoverRef} style={{ position: "relative" }}>
                <button className="icon-button" type="button" onClick={() => { setNotifPopupOpen(false); setUserMenuOpen((value) => !value); }} title={t("myAccount")}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                </button>
                {userMenuOpen && (
                  <div className="dropdown-menu" style={{ position: "absolute", top: 35, right: 0, width: 160, background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, padding: 8, zIndex: 1000, display: "flex", flexDirection: "column", gap: 5, boxShadow: "0 10px 25px rgba(0,0,0,0.5)" }}>
                    <button className="btn secondary" onClick={() => { setRoute("info-compte"); setUserMenuOpen(false); }}>{t("myAccount")}</button>
                    <button className="btn secondary" style={{ color: "var(--red)", borderColor: "var(--red)" }} onClick={handleLogout}>{t("logout")}</button>
                  </div>
                )}
              </div>
            </div>
          </header>
          {showConnectionSummary && (
            <div className={`connection-pulse-bar${isDisconnected ? " is-offline" : ""}`} role="status" aria-live="polite">
              <div className="connection-pulse-live"><span className="connection-pulse-dot" /><strong>Live</strong></div>
              <div className="connection-pulse-metric"><span aria-hidden="true">◷</span><span>{t("connectedFor")}</span><strong>{connectionSummary ? formatConnectionDuration(connectionSummary.minutes_since_connection + Math.floor(Math.max(0, connectionSummaryClock - connectionSummary.receivedAt) / 60_000), t) : "—"}</strong></div>
              <div className="connection-pulse-metric"><span aria-hidden="true">₣</span><span>{t("weeklyExpenses")}</span><strong>{connectionSummary ? money(connectionSummary.weekly_expenses) : "—"}</strong></div>
              <div className="connection-pulse-metric"><span aria-hidden="true">▣</span><span>{t("clientActivities")}</span><strong>{connectionSummary?.activities_total ?? "—"}</strong></div>
              <div className="connection-pulse-metric"><span aria-hidden="true">♙</span><span>{t("usersOnline")}</span><strong>{connectionSummary ? `${connectionSummary.connected_users} / ${connectionSummary.users_total}` : "—"}</strong></div>
            </div>
          )}
          <section className="content">{renderRoute()}</section>
        </section>
      </main>
      <ThemePicker t={t} lang={lang} onLanguageChange={changeLanguage} />
      {toast && <div className="confirm-toast" role="status" aria-live="polite">
        <svg className="confirm-toast-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="m7.5 12.2 3 3 6-6.2" /></svg>
        <span>{toast}</span>
      </div>}
    </>
  );

  function renderRoute() {
    if (!user) return null;
    if (!canOpenRoute(route)) return <PageTitle title={t("permissionDenied") as string} subtitle={t("permissionDeniedDescription") as string} />;
    const resume = dashboard.resume;

    if (route === "plan-comptable") {
      const accountClasses = ["all", "actif", "passif", "revenu", "depense"];
      const classForAccount = (item: CompteComptable) => item.classe === "capital" ? "passif" : item.classe;
      const filteredAccounts = comptesComptables.filter((item) => {
        const matchesClass = accountClassFilter === "all" || classForAccount(item) === accountClassFilter;
        const needle = accountSearch.trim().toLocaleLowerCase();
        return matchesClass && (!needle || `${item.code} ${item.nom}`.toLocaleLowerCase().includes(needle));
      });
      const activeAccountCount = comptesComptables.filter((item) => item.actif).length;
      const accountsWithBalance = comptesComptables.filter((item) => Number(item.solde ?? 0) !== 0).length;
      const accountClassRows = ([
        ["actif", t("accountAssets"), comptesComptables.filter((item) => classForAccount(item) === "actif").length],
        ["passif", t("accountLiabilities"), comptesComptables.filter((item) => classForAccount(item) === "passif").length],
        ["revenu", t("accountRevenues"), comptesComptables.filter((item) => classForAccount(item) === "revenu").length],
        ["depense", t("accountExpenses"), comptesComptables.filter((item) => classForAccount(item) === "depense").length],
      ] as const);
      const maxAccountClassCount = Math.max(1, ...accountClassRows.map((row) => row[2]));
      return <div className="chart-of-accounts-page">
        <div className="accounts-breadcrumb"><span>{t("home")}</span><b>›</b><span>{t("finance")}</span><b>›</b><span>{t("accounting")}</span><b>›</b><strong>{t("chartOfAccounts")}</strong></div>
        <div className="accounts-heading"><div><h1>{t("chartOfAccounts")}</h1><p>{t("chartOfAccountsSubtitle")}</p></div><div className="accounts-heading-actions"><button className="btn secondary" type="button" onClick={() => accountImportRef.current?.click()}><span aria-hidden="true">⇧</span>{t("importAccounts")}</button><input ref={accountImportRef} type="file" accept=".csv,text/csv" hidden onChange={(event) => void importerPlanComptable(event.target.files?.[0])} />{can("gerer-plan-comptable") && <button className="btn primary" type="button" onClick={() => { setEditingAccount(null); setAccountFormOpen((open) => !open); }}>＋ {t("newAccount")}</button>}</div></div>
        <section className="finance-stat-grid" aria-label={t("accountOverview")}>
          <Card label={t("accountsList")} value={comptesComptables.length} />
          <Card label={t("activeAccounts")} value={activeAccountCount} />
          <Card label={t("accountsWithBalance")} value={accountsWithBalance} />
          <Card label={t("balance")} value={money(comptesComptables.reduce((sum, item) => sum + Number(item.solde ?? 0), 0))} />
        </section>
        {!accountFormOpen && <section className="finance-detail-grid">
          <div className="finance-detail-panel"><div className="finance-detail-heading"><div><h2>{t("classDistribution")}</h2><p>{t("accountCount").replace("{{count}}", String(comptesComptables.length))}</p></div></div><div className="account-class-chart">{accountClassRows.map(([key, label, count]) => <div className="account-class-row" key={key}><span>{label}</span><div className="account-class-track"><i style={{ width: `${count / maxAccountClassCount * 100}%` }} /></div><strong>{count}</strong></div>)}</div></div>
          <div className="finance-detail-panel account-health-panel"><div className="finance-detail-heading"><div><h2>{t("accountOverview")}</h2><p>{t("chartOfAccountsSubtitle")}</p></div></div><div className="account-health-number">{comptesComptables.length ? Math.round(activeAccountCount / comptesComptables.length * 100) : 0}<small>%</small></div><div className="account-health-track"><i style={{ width: `${comptesComptables.length ? activeAccountCount / comptesComptables.length * 100 : 0}%` }} /></div><div className="account-health-foot"><span>{t("activeAccounts")}</span><strong>{activeAccountCount} / {comptesComptables.length}</strong></div></div>
        </section>}
        {accountFormOpen && can("gerer-plan-comptable") && <div className="finance-form-layout">
          <Panel title={t(editingAccount ? "editAccount" : "addAccount")}><form key={editingAccount?.id ?? "new-account"} className="form compact account-edit-form" onSubmit={sauvegarderCompte}>
            <input name="code" placeholder={t("accountCode")} required maxLength={30} defaultValue={editingAccount?.code} />
            <input name="nom" placeholder={t("accountName")} required defaultValue={editingAccount?.nom} />
            <select name="classe" defaultValue={editingAccount?.classe ?? "depense"}>{[["actif", "accountAsset"], ["passif", "accountLiability"], ["capital", "accountEquity"], ["revenu", "accountIncome"], ["depense", "accountExpense"]].map(([value, label]) => <option key={value} value={value}>{t(label as any)}</option>)}</select>
            <ReactSelect className="koue-multi-select account-category-select" classNamePrefix="koue-select" name="categorie_ids" aria-label={t("assignCategories")} isMulti isSearchable closeMenuOnSelect={false} placeholder={t("assignCategories")} noOptionsMessage={() => t("noData")} options={refs.categories_transactions.map((item) => ({ value: String(item.id), label: item.nom }))} defaultValue={editingAccount?.categories?.map((item) => ({ value: String(item.id), label: item.nom }))} />
            <input name="description" placeholder={t("description")} defaultValue={editingAccount?.description ?? ""} />
            <div className="finance-form-actions"><button className="btn primary" disabled={accountSubmitting} aria-busy={accountSubmitting}>{accountSubmitting && <span className="user-save-spinner" aria-hidden="true" />}{accountSubmitting ? t("saving") : t("save")}</button><button className="btn secondary" type="button" disabled={accountSubmitting} onClick={() => { setEditingAccount(null); setAccountFormOpen(false); }}>{t("cancel")}</button></div>
          </form></Panel>
          <aside className="finance-form-aside"><div className="finance-detail-heading"><div><h2>{t("classDistribution")}</h2><p>{t("accountCount").replace("{{count}}", String(comptesComptables.length))}</p></div></div><div className="account-class-chart">{accountClassRows.map(([key, label, count]) => <div className="account-class-row" key={key}><span>{label}</span><div className="account-class-track"><i style={{ width: `${count / maxAccountClassCount * 100}%` }} /></div><strong>{count}</strong></div>)}</div><div className="account-form-note"><strong>{activeAccountCount} / {comptesComptables.length}</strong><span>{t("activeAccounts")}</span></div></aside>
        </div>}
        <section className="accounts-table-panel"><div className="accounts-panel-head"><div><h2>{t("chartOfAccounts")}</h2><p>{t("accountCount").replace("{{count}}", String(filteredAccounts.length))}</p></div><div className="accounts-tools"><label className="accounts-search"><span aria-hidden="true">⌕</span><input value={accountSearch} onChange={(event) => setAccountSearch(event.target.value)} placeholder={t("searchAccounts")} aria-label={t("searchAccounts")} /></label><button className="accounts-icon-btn" type="button" title={t("exportAccounts")} onClick={() => { const csv = ["code,nom,classe,solde", ...filteredAccounts.map((item) => `${item.code},\"${item.nom.replaceAll("\"", "\"\"")}\",${item.classe},${item.solde ?? 0}`)].join("\n"); const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); link.download = "plan-comptable.csv"; link.click(); URL.revokeObjectURL(link.href); }}>↓</button></div></div>
          <div className="accounts-tabs" role="tablist">{accountClasses.map((value) => { const count = value === "all" ? comptesComptables.length : comptesComptables.filter((item) => classForAccount(item) === value).length; const label = value === "all" ? t("all") : value === "actif" ? t("accountAssets") : value === "passif" ? t("accountLiabilities") : value === "revenu" ? t("accountRevenues") : t("accountExpenses"); return <button role="tab" aria-selected={accountClassFilter === value} className={accountClassFilter === value ? "active" : ""} key={value} onClick={() => setAccountClassFilter(value)}>{label}<small>{count}</small></button>; })}</div>
          <div className="accounts-table-wrap"><table className="accounts-table"><thead><tr><th>{t("accountCode")}</th><th>{t("accountName")}</th><th>{t("status")}</th><th>{t("balance")}</th><th aria-label={t("actions")} /></tr></thead><tbody>{filteredAccounts.map((item) => <tr key={item.id}><td className="account-code">{item.code}</td><td className="account-name">{item.nom}</td><td><span className={`account-status ${item.actif ? "is-active" : "is-inactive"}`}>{t(item.actif ? "userActive" : "userInactive")}</span></td><td className="account-balance">{money(item.solde ?? 0)}</td><td className="account-row-actions">{can("gerer-plan-comptable") && <><IconButton icon="edit" label={t("edit")} tone="warning" onClick={() => { setEditingAccount(item); setAccountFormOpen(true); }} /><IconButton icon="delete" label={t("delete")} tone="danger" onClick={() => void deleteAccountingRecord("comptabilite/plan", item.id)} /></>}</td></tr>)}{!filteredAccounts.length && <tr><td className="accounts-empty" colSpan={5}>{t("noData")}</td></tr>}</tbody></table></div>
        </section>
      </div>;
    }

    if (route === "budgets") {
      const filteredBudgets = budgets.filter((item) => (!budgetActivityFilter || String(item.activite_id ?? "") === budgetActivityFilter) && `${item.activite?.nom ?? ""} ${(item.categories ?? []).map((category) => category.nom).join(" ")} ${item.categorie?.nom ?? ""} ${item.compte?.nom ?? ""} ${item.libelle ?? ""}`.toLocaleLowerCase().includes(budgetSearch.trim().toLocaleLowerCase()));
      const planned = filteredBudgets.reduce((sum, item) => sum + Number(item.montant_prevu), 0);
      const spent = filteredBudgets.reduce((sum, item) => sum + Number(item.consomme ?? 0), 0);
      const remaining = planned - spent;
      return <div className="chart-of-accounts-page budget-page">
        <div className="accounts-breadcrumb"><span>{t("home")}</span><b>›</b><span>{t("finance")}</span><b>›</b><span>{t("accounting")}</span><b>›</b><strong>{t("budgets")}</strong></div>
        <div className="accounts-heading"><div><h1>{t("budgets")}</h1><p>{t("budgetsSubtitle")}</p></div>{can("gerer-budgets") && <button className="btn primary" type="button" onClick={() => { setEditingBudget(null); setBudgetFormOpen((open) => !open); }}>＋ {t("addBudget")}</button>}</div>
        {budgetFormOpen && can("gerer-budgets") && <div className="finance-form-layout">
          <Panel title={t(editingBudget ? "editBudget" : "addBudget")}><form key={editingBudget?.id ?? "new-budget"} className="form compact account-edit-form" onSubmit={sauvegarderBudget}>
            <input name="annee" type="number" defaultValue={editingBudget?.annee ?? financeFilters.annee} required />
            <select name="mois" defaultValue={editingBudget?.mois ?? ""}><option value="">{t("allMonths")}</option>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{t(`month${i + 1}`)}</option>)}</select>
            <select name="activite_id" defaultValue={editingBudget?.activite_id ?? ""}><option value="">{t("allActivities")}</option>{refs.activites.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}</select>
            <ReactSelect className="koue-multi-select account-category-select" classNamePrefix="koue-select" name="categorie_ids" aria-label={t("allCategories")} isMulti isSearchable closeMenuOnSelect={false} placeholder={t("allCategories")} noOptionsMessage={() => t("noData")} options={refs.categories_transactions.map((item) => ({ value: String(item.id), label: item.nom }))} defaultValue={(editingBudget?.categories?.length ? editingBudget.categories : editingBudget?.categorie ? [editingBudget.categorie] : []).map((item) => ({ value: String(item.id), label: item.nom }))} />
            <input name="montant_prevu" type="number" step="0.01" min="0.01" placeholder={t("plannedAmount")} required defaultValue={editingBudget?.montant_prevu} />
            <input name="libelle" placeholder={t("description")} defaultValue={editingBudget?.libelle ?? ""} />
            <div className="finance-form-actions"><button className="btn primary" disabled={budgetSubmitting} aria-busy={budgetSubmitting}>{budgetSubmitting && <span className="user-save-spinner" aria-hidden="true" />}{budgetSubmitting ? t("saving") : t("save")}</button><button className="btn secondary" type="button" disabled={budgetSubmitting} onClick={() => { setEditingBudget(null); setBudgetFormOpen(false); }}>{t("cancel")}</button></div>
          </form></Panel>
          <aside className="finance-form-aside"><div className="finance-detail-heading"><div><h2>{t("budgetProgress")}</h2><p>{t("budgetProgressSubtitle")}</p></div></div><div className="budget-form-total"><span>{t("plannedAmount")}</span><strong>{money(planned)}</strong></div>{filteredBudgets.length ? filteredBudgets.slice(0, 5).map((item) => { const ratio = Number(item.montant_prevu) > 0 ? Number(item.consomme ?? 0) / Number(item.montant_prevu) : 0; const categoryNames = item.categories?.map((category) => category.nom).join(", "); const label = item.activite?.nom ?? categoryNames ?? item.categorie?.nom ?? item.compte?.nom ?? item.libelle ?? t("budgetWithoutActivity"); return <div className="budget-form-chart-row" key={item.id}><div><strong>{label}</strong><span>{money(item.consomme ?? 0)} / {money(item.montant_prevu)}</span></div><div className="budget-form-chart-track"><i className={ratio >= 1 ? "is-over" : ""} style={{ width: `${Math.min(100, Math.max(0, ratio * 100))}%` }} /></div></div>; }) : <p className="finance-empty">{t("noFinancialData")}</p>}</aside>
        </div>}
        <div className="finance-stat-grid budget-summary-cards"><Card label={t("plannedAmount")} value={money(planned)} /><Card label={t("spent")} value={money(spent)} /><Card label={t("remaining")} value={money(remaining)} /><Card label={t("budgetUsage")} value={`${planned > 0 ? Math.round(spent / planned * 100) : 0}%`} /><Card label={t("budgetCount")} value={filteredBudgets.length} /><Card label={t("budgetAlerts")} value={filteredBudgets.filter((item) => Number(item.montant_prevu) > 0 && Number(item.consomme ?? 0) >= Number(item.montant_prevu) * .8).length} /></div>
        <section className="budget-overview-panel"><div className="accounts-panel-head"><div><h2>{t("budgetProgress")}</h2><p>{t("budgetProgressSubtitle")}</p></div><form className="budget-filters" onSubmit={(event) => { event.preventDefault(); void chargerRoute("budgets"); }}><input aria-label={t("year")} type="number" value={financeFilters.annee} onChange={(event) => setFinanceFilters((f) => ({ ...f, annee: event.target.value }))} /><select aria-label={t("month")} value={financeFilters.mois} onChange={(event) => setFinanceFilters((f) => ({ ...f, mois: event.target.value }))}><option value="">{t("allMonths")}</option>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{t(`month${i + 1}`)}</option>)}</select><button className="btn secondary">{t("filter")}</button></form></div>
          <div className="budget-progress-list">{filteredBudgets.map((item) => { const ratio = Number(item.montant_prevu) > 0 ? Number(item.consomme ?? 0) / Number(item.montant_prevu) : 0; const used = Math.min(20, Math.round(Math.min(1, ratio) * 20)); const categoryLabel = item.categories?.length ? item.categories.map((category) => category.nom).join(", ") : item.categorie?.nom; const label = item.activite?.nom ?? item.compte?.nom ?? categoryLabel ?? item.libelle ?? t("budgetWithoutActivity"); return <div className="budget-progress-row" key={item.id}><div className="budget-progress-heading"><strong>{label} · {item.mois ? t(`month${item.mois}`) : t("allMonths")} {item.annee}</strong><span>{Math.round(ratio * 100)}% · {money(item.consomme ?? 0)} / {money(item.montant_prevu)}</span></div><div className="budget-segments" aria-label={`${Math.round(ratio * 100)}% ${t("budgetUsage")}`}>{Array.from({ length: 20 }, (_, index) => <span key={index} className={index < used ? (ratio > 1 ? "is-over" : "is-spent") : "is-free"} />)}</div></div>; })}</div>
          <div className="budget-legend"><span><i className="is-spent" />{t("spent")}</span><span><i className="is-free" />{t("remaining")}</span><span><i className="is-over" />{t("overBudget")}</span></div>
        </section>
        <section className="accounts-table-panel budget-recent-panel"><div className="accounts-panel-head"><div><h2>{t("recentBudgets")}</h2><p>{t("budgetRecentSubtitle")}</p></div><div className="accounts-tools"><label className="accounts-search"><span aria-hidden="true">⌕</span><input value={budgetSearch} onChange={(event) => setBudgetSearch(event.target.value)} placeholder={t("filterBudgets")} /></label><select aria-label={t("activity")} value={budgetActivityFilter} onChange={(event) => setBudgetActivityFilter(event.target.value)}><option value="">{t("allActivities")}</option>{refs.activites.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}</select><button className="accounts-icon-btn" type="button" title={t("exportBudgets")} onClick={() => { const csv = ["periode,activite,categorie,prevu,depense,solde", ...filteredBudgets.map((item) => `${item.annee}-${item.mois ?? "annuel"},\"${item.activite?.nom ?? ""}\",\"${item.categorie?.nom ?? item.compte?.nom ?? ""}\",${item.montant_prevu},${item.consomme ?? 0},${item.solde ?? 0}`)].join("\n"); const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); link.download = "budgets.csv"; link.click(); URL.revokeObjectURL(link.href); }}>↓</button></div></div><Table loading={loading} heads={[t("period"), t("activity"), t("category"), t("plannedAmount"), t("spent"), t("remaining"), t("actions")]} rows={filteredBudgets.map((item) => [`${item.mois ? t(`month${item.mois}`) : t("allMonths")} ${item.annee}`, item.activite?.nom ?? "—", item.categorie?.nom ?? item.compte?.nom ?? "—", money(item.montant_prevu), money(item.consomme ?? 0), money(item.solde ?? 0), can("gerer-budgets") ? <ActionGroup key={item.id}><IconButton icon="edit" label={t("edit")} tone="warning" onClick={() => { setEditingBudget(item); setBudgetFormOpen(true); }} /><IconButton icon="delete" label={t("delete")} tone="danger" onClick={() => void deleteAccountingRecord("comptabilite/budgets", item.id)} /></ActionGroup> : "-"])} /></section>
      </div>;
    }

    if (route === "rapports-financiers") {
      const monthlyRows = rapportFinancier?.mensuel ?? [];
      const maxMonthlyValue = Math.max(1, ...monthlyRows.flatMap((row) => [row.revenus, row.depenses]));
      const topActivity = [...(rapportFinancier?.activites ?? [])].sort((a, b) => (b.revenus - b.depenses) - (a.revenus - a.depenses))[0];
      const expenseShare = (rapportFinancier?.totaux.revenus ?? 0) > 0 ? Math.round((rapportFinancier?.totaux.depenses ?? 0) / (rapportFinancier?.totaux.revenus ?? 1) * 100) : 0;
      return <div className="financial-reports-page">
      <PageTitle title={t("financialReports")} subtitle={t("financialReportsSubtitle")} />
      <form className="filter-row finance-report-filters" onSubmit={(event) => { event.preventDefault(); void chargerRapportFinancier(); }}><input aria-label={t("year")} type="number" value={financeFilters.annee} onChange={(event) => setFinanceFilters((f) => ({ ...f, annee: event.target.value }))} /><select aria-label={t("month")} value={financeFilters.mois} onChange={(event) => setFinanceFilters((f) => ({ ...f, mois: event.target.value }))}><option value="">{t("allMonths")}</option>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{t(`month${i + 1}`)}</option>)}</select><select aria-label={t("activity")} value={financeFilters.activite_id} onChange={(event) => setFinanceFilters((f) => ({ ...f, activite_id: event.target.value }))}><option value="">{t("allActivities")}</option>{refs.activites.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}</select><select aria-label={t("user")} value={financeFilters.utilisateur_id} onChange={(event) => setFinanceFilters((f) => ({ ...f, utilisateur_id: event.target.value }))}><option value="">{t("allUsers")}</option>{refs.utilisateurs.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}</select><button className="btn primary">{t("filter")}</button></form>
      <div className="finance-stat-grid"><Card label={t("income")} value={money(rapportFinancier?.totaux.revenus)} /><Card label={t("decaissements")} value={money(rapportFinancier?.totaux.depenses)} /><Card label={t("result")} value={money(rapportFinancier?.totaux.resultat)} /><Card label={t("transactions")} value={rapportFinancier?.totaux.transactions ?? 0} /><Card label={t("expenseRatio")} value={`${expenseShare}%`} /><Card label={t("reportActivityCount")} value={rapportFinancier?.activites.length ?? 0} /></div>
      <section className="finance-detail-grid report-chart-grid"><div className="finance-detail-panel report-monthly-panel"><div className="finance-detail-heading"><div><h2>{t("monthlyTrend")}</h2><p>{t("incomeExpenseComparison")}</p></div></div>{monthlyRows.length ? <div className="finance-bars">{monthlyRows.map((item) => <div className="finance-bar-item" key={item.periode}><span>{item.periode}</span><div><i title={t("income")} style={{ width: `${Math.max(2, item.revenus / maxMonthlyValue * 100)}%` }} /><b title={t("decaissements")} style={{ width: `${Math.max(2, item.depenses / maxMonthlyValue * 100)}%` }} /></div><small>{money(item.revenus - item.depenses)}</small></div>)}</div> : <p className="finance-empty">{t("noFinancialData")}</p>}<div className="budget-legend"><span><i className="is-spent" />{t("income")}</span><span><i className="is-over" />{t("decaissements")}</span></div></div>
        <div className="finance-detail-panel report-highlights-panel"><div className="finance-detail-heading"><div><h2>{t("reportHighlights")}</h2><p>{t("financialReportsSubtitle")}</p></div></div><div className="report-highlight-item"><span>{t("bestActivity")}</span><strong>{topActivity?.nom ?? "—"}</strong><small>{topActivity ? money(topActivity.revenus - topActivity.depenses) : t("noFinancialData")}</small></div><div className="report-highlight-item"><span>{t("transactions")}</span><strong>{rapportFinancier?.totaux.transactions ?? 0}</strong><small>{t("reportActivityCount")}: {rapportFinancier?.activites.length ?? 0}</small></div><div className="report-ratio-track"><i style={{ width: `${Math.min(100, expenseShare)}%` }} /></div><div className="account-health-foot"><span>{t("expenseRatio")}</span><strong>{expenseShare}%</strong></div></div></section>
      <Panel title={t("byActivity")}><Table loading={loading} heads={[t("activity"), t("income"), t("decaissements"), t("result")]} rows={(rapportFinancier?.activites ?? []).map((item) => [item.nom, money(item.revenus), money(item.depenses), money(item.revenus - item.depenses)])} /></Panel>
      <Panel title={t("byAccount")}><Table loading={loading} heads={[t("accountCode"), t("accountName"), t("income"), t("decaissements"), t("result")]} rows={(rapportFinancier?.comptes ?? []).map((item) => [item.code, item.nom, money(item.revenus), money(item.depenses), money(item.revenus - item.depenses)])} /></Panel>
      <Panel title={t("byUser")}><Table loading={loading} heads={[t("user"), t("transactions"), t("income"), t("decaissements")]} rows={(rapportFinancier?.utilisateurs ?? []).map((item) => [item.nom, item.nombre, money(item.revenus), money(item.depenses)])} /></Panel>
      </div>;
    }

    if (route === "tableau-bord") {
      return <>
        <PageTitle title={t("dashboard")} subtitle={t("dashboardSubtitle")} />
        <div className="cards">
          <Card label={t("activitiesCount")} value={resume?.activites ?? 0} />
          <Card label={t("income")} value={money(resume?.revenus)} />
          <Card label={t("decaissements")} value={money(resume?.decaissements)} />
          <Card label={t("result")} value={money(resume?.resultat)} />
          <Card label={t("inventoryValue")} value={money(resume?.inventaire)} />
        </div>
        <ChartGrid graphiques={dashboard.graphiques ?? []} compact />
        <Grid>
          <Panel title={t("recentActivities")}>
            <Table
                  loading={loading}
                  heads={["Code", t("activities"), "Type", t("installments"), "Statut"]} rows={(dashboard.activites ?? []).map((a) => [a.code, a.nom, a.type_activite?.nom ?? "-", money(a.montant_versement), pill(a.statut)])} />
          </Panel>
          <Panel title={t("recentDeadlines")}>
            <Table
                  loading={loading}
                  heads={[t("activities"), "Période", "Attendu", "Payé", "Statut"]} rows={(dashboard.echeances ?? []).map((e) => [e.activite?.code ?? "-", `${date(e.debut_periode)} - ${date(e.fin_periode)}`, money(e.montant_attendu), money(e.montant_paye), pill(e.statut)])} />
          </Panel>
        </Grid>
      </>;
    }

    if (route === "vue-ensemble") {
      return <>
        <PageTitle title={t("overview")} subtitle={t("overviewDesc")} />
        <ChartFiltersBar filters={chartFiltersDraft} activites={refs.activites} onChange={setChartFiltersDraft} onApply={() => void appliquerFiltresGraphiques()} t={t} loading={loading} />
        <ChartGrid graphiques={vueEnsemble} />
      </>;
    }

    if (route === "activites") {
      return <>
        <PageTitle title={t("activities")} subtitle={t("activitiesSubtitle")} />
        <Grid>
          <Panel title={t("newActivity") ?? "Nouvelle activité"}>
            <form key={editingActivity?.id ?? "new-activity"} className="form compact" onSubmit={submitActivite}>
              <Select name="type_activite_id" label="Type" items={refs.types_activites} loading={loading} defaultValue={editingActivity?.type_activite_id ? String(editingActivity.type_activite_id) : undefined} />
              <Select name="gerant_utilisateur_id" label="Gérant assigné" items={refs.utilisateurs} optional loading={loading} />
              <input name="code" placeholder="Code" required defaultValue={editingActivity?.code ?? ""} />
              <input name="nom" placeholder="Nom de l’activité" required />
              <input name="montant_versement" type="number" placeholder="Versement attendu" defaultValue={editingActivity?.montant_versement ?? 0} />
              <input name="date_demarrage" type="date" defaultValue={editingActivity?.date_demarrage?.slice(0, 10) ?? new Date().toISOString().slice(0, 10)} />
              <OptionSelect name="statut" label="Statut" defaultValue="actif" items={[{ value: "actif", label: "Actif" }, { value: "en_pause", label: "En pause" }, { value: "cede", label: "Cédé" }, { value: "cloture", label: "Clôturé" }]} loading={loading} />
              <textarea name="attributs" placeholder='Ecrire un commentaire......' />
              <button className="btn primary" disabled={recordSubmitting}>{recordSubmitting && <span className="user-save-spinner" aria-hidden="true" />}{recordSubmitting ? t("saving") : editingActivity ? t("saveChanges") : t("save")}</button>
            </form>
          </Panel>
          <Panel title={t("activitiesList") ?? "Liste"}>
            <Table
                  loading={loading}
                  heads={["Code", "Nom", "Type", "Gérant", t("installments"), t("paymentDays"), "Statut"]} rows={activites.map((a) => [a.code, a.nom, a.type_activite?.nom ?? "-", a.gerant?.nom ?? "-", money(a.montant_versement), a.jours_versement?.length ? a.jours_versement.map((day) => t(day)).join(", ") : t("noDaysSelected"), pill(a.statut)])} />
          </Panel>
          <Panel title={t("actions")}>
            <Table loading={loading} heads={["Code", "Nom", t("actions")]} rows={activites.map((a) => [a.code, a.nom, can("gerer-les-activites") ? <ActionGroup key={a.id}><IconButton icon="edit" label={t("edit")} tone="warning" onClick={() => setEditingActivity(a)} /><IconButton icon="delete" label={t("delete")} tone="danger" onClick={() => void deleteRecord("activites", a.id)} /></ActionGroup> : "-"])} />
          </Panel>
        </Grid>
      </>;
    }

    if (route === "versements") {
      return <>
        <PageTitle title={t("installments")} subtitle={t("installmentsSubtitle")} action={<button className="btn gold" onClick={genererEcheances}>Générer la semaine</button>} />
        <Grid>
          <Panel title="Nouveau versement">
            <form key={editingTransaction?.id ?? "new-revenue"} className="form compact" onSubmit={(e) => submitTransaction(e, "revenu")}>
              <Select name="activite_id" label="Activité" items={refs.activites} loading={loading} />
              <Select name="categorie_id" label="Catégorie" items={refs.categories_transactions.filter((c) => c.nature === "revenu")} loading={loading} />
              <Select name="echeance_id" label="Échéance liée" items={echeances.map((e) => ({ id: e.id, nom: `${e.activite?.code ?? "Activité"} · ${date(e.debut_periode)}` }))} optional loading={loading} />
              <input name="montant" type="number" placeholder="Montant" required defaultValue={editingTransaction?.montant ?? ""} />
              <input name="date_transaction" type="date" defaultValue={editingTransaction?.date_transaction?.slice(0, 10) ?? new Date().toISOString().slice(0, 10)} />
              <PaymentSelect loading={loading} />
              <input name="justificatif" type="file" accept=".jpg,.jpeg,.png,.pdf" />
              <textarea name="note" placeholder="Note ou référence du reçu" />
              <button className="btn primary" disabled={recordSubmitting}>{recordSubmitting && <span className="user-save-spinner" />}{recordSubmitting ? t("saving") : editingTransaction ? t("saveChanges") : t("save")}</button>
              {editingTransaction && <button className="btn" type="button" onClick={() => setEditingTransaction(null)}>{t("cancel")}</button>}
            </form>
          </Panel>
          <Panel title={t("deadlines")}>
            <h4>{t("history")}</h4>
            <Table loading={loading} heads={["Date", t("activities"), "Montant", t("actions")]} rows={transactions.map((trx) => [date(trx.date_transaction), trx.activite?.nom ?? "-", money(trx.montant), can("gerer-les-transactions") ? <ActionGroup key={trx.id}><IconButton icon="edit" label={t("edit")} tone="warning" onClick={() => setEditingTransaction(trx)} /><IconButton icon="delete" label={t("delete")} tone="danger" onClick={() => void deleteRecord("transactions", trx.id)} /></ActionGroup> : "-"])} />
            <Table
                  loading={loading}
                  heads={[t("activities"), "Période", "Attendu", "Payé", "Statut"]} rows={echeances.map((e) => [e.activite?.nom ?? "-", `${date(e.debut_periode)} - ${date(e.fin_periode)}`, money(e.montant_attendu), money(e.montant_paye), pill(e.statut)])} />
          </Panel>
        </Grid>
      </>;
    }

    if (route === "depenses") {
      return <>
        <PageTitle title={t("expenses")} subtitle={t("expensesSubtitle")} />
        <Grid>
          <Panel title="Nouvelle dépense">
            <form key={editingTransaction?.id ?? "new-expense"} className="form compact" onSubmit={(e) => submitTransaction(e, "decaissement")}>
              <Select name="activite_id" label="Activité" items={refs.activites} loading={loading} />
              <Select name="categorie_id" label="Catégorie" items={refs.categories_transactions.filter((c) => c.nature === "decaissement")} loading={loading} />
              <input name="montant" type="number" placeholder="Montant" required defaultValue={editingTransaction?.montant ?? ""} />
              <input name="date_transaction" type="date" defaultValue={editingTransaction?.date_transaction?.slice(0, 10) ?? new Date().toISOString().slice(0, 10)} />
              <PaymentSelect loading={loading} />
              <input name="justificatif" type="file" accept=".jpg,.jpeg,.png,.pdf" />
              <textarea name="note" placeholder="Motif, fournisseur ou commentaire" />
              <button className="btn primary" disabled={recordSubmitting}>{recordSubmitting && <span className="user-save-spinner" />}{recordSubmitting ? t("saving") : editingTransaction ? t("saveChanges") : t("save")}</button>
              {editingTransaction && <button className="btn" type="button" onClick={() => setEditingTransaction(null)}>{t("cancel")}</button>}
            </form>
          </Panel>
          <Panel title={t("history")}>
            <Table loading={loading} heads={["Date", t("activities"), "Montant", t("actions")]} rows={transactions.map((trx) => [date(trx.date_transaction), trx.activite?.nom ?? "-", money(trx.montant), can("gerer-les-transactions") ? <ActionGroup key={`manage-${trx.id}`}><IconButton icon="edit" label={t("edit")} tone="warning" onClick={() => setEditingTransaction(trx)} /><IconButton icon="delete" label={t("delete")} tone="danger" onClick={() => void deleteRecord("transactions", trx.id)} /></ActionGroup> : "-"])} />
            <Table
                  loading={loading}
                  heads={["Date", t("activities"), "Catégorie", "Montant", "Statut", "Actions"]} rows={transactions.map((trx) => [date(trx.date_transaction), trx.activite?.nom ?? "-", trx.categorie?.nom ?? "-", money(trx.montant), pill(trx.statut_validation ?? "valide", t(trx.statut_validation ?? "valide")), trx.statut_validation === "en_attente" ? (can("valider-des-transactions") && !isDisconnected ? <ActionGroup key={trx.id}><button onClick={() => void validerTransaction(trx.id, "valide")}>Valider</button><button onClick={() => void validerTransaction(trx.id, "rejete")}>Rejeter</button></ActionGroup> : pill("en_attente", t("en_attente"))) : trx.mode_paiement])} />
          </Panel>
        </Grid>
      </>;
    }

    if (route === "inventaire") {
      const lowStockCount = articles.filter((article) => article.seuil_alerte !== null && article.seuil_alerte !== undefined && Number(article.quantite) <= Number(article.seuil_alerte)).length;
      const totalInventoryValue = articles.reduce((total, article) => total + Number(article.quantite) * Number(article.valeur_unitaire), 0);
      return <>
        <PageTitle title={t("inventory")} subtitle={t("inventorySubtitle")} />
        <div className="cards inventory-summary-cards">
          <Card label={t("articles")} value={articles.length} />
          <Card label={t("lowStock")} value={lowStockCount} />
          <Card label={t("inventoryValue")} value={money(totalInventoryValue)} />
        </div>
        <div className="inventory-management-grid">
          <Panel title={editingArticle ? t("editArticle") : t("newArticle")}>
            {can("gerer-l-inventaire") ? <form key={editingArticle?.id ?? "new-article"} className="form compact inventory-form-grid" onSubmit={submitArticle}>
              <Select name="activite_id" label={t("activity")} items={refs.activites} loading={loading} defaultValue={editingArticle?.activite_id ? String(editingArticle.activite_id) : undefined} />
              <input name="nom" aria-label={t("articleName")} placeholder={t("articleName")} required defaultValue={editingArticle?.nom ?? ""} />
              <OptionSelect name="type_article" label={t("itemType")} defaultValue={editingArticle?.type_article ?? "bien_durable"} items={[{ value: "bien_durable", label: t("durableGood") }, { value: "stock_consommable", label: t("consumableStock") }, { value: "cheptel", label: t("livestock") }]} loading={loading} />
              <input name="quantite" type="number" min="0" step="0.01" aria-label={t("quantity")} placeholder={t("quantity")} defaultValue={editingArticle?.quantite ?? 1} required />
              <input name="unite" aria-label={t("unit")} placeholder={t("unit")} defaultValue={editingArticle?.unite ?? "unite"} required />
              <input name="valeur_unitaire" type="number" min="0" step="0.01" aria-label={t("unitValue")} placeholder={t("unitValue")} defaultValue={editingArticle?.valeur_unitaire ?? 0} />
              <input name="seuil_alerte" type="number" min="0" step="0.01" aria-label={t("alertThreshold")} placeholder={t("alertThreshold")} defaultValue={editingArticle?.seuil_alerte ?? ""} />
              <div className="inventory-form-actions">
                <button className="btn primary" disabled={recordSubmitting}>{recordSubmitting && <span className="user-save-spinner" />}{recordSubmitting ? t("saving") : editingArticle ? t("saveChanges") : t("save")}</button>
                {editingArticle && <button className="btn secondary" type="button" onClick={() => setEditingArticle(null)}>{t("cancel")}</button>}
              </div>
            </form> : <p className="settings-empty">{t("permissionDenied")}</p>}
          </Panel>
          <Panel title={t("stockMovement")}>
            {can("gerer-l-inventaire") ? <form className="form compact inventory-form-grid" onSubmit={submitMouvementArticle}>
              <Select name="article_id" label={t("article")} items={articles} loading={loading} />
              <OptionSelect name="type_mouvement" label={t("movementType")} defaultValue="entree" items={[{ value: "entree", label: t("movementEntry") }, { value: "sortie", label: t("movementExit") }, { value: "ajustement", label: t("movementAdjustment") }]} loading={loading} />
              <input name="quantite" type="number" min="0.01" step="0.01" aria-label={t("quantity")} placeholder={t("quantity")} required />
              <input name="motif" aria-label={t("reason")} placeholder={t("reason")} required />
              <input name="date_mouvement" type="date" aria-label={t("movementDate")} defaultValue={new Date().toISOString().slice(0, 10)} />
              <div className="inventory-form-actions"><button className="btn primary" disabled={recordSubmitting}>{recordSubmitting && <span className="user-save-spinner" />}{recordSubmitting ? t("saving") : t("save")}</button></div>
            </form> : <p className="settings-empty">{t("permissionDenied")}</p>}
          </Panel>
        </div>
        <Panel title={t("articles")}>
          <Table
            loading={loading}
            heads={[t("activity"), t("articleName"), t("itemType"), t("quantity"), t("alertThreshold"), t("total"), t("actions")]}
            rows={articles.map((article) => [article.activite?.nom ?? "-", article.nom, pill(article.type_article, t(article.type_article)), `${article.quantite} ${article.unite}`, article.seuil_alerte ?? "-", money(Number(article.quantite) * Number(article.valeur_unitaire)), can("gerer-l-inventaire") ? <ActionGroup key={`inventory-actions-${article.id}`}><IconButton icon="edit" label={t("edit")} tone="warning" onClick={() => setEditingArticle(article)} /><IconButton icon="delete" label={t("delete")} tone="danger" onClick={() => void deleteRecord("inventaire", article.id)} /></ActionGroup> : "-"])} />
        </Panel>
      </>;
    }

    if (route === "rapports") {
      return <>
        <PageTitle title={t("reports")} subtitle={t("reportsSubtitle")} action={can("figer-les-rapports") ? <button className="btn gold" disabled={isDisconnected} onClick={() => void figerRapport()}>{t("freeze")}</button> : undefined} />
        <form className="filter-row" onSubmit={filtrerRapport}>
          <input name="debut" type="date" defaultValue={rapport?.periode?.debut ?? new Date().toISOString().slice(0, 10)} />
          <input name="fin" type="date" defaultValue={rapport?.periode?.fin ?? new Date().toISOString().slice(0, 10)} />
          <button className="btn primary">{t("filter")}</button>
        </form>
        <div className="filter-row">
          <button className="btn secondary" type="button" disabled={!rapport?.activites?.length} onClick={exporterRapportExcel}><ReportExportIcon format="excel" />{t("exportExcel")}</button>
          <button className="btn secondary" type="button" disabled={!rapport?.activites?.length} onClick={exporterRapportPdf}><ReportExportIcon format="pdf" />{t("exportPdf")}</button>
        </div>
        <div className="cards">
          <Card label={t("income")} value={money(rapport?.totaux?.revenus)} />
          <Card label={t("decaissements")} value={money(rapport?.totaux?.decaissements)} />
          <Card label={t("result")} value={money(rapport?.totaux?.resultat)} />
        </div>
        <Panel title={t("byActivity")}>
          <Table
                  loading={loading}
                  heads={["Code", t("activities"), "Type", t("income"), t("decaissements"), t("result")]} rows={(rapport?.activites ?? []).map((a) => [a.code, a.nom, a.type_activite ?? "-", money(a.revenus), money(a.decaissements), money(a.resultat)])} />
        </Panel>
        <Panel title={t("archivedReports")}>
          <Table loading={loading} heads={[t("start"), t("end"), t("actions")]} rows={rapportsArchives.map((snapshot) => [date(snapshot.periode_debut), date(snapshot.periode_fin), <button className="btn secondary" key={snapshot.id} type="button" onClick={() => setRapport(snapshot.donnees)}>{t("openReport")}</button>])} />
        </Panel>
      </>;
    }

    if (route === "types-activites") {
      return <>
        <PageTitle title={t("typeActivities")} subtitle={t("typeActivitiesSubtitle")} />
        <Grid>
          <Panel title={t("newType") ?? "Nouveau type"}>
            <form className="form compact" onSubmit={submitTypeActivite}>
              <input name="nom" placeholder="Nom du type" required />
              <input name="slug" placeholder="Slug optionnel" />
              <OptionSelect name="frequence_versement" label="Fréquence" defaultValue="aucun" items={[{ value: "aucun", label: "Aucun versement" }, { value: "journalier", label: "Journalier" }, { value: "hebdomadaire", label: "Hebdomadaire" }, { value: "mensuel", label: "Mensuel" }]} loading={loading} />
              <label className="check-row"><input name="a_versement_recurrent" type="checkbox" /> Versement récurrent</label>
              <input name="icone" placeholder="Icône ou code visuel" />
              <input name="couleur" placeholder="Couleur, ex. #0757a6" />
              <textarea name="schema_champs" placeholder={"Champs dynamiques, un par ligne\nplaque:texte\nnombre_tetes:nombre"} />
              <button className="btn primary">Enregistrer</button>
            </form>
          </Panel>
          <Panel title={t("configuredTypes") ?? "Types configurés"}>
            <Table
                  loading={loading}
                  heads={["Type", "Fréquence", "Versement", "Activités", "Statut"]} rows={typesActivites.map((t) => [t.nom, t.frequence_versement, t.a_versement_recurrent ? "Oui" : "Non", t.activites_count ?? 0, pill(t.actif ? "actif" : "inactif")])} />
          </Panel>
        </Grid>
      </>;
    }

    if (route === "utilisateurs") {
      return <>
        <PageTitle title={t("users")} subtitle={t("usersSubtitle")} />
        <Grid>
          <Panel title={editingUser ? t("userEditTitle") : t("newUser") ?? "Nouvel utilisateur"}>
            <form key={editingUser?.id ?? "new-user"} className="form compact" onSubmit={submitUtilisateur} noValidate>
              <Select name="role_id" label="Rôle" items={roles.length > 0 ? roles : refs.roles} loading={loading} defaultValue={editingUser?.role_id ? String(editingUser.role_id) : undefined} />
              <input name="nom" placeholder="Nom complet" defaultValue={editingUser?.nom ?? ""} />
              <input name="email" type="email" placeholder="Email" defaultValue={editingUser?.email ?? ""} />
              <div style={{ position: "relative" }}>
                <input name="mot_de_passe" type={showUserPassword ? "text" : "password"} placeholder={editingUser ? t("userNewPassword") : `${t("password")} (8 caractères minimum)`} minLength={8} required={!editingUser} style={{ width: "100%", paddingRight: "40px" }} />
                <button type="button" className="password-toggle" onClick={() => setShowUserPassword(!showUserPassword)} aria-label={showUserPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"} style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", border: "0", background: "none", cursor: "pointer", fontSize: "18px" }}>{showUserPassword ? "🙈" : "👁️"}</button>
              </div>
              <input name="telephone" placeholder="Téléphone" defaultValue={editingUser?.telephone ?? ""} />
              <OptionSelect name="statut" label={t("status")} defaultValue={editingUser?.statut ?? "actif"} items={[{ value: "actif", label: t("userActive") }, { value: "suspendu", label: t("userSuspended") }, { value: "desactive", label: t("userInactive") }]} loading={loading} />
              <button className="btn primary user-save-button" type="submit" disabled={userSubmitting} aria-busy={userSubmitting}>
                {userSubmitting && <span className="user-save-spinner" aria-hidden="true" />}
                {userSubmitting ? t("userSaving") : editingUser ? t("userSaveChanges") : t("save")}
              </button>
              {editingUser && <button className="btn" type="button" disabled={userSubmitting} onClick={() => setEditingUser(null)}>{t("userCancelEdit")}</button>}
            </form>
          </Panel>
          <Panel title="Liste des comptes">
            <Table
                  loading={loading}
                  heads={["Nom", "Email", "Rôle", "Téléphone", "Statut", t("userActions")]}
                  rows={utilisateurs.map((u) => [
                    u.nom,
                    u.email,
                    u.role?.nom ?? "-",
                    u.telephone ?? "-",
                    <UserStatusPill key={`user-status-${u.id}`} status={u.statut ?? "actif"} labels={{ active: t("userActive"), inactive: t("userInactive"), suspended: t("userSuspended") }} />,
                    <span className="icon-actions user-icon-actions" key={`user-actions-${u.id}`}>
                      <IconButton label={`${t("edit")} ${u.nom}`} icon="edit" onClick={() => setEditingUser(u)} />
                      <IconButton label={`${u.statut === "actif" ? t("userDisable") : t("userEnable")} ${u.nom}`} icon={u.statut === "actif" ? "deactivate" : "activate"} tone={u.statut === "actif" ? "warning" : "success"} onClick={() => void changerStatutUtilisateur(u)} />
                      {canDeleteUsers && <IconButton label={`${t("delete")} ${u.nom}`} icon="delete" tone="danger" onClick={() => void supprimerUtilisateur(u)} />}
                    </span>,
                  ])} />
          </Panel>
        </Grid>
      </>;
    }

    if (route === "roles") {
      return <>
        <PageTitle title={t("roles")} subtitle="Gestion des permissions" action={<button className="btn primary" onClick={() => setRoleDraft({ nom: "", description: "", permissions: [] })}>{t("addRole")}</button>} />
        
        {roleDraft && (
          <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.5)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
            <Panel title={roleDraft.id ? t("editRole") : t("addRole")} style={{ width: "100%", maxWidth: 600, maxHeight: "90vh", overflowY: "auto", position: "relative" }}>
              <button type="button" onClick={() => setRoleDraft(null)} style={{ position: "absolute", top: 20, right: 20, background: "none", border: "none", cursor: "pointer", fontSize: 20, color: "var(--text)" }}>✕</button>
              <form className="form" onSubmit={submitRole}>
                <div className="field-group">
                  <label>{t("roleName")}</label>
                  <input value={roleDraft.nom} onChange={e => setRoleDraft({...roleDraft, nom: e.target.value})} required />
                </div>
                <div className="field-group">
                  <label>{t("roleDescription")}</label>
                  <input value={roleDraft.description} onChange={e => setRoleDraft({...roleDraft, description: e.target.value})} />
                </div>
                
                <h4 style={{ marginTop: 20, marginBottom: 10 }}>{t("permissions")}</h4>
                <div className="permission-grid">
                  {permissions.map(p => (
                    <label key={p.id} className="permission-check">
                      <input 
                        type="checkbox" 
                        checked={roleDraft.permissions.includes(p.id)}
                        onChange={e => {
                          const newPerms = e.target.checked 
                            ? [...roleDraft.permissions, p.id] 
                            : roleDraft.permissions.filter(id => id !== p.id);
                          setRoleDraft({...roleDraft, permissions: newPerms});
                        }} 
                      />
                      <span>{p.nom}</span>
                    </label>
                  ))}
                </div>
                
                <div className="action-row" style={{ marginTop: 20 }}>
                  <button type="button" className="btn secondary" onClick={() => setRoleDraft(null)}>{t("cancel")}</button>
                  <button type="submit" className="btn primary">{t("save")}</button>
                </div>
              </form>
            </Panel>
          </div>
        )}

        <Panel title={t("roles")}>
          <Table
                  loading={loading}
                  heads={["Nom", "Description", "Permissions", "Actions"]} 
            rows={roles.map(r => [
              <strong>{r.nom}</strong>, 
              r.description ?? "-", 
              pill(String(r.permissions?.length ?? 0) + " permissions"),
              ["proprietaire", "super-admin-plateformes"].includes(r.slug ?? "") ? <span className="muted">Système</span> : (
                <div className="icon-actions">
                  <IconButton label={t("editRole")} onClick={() => setRoleDraft({ id: r.id, nom: r.nom, description: r.description ?? "", permissions: r.permissions?.map(p => p.id) ?? [] })} icon="edit" />
                  <IconButton label={t("delete")} tone="danger" onClick={() => void deleteRole(r)} icon="delete" />
                </div>
              )
            ])} 
          />
        </Panel>
      </>;
    }

    if (route === "permissions") {
      return <>
        <PageTitle title={t("permissions")} subtitle={t("permissionsSubtitle")} action={<button className="btn primary" onClick={() => setPermissionDraft({ nom: "", roles: [] })}>{t("addPermission")}</button>} />

        {permissionDraft && (
          <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.5)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
            <Panel title={permissionDraft.id ? t("editPermission") : t("addPermission")} style={{ width: "100%", maxWidth: 600, maxHeight: "90vh", overflowY: "auto", position: "relative" }}>
              <button type="button" onClick={() => setPermissionDraft(null)} style={{ position: "absolute", top: 20, right: 20, background: "none", border: "none", cursor: "pointer", fontSize: 20, color: "var(--text)" }}>x</button>
              <form className="form" onSubmit={submitPermission}>
                <div className="field-group">
                  <label>{t("permissionName")}</label>
                  <input value={permissionDraft.nom} onChange={e => setPermissionDraft({ ...permissionDraft, nom: e.target.value })} required />
                </div>

                <h4 style={{ marginTop: 20, marginBottom: 10 }}>{t("assignedRoles")}</h4>
                <div className="permission-grid">
                  {roles.map(r => (
                    <label key={r.id} className="permission-check">
                      <input
                        type="checkbox"
                        checked={permissionDraft.roles.includes(r.id)}
                        onChange={e => {
                          const newRoles = e.target.checked
                            ? [...permissionDraft.roles, r.id]
                            : permissionDraft.roles.filter(id => id !== r.id);
                          setPermissionDraft({ ...permissionDraft, roles: newRoles });
                        }}
                      />
                      <span>{r.nom}</span>
                    </label>
                  ))}
                </div>

                <div className="action-row" style={{ marginTop: 20 }}>
                  <button type="button" className="btn secondary" onClick={() => setPermissionDraft(null)}>{t("cancel")}</button>
                  <button type="submit" className="btn primary">{t("save")}</button>
                </div>
              </form>
            </Panel>
          </div>
        )}

        <Panel title={t("existingPermissions")}>
          <Table
                  loading={loading}
                  heads={["Nom", "Slug", t("roles"), "Actions"]}
            rows={permissions.map(p => [
              <strong>{p.nom}</strong>,
              p.slug ?? "-",
              pill(String(p.roles?.length ?? 0) + " " + t("roles").toLowerCase()),
              <div className="icon-actions">
                <IconButton label={t("editPermission")} onClick={() => setPermissionDraft({ id: p.id, nom: p.nom, roles: p.roles?.map(r => r.id) ?? [] })} icon="edit" />
                <IconButton label={t("delete")} tone="danger" onClick={() => void deletePermission(p)} icon="delete" />
              </div>
            ])}
          />
        </Panel>
      </>;
    }

    if (route === "notifications") {
      return <>
        <PageTitle title="Notifications" subtitle="Alertes de retard, stock et rapports." />
        <Panel title="Centre d'alertes">
          <Table
                  loading={loading}
                  heads={["Type", "Titre", "Message", "Statut", "Action"]} rows={notifications.map((n) => [pill(n.type_notification), n.titre, n.message, n.lu ? "Lue" : pill("en_attente"), n.lu ? "-" : <button className="btn mini" key={n.id} onClick={() => void marquerNotificationLue(n.id)}>Marquer lue</button>])} />
        </Panel>
      </>;
    }

    if (route === "audit") {
      return <>
        <PageTitle title="Journal d'audit" subtitle="Traçabilité des actions sensibles." />
        <Panel title="Dernières actions">
          <Table
                  loading={loading}
                  heads={["Date", "Utilisateur", "Action", "Entité", "IP"]} rows={auditLogs.map((log) => [log.created_at ? date(log.created_at) : "-", log.utilisateur?.nom ?? "-", log.action, `${log.entite}${log.entite_id ? ` #${log.entite_id}` : ""}`, log.adresse_ip ?? "-"])} />
        </Panel>
      </>;
    }

    if (route === "info-plateforme" || route === "infos") {
      const plateforme = user.plateforme ?? {};
      return <>
        <PageTitle title={t("platform")} subtitle={t("platformSubtitle")} />
        <div className="info-shell">
          <Panel title={t("platform")}>
            <div className="info-header">
              <div className="profile-avatar large">{plateforme.image_url ? <img src={platformImageUrl(plateforme.image_url)} alt={plateforme.nom ?? t("client")} /> : <span className="platform-logo-default" aria-label="KOUE">K</span>}</div>
              <div>
                <div className="mini-badge">{t("clientActive")}</div>
                <strong className="info-title">{plateforme.nom ?? t("client")}</strong>
                <span className="info-subtitle">{plateforme.slug ?? "-"}</span>
              </div>
              {can("gerer-les-plateformes") && <button className="btn secondary" type="button" onClick={() => setEditingPlatform((value) => !value)}>{editingPlatform ? t("cancel") : t("edit")}</button>}
            </div>

            {!editingPlatform ? (
              <div className="info-list">
                <div><label>{t("email")}</label><span>{plateforme.email_contact ?? "-"}</span></div>
                <div><label>{t("phone")}</label><span>{plateforme.telephone_contact ?? "-"}</span></div>
                <div><label>{t("address")}</label><span>{plateforme.adresse ?? "-"}</span></div>
                <div><label>{t("status")}</label><span>{plateforme.statut ? t(plateforme.statut) : "-"}</span></div>
              </div>
            ) : (
              <form className="info-form" onSubmit={(event) => { event.preventDefault(); void savePlatform(); }}>
                <label
                  className="logo-dropzone"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    const file = event.dataTransfer.files[0];
                    if (file) void uploadPlatformLogo(file);
                  }}
                >
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void uploadPlatformLogo(file);
                      event.currentTarget.value = "";
                    }}
                  />
                  <span className="logo-dropzone-preview">
                    {platformImagePreview ? <img src={platformImageUrl(platformImagePreview)} alt={t("platformLogo")} /> : <span className="platform-logo-default" aria-label="KOUE">K</span>}
                  </span>
                  <span><strong>{t("platformLogo")}</strong><small>{t("dropLogo")}</small></span>
                </label>
                <div className="field-grid">
                  <label className="field-group"><span>{t("name")}</span><input value={platformForm.nom} onChange={(event) => setPlatformForm((prev) => ({ ...prev, nom: event.target.value }))} /></label>
                  <label className="field-group"><span>{t("slug")}</span><input value={platformForm.slug} onChange={(event) => setPlatformForm((prev) => ({ ...prev, slug: event.target.value }))} /></label>
                  <label className="field-group"><span>{t("email")}</span><input type="email" value={platformForm.email_contact} onChange={(event) => setPlatformForm((prev) => ({ ...prev, email_contact: event.target.value }))} /></label>
                  <label className="field-group"><span>{t("phone")}</span><input value={platformForm.telephone_contact} onChange={(event) => setPlatformForm((prev) => ({ ...prev, telephone_contact: event.target.value }))} /></label>
                  <label className="field-group full"><span>{t("address")}</span><input value={platformForm.adresse} onChange={(event) => setPlatformForm((prev) => ({ ...prev, adresse: event.target.value }))} /></label>
                </div>
                <div className="action-row">
                  <button className="btn primary user-save-button" type="submit" disabled={platformSaving} aria-busy={platformSaving}>
                    {platformSaving && <span className="user-save-spinner" aria-hidden="true" />}{platformSaving ? t("userSaving") : t("save")}
                  </button>
                </div>
              </form>
            )}
          </Panel>
          <Panel title={t("activityPaymentDays")}>
            <div className="client-activity-schedule-intro">
              <span className="client-schedule-icon" aria-hidden="true">◷</span>
              <p>{t("clientActivityDaysSubtitle")}</p>
              <strong>{clientPaymentActivities.length}</strong>
            </div>
            {clientPaymentActivities.length ? <div className="client-activity-schedule-list">
              {clientPaymentActivities.map((activity, index) => {
                const days = PAYMENT_WEEKDAYS.filter((day) => activity.jours_versement?.includes(day));
                return <article className="client-activity-schedule-card" key={activity.id} style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
                  <div className="client-activity-schedule-top">
                    <span className="client-activity-schedule-mark">{activity.nom.trim().charAt(0).toUpperCase() || "A"}</span>
                    <div className="client-activity-schedule-name"><strong>{activity.nom}</strong><small>{activity.code}</small></div>
                    <span className="client-activity-schedule-count">{days.length}/7</span>
                  </div>
                  <div className="client-activity-day-chips">
                    {days.length ? days.map((day) => <span key={day}>{t(day)}</span>) : <span className="empty">{t("noDaysSelected")}</span>}
                  </div>
                </article>;
              })}
            </div> : <div className="client-activity-schedule-empty"><span>◷</span><strong>{isDisconnected ? t("offlineSchedulesUnavailable") : t("noActivities")}</strong><p>{t("clientActivityDaysSubtitle")}</p></div>}
          </Panel>
        </div>
      </>;
    }

    if (route === "info-compte") {
      return <>
        <PageTitle title="Mon compte" subtitle="Informations de votre profil et accès." />
        <div className="info-shell">
          <Panel title="Profil">
            <div className="info-header">
              <div className="profile-avatar">{user.nom?.charAt(0)?.toUpperCase() ?? "U"}</div>
              <div>
                <div className="mini-badge">Compte utilisateur</div>
                <strong className="info-title">{user.nom}</strong>
                <span className="info-subtitle">{user.email}</span>
              </div>
              <button className="btn secondary" type="button" onClick={() => setEditingProfile((value) => !value)}>{editingProfile ? "Annuler" : "Modifier"}</button>
            </div>

            {!editingProfile ? (
              <div className="info-list">
                <div><label>Nom</label><span>{user.nom}</span></div>
                <div><label>Email</label><span>{user.email}</span></div>
                <div><label>Téléphone</label><span>{user.telephone ?? "-"}</span></div>
                <div><label>Rôle</label><span>{user.role?.nom ?? "Utilisateur"}</span></div>
              </div>
            ) : (
              <form className="info-form" onSubmit={(event) => { event.preventDefault(); void saveProfile(); }}>
                <div className="field-grid">
                  <label className="field-group"><span>Nom</span><input value={profileForm.nom} onChange={(event) => setProfileForm((prev) => ({ ...prev, nom: event.target.value }))} /></label>
                  <label className="field-group"><span>Email</span><input type="email" value={profileForm.email} onChange={(event) => setProfileForm((prev) => ({ ...prev, email: event.target.value }))} /></label>
                  <label className="field-group"><span>Téléphone</span><input value={profileForm.telephone} onChange={(event) => setProfileForm((prev) => ({ ...prev, telephone: event.target.value }))} /></label>
                  <label className="field-group"><span>Statut</span>
                    <ReactSelect
                      className="koue-multi-select"
                      classNamePrefix="koue-select"
                      isMulti
                      closeMenuOnSelect={false}
                      hideSelectedOptions={false}
                      options={[{ value: "actif", label: "Actif" }, { value: "suspendu", label: "Suspendu" }, { value: "desactive", label: "Désactivé" }]}
                      value={profileForm.statut.split(",").filter(Boolean).map((value) => ({ value, label: value }))}
                      onChange={(items) => setProfileForm((prev) => ({ ...prev, statut: items.map((item) => item.value).join(",") }))}
                    />
                  </label>
                </div>
                <div className="action-row">
                  <button className="btn primary" type="submit">Enregistrer</button>
                </div>
              </form>
            )}
          </Panel>

          <Panel title="Sécurité et accès">
            <div className="info-list">
              <div><label>Rôle</label><span>{user.role?.nom ?? "Utilisateur"}</span></div>
              <div><label>Dernière connexion</label><span>{user.derniere_connexion ? date(user.derniere_connexion) : "-"}</span></div>
              <div><label>{t("client")}</label><span>{user.plateforme?.nom ?? "-"}</span></div>
              <div><label>Statut</label><span>{user.statut ?? "actif"}</span></div>
            </div>
          </Panel>
        </div>
      </>;
    }

    return <>
      <PageTitle title={t("settings")} subtitle={t("platformSettingsSubtitle")} />
      <div className="platform-settings-layout">
        <div className="platform-settings-main">
          <Panel title={t("platformSettings")}>
            {can("gerer-les-plateformes") ? <form className="info-form" onSubmit={(event) => { event.preventDefault(); void savePlatform(); }}>
              <div className="field-grid">
                <label className="field-group"><span>{t("name")}</span><input value={platformForm.nom} onChange={(event) => setPlatformForm((prev) => ({ ...prev, nom: event.target.value }))} /></label>
                <label className="field-group"><span>{t("slug")}</span><input value={platformForm.slug} onChange={(event) => setPlatformForm((prev) => ({ ...prev, slug: event.target.value }))} /></label>
                <label className="field-group"><span>{t("email")}</span><input type="email" value={platformForm.email_contact} onChange={(event) => setPlatformForm((prev) => ({ ...prev, email_contact: event.target.value }))} /></label>
                <label className="field-group"><span>{t("phone")}</span><input value={platformForm.telephone_contact} onChange={(event) => setPlatformForm((prev) => ({ ...prev, telephone_contact: event.target.value }))} /></label>
                <label className="field-group full"><span>{t("address")}</span><input value={platformForm.adresse} onChange={(event) => setPlatformForm((prev) => ({ ...prev, adresse: event.target.value }))} /></label>
              </div>
              <div className="action-row">
                <button className="btn primary user-save-button" type="submit" disabled={platformSaving} aria-busy={platformSaving}>
                  {platformSaving && <span className="user-save-spinner" aria-hidden="true" />}{platformSaving ? t("userSaving") : t("save")}
                </button>
              </div>
            </form> : <div className="info-list"><div><label>{t("platform")}</label><span>{user.plateforme?.nom ?? "-"}</span></div><div><label>{t("name")}</label><span>{t("permissionDenied")}</span></div></div>}
          </Panel>

          <Panel title={t("settings")}>
            {can("gerer-les-parametres") ? <form className="settings-form" onSubmit={submitParametres}>
              {parametres.length ? parametres.map((p) => (
                <label className="platform-setting-field" key={p.cle}>
                  <span>{t(p.cle) === p.cle ? (p.description || p.cle) : t(p.cle)}</span>
                  <input name={`valeur:${p.cle}`} defaultValue={p.valeur ?? ""} />
                </label>
              )) : <p className="settings-empty">{t("noPlatformSettings")}</p>}
              <section className="payment-days-editor">
                <div className="payment-days-heading">
                  <div><h3>{t("activityPaymentDays")}</h3><p>{t("activityPaymentDaysHint")}</p></div>
                  <span>{paymentDayActivities.length}</span>
                </div>
                {paymentDayActivities.length ? <div className="payment-activity-list">
                  {paymentDayActivities.map((activity) => {
                    const days = paymentDayDraft[String(activity.id)] ?? [];
                    const selected = selectedPaymentActivityIds.includes(activity.id);
                    return <label className={`payment-activity-option${selected ? " selected" : ""}`} key={activity.id}>
                      <input type="checkbox" checked={selected} onChange={() => togglePaymentActivity(activity.id)} />
                      <span className="payment-activity-copy"><strong>{activity.nom}</strong><small>{activity.code}</small></span>
                      <small className="payment-activity-days">{days.length ? days.map((day) => t(day)).join(", ") : t("noDaysSelected")}</small>
                    </label>;
                  })}
                </div> : <p className="settings-empty">{t("noActivities")}</p>}
                {!!selectedPaymentActivityIds.length && <>
                  <div className="payment-weekday-grid">
                    {PAYMENT_WEEKDAYS.map((day) => <label className={`payment-weekday-option${selectedPaymentDays.includes(day) ? " checked" : ""}`} key={day}>
                      <input type="checkbox" checked={selectedPaymentDays.includes(day)} onChange={() => setSelectedPaymentDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day])} />
                      <span>{t(day)}</span>
                    </label>)}
                  </div>
                  <div className="payment-days-actions">
                    <button className="btn secondary" type="button" onClick={() => setSelectedPaymentDays([...PAYMENT_WEEKDAYS])}>{t("allDays")}</button>
                    <button className="btn secondary" type="button" onClick={() => setSelectedPaymentDays([])}>{t("noDaysSelected")}</button>
                    <button className="btn primary" type="button" onClick={() => void applyPaymentDaysToSelectedActivities()} disabled={applyingPaymentDays} aria-busy={applyingPaymentDays}>
                      {applyingPaymentDays && <span className="user-save-spinner" aria-hidden="true" />}{applyingPaymentDays ? t("applying") : t("applyDaysToActivities").replace("{{count}}", String(selectedPaymentActivityIds.length))}
                    </button>
                  </div>
                </>}
              </section>
              <button className="btn primary user-save-button" disabled={settingsSaving} aria-busy={settingsSaving}>
                {settingsSaving && <span className="user-save-spinner" aria-hidden="true" />}{settingsSaving ? t("userSaving") : t("saveSettings")}
              </button>
            </form> : <p className="settings-empty">{t("permissionDenied")}</p>}
          </Panel>
        </div>

        <Panel title={t("platformLogo")}>
          <label className={`platform-logo-card${platformLogoSaving ? " is-saving" : ""}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) void uploadPlatformLogo(file); }}>
            <input type="file" accept="image/*" disabled={!can("gerer-les-plateformes") || platformLogoSaving} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadPlatformLogo(file); event.currentTarget.value = ""; }} />
            <span className="platform-logo-preview">
              {platformImagePreview ? <img src={platformImageUrl(platformImagePreview)} alt={t("platformLogo")} /> : <span className="platform-logo-default" aria-label="KOUE">K</span>}
              {platformLogoSaving && <span className="platform-logo-saving"><span className="user-save-spinner" /></span>}
            </span>
            <strong>{platformImagePreview ? t("changeLogo") : t("addLogo")}</strong>
            <small>{t("dropLogo")}</small>
          </label>
          {platformImagePreview && can("gerer-les-plateformes") && <button className="btn danger platform-logo-remove" type="button" disabled={platformLogoSaving} onClick={() => void removePlatformLogo()}>{t("removeLogo")}</button>}
          <div className="platform-settings-summary">
            <div><span>{t("platform")}</span><strong>{user.plateforme?.nom ?? "-"}</strong></div>
            <div><span>{t("role")}</span><strong>{user.role?.nom ?? "-"}</strong></div>
          </div>
        </Panel>
      </div>
    </>;
  }
}

function Loader({ visible, progress }: { visible: boolean; progress: number }) {
  const zigzag = "M4 20 L20 5 L36 20 L52 5 L68 20 L84 5 L100 20 L116 5 L132 20 L148 5 L164 20 L180 5 L196 20 L212 5 L228 20 L244 5 L260 20 L276 5 L292 20 L308 5 L316 12";
  return <div className={`loader ${visible ? "visible" : ""}`}><div className="loader-inner"><div className="orbit"><span /><span /><span /><div><img src="/logo-koue.svg" alt="" /></div></div><strong>KOUE MANAGER</strong><small>Chargement...</small><div className="progress"><svg viewBox="0 0 320 26" preserveAspectRatio="none" aria-label={`Chargement ${progress}%`}><path className="progress-track" d={zigzag} /><path className="progress-zigzag-fill" d={zigzag} pathLength="100" style={{ strokeDasharray: `${progress} 100` }} /></svg></div><em>{progress}%</em></div></div>;
}

function PageTitle({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return <div className="page-title"><div><h2>{title}</h2><p>{subtitle}</p></div>{action}</div>;
}

function Card({ label, value }: { label: string; value: ReactNode }) {
  return <article className="card"><span>{label}</span><strong>{value}</strong></article>;
}

function Panel({ title, children, style }: { title: string; children: ReactNode; style?: CSSProperties }) {
  return <section className="panel" style={style}><h3>{title}</h3>{children}</section>;
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid-2">{children}</div>;
}

function ActionGroup({ children }: { children: ReactNode }) {
  return <span className="action-group">{children}</span>;
}

function ReportExportIcon({ format }: { format: "excel" | "pdf" }) {
  const color = format === "excel" ? "#168447" : "#dc3545";
  return (
    <svg width="21" height="23" viewBox="0 0 22 24" fill="none" aria-hidden="true" style={{ marginRight: 7, verticalAlign: "middle", flexShrink: 0 }}>
      <path d="M5 1.5h8l4 4v16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-19a1 1 0 0 1 1-1Z" fill="currentColor" fillOpacity=".06" stroke={color} strokeWidth="1.7" />
      <path d="M13 1.8v4h4" stroke={color} strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M7 11h8M7 14h8M7 17h6" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function IconButton({ label, icon, tone = "default", onClick }: { label: string; icon: "edit" | "delete" | "activate" | "deactivate"; tone?: "default" | "danger" | "success" | "warning"; onClick: () => void }) {
  return (
    <button className={`table-icon-button ${tone}`} type="button" onClick={onClick} title={label} aria-label={label}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {icon === "edit" ? (
          <>
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </>
        ) : icon === "delete" ? (
          <>
            <path d="M3 6h18" />
            <path d="M8 6V4h8v2" />
            <path d="M19 6l-1 14H6L5 6" />
            <path d="M10 11v5" />
            <path d="M14 11v5" />
          </>
        ) : (
          <>
            <rect x="2.5" y="5.5" width="19" height="13" rx="6.5" />
            <circle cx={icon === "activate" ? "15.5" : "8.5"} cy="12" r="3.5" fill="currentColor" stroke="none" />
          </>
        )}
      </svg>
    </button>
  );
}

/* ─── DataTable skeleton shimmer keyframes (injected once) ─── */
const DT_STYLE_ID = "koue-datatable-styles-client";
if (typeof document !== "undefined" && !document.getElementById(DT_STYLE_ID)) {
  const s = document.createElement("style");
  s.id = DT_STYLE_ID;
  s.textContent = `
    @keyframes koue-shimmer {
      0%   { background-position: -400px 0; }
      100% { background-position:  400px 0; }
    }
    .koue-skel {
      display: inline-block;
      width: 100%;
      height: 14px;
      border-radius: 6px;
      background: linear-gradient(90deg,
        var(--accent-bg) 25%,
        var(--line)   50%,
        var(--accent-bg) 75%
      );
      background-size: 400px 100%;
      animation: koue-shimmer 1.4s ease-in-out infinite;
    }
    .koue-skel-sm  { height: 10px; width: 60%; }
    .koue-skel-xs  { height: 10px; width: 40%; }
    @keyframes koue-zig {
      0%, 100% { transform: translateY(0); opacity: .46; }
      50% { transform: translateY(8px); opacity: 1; }
    }
    .koue-dt-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      justify-content: space-between;
      gap: 10px;
      padding: 12px;
      border: 1px solid var(--line);
      border-bottom: 0;
      border-radius: 12px 12px 0 0;
      background: var(--surface);
    }
    .koue-dt-search,
    .koue-dt-filter {
      min-height: 38px;
      border: 1px solid var(--line);
      border-radius: 7px;
      background: var(--bg);
      color: var(--text);
      font-size: 13px;
    }
    .koue-dt-search {
      width: min(320px, 100%);
      padding: 8px 12px;
    }
    .koue-dt-filters {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: flex-end;
    }
    .koue-dt-filter {
      max-width: 190px;
      padding: 8px 10px;
    }
    .koue-zig-loader {
      min-height: 58px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
      width: 100%;
    }
    .koue-zig-loader span {
      width: clamp(48px, 12vw, 150px);
      height: 7px;
      border-radius: 999px;
      background: var(--green);
      animation: koue-zig .72s ease-in-out infinite;
    }
    .koue-zig-loader span:nth-child(2) { animation-delay: .12s; transform: translateY(8px); }
    .koue-zig-loader span:nth-child(3) { animation-delay: .24s; }
    .koue-th-sort:hover { color: var(--blue) !important; }
    .koue-th-sort { cursor: pointer; user-select: none; }
    .koue-tr:hover td { background: var(--accent-bg); }
    .koue-dt-page-btn {
      padding: 5px 12px;
      border-radius: 6px;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--muted);
      font-size: 13px;
      cursor: pointer;
      transition: all 0.15s;
    }
    .koue-dt-page-btn:hover:not(:disabled) { border-color: var(--blue); color: var(--blue); }
    .koue-dt-page-btn:disabled { opacity: 0.35; cursor: not-allowed; }
    .koue-dt-page-active {
      background: var(--blue);
      border-color: var(--blue);
      color: #fff;
    }
  `;
  document.head.appendChild(s);
}

const PAGE_SIZE_DEFAULT = 10;

function Table({
  heads,
  rows,
  loading = false,
  pageSize = PAGE_SIZE_DEFAULT,
  sortable = true,
}: {
  heads: string[];
  rows: ReactNode[][];
  loading?: boolean;
  pageSize?: number;
  sortable?: boolean;
}) {
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Record<number, string[]>>({});
  const labels = getDataTableLabels();

  const indexedRows = useMemo(() => rows.map((cells, index) => ({
    cells,
    index,
    text: cells.map(cellText),
  })), [rows]);
  const filterOptions = useMemo(() => heads.map((_, col) => {
    const values = Array.from(new Set(indexedRows.map((row) => row.text[col]).filter(Boolean))).sort((a, b) => a.localeCompare(b));
    return values.length > 1 && values.length <= 18 ? values : [];
  }), [heads, indexedRows]);
  const filteredRows = useMemo(() => {
    const normalizedQuery = normalizeText(query);
    return indexedRows.filter((row) => {
      const matchesSearch = !normalizedQuery || normalizeText(row.text.join(" ")).includes(normalizedQuery);
      const matchesFilters = Object.entries(filters).every(([key, values]) => !values.length || values.includes(row.text[Number(key)]));
      return matchesSearch && matchesFilters;
    });
  }, [filters, indexedRows, query]);
  const sortedRows = useMemo(() => {
    if (sortCol === null) return filteredRows;
    return [...filteredRows].sort((a, b) => compareCellText(a.text[sortCol] ?? "", b.text[sortCol] ?? "", sortDir) || a.index - b.index);
  }, [filteredRows, sortCol, sortDir]);

  useEffect(() => setPage(0), [query, filters, rows.length, pageSize]);

  const rowCount = sortedRows.length;
  const totalPages = Math.max(1, Math.ceil(rowCount / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pagedRows = sortedRows.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const effectiveEmpty = loading ? false : rowCount === 0;

  const handleSort = (idx: number) => {
    if (!sortable) return;
    if (sortCol === idx) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(idx);
      setSortDir("asc");
    }
    setPage(0);
  };

  const sortIcon = (idx: number) => {
    if (sortCol !== idx) return <span style={{ opacity: 0.3, marginLeft: 4, fontSize: 10 }}>⇅</span>;
    return <span style={{ marginLeft: 4, fontSize: 10, color: "var(--blue)" }}>{sortDir === "asc" ? "▲" : "▼"}</span>;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0, marginTop: 12 }}>
      <div className="koue-dt-toolbar">
        <input
          className="koue-dt-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={labels.search}
          aria-label={labels.search}
        />
        <div className="koue-dt-filters">
          {filterOptions.map((options, index) => options.length > 0 && (
            <ReactSelect
              key={heads[index]}
              className="koue-dt-filter koue-multi-select"
              classNamePrefix="koue-select"
              isMulti
              isLoading={loading}
              closeMenuOnSelect={false}
              hideSelectedOptions={false}
              placeholder={`${labels.all} · ${heads[index]}`}
              options={options.map((option) => ({ value: option, label: option }))}
              value={(filters[index] ?? []).map((option) => ({ value: option, label: option }))}
              onChange={(selected) => setFilters((current) => ({ ...current, [index]: selected.map((item) => item.value) }))}
              aria-label={`${labels.filter} ${heads[index]}`}
            />
          ))}
        </div>
      </div>
      <div
        style={{
          overflowX: "auto",
          background: "var(--surface)",
          border: "1px solid var(--line)",
          borderRadius: "0 0 12px 12px",
          borderBottomLeftRadius: rowCount > pageSize ? 0 : 14,
          borderBottomRightRadius: rowCount > pageSize ? 0 : 14,
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ background: "var(--accent-bg)" }}>
              {heads.map((h, i) => (
                <th
                  key={h}
                  onClick={() => handleSort(i)}
                  className={sortable ? "koue-th-sort" : ""}
                  style={{
                    textAlign: "left",
                    padding: "12px 16px",
                    color: sortCol === i ? "var(--primary-light)" : "var(--muted)",
                    fontSize: 11,
                    textTransform: "uppercase",
                    letterSpacing: 0,
                    fontWeight: 700,
                    borderBottom: "1px solid var(--line)",
                    whiteSpace: "nowrap",
                    transition: "color 0.15s",
                  }}
                >
                  {h}{sortable && sortIcon(i)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* ── Skeleton loading ── */}
            {loading && (
              <tr>
                <td colSpan={heads.length} style={{ padding: "16px 20px" }}>
                  <div className="koue-zig-loader" aria-label={labels.loading}><span /><span /><span /></div>
                </td>
              </tr>
            )}
            {false && loading && (
              <>
                {[0, 1, 2].map((skIdx) => (
                  <tr key={`sk-${skIdx}`} style={{ borderBottom: "1px solid var(--line)" }}>
                    {heads.map((_, ci) => (
                      <td key={ci} style={{ padding: "14px 16px" }}>
                        {ci === 0 ? (
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <div
                              className="koue-skel"
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: "50%",
                                flexShrink: 0,
                                animationDelay: `${skIdx * 0.15}s`,
                              }}
                            />
                            <div style={{ flex: 1 }}>
                              <div className="koue-skel" style={{ animationDelay: `${skIdx * 0.15}s` }} />
                            </div>
                          </div>
                        ) : (
                          <div
                            className={`koue-skel ${ci % 2 === 0 ? "koue-skel-sm" : "koue-skel-xs"}`}
                            style={{ animationDelay: `${skIdx * 0.15 + ci * 0.05}s` }}
                          />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </>
            )}

            {/* ── Empty state ── */}
            {!loading && effectiveEmpty && (
              <tr>
                <td
                  colSpan={heads.length}
                  style={{
                    padding: "40px 16px",
                    color: "var(--muted)",
                    fontStyle: "italic",
                    textAlign: "center",
                  }}
                >
                  {labels.noResults}
                </td>
              </tr>
            )}

            {/* ── Data rows (paginated) ── */}
            {!loading && !effectiveEmpty && pagedRows.map((row, i) => (
              <tr key={`${row.index}-${i}`} className="koue-tr">
                {row.cells.map((cell, j) => (
                  <td key={j} style={{ padding: "14px 16px", borderBottom: "1px solid var(--line)" }}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Footer: count + pagination ── */}
      {!loading && rowCount > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 16px",
            background: "var(--surface)",
            border: "1px solid var(--line)",
            borderTop: "none",
            borderRadius: "0 0 14px 14px",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <span style={{ color: "var(--muted)", fontSize: 12 }}>
            {labels.totalRows.replace("{{count}}", String(rowCount))}
          </span>
          {totalPages > 1 && (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                className="koue-dt-page-btn"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={safePage === 0}
              >
                ‹
              </button>
              {Array.from({ length: totalPages }, (_, i) => i)
                .filter((i) => i === 0 || i === totalPages - 1 || Math.abs(i - safePage) <= 1)
                .reduce<(number | "…")[]>((acc, i, idx, arr) => {
                  if (idx > 0 && (i as number) - (arr[idx - 1] as number) > 1) acc.push("…");
                  acc.push(i);
                  return acc;
                }, [])
                .map((item, i) =>
                  item === "…" ? (
                    <span key={`e-${i}`} style={{ color: "var(--muted)", fontSize: 13 }}>…</span>
                  ) : (
                    <button
                      key={item}
                      className={`koue-dt-page-btn ${item === safePage ? "koue-dt-page-active" : ""}`}
                      onClick={() => setPage(item as number)}
                    >
                      {(item as number) + 1}
                    </button>
                  )
                )}
              <button
                className="koue-dt-page-btn"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={safePage === totalPages - 1}
              >
                ›
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function getDataTableLabels() {
  const lang = typeof localStorage !== "undefined" ? localStorage.getItem("koue_lang") as Language | null : null;
  const activeLang: Language = lang === "en" || lang === "es" || lang === "fr" ? lang : "fr";
  return {
    search: getTranslation(activeLang, "search"),
    filter: getTranslation(activeLang, "filter"),
    all: getTranslation(activeLang, "all"),
    loading: getTranslation(activeLang, "loadingData"),
    noResults: getTranslation(activeLang, "noResults"),
    previous: getTranslation(activeLang, "previous"),
    next: getTranslation(activeLang, "next"),
    totalRows: getTranslation(activeLang, "totalRows"),
  };
}

function cellText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(cellText).join(" ").trim();
  if (isValidElement<{ children?: ReactNode }>(node)) return cellText(node.props.children);
  return "";
}

function normalizeText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function compareCellText(a: string, b: string, direction: "asc" | "desc") {
  const left = Number(a.replace(/[^\d,.-]/g, "").replace(",", "."));
  const right = Number(b.replace(/[^\d,.-]/g, "").replace(",", "."));
  const bothNumeric = Number.isFinite(left) && Number.isFinite(right) && /\d/.test(a) && /\d/.test(b);
  const result = bothNumeric ? left - right : a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  return direction === "asc" ? result : -result;
}

function selectMessage(key: "loadingData" | "noResults") {
  const stored = typeof window === "undefined" ? null : window.localStorage.getItem("koue_lang");
  const currentLanguage = stored === "en" || stored === "es" ? stored : "fr";
  return getTranslation(currentLanguage, key);
}

function Select({ name, label, items, optional = false, loading = false, defaultValue }: { name: string; label: string; items: Named[]; optional?: boolean; loading?: boolean; defaultValue?: string }) {
  return <ReactSelect
    className="koue-multi-select"
    classNamePrefix="koue-select"
    aria-label={label}
    isMulti
    isLoading={loading}
    isClearable
    closeMenuOnSelect={false}
    hideSelectedOptions={false}
    required={!optional}
    placeholder={label}
    noOptionsMessage={() => selectMessage(loading ? "loadingData" : "noResults")}
    loadingMessage={() => selectMessage("loadingData")}
    options={items.map((item) => ({ value: String(item.id), label: item.nom }))}
    defaultValue={defaultValue ? items.filter((item) => String(item.id) === defaultValue).map((item) => ({ value: String(item.id), label: item.nom })) : undefined}
    name={name}
  />;
}

function OptionSelect({ name, label, items, defaultValue = "", loading = false }: { name: string; label: string; items: Array<{ value: string; label: string }>; defaultValue?: string; loading?: boolean }) {
  return <ReactSelect
    className="koue-multi-select"
    classNamePrefix="koue-select"
    aria-label={label}
    isMulti
    isLoading={loading}
    closeMenuOnSelect={false}
    hideSelectedOptions={false}
    placeholder={label}
    noOptionsMessage={() => selectMessage(loading ? "loadingData" : "noResults")}
    loadingMessage={() => selectMessage("loadingData")}
    options={items}
    defaultValue={items.filter((item) => defaultValue.split(",").includes(item.value))}
    name={name}
  />;
}

function PaymentSelect({ loading = false, defaultValue }: { loading?: boolean; defaultValue?: string }) {
  return <ReactSelect
    className="koue-multi-select"
    classNamePrefix="koue-select"
    isMulti
    isLoading={loading}
    closeMenuOnSelect={false}
    hideSelectedOptions={false}
    placeholder="Mode de paiement"
    noOptionsMessage={() => selectMessage(loading ? "loadingData" : "noResults")}
    loadingMessage={() => selectMessage("loadingData")}
    options={[{ value: "especes", label: "Espèces" }, { value: "mobile_money", label: "Mobile Money" }, { value: "banque", label: "Banque" }, { value: "autre", label: "Autre" }]}
    defaultValue={[{ value: "especes", label: "Espèces" }]}
    name="mode_paiement"
  />;
}

function formatUserSaveError(message: string, translate?: (key: Parameters<typeof getTranslation>[1]) => string) {
  if (message === "validation.min.string") return translate?.("userPasswordShort") ?? "Le mot de passe doit contenir au moins 8 caractères.";
  if (message === "validation.unique" || /already been taken|must be unique/i.test(message)) return translate?.("userEmailTaken") ?? "Cette adresse email est déjà utilisée.";
  if (message === "validation.email" || /must be a valid email|email address is invalid/i.test(message)) return translate?.("userEmailInvalid") ?? "L’adresse email n’est pas valide.";
  if (message === "validation.required" || /field is required|field.*required/i.test(message)) return translate?.("userRequired") ?? "Veuillez remplir tous les champs obligatoires.";
  if (/mot_de_passe.*at least|password.*at least/i.test(message)) return translate?.("userPasswordShort") ?? "Le mot de passe doit contenir au moins 8 caractères.";
  if (message.startsWith("Seuls le Propriétaire")) return translate?.("userDeletePermission") ?? message;
  return message;
}

function pill(value: string, label = value.replaceAll("_", " ")) {
  const cls = ["paye", "actif", "revenu", "valide"].includes(value) ? "green" : ["en_retard", "impaye", "rejete"].includes(value) ? "red" : "gold";
  return <span className={`pill ${cls}`}>{label}</span>;
}

function UserStatusPill({ status, labels }: { status: string; labels: { active: string; inactive: string; suspended: string } }) {
  if (status === "desactive") return <span className="pill user-status user-inactive">{labels.inactive}</span>;
  if (status === "suspendu") return <span className="pill user-status user-suspended">{labels.suspended}</span>;
  return <span className="pill user-status user-active">{labels.active}</span>;
}

function formatConnectionDuration(minutes: number, translate: (key: string) => string) {
  const totalMinutes = Math.floor(Math.abs(minutes));
  return `${Math.floor(totalMinutes / 60)} ${translate("hoursShort")} ${totalMinutes % 60} ${translate("minutesShort")}`;
}

function money(value?: string | number) {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Number(value ?? 0))} FCFA`;
}

function date(value: string) {
  return new Intl.DateTimeFormat("fr-FR").format(new Date(value));
}

function parseJsonObject(value: unknown) {
  const texte = String(value ?? "").trim();
  if (!texte) return {};

  try {
    const parsed = JSON.parse(texte);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function parseSchema(value: string) {
  return Object.fromEntries(
    value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [cle, type = "texte"] = line.split(":").map((part) => part.trim());
        return [cle, type];
      })
      .filter(([cle]) => Boolean(cle)),
  );
}

