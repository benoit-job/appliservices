import { ComponentProps, createContext, isValidElement, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  ActivityIndicator,
  AppState,
  Animated,
  Easing,
  Image,
  Pressable,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as ImagePicker from "expo-image-picker";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";
import { Dropdown, MultiSelect } from "react-native-element-dropdown";
import Svg, { Defs, Ellipse, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { type Language, getTranslation } from "./translations";
import { ApiError, api, checkApiConnectivity, clearToken, getToken, login, resolveApiAssetUrl, setToken } from "./src/api/client";
import { ChartFiltersBar } from "./src/components/ChartFilters";
import { ChartGrid } from "./src/components/ChartPanel";
import { ThemePicker } from "./src/components/ThemePicker";
import { AppText as Text, AppTextInput as TextInput, DEFAULT_FONT_ID, FONT_STORAGE_KEY, fonts, GlobalTypography, useAppFontFamily, type FontId } from "./src/components/GlobalTypography";
import { createOperationId, enqueueOperation, flushQueue, getQueue, removeQueuedOperation, setOfflineQueueOwner, updateQueuedOperation, type OfflineOperation } from "./src/storage/offlineQueue";
import { ChartFilters, defaultChartFilters, filtersToQuery, Graphique } from "./src/types/charts";
import { createAppStyles, type AppStyles } from "./createAppStyles";
import { DEFAULT_THEME_ID, THEME_STORAGE_KEY, getTheme, type ThemeColors, type ThemeId } from "./themes";

type Permission = { id: number; nom: string; slug: string; roles?: Role[] };
type ConnectionSummary = { minutes_since_connection: number; weekly_expenses: number; activities_total: number; connected_users: number; users_total: number; receivedAt: number };
type Role = { id: number; nom: string; slug?: string; description?: string; permissions?: Permission[] };
type User = { id: number; role_id?: number; nom: string; email: string; telephone?: string; statut?: string; select_values?: Record<string, string[]> | null; role?: { nom: string; slug?: string; permissions?: Permission[] }; plateforme?: { id?: number; nom?: string; slug?: string; email_contact?: string; telephone_contact?: string; adresse?: string; image_url?: string | null; statut?: string; limite_utilisateurs?: number; limite_activites?: number } };
type Reference = { id: number; nom: string; code?: string; nature?: string };
type Resume = { activites: number; revenus: number; decaissements: number; resultat: number; retards: number; inventaire: number };
type TypeActivite = { id: number; nom: string; slug?: string; frequence_versement: string; a_versement_recurrent: boolean; actif: boolean; activites_count?: number };
type Activite = { id: number; type_activite_id?: number; gerant_utilisateur_id?: number; nom: string; code: string; statut: string; montant_versement: string | number; jours_versement?: string[] | null; date_demarrage?: string; attributs?: Record<string, unknown>; type_activite?: { nom: string }; gerant?: { nom: string; email: string } };
type Transaction = { id: number; activite_id?: number; categorie_id?: number; echeance_id?: number; type: "revenu" | "decaissement"; montant: string | number; date_transaction: string; mode_paiement: string; note?: string; statut_validation?: string; activite?: { nom: string; code: string }; categorie?: { nom: string } };
type ReceiptFile = { uri: string; name: string; type: string };
type Echeance = { id: number; statut: string; debut_periode?: string; fin_periode?: string; montant_attendu: string | number; montant_paye: string | number; activite?: { code: string; nom: string } };
type Article = { id: number; activite_id?: number; nom: string; type_article: string; quantite: string | number; unite: string; valeur_unitaire: string | number; seuil_alerte?: string | number | null; attributs?: Record<string, unknown>; activite?: { nom: string; code: string } };
type NotificationItem = { id: number; titre: string; message: string; type_notification: string; lu: boolean };
type AuditLog = { id: number; action: string; entite: string; entite_id?: number; created_at?: string; utilisateur?: { nom: string; email: string } };
type RapportActivite = { id: number; code: string; nom: string; type_activite?: string; revenus: number; decaissements: number; resultat: number };
type Rapport = { periode?: { debut: string; fin: string }; totaux?: { revenus: number; decaissements: number; resultat: number }; activites?: RapportActivite[] };
type RapportInstantane = { id: number; plateforme_id?: number | null; periode_debut: string; periode_fin: string; donnees: Rapport; genere_par?: number | null };
type CompteComptable = { id: number; code: string; nom: string; classe: string; description?: string | null; actif: boolean; solde?: number; categories_count?: number; categories?: Array<{ id: number; nom: string }> };
type Budget = { id: number; annee: number; mois?: number | null; montant_prevu: string | number; consomme?: number; solde?: number; activite_id?: number | null; categorie_id?: number | null; libelle?: string | null; activite?: { nom: string } | null; categorie?: { id: number; nom: string } | null; categories?: Array<{ id: number; nom: string }>; compte?: { nom: string } | null };
type RapportFinancier = { totaux: { revenus: number; depenses: number; resultat: number; transactions: number }; mensuel: Array<{ periode: string; revenus: number; depenses: number }>; activites: Array<{ id: number; nom: string; revenus: number; depenses: number }>; utilisateurs: Array<{ id: number | null; nom: string; nombre: number; revenus: number; depenses: number }>; comptes: Array<{ id: number | null; code: string; nom: string; revenus: number; depenses: number }> };
type Parametre = { cle: string; valeur: string; description?: string };
type ActivityPaymentDays = { id: number; nom: string; code: string; jours_versement?: string[] | null };
type Dashboard = { resume?: Resume; activites?: Activite[]; transactions?: Transaction[]; echeances?: Echeance[]; graphiques?: Graphique[] };

const routes = [
  ["tableau-bord", "dashboard"],
  ["vue-ensemble", "overview"],
  ["activites", "activities"],
  ["versements", "installments"],
  ["depenses", "expenses"],
  ["inventaire", "inventory"],
  ["rapports", "reports"],
  ["comptabilite", "accounting"],
  ["types-activites", "typeActivities"],
  ["utilisateurs", "users"],
  ["audit", "audit"],
  ["infos", "infos"],
  ["parametres", "settings"],
] as const;

type RouteKey = (typeof routes)[number][0] | "roles" | "permissions" | "notifications" | "info-plateforme" | "info-compte" | "plan-comptable" | "budgets" | "rapports-financiers";
const linear = (value: number) => value;
const today = () => new Date().toISOString().slice(0, 10);
function transactionFormData(payload: Record<string, unknown>, receipt: ReceiptFile) {
  const form = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    if (key !== "justificatif" && value !== undefined && value !== null) form.append(key, Array.isArray(value) ? value.join(",") : String(value));
  });
  form.append("justificatif", { uri: receipt.uri, name: receipt.name, type: receipt.type } as unknown as Blob);
  return form;
}
const defaultTheme = getTheme(DEFAULT_THEME_ID);
const defaultAppStyles = createAppStyles(defaultTheme.colors);
const AppThemeContext = createContext<{ styles: AppStyles; colors: ThemeColors }>({
  styles: defaultAppStyles,
  colors: defaultTheme.colors,
});
const AppLocaleContext = createContext<{ lang: Language; t: (key: string) => string; loading: boolean }>({
  lang: "fr",
  t: (key) => getTranslation("fr", key),
  loading: false,
});

function useAppTheme() {
  return useContext(AppThemeContext);
}

function useAppLocale() {
  return useContext(AppLocaleContext);
}
const statusOptions = [
  { id: "actif", nom: "Actif" },
  { id: "en_pause", nom: "En pause" },
  { id: "cede", nom: "Cede" },
  { id: "cloture", nom: "Cloture" },
];
const frequencyOptions = [
  { id: "aucun", nom: "Aucun" },
  { id: "journalier", nom: "Journalier" },
  { id: "hebdomadaire", nom: "Hebdo" },
  { id: "mensuel", nom: "Mensuel" },
];
const PAYMENT_WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"] as const;
const paymentOptions = [
  { id: "especes", nom: "Especes" },
  { id: "mobile_money", nom: "Mobile Money" },
  { id: "banque", nom: "Banque" },
  { id: "autre", nom: "Autre" },
];

const pushTokenStorageKey = "koue_manager_push_token";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function ZigzagMark({ color, size = 34, opacity = 1 }: { color: string; size?: number; opacity?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" opacity={opacity}>
      <Path d="M7 8h14L11 19h15L14 31h19" fill="none" stroke={color} strokeWidth={4} strokeLinecap="square" strokeLinejoin="bevel" />
    </Svg>
  );
}

function LoginWatermark({ color }: { color: string }) {
  const d = Array.from({ length: 32 }, (_, index) => {
    const x = (index % 4) * 105 + 12;
    const y = Math.floor(index / 4) * 105 + 14;
    return `M${x} ${y}h38l-26 28h42l-29 28h50`;
  }).join(" ");
  return <Svg width="100%" height="100%" viewBox="0 0 420 840" preserveAspectRatio="xMidYMid slice"><Path d={d} fill="none" stroke={color} strokeOpacity={0.12} strokeWidth={3} strokeLinejoin="bevel" /></Svg>;
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingOverlayVisible, setLoadingOverlayVisible] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [user, setUserState] = useState<User | null>(null);
  const [route, setRoute] = useState<RouteKey>("tableau-bord");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuProgress = useRef(new Animated.Value(0)).current;
  const menuIconProgress = useRef(new Animated.Value(0)).current;
  const [usersMenuOpen, setUsersMenuOpen] = useState(false);
  const [accountingMenuOpen, setAccountingMenuOpen] = useState(false);
  
  const [lang, setLang] = useState<Language>("fr");
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifPopupOpen, setNotifPopupOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const t = (key: Parameters<typeof getTranslation>[1]) => getTranslation(lang, key);
  const can = (slug: string) => ["proprietaire", "super-admin-plateformes"].includes(user?.role?.slug ?? "") || Boolean(user?.role?.permissions?.some((permission) => permission.slug === slug));
  const canDeleteUsers = ["proprietaire", "super-admin-plateformes"].includes(user?.role?.slug ?? "");
  const canAny = (...slugs: string[]) => slugs.some(can);
  const routePermissions: Partial<Record<RouteKey, string[]>> = {
    "tableau-bord": ["voir-tableau-de-bord"], "vue-ensemble": ["voir-graphiques"],
    activites: ["voir-activites", "gerer-les-activites"], versements: ["voir-echeances", "gerer-les-echeances", "saisir-des-transactions"],
    depenses: ["voir-transactions", "saisir-des-transactions", "valider-des-transactions", "gerer-les-transactions"],
    inventaire: ["voir-inventaire", "gerer-l-inventaire"], rapports: ["voir-rapports"],
    "types-activites": ["voir-types-activites", "gerer-les-types-d-activites"], utilisateurs: ["voir-utilisateurs", "gerer-les-utilisateurs", "gerer-les-roles-et-permissions"],
    roles: ["gerer-les-roles-et-permissions"], permissions: ["gerer-les-roles-et-permissions"], notifications: ["voir-notifications"],
    audit: ["voir-audit"], parametres: ["voir-parametres", "gerer-les-parametres"], "info-plateforme": ["voir-plateformes", "gerer-les-plateformes"],
    infos: ["voir-plateformes", "gerer-les-plateformes"],
    "plan-comptable": ["voir-plan-comptable", "gerer-plan-comptable"], budgets: ["voir-budgets", "gerer-budgets"], "rapports-financiers": ["voir-rapports-financiers"],
  };
  const canOpenRoute = (key: RouteKey) => !routePermissions[key] || canAny(...routePermissions[key]!);
  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [fontId, setFontId] = useState<FontId>(DEFAULT_FONT_ID);
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const loginMotion = useRef(new Animated.Value(0)).current;
  const activeTheme = useMemo(() => getTheme(themeId), [themeId]);
  const colors = activeTheme.colors;
  const styles = useMemo(() => createAppStyles(colors), [colors]);

  useEffect(() => {
    if (user) return;
    const motion = Animated.loop(Animated.sequence([
      Animated.timing(loginMotion, { toValue: 1, duration: 10000, useNativeDriver: true }),
      Animated.timing(loginMotion, { toValue: 0, duration: 10000, useNativeDriver: true }),
    ]));
    motion.start();
    return () => motion.stop();
  }, [loginMotion, user]);

  useEffect(() => {
    if (refreshing) {
      setLoadingOverlayVisible(true);
      setLoadingProgress(0);
      const timer = setInterval(() => setLoadingProgress((value) => Math.min(95, value + 5)), 80);
      return () => clearInterval(timer);
    }
    if (!loadingOverlayVisible) return;
    setLoadingProgress(100);
    const timer = setTimeout(() => setLoadingOverlayVisible(false), 240);
    return () => clearTimeout(timer);
  }, [loadingOverlayVisible, refreshing]);

  const [editingProfile, setEditingProfile] = useState(false);
  const [editingPlatform, setEditingPlatform] = useState(false);
  const [profileForm, setProfileForm] = useState({ nom: "", email: "", telephone: "", statut: "actif" });
  const [platformForm, setPlatformForm] = useState({ nom: "", slug: "", email_contact: "", telephone_contact: "", adresse: "", imageUri: "" });
  const [platformSaving, setPlatformSaving] = useState(false);
  const [platformLogoSaving, setPlatformLogoSaving] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [dashboard, setDashboard] = useState<Dashboard>({});
  const [vueEnsemble, setVueEnsemble] = useState<Graphique[]>([]);
  const [chartFilters, setChartFilters] = useState<ChartFilters>(defaultChartFilters);
  const [chartFiltersDraft, setChartFiltersDraft] = useState<ChartFilters>(defaultChartFilters);
  const [activites, setActivites] = useState<Activite[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [echeances, setEcheances] = useState<Echeance[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [rapport, setRapport] = useState<Rapport | null>(null);
  const [rapportsArchives, setRapportsArchives] = useState<RapportInstantane[]>([]);
  const [comptesComptables, setComptesComptables] = useState<CompteComptable[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [rapportFinancier, setRapportFinancier] = useState<RapportFinancier | null>(null);
  const [financeFilters, setFinanceFilters] = useState({ annee: String(new Date().getFullYear()), mois: "", activite_id: "", utilisateur_id: "" });
  const [accountDraft, setAccountDraft] = useState({ code: "", nom: "", classe: "depense", description: "" });
  const [accountCategoryIds, setAccountCategoryIds] = useState<number[]>([]);
  const [accountFormOpen, setAccountFormOpen] = useState(false);
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [accountClassFilter, setAccountClassFilter] = useState("all");
  const [budgetDraft, setBudgetDraft] = useState({ annee: String(new Date().getFullYear()), mois: "", activite_id: "", categorie_id: "", categorie_ids: "", montant_prevu: "", libelle: "" });
  const [editingAccount, setEditingAccount] = useState<CompteComptable | null>(null);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [budgetSearch, setBudgetSearch] = useState("");
  const [budgetActivityFilter, setBudgetActivityFilter] = useState("");
  const [budgetFormOpen, setBudgetFormOpen] = useState(false);
  const [budgetSaving, setBudgetSaving] = useState(false);
  const [utilisateurs, setUtilisateurs] = useState<User[]>([]);
  const [typesActivites, setTypesActivites] = useState<TypeActivite[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushSaving, setPushSaving] = useState(false);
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
  const [syncTooltip, setSyncTooltip] = useState(false);
  const [references, setReferences] = useState<{
    activites: Reference[];
    categories_transactions: Reference[];
    types_activites: TypeActivite[];
    utilisateurs: User[];
    roles: Role[];
  }>({ activites: [], categories_transactions: [], types_activites: [], utilisateurs: [], roles: [] });
  const [offlineCount, setOfflineCount] = useState(0);
  const [offlineMode, setOfflineMode] = useState(false);
  const [connectionAvailable, setConnectionAvailable] = useState(true);
  const isDisconnected = offlineMode || !connectionAvailable;
  const [connectionSummary, setConnectionSummary] = useState<ConnectionSummary | null>(null);
  const [connectionSummaryClock, setConnectionSummaryClock] = useState(Date.now());
  const [offlineLoading, setOfflineLoading] = useState(false);
  const [resolvingOperationId, setResolvingOperationId] = useState<string | null>(null);
  const queueSyncLock = useRef(false);
  const connectionAvailableRef = useRef(true);
  const [email, setEmail] = useState("admin@kouemanager.local");
  const [password, setPassword] = useState("Admin@1234");
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [userSaving, setUserSaving] = useState(false);
  const [recordSaving, setRecordSaving] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<number | null>(null);
  const [editingTransactionId, setEditingTransactionId] = useState<number | null>(null);
  const [editingArticleId, setEditingArticleId] = useState<number | null>(null);
  const [deletingRecordId, setDeletingRecordId] = useState<number | null>(null);
  const [montant, setMontant] = useState("");
  const [activiteDraft, setActiviteDraft] = useState({
    type_activite_id: "",
    gerant_utilisateur_id: "",
    code: "",
    nom: "",
    montant_versement: "0",
    date_demarrage: today(),
    statut: "actif",
    attributs: "",
  });
  const [transactionDraft, setTransactionDraft] = useState({
    activite_id: "",
    categorie_id: "",
    echeance_id: "",
    montant: "",
    date_transaction: today(),
    mode_paiement: "especes",
    note: "",
  });
  const [transactionReceipt, setTransactionReceipt] = useState<ReceiptFile | null>(null);
  const [roleDraft, setRoleDraft] = useState<{ id?: number; nom: string; description: string; permissions: number[] } | null>(null);
  const [permissionDraft, setPermissionDraft] = useState<{ id?: number; nom: string; roles: number[] } | null>(null);
  const [articleDraft, setArticleDraft] = useState({
    activite_id: "",
    nom: "",
    type_article: "bien_durable",
    quantite: "1",
    unite: "unite",
    valeur_unitaire: "0",
    seuil_alerte: "",
  });
  const [inventoryFormView, setInventoryFormView] = useState<"article" | "movement" | null>(null);
  const [mouvementDraft, setMouvementDraft] = useState({
    article_id: "",
    type_mouvement: "entree",
    quantite: "",
    motif: "",
    date_mouvement: today(),
  });
  const [rapportDraft, setRapportDraft] = useState({ debut: today(), fin: today() });
  const [typeDraft, setTypeDraft] = useState({
    nom: "",
    slug: "",
    frequence_versement: "aucun",
    a_versement_recurrent: false,
    icone: "",
    couleur: "",
    schema_champs: "",
  });
  const [userDraft, setUserDraft] = useState({
    role_id: "",
    nom: "",
    email: "",
    mot_de_passe: "",
    telephone: "",
    statut: "actif",
  });
  const [paramDrafts, setParamDrafts] = useState<Record<string, string>>({});
  const [showRoleForm, setShowRoleForm] = useState(false);
  const [showPermissionForm, setShowPermissionForm] = useState(false);
  const [showUserForm, setShowUserForm] = useState(false);
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [searchRole, setSearchRole] = useState("");
  const [searchPermission, setSearchPermission] = useState("");
  const [searchUser, setSearchUser] = useState("");
  const [headerSearch, setHeaderSearch] = useState("");
  const [headerSearchFocused, setHeaderSearchFocused] = useState(false);
  const headerSearchResults = headerSearch.trim()
    ? routes.filter(([key, label]) => canOpenRoute(key) && t(label).toLocaleLowerCase().includes(headerSearch.trim().toLocaleLowerCase())).slice(0, 5)
    : [];
  const themed = (node: React.ReactNode) => (
    <GlobalTypography fontId={fontId}>
      <AppThemeContext.Provider value={{ styles, colors }}>
        <AppLocaleContext.Provider value={{ lang, t, loading: refreshing }}>{node}</AppLocaleContext.Provider>
      </AppThemeContext.Provider>
    </GlobalTypography>
  );

  useEffect(() => {
    if (user) {
      void AsyncStorage.setItem("koue_user", JSON.stringify(user));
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
        imageUri: user.plateforme?.image_url ?? "",
      });
    }
  }, [user]);

  useEffect(() => {
    void bootstrap();
  }, []);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(menuProgress, { toValue: menuOpen ? 1 : 0, duration: menuOpen ? 300 : 220, easing: menuOpen ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.spring(menuIconProgress, { toValue: menuOpen ? 1 : 0, speed: 18, bounciness: 3, useNativeDriver: true }),
    ]).start();
  }, [menuOpen, menuProgress, menuIconProgress]);

  useEffect(() => {
    if (!ready || !user || isDisconnected) return;
    const syncPending = async () => {
      const queue = await getQueue();
      if (queue.some((operation) => operation.status === "pending")) void retryQueueSync();
    };
    void syncPending();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void syncPending();
    });
    return () => subscription.remove();
  }, [ready, user, isDisconnected]);

  useEffect(() => {
    if (!ready || !user) return;
    let active = true;
    let checking = false;
    const checkConnection = async () => {
      if (checking) return;
      checking = true;
      try {
        const available = await checkApiConnectivity();
        if (active && connectionAvailableRef.current !== available) {
          const wasDisconnected = offlineMode || !connectionAvailableRef.current;
          const isNowDisconnected = offlineMode || !available;
          connectionAvailableRef.current = available;
          setConnectionAvailable(available);
          if (wasDisconnected !== isNowDisconnected) {
            showToast(t(isNowDisconnected ? "connectionOffline" : "connectionOnline"));
            if (isNowDisconnected) {
              setOfflineLoading(true);
              setTimeout(() => setOfflineLoading(false), 450);
            } else void retryQueueSync();
          }
        }
      } finally {
        checking = false;
      }
    };
    void checkConnection();
    const interval = setInterval(() => { if (AppState.currentState === "active") void checkConnection(); }, 12000);
    return () => { active = false; clearInterval(interval); };
  }, [ready, user, lang, offlineMode]);

  const showConnectionSummary = ["parametres", "tableau-bord", "activites", "audit", "info-plateforme"].includes(route);
  useEffect(() => {
    if (!ready || !user || !showConnectionSummary) return;
    const key = `koue_connection_summary:${user.id}`;
    let active = true;
    const refreshSummary = async () => {
      if (isDisconnected) {
        try {
          const cached = await AsyncStorage.getItem(key);
          if (cached && active) setConnectionSummary(JSON.parse(cached) as ConnectionSummary);
        } catch { /* Keep the last in-memory summary when cached data is malformed. */ }
        return;
      }
      try {
        const response = await api<{ donnees: Omit<ConnectionSummary, "receivedAt"> }>("synthese-connexion");
        if (!active) return;
        const summary = { ...response.donnees, receivedAt: Date.now() };
        setConnectionSummary(summary);
        await AsyncStorage.setItem(key, JSON.stringify(summary));
      } catch { /* Keep the last successful snapshot if the metrics endpoint is unavailable. */ }
    };
    void refreshSummary();
    const poll = setInterval(() => { if (AppState.currentState === "active") void refreshSummary(); }, 60_000);
    const clock = setInterval(() => setConnectionSummaryClock(Date.now()), 60_000);
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") void refreshSummary(); });
    return () => { active = false; clearInterval(poll); clearInterval(clock); subscription.remove(); };
  }, [ready, user?.id, route, isDisconnected]);

  async function bootstrap() {
    const savedLang = await AsyncStorage.getItem("koue_lang");
    if (savedLang === "fr" || savedLang === "en" || savedLang === "es") setLang(savedLang);
    const savedTheme = await AsyncStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme) setThemeId(getTheme(savedTheme).id);
    const savedFont = await AsyncStorage.getItem(FONT_STORAGE_KEY);
    if (savedFont && fonts.some((font) => font.id === savedFont)) setFontId(savedFont as FontId);
    const savedToken = await getToken();
    const savedUserJson = await AsyncStorage.getItem("koue_user");
    let savedUser: User | null = null;
    try { savedUser = savedUserJson ? JSON.parse(savedUserJson) as User : null; } catch { savedUser = null; }
    if (savedToken) {
      try {
        const me = await api<{ utilisateur: User }>("moi");
        setOfflineQueueOwner(me.utilisateur.id);
        setUserState(me.utilisateur);
        await AsyncStorage.setItem("koue_user", JSON.stringify(me.utilisateur));
        setPushEnabled(Boolean(await AsyncStorage.getItem(pushTokenStorageKey)));
        try { await loadData(); } catch { /* Keep the stored account and queued operations available offline. */ }
      } catch {
        if (savedUser) {
          setOfflineQueueOwner(savedUser.id);
          setUserState(savedUser);
          setConnectionAvailable(false);
          connectionAvailableRef.current = false;
          setOfflineCount((await getQueue()).length);
        } else await clearToken();
      }
    }
    setOfflineCount((await getQueue()).length);
    setReady(true);
  }

  function changeLanguage(nextLang: Language) {
    setLang(nextLang);
    void AsyncStorage.setItem("koue_lang", nextLang);
  }

  function changeTheme(nextTheme: ThemeId) {
    setThemeId(nextTheme);
    void AsyncStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  }

  function changeFont(nextFont: FontId) {
    setFontId(nextFont);
    void AsyncStorage.setItem(FONT_STORAGE_KEY, nextFont);
  }

  function routeLabelKey(currentRoute: RouteKey) {
    if (currentRoute === "roles") return "roles";
    if (currentRoute === "permissions") return "permissions";
    if (currentRoute === "info-plateforme" || currentRoute === "info-compte") return "infos";
    return (routes.find((item) => item[0] === currentRoute)?.[1] as string) ?? "dashboard";
  }

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast((current) => current === message ? null : current), 3200);
  }

  async function handleLogin() {
    if (loginSubmitting) return;
    const startedAt = Date.now();
    setLoginSubmitting(true);
    try {
      const response = await login(email, password);
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, 4000 - (Date.now() - startedAt))));
      await setToken(response.jeton);
      setOfflineQueueOwner(response.utilisateur.id);
      setArticles([]);
      setDashboard({});
      setUserState(response.utilisateur);
      await loadData();
    } catch (error) {
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, 4000 - (Date.now() - startedAt))));
      Alert.alert("Connexion impossible", error instanceof Error ? error.message : "Erreur inconnue");
    } finally {
      setLoginSubmitting(false);
    }
  }

  async function loadData() {
    setRefreshing(true);
    try {
      const [home, refs] = await Promise.all([
        can("voir-tableau-de-bord") ? api<Dashboard>("tableau-bord") : Promise.resolve({}),
        api<{
          activites: Reference[];
          categories_transactions: Reference[];
          types_activites: TypeActivite[];
          utilisateurs: User[];
          roles: Role[];
        }>("references"),
      ]);
      setDashboard(home);
      setReferences({
        activites: refs.activites ?? [],
        categories_transactions: refs.categories_transactions ?? [],
        types_activites: refs.types_activites ?? [],
        utilisateurs: refs.utilisateurs ?? [],
        roles: refs.roles ?? [],
      });
    } finally {
      setRefreshing(false);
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
      await enqueueOperation({ path: "moi", method: "PUT", payload });
      setOfflineCount((await getQueue()).length);
      setEditingProfile(false);
      showToast(t("operationQueued"));
      return;
    }

    await api("moi", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    const me = await api<{ utilisateur: User }>("moi");
    setOfflineQueueOwner(me.utilisateur.id);
    setUserState(me.utilisateur);
    setEditingProfile(false);
  }

  async function savePlatform() {
    if (!user?.plateforme?.id || !can("gerer-les-plateformes")) return;
    if (isDisconnected) {
      const payload = { nom: platformForm.nom, slug: platformForm.slug, email_contact: platformForm.email_contact, telephone_contact: platformForm.telephone_contact, adresse: platformForm.adresse, statut: user.plateforme.statut ?? "actif", limite_utilisateurs: user.plateforme.limite_utilisateurs ?? 10, limite_activites: user.plateforme.limite_activites ?? 25 };
      await enqueueOperation({ path: `plateformes/${user.plateforme.id}`, method: "PUT", payload, permission: "gerer-les-plateformes" });
      setOfflineCount((await getQueue()).length);
      setEditingPlatform(false);
      showToast(t("operationQueued"));
      return;
    }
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
    try {
      await api(`plateformes/${user.plateforme.id}`, { method: "POST", body: payload, headers: { "X-HTTP-Method-Override": "PUT" } });
      const me = await api<{ utilisateur: User }>("moi");
      setOfflineQueueOwner(me.utilisateur.id);
      setUserState(me.utilisateur);
      setEditingPlatform(false);
      showToast(t("platformSaved"));
    } catch (error) {
      if (error instanceof TypeError) {
        const queuedPayload = { nom: platformForm.nom, slug: platformForm.slug, email_contact: platformForm.email_contact, telephone_contact: platformForm.telephone_contact, adresse: platformForm.adresse, statut: user.plateforme.statut ?? "actif", limite_utilisateurs: user.plateforme.limite_utilisateurs ?? 10, limite_activites: user.plateforme.limite_activites ?? 25 };
        await enqueueOperation({ path: `plateformes/${user.plateforme.id}`, method: "PUT", payload: queuedPayload, permission: "gerer-les-plateformes", lastError: error.message });
        setOfflineCount((await getQueue()).length); setEditingPlatform(false); showToast(t("operationQueued")); return;
      }
      Alert.alert(t("error"), error instanceof Error ? error.message : t("saveFailed"));
    }
    finally { setPlatformSaving(false); }
  }

  async function uploadPlatformLogo(uri: string, asset?: ImagePicker.ImagePickerAsset) {
    if (!user?.plateforme?.id || !can("gerer-les-plateformes")) { Alert.alert(t("permissionDenied")); return; }
    if (asset?.fileSize && asset.fileSize > 8 * 1024 * 1024) { Alert.alert(t("error"), t("dropLogo")); return; }
    setPlatformLogoSaving(true);
    setPlatformForm((prev) => ({ ...prev, imageUri: uri }));
    const extension = asset?.fileName?.split(".").pop()?.toLowerCase();
    const mimeByExtension: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif", avif: "image/avif" };
    const allowedMimes = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/avif"];
    const mime = asset?.mimeType && allowedMimes.includes(asset.mimeType) ? asset.mimeType : mimeByExtension[extension ?? ""];
    if (!mime) { setPlatformLogoSaving(false); setPlatformForm((prev) => ({ ...prev, imageUri: user.plateforme?.image_url ?? "" })); Alert.alert(t("error"), t("dropLogo")); return; }
    const ext = mime.split("/")[1] === "jpeg" ? "jpg" : mime.split("/")[1];
    if (isDisconnected) {
      try {
        const persistentUri = `${FileSystem.documentDirectory}client-logo-${Date.now()}.${ext}`;
        await FileSystem.copyAsync({ from: uri, to: persistentUri });
        await enqueueOperation({ path: `plateformes/${user.plateforme.id}/logo`, method: "POST", payload: { __fileUpload: { field: "image", uri: persistentUri, name: `client-logo.${ext}`, type: mime } }, permission: "gerer-les-plateformes" });
        setOfflineCount((await getQueue()).length);
        setPlatformForm((prev) => ({ ...prev, imageUri: persistentUri }));
        showToast(t("operationQueued"));
      } catch (error) { Alert.alert(t("saveError"), error instanceof Error ? error.message : t("saveFailed")); }
      return;
    }
    const payload = new FormData();
    payload.append("image", { uri, name: `plateforme-logo.${ext}`, type: mime } as unknown as Blob);
    try {
      await api(`plateformes/${user.plateforme.id}/logo`, { method: "POST", body: payload });
      const me = await api<{ utilisateur: User }>("moi");
      setUserState(me.utilisateur);
      setPlatformForm((prev) => ({ ...prev, imageUri: me.utilisateur.plateforme?.image_url ?? "" }));
      showToast(t("logoSaved"));
    } catch (error) {
      if (error instanceof TypeError) {
        try {
          const persistentUri = `${FileSystem.documentDirectory}client-logo-${Date.now()}.${ext}`;
          await FileSystem.copyAsync({ from: uri, to: persistentUri });
          await enqueueOperation({ path: `plateformes/${user.plateforme.id}/logo`, method: "POST", payload: { __fileUpload: { field: "image", uri: persistentUri, name: `client-logo.${ext}`, type: mime } }, permission: "gerer-les-plateformes", lastError: error.message });
          setOfflineCount((await getQueue()).length); setPlatformForm((prev) => ({ ...prev, imageUri: persistentUri })); showToast(t("operationQueued")); return;
        } catch (storageError) { Alert.alert(t("saveError"), storageError instanceof Error ? storageError.message : t("saveFailed")); return; }
      }
      setPlatformForm((prev) => ({ ...prev, imageUri: user.plateforme?.image_url ?? "" }));
      Alert.alert(t("error"), error instanceof Error ? error.message : t("saveFailed"));
    } finally { setPlatformLogoSaving(false); }
  }

  function removePlatformLogo() {
    if (!user?.plateforme?.id || !can("gerer-les-plateformes")) return;
    Alert.alert(t("removeLogoTitle"), t("removeLogoText"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("removeLogo"), style: "destructive", onPress: async () => {
        setPlatformLogoSaving(true);
        try {
          if (isDisconnected) {
            await enqueueOperation({ path: `plateformes/${user.plateforme!.id}/logo`, method: "DELETE", payload: null, permission: "gerer-les-plateformes" });
            setOfflineCount((await getQueue()).length);
            setPlatformForm((prev) => ({ ...prev, imageUri: "" }));
            showToast(t("operationQueued"));
            return;
          }
          await api(`plateformes/${user.plateforme!.id}/logo`, { method: "DELETE" });
          const me = await api<{ utilisateur: User }>("moi");
          setUserState(me.utilisateur);
          setPlatformForm((prev) => ({ ...prev, imageUri: "" }));
          showToast(t("logoRemoved"));
        } catch (error) {
          if (error instanceof TypeError) { await enqueueOperation({ path: `plateformes/${user.plateforme!.id}/logo`, method: "DELETE", payload: null, permission: "gerer-les-plateformes", lastError: error.message }); setOfflineCount((await getQueue()).length); setPlatformForm((prev) => ({ ...prev, imageUri: "" })); showToast(t("operationQueued")); return; }
          Alert.alert(t("error"), error instanceof Error ? error.message : t("saveFailed"));
        }
        finally { setPlatformLogoSaving(false); }
      } },
    ]);
  }

  async function chargerRapportFinancierMobile() {
    const query = new URLSearchParams(Object.fromEntries(Object.entries(financeFilters).filter(([, value]) => value)));
    setRapportFinancier((await api<{ donnees: RapportFinancier }>(`comptabilite/rapports?${query}`)).donnees);
  }

  async function sauvegarderCompteMobile() {
    if (accountSaving) return;
    const payload = { ...accountDraft, categorie_ids: accountCategoryIds };
    if (!payload.code.trim() || !payload.nom.trim()) { Alert.alert(t("error"), t("requiredFields")); return; }
    if (!can("gerer-plan-comptable")) return;
    setAccountSaving(true);
    try {
      if (isDisconnected) { await enqueueOperation({ path: editingAccount ? `comptabilite/plan/${editingAccount.id}` : "comptabilite/plan", method: editingAccount ? "PUT" : "POST", payload: { ...payload, actif: true }, permission: "gerer-plan-comptable" }); setOfflineCount((await getQueue()).length); showToast(t("operationQueued")); }
      else { await api(editingAccount ? `comptabilite/plan/${editingAccount.id}` : "comptabilite/plan", { method: editingAccount ? "PUT" : "POST", body: JSON.stringify({ ...payload, actif: true }) }); setComptesComptables((await api<{ donnees: CompteComptable[] }>("comptabilite/plan")).donnees); showToast(t("saved")); }
      setEditingAccount(null); setAccountFormOpen(false); setAccountDraft({ code: "", nom: "", classe: "depense", description: "" }); setAccountCategoryIds([]);
    } catch (error) { Alert.alert(t("error"), error instanceof Error ? error.message : t("saveFailed")); }
    finally { setAccountSaving(false); }
  }

  async function sauvegarderBudgetMobile() {
    if (budgetSaving) return;
    if (!can("gerer-budgets") || !budgetDraft.montant_prevu) return;
    const categorieIds = budgetDraft.categorie_ids ? budgetDraft.categorie_ids.split(",").map(Number).filter(Number.isFinite) : [];
    const payload = { ...budgetDraft, annee: Number(budgetDraft.annee), mois: budgetDraft.mois ? Number(budgetDraft.mois) : null, activite_id: budgetDraft.activite_id ? Number(budgetDraft.activite_id) : null, categorie_id: categorieIds[0] ?? null, categorie_ids: categorieIds, montant_prevu: Number(budgetDraft.montant_prevu) };
    setBudgetSaving(true);
    try {
      if (isDisconnected) { await enqueueOperation({ path: editingBudget ? `comptabilite/budgets/${editingBudget.id}` : "comptabilite/budgets", method: editingBudget ? "PUT" : "POST", payload, permission: "gerer-budgets" }); setOfflineCount((await getQueue()).length); showToast(t("operationQueued")); }
      else { await api(editingBudget ? `comptabilite/budgets/${editingBudget.id}` : "comptabilite/budgets", { method: editingBudget ? "PUT" : "POST", body: JSON.stringify(payload) }); setBudgets((await api<{ donnees: Budget[] }>(`comptabilite/budgets?annee=${financeFilters.annee}`)).donnees); showToast(t("saved")); }
      setEditingBudget(null); setBudgetFormOpen(false); setBudgetDraft((draft) => ({ ...draft, categorie_id: "", categorie_ids: "", montant_prevu: "", libelle: "" }));
    } catch (error) { Alert.alert(t("error"), error instanceof Error ? error.message : t("saveFailed")); }
    finally { setBudgetSaving(false); }
  }

  async function supprimerComptabiliteMobile(kind: "plan" | "budgets", id: number) {
    const permission = kind === "plan" ? "gerer-plan-comptable" : "gerer-budgets";
    if (!can(permission)) return;
    Alert.alert(t("deleteRecordTitle"), t("deleteRecordText"), [{ text: t("cancel"), style: "cancel" }, { text: t("delete"), style: "destructive", onPress: () => { void (async () => {
      const path = `comptabilite/${kind}/${id}`;
      try {
        if (isDisconnected) { await enqueueOperation({ path, method: "DELETE", payload: null, permission }); setOfflineCount((await getQueue()).length); showToast(t("operationQueued")); }
        else { await api(path, { method: "DELETE" }); if (kind === "plan") setComptesComptables((await api<{ donnees: CompteComptable[] }>("comptabilite/plan")).donnees); else setBudgets((await api<{ donnees: Budget[] }>(`comptabilite/budgets?annee=${financeFilters.annee}`)).donnees); showToast(t("recordDeleted")); }
      } catch (error) { Alert.alert(t("error"), error instanceof Error ? error.message : t("deleteError")); }
    })(); } }]);
  }

  async function openRoute(nextRoute: RouteKey) {
    if (!canOpenRoute(nextRoute)) { showToast(t("permissionDenied")); return; }
    setRoute(nextRoute);
    setMenuOpen(false);
    setUsersMenuOpen(false);
    setRefreshing(true);
    try {
      if ((nextRoute === "info-plateforme" || nextRoute === "infos") && user?.plateforme?.id) {
        const response = await api<{ donnees: NonNullable<User["plateforme"]> & { activites?: ActivityPaymentDays[] } }>(`plateformes/${user.plateforme.id}`);
        setClientPaymentActivities(response.donnees.activites ?? []);
        const { activites: _activites, ...plateforme } = response.donnees;
        const updatedUser = { ...user, plateforme };
        setUserState(updatedUser);
      }
      if (nextRoute === "tableau-bord") setDashboard(await api<Dashboard>("tableau-bord"));
      if (nextRoute === "vue-ensemble") {
        const response = await api<{ graphiques: Graphique[]; filtres: ChartFilters }>(`graphiques/vue-ensemble?${filtersToQuery(chartFilters)}`);
        setVueEnsemble(response.graphiques ?? []);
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
      if (nextRoute === "rapports-financiers") await chargerRapportFinancierMobile();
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
        setParamDrafts(Object.fromEntries(response.donnees.map((item) => [item.cle, item.valeur ?? ""])));
        setPaymentDayActivities(response.activites ?? []);
        setPaymentDayDraft(Object.fromEntries((response.activites ?? []).map((item) => [String(item.id), item.jours_versement ?? []])));
        setSelectedPaymentActivityIds([]);
        setSelectedPaymentDays([]);
      }
    } catch (error) {
      Alert.alert("Chargement impossible", error instanceof Error ? error.message : "Erreur inconnue");
    } finally {
      setRefreshing(false);
    }
  }

  async function refreshCurrentPage() {
    if (refreshing || !user) return;
    if (isDisconnected) { Alert.alert(t("offline"), t("connectionOffline")); return; }
    setRefreshing(true);
    let loaded = false;
    try {
      const response = await api<{ utilisateur: User }>("moi");
      setUserState(response.utilisateur);
      setOfflineQueueOwner(response.utilisateur.id);
      loaded = true;
    } catch (error) {
      Alert.alert(t("error"), error instanceof Error ? error.message : t("saveFailed"));
    } finally {
      setRefreshing(false);
    }
    if (loaded) await openRoute(route);
  }

  async function submitTransactionRapide(type: "revenu" | "decaissement") {
    if (recordSaving) return;
    if (!can("saisir-des-transactions")) {
      Alert.alert(t("permissionDenied"));
      return;
    }
    const selectedActivityIds = transactionDraft.activite_id.split(",").filter(Boolean);
    const selectedCategoryIds = transactionDraft.categorie_id.split(",").filter(Boolean);
    const selectedDeadlineIds = transactionDraft.echeance_id.split(",").filter(Boolean);
    const selectedPaymentMethods = transactionDraft.mode_paiement.split(",").filter(Boolean);
    const activite = references.activites.find((item) => String(item.id) === selectedActivityIds[0]) ?? references.activites[0];
    const categorie = references.categories_transactions.find((item) => String(item.id) === selectedCategoryIds[0])
      ?? references.categories_transactions.find((item) => item.nature === type);
    const amount = transactionDraft.montant || montant;
    if (!activite || !categorie || !amount) {
      Alert.alert("Information manquante", "Selectionnez un montant et verifiez les references.");
      return;
    }

    const receipt = transactionReceipt;
    const payload: Record<string, unknown> = {
      activite_id: selectedActivityIds.length ? selectedActivityIds : [String(activite.id)],
      categorie_id: selectedCategoryIds.length ? selectedCategoryIds : [String(categorie.id)],
      type,
      montant: amount,
      echeance_id: selectedDeadlineIds,
      mode_paiement: selectedPaymentMethods,
      date_transaction: transactionDraft.date_transaction,
      note: transactionDraft.note || undefined,
      justificatif: receipt ?? undefined,
    };

    const editingId = editingTransactionId;
    const operationId = resolvingOperationId ?? createOperationId();
    if (isDisconnected) {
      if (editingId && receipt) payload._method = "PUT";
      await enqueueOperation({ id: operationId, path: editingId ? `transactions/${editingId}` : "transactions", method: editingId && !receipt ? "PUT" : "POST", payload, permission: editingId ? "gerer-les-transactions" : "saisir-des-transactions", status: "pending", lastError: undefined });
      setOfflineCount((await getQueue()).length);
      setResolvingOperationId(null);
      setMontant("");
      setTransactionDraft((draft) => ({ ...draft, montant: "", note: "" }));
      setTransactionReceipt(null);
      Alert.alert(t("offline"), t("operationQueued"));
      return;
    }
    setRecordSaving(true);
    try {
      if (editingId && receipt) payload._method = "PUT";
      await api(editingId ? `transactions/${editingId}` : "transactions", {
        method: editingId && !receipt ? "PUT" : "POST",
        headers: editingId ? undefined : { "Idempotency-Key": operationId },
        body: receipt ? transactionFormData(payload, receipt) : JSON.stringify(payload),
      });
      if (operationId) await removeQueuedOperation(operationId);
      setResolvingOperationId(null);
      setOfflineCount((await getQueue()).length);
      setMontant("");
      setTransactionDraft((draft) => ({ ...draft, montant: "", note: "" }));
      setTransactionReceipt(null);
      setEditingTransactionId(null);
      showToast(t(editingId ? "transactionUpdated" : "transactionCreated"));
      try {
        await loadData();
        await openRoute(type === "revenu" ? "versements" : "depenses");
      } catch (error) {
        Alert.alert(t("syncErrorTitle"), error instanceof Error ? error.message : t("syncError"));
      }
    } catch (error) {
      if (editingId && error instanceof TypeError) {
        if (receipt) payload._method = "PUT";
        await enqueueOperation({ id: operationId, path: `transactions/${editingId}`, method: editingId && !receipt ? "PUT" : "POST", payload, permission: "gerer-les-transactions", status: "pending", lastError: error.message });
        setOfflineCount((await getQueue()).length);
        setResolvingOperationId(null);
        setMontant("");
        setTransactionDraft((draft) => ({ ...draft, montant: "", note: "" }));
        setTransactionReceipt(null);
        setEditingTransactionId(null);
        showToast(t("operationQueued"));
        return;
      }
      if (editingId) { Alert.alert(t("saveError"), error instanceof Error ? error.message : "Erreur API"); return; }
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
        if (operationId) await updateQueuedOperation(operationId, { payload, status: "conflict", lastError: error.message });
        Alert.alert(t("syncConflictTitle"), error.message);
        setOfflineCount((await getQueue()).length);
        return;
      }
      await enqueueOperation({ id: operationId, path: "transactions", method: "POST", payload, permission: "saisir-des-transactions", status: "pending", lastError: error instanceof Error ? error.message : undefined });
      setOfflineCount((await getQueue()).length);
      setResolvingOperationId(null);
      Alert.alert(t("offline"), t("operationQueued"));
    } finally {
      setRecordSaving(false);
    }
  }

  async function choisirJustificatif() {
    if (!can("saisir-des-transactions")) { Alert.alert(t("permissionDenied")); return; }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert(t("receiptPermissionTitle"), t("receiptPermissionText")); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: false, quality: 0.9 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const mimeType = asset.mimeType ?? (asset.fileName?.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");
    if (asset.fileSize && asset.fileSize > 4 * 1024 * 1024) { Alert.alert(t("receiptTooLarge")); return; }
    const name = asset.fileName || `justificatif-${Date.now()}.${mimeType === "image/png" ? "png" : "jpg"}`;
    const persistentUri = `${FileSystem.documentDirectory}justificatif-${Date.now()}-${name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    try {
      await FileSystem.copyAsync({ from: asset.uri, to: persistentUri });
      setTransactionReceipt({ uri: persistentUri, name, type: mimeType });
    } catch (error) {
      Alert.alert(t("receiptSelectError"), error instanceof Error ? error.message : t("receiptSelectError"));
    }
  }

  async function submitActiviteMobile() {
    if (recordSaving) return;
    if (!can("gerer-les-activites")) { Alert.alert(t("permissionDenied")); return; }
    if (!activiteDraft.type_activite_id || !activiteDraft.code || !activiteDraft.nom) {
      Alert.alert("Information manquante", "Renseignez le type, le code et le nom.");
      return;
    }

    const payload = { ...activiteDraft, type_activite_id: Number(activiteDraft.type_activite_id), gerant_utilisateur_id: activiteDraft.gerant_utilisateur_id ? Number(activiteDraft.gerant_utilisateur_id) : null, montant_versement: Number(activiteDraft.montant_versement || 0), attributs: parseJsonObject(activiteDraft.attributs) };
    if (isDisconnected) {
      await enqueueOperation({ path: editingActivityId ? `activites/${editingActivityId}` : "activites", method: editingActivityId ? "PUT" : "POST", payload, permission: "gerer-les-activites" });
      setOfflineCount((await getQueue()).length);
      showToast(t("operationQueued"));
      setActiviteDraft({ type_activite_id: "", gerant_utilisateur_id: "", code: "", nom: "", montant_versement: "0", date_demarrage: today(), statut: "actif", attributs: "" });
      return;
    }

    setRecordSaving(true);
    try {
    await api(editingActivityId ? `activites/${editingActivityId}` : "activites", {
      method: editingActivityId ? "PUT" : "POST",
      body: JSON.stringify(payload),
    });
    setActiviteDraft({ type_activite_id: "", gerant_utilisateur_id: "", code: "", nom: "", montant_versement: "0", date_demarrage: today(), statut: "actif", attributs: "" });
    setEditingActivityId(null);
    showToast(t(editingActivityId ? "activityUpdated" : "activityCreated"));
    await loadData();
    await openRoute("activites");
    } catch (error) {
      if (error instanceof TypeError) {
        await enqueueOperation({ path: editingActivityId ? `activites/${editingActivityId}` : "activites", method: editingActivityId ? "PUT" : "POST", payload, permission: "gerer-les-activites", lastError: error.message });
        setOfflineCount((await getQueue()).length);
        setActiviteDraft({ type_activite_id: "", gerant_utilisateur_id: "", code: "", nom: "", montant_versement: "0", date_demarrage: today(), statut: "actif", attributs: "" });
        setEditingActivityId(null);
        showToast(t("operationQueued"));
        return;
      }
      Alert.alert(t("saveError"), error instanceof Error ? error.message : "Erreur API");
    }
    finally { setRecordSaving(false); }
  }

  async function submitArticleMobile() {
    if (recordSaving) return;
    if (!can("gerer-l-inventaire")) { Alert.alert(t("permissionDenied")); return; }
    if (!articleDraft.activite_id || !articleDraft.nom) {
      Alert.alert("Information manquante", "Renseignez l'activite et le nom de l'article.");
      return;
    }

    const payload = { ...articleDraft, attributs: articles.find((item) => item.id === editingArticleId)?.attributs ?? {} };
    if (isDisconnected) {
      await enqueueOperation({ path: editingArticleId ? `inventaire/${editingArticleId}` : "inventaire", method: editingArticleId ? "PUT" : "POST", payload, permission: "gerer-l-inventaire" });
      setOfflineCount((await getQueue()).length);
      showToast(t("operationQueued"));
      setArticleDraft({ activite_id: "", nom: "", type_article: "bien_durable", quantite: "1", unite: "unite", valeur_unitaire: "0", seuil_alerte: "" });
      setEditingArticleId(null);
      setInventoryFormView(null);
      return;
    }

    setRecordSaving(true);
    try {
    await api(editingArticleId ? `inventaire/${editingArticleId}` : "inventaire", { method: editingArticleId ? "PUT" : "POST", body: JSON.stringify(payload) });
    setArticleDraft({ activite_id: "", nom: "", type_article: "bien_durable", quantite: "1", unite: "unite", valeur_unitaire: "0", seuil_alerte: "" });
    setEditingArticleId(null);
    setInventoryFormView(null);
    showToast(t(editingArticleId ? "articleUpdated" : "articleCreated"));
    await openRoute("inventaire");
    } catch (error) {
      if (error instanceof TypeError) {
        await enqueueOperation({ path: editingArticleId ? `inventaire/${editingArticleId}` : "inventaire", method: editingArticleId ? "PUT" : "POST", payload, permission: "gerer-l-inventaire", lastError: error.message });
        setOfflineCount((await getQueue()).length);
        setArticleDraft({ activite_id: "", nom: "", type_article: "bien_durable", quantite: "1", unite: "unite", valeur_unitaire: "0", seuil_alerte: "" });
        setEditingArticleId(null);
        setInventoryFormView(null);
        showToast(t("operationQueued"));
        return;
      }
      Alert.alert(t("saveError"), error instanceof Error ? error.message : "Erreur API");
    }
    finally { setRecordSaving(false); }
  }

  function confirmerSuppression(type: "activites" | "transactions" | "inventaire", id: number) {
    if (deletingRecordId !== null) return;
    Alert.alert(t("deleteRecordTitle"), t("deleteRecordText"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("delete"), style: "destructive", onPress: () => { void (async () => {
        setDeletingRecordId(id);
        try {
          if (isDisconnected) {
            await enqueueOperation({ path: `${type}/${id}`, method: "DELETE", payload: null, permission: type === "activites" ? "gerer-les-activites" : type === "transactions" ? "gerer-les-transactions" : "gerer-l-inventaire" });
            setOfflineCount((await getQueue()).length);
            showToast(t("operationQueued"));
          } else {
            await api(`${type}/${id}`, { method: "DELETE" });
            await openRoute(route);
            showToast(t("recordDeleted"));
          }
        }
        catch (error) { Alert.alert(t("deleteError"), error instanceof Error ? error.message : "Erreur API"); }
        finally { setDeletingRecordId(null); }
      })(); } },
    ]);
  }

  function modifierActivite(item: Activite) {
    setEditingActivityId(item.id);
    setActiviteDraft({ type_activite_id: String(item.type_activite_id ?? ""), gerant_utilisateur_id: String(item.gerant_utilisateur_id ?? ""), code: item.code, nom: item.nom, montant_versement: String(item.montant_versement), date_demarrage: item.date_demarrage?.slice(0, 10) ?? today(), statut: item.statut, attributs: JSON.stringify(item.attributs ?? {}) });
  }

  function modifierTransaction(item: Transaction) {
    setEditingTransactionId(item.id);
    setTransactionReceipt(null);
    setTransactionDraft({ activite_id: String(item.activite_id ?? ""), categorie_id: String(item.categorie_id ?? ""), echeance_id: String(item.echeance_id ?? ""), montant: String(item.montant), date_transaction: item.date_transaction.slice(0, 10), mode_paiement: item.mode_paiement, note: item.note ?? "" });
  }

  function modifierArticle(item: Article) {
    setInventoryFormView("article");
    setEditingArticleId(item.id);
    setArticleDraft({ activite_id: String(item.activite_id ?? ""), nom: item.nom, type_article: item.type_article, quantite: String(item.quantite), unite: item.unite, valeur_unitaire: String(item.valeur_unitaire), seuil_alerte: item.seuil_alerte == null ? "" : String(item.seuil_alerte) });
  }

  async function submitMouvementMobile() {
    if (!can("gerer-l-inventaire")) { Alert.alert(t("permissionDenied")); return; }
    const selectedArticleIds = mouvementDraft.article_id.split(",").filter(Boolean);
    if (!selectedArticleIds.length || !mouvementDraft.quantite || !mouvementDraft.motif) {
      Alert.alert("Information manquante", "Selectionnez l'article, la quantite et le motif.");
      return;
    }

    const { article_id, ...payload } = mouvementDraft;
    if (isDisconnected) {
      await enqueueOperation({ path: `inventaire/${selectedArticleIds[0]}/mouvements`, method: "POST", payload: { ...payload, article_inventaire_id: selectedArticleIds }, permission: "gerer-l-inventaire" });
      setOfflineCount((await getQueue()).length);
      setMouvementDraft({ article_id: "", type_mouvement: "entree", quantite: "", motif: "", date_mouvement: today() });
      setInventoryFormView(null);
      showToast(t("operationQueued"));
      return;
    }
    try {
      await api(`inventaire/${selectedArticleIds[0]}/mouvements`, { method: "POST", body: JSON.stringify({ ...payload, article_inventaire_id: selectedArticleIds }) });
    } catch (error) {
      if (!(error instanceof TypeError)) { Alert.alert(t("saveError"), error instanceof Error ? error.message : "Erreur API"); return; }
      await enqueueOperation({ path: `inventaire/${selectedArticleIds[0]}/mouvements`, method: "POST", payload: { ...payload, article_inventaire_id: selectedArticleIds }, permission: "gerer-l-inventaire", lastError: error.message });
      setOfflineCount((await getQueue()).length);
      setMouvementDraft({ article_id: "", type_mouvement: "entree", quantite: "", motif: "", date_mouvement: today() });
      setInventoryFormView(null);
      showToast(t("operationQueued"));
      return;
    }
    setMouvementDraft({ article_id: "", type_mouvement: "entree", quantite: "", motif: "", date_mouvement: today() });
    setInventoryFormView(null);
    await openRoute("inventaire");
  }

  async function filtrerRapportMobile() {
    if (isDisconnected) { Alert.alert(t("offline"), t("reportOnlineOnly")); return; }
    const query = new URLSearchParams(rapportDraft).toString();
    setRapport((await api<{ donnees: Rapport }>(`rapports/bilan?${query}`)).donnees);
  }

  async function figerRapportMobile() {
    if (!can("figer-les-rapports")) { Alert.alert(t("permissionDenied")); return; }
    if (isDisconnected) { Alert.alert(t("offline"), t("reportOnlineOnly")); return; }
    const query = rapport?.periode ? new URLSearchParams(rapport.periode).toString() : new URLSearchParams(rapportDraft).toString();
    await api(`rapports/figer?${query}`, { method: "POST", body: "{}" });
    showToast(t("reportArchived"));
    const archives = await api<{ donnees: { data: RapportInstantane[] } }>("rapports/instantanes");
    setRapportsArchives(archives.donnees.data);
  }

  async function exporterRapportExcelMobile() {
    if (!rapport?.activites) return;
    try {
      const rows = [
        [t("code"), t("activities"), t("type"), t("income"), t("decaissements"), t("result")],
        ...rapport.activites.map((activity) => [activity.code, activity.nom, activity.type_activite ?? "", activity.revenus, activity.decaissements, activity.resultat]),
        ["", t("total"), "", rapport.totaux?.revenus ?? 0, rapport.totaux?.decaissements ?? 0, rapport.totaux?.resultat ?? 0],
      ];
      const csv = String.fromCharCode(65279) + rows.map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll("\"", "\"\"")}"`).join(";")).join(String.fromCharCode(13, 10));
      const fileUri = `${FileSystem.documentDirectory ?? FileSystem.cacheDirectory}bilan_${rapport.periode?.debut ?? "periode"}_${rapport.periode?.fin ?? ""}.csv`;
      await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: FileSystem.EncodingType.UTF8 });
      await Sharing.shareAsync(fileUri, { mimeType: "text/csv", dialogTitle: t("exportExcel") });
    } catch (error) { Alert.alert(t("exportExcel"), error instanceof Error ? error.message : "Erreur d’export."); }
  }

  async function exporterRapportPdfMobile() {
    if (!rapport?.activites) return;
    try {
      const escape = (value: unknown) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;").replaceAll("'", "&#39;");
      const table = rapport.activites.map((activity) => `<tr><td>${escape(activity.code)}</td><td>${escape(activity.nom)}</td><td>${escape(activity.type_activite)}</td><td>${escape(money(activity.revenus))}</td><td>${escape(money(activity.decaissements))}</td><td>${escape(money(activity.resultat))}</td></tr>`).join("");
      const html = `<html lang="${lang}"><meta charset="utf-8"><style>body{font-family:${fontId === "serif" ? "Georgia,serif" : fontId === "mono" ? "monospace" : "Arial,sans-serif"};color:${colors.text};padding:20px}h1{color:${colors.blue}}.cards{display:flex;gap:8px;margin:16px 0}.card{border:1px solid ${colors.line};border-radius:8px;padding:10px;flex:1}table{width:100%;border-collapse:collapse}th{background:${colors.blue};color:${colors.onPrimary};text-align:left}td,th{padding:8px;border:1px solid ${colors.line}}tr:nth-child(even){background:${colors.bg}}</style><body><h1>${escape(t("reports"))}</h1><p>${escape(t("start"))}: ${escape(rapport.periode?.debut)} · ${escape(t("end"))}: ${escape(rapport.periode?.fin)}</p><div class="cards"><div class="card">${escape(t("income"))}: ${escape(money(rapport.totaux?.revenus))}</div><div class="card">${escape(t("decaissements"))}: ${escape(money(rapport.totaux?.decaissements))}</div><div class="card">${escape(t("result"))}: ${escape(money(rapport.totaux?.resultat))}</div></div><table><thead><tr><th>${escape(t("code"))}</th><th>${escape(t("activities"))}</th><th>${escape(t("type"))}</th><th>${escape(t("income"))}</th><th>${escape(t("decaissements"))}</th><th>${escape(t("result"))}</th></tr></thead><tbody>${table}</tbody></table></body></html>`;
      const file = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", dialogTitle: t("exportPdf") });
    } catch (error) { Alert.alert(t("exportPdf"), error instanceof Error ? error.message : "Erreur d’export."); }
  }

  async function submitTypeActiviteMobile() {
    if (!can("gerer-les-types-d-activites")) { Alert.alert(t("permissionDenied")); return; }
    if (!typeDraft.nom) {
      Alert.alert("Information manquante", "Renseignez le nom du type.");
      return;
    }

    const payload = { ...typeDraft, slug: typeDraft.slug || undefined, actif: true, schema_champs: parseSchema(typeDraft.schema_champs) };
    if (isDisconnected) {
      await enqueueOperation({ path: "types-activites", method: "POST", payload, permission: "gerer-les-types-d-activites" });
      setOfflineCount((await getQueue()).length);
      setTypeDraft({ nom: "", slug: "", frequence_versement: "aucun", a_versement_recurrent: false, icone: "", couleur: "", schema_champs: "" });
      showToast(t("operationQueued"));
      return;
    }
    try { await api("types-activites", { method: "POST", body: JSON.stringify(payload) }); }
    catch (error) {
      if (!(error instanceof TypeError)) { Alert.alert(t("saveError"), error instanceof Error ? error.message : "Erreur API"); return; }
      await enqueueOperation({ path: "types-activites", method: "POST", payload, permission: "gerer-les-types-d-activites", lastError: error.message });
      setOfflineCount((await getQueue()).length);
      setTypeDraft({ nom: "", slug: "", frequence_versement: "aucun", a_versement_recurrent: false, icone: "", couleur: "", schema_champs: "" });
      showToast(t("operationQueued"));
      return;
    }
    setTypeDraft({ nom: "", slug: "", frequence_versement: "aucun", a_versement_recurrent: false, icone: "", couleur: "", schema_champs: "" });
    await loadData();
    await openRoute("types-activites");
  }

  async function submitUtilisateurMobile() {
    if (userSaving) return;
    if (!userDraft.role_id || !userDraft.nom.trim() || !userDraft.email.trim() || (!editingUserId && !userDraft.mot_de_passe)) {
      Alert.alert(t("userMissingTitle"), t("userRequired"));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userDraft.email.trim())) {
      Alert.alert(t("userEmailInvalidTitle"), t("userEmailInvalid"));
      return;
    }
    if (userDraft.mot_de_passe && userDraft.mot_de_passe.length < 8) {
      Alert.alert(t("userPasswordShortTitle"), t("userPasswordShort"));
      return;
    }

    setUserSaving(true);
    try {
      const payload = { ...userDraft, role_id: Number(userDraft.role_id), nom: userDraft.nom.trim(), email: userDraft.email.trim(), mot_de_passe: userDraft.mot_de_passe || null, select_values: utilisateurs.find((item) => item.id === editingUserId)?.select_values ?? undefined };
      if (isDisconnected) {
        await enqueueOperation({ path: editingUserId ? `utilisateurs/${editingUserId}` : "utilisateurs", method: editingUserId ? "PUT" : "POST", payload, permission: "gerer-les-utilisateurs" });
        setOfflineCount((await getQueue()).length);
        setUserDraft({ role_id: "", nom: "", email: "", mot_de_passe: "", telephone: "", statut: "actif" });
        setEditingUserId(null);
        setShowUserForm(false);
        showToast(t("operationQueued"));
        return;
      }
      await api(editingUserId ? `utilisateurs/${editingUserId}` : "utilisateurs", {
        method: editingUserId ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      setUserDraft({ role_id: "", nom: "", email: "", mot_de_passe: "", telephone: "", statut: "actif" });
      setEditingUserId(null);
      await loadData();
      await openRoute("utilisateurs");
      setShowUserForm(false);
      showToast(editingUserId ? t("userUpdated") : t("userSaved"));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Impossible d’enregistrer l’utilisateur.";
      if (error instanceof TypeError) {
        const payload = { ...userDraft, role_id: Number(userDraft.role_id), nom: userDraft.nom.trim(), email: userDraft.email.trim(), mot_de_passe: userDraft.mot_de_passe || null, select_values: utilisateurs.find((item) => item.id === editingUserId)?.select_values ?? undefined };
        await enqueueOperation({ path: editingUserId ? `utilisateurs/${editingUserId}` : "utilisateurs", method: editingUserId ? "PUT" : "POST", payload, permission: "gerer-les-utilisateurs", lastError: error.message });
        setOfflineCount((await getQueue()).length); setUserDraft({ role_id: "", nom: "", email: "", mot_de_passe: "", telephone: "", statut: "actif" }); setEditingUserId(null); setShowUserForm(false); showToast(t("operationQueued")); return;
      }
      Alert.alert("Enregistrement impossible", formatUserSaveError(message, t));
    } finally {
      setUserSaving(false);
    }
  }

  function modifierUtilisateurMobile(utilisateur: User) {
    setEditingUserId(utilisateur.id);
    setUserDraft({
      role_id: utilisateur.role_id ? String(utilisateur.role_id) : "",
      nom: utilisateur.nom,
      email: utilisateur.email,
      mot_de_passe: "",
      telephone: utilisateur.telephone ?? "",
      statut: utilisateur.statut ?? "actif",
    });
    setShowUserForm(true);
  }

  async function changerStatutUtilisateurMobile(utilisateur: User, statut: "actif" | "desactive") {
    try {
      const payload = { role_id: utilisateur.role_id ?? null, nom: utilisateur.nom, email: utilisateur.email, mot_de_passe: null, telephone: utilisateur.telephone ?? "", statut, select_values: utilisateur.select_values ?? undefined };
      if (isDisconnected) {
        await enqueueOperation({ path: `utilisateurs/${utilisateur.id}`, method: "PUT", payload, permission: "gerer-les-utilisateurs" });
        setOfflineCount((await getQueue()).length);
        showToast(t("operationQueued"));
        return;
      }
      await api(`utilisateurs/${utilisateur.id}`, { method: "PUT", body: JSON.stringify(payload) });
      await loadData();
      await openRoute("utilisateurs");
      showToast(`Compte ${statut === "actif" ? "activé" : "désactivé"}.`);
    } catch (error) {
      if (error instanceof TypeError) { await enqueueOperation({ path: `utilisateurs/${utilisateur.id}`, method: "PUT", payload: { role_id: utilisateur.role_id ?? null, nom: utilisateur.nom, email: utilisateur.email, mot_de_passe: null, telephone: utilisateur.telephone ?? "", statut, select_values: utilisateur.select_values ?? undefined }, permission: "gerer-les-utilisateurs", lastError: error.message }); setOfflineCount((await getQueue()).length); showToast(t("operationQueued")); return; }
      Alert.alert("Changement impossible", error instanceof Error ? formatUserSaveError(error.message, t) : "Erreur API");
    }
  }

  function demanderChangementStatutUtilisateur(utilisateur: User) {
    const nextStatus = utilisateur.statut === "actif" ? "desactive" : "actif";
    const action = nextStatus === "actif" ? t("userEnable") : t("userDisable");
    Alert.alert((nextStatus === "actif" ? t("userConfirmEnable") : t("userConfirmDisable")).replace("{{name}}", utilisateur.nom), t("userStatusText").replace("{{name}}", utilisateur.nom).replace("{{status}}", nextStatus === "actif" ? t("userActive") : t("userInactive")), [
      { text: t("cancel"), style: "cancel" },
      { text: action, style: nextStatus === "actif" ? "default" : "destructive", onPress: () => { void changerStatutUtilisateurMobile(utilisateur, nextStatus); } },
    ]);
  }

  async function supprimerUtilisateurMobile(utilisateur: User) {
    if (utilisateur.id === user?.id) {
      Alert.alert("Action impossible", t("userDeleteSelf"));
      return;
    }
    try {
      if (isDisconnected) {
        await enqueueOperation({ path: `utilisateurs/${utilisateur.id}`, method: "DELETE", payload: null, permission: "gerer-les-utilisateurs" });
        setOfflineCount((await getQueue()).length);
        showToast(t("operationQueued"));
        return;
      }
      await api(`utilisateurs/${utilisateur.id}`, { method: "DELETE" });
      await loadData();
      await openRoute("utilisateurs");
      showToast(t("userDeleted"));
    } catch (error) {
      if (error instanceof TypeError) { await enqueueOperation({ path: `utilisateurs/${utilisateur.id}`, method: "DELETE", payload: null, permission: "gerer-les-utilisateurs", lastError: error.message }); setOfflineCount((await getQueue()).length); showToast(t("operationQueued")); return; }
      Alert.alert("Suppression impossible", error instanceof Error ? formatUserSaveError(error.message, t) : "Erreur API");
    }
  }

  function demanderSuppressionUtilisateur(utilisateur: User) {
    if (utilisateur.id === user?.id) {
      Alert.alert("Action impossible", t("userDeleteSelf"));
      return;
    }
    Alert.alert(t("userDeleteTitle"), t("userDeleteText").replace("{{name}}", utilisateur.nom), [
      { text: t("cancel"), style: "cancel" },
      { text: t("delete"), style: "destructive", onPress: () => { void supprimerUtilisateurMobile(utilisateur); } },
    ]);
  }

  async function submitRoleMobile() {
    if (!roleDraft?.nom) {
      Alert.alert("Information manquante", "Renseignez le nom du rôle.");
      return;
    }

    try {
      const isEdit = Boolean(roleDraft.id);
      if (isDisconnected) {
        await enqueueOperation({ path: roleDraft.id ? `roles/${roleDraft.id}` : "roles", method: roleDraft.id ? "PUT" : "POST", payload: { nom: roleDraft.nom, description: roleDraft.description, permissions: roleDraft.permissions }, permission: "gerer-les-roles-et-permissions" });
        setOfflineCount((await getQueue()).length);
        setRoleDraft(null);
        showToast(t("operationQueued"));
        return;
      }
      if (roleDraft.id) {
        await api(`roles/${roleDraft.id}`, { method: "PUT", body: JSON.stringify({ nom: roleDraft.nom, description: roleDraft.description, permissions: roleDraft.permissions }) });
      } else {
        await api("roles", { method: "POST", body: JSON.stringify({ nom: roleDraft.nom, description: roleDraft.description, permissions: roleDraft.permissions }) });
      }
      setRoleDraft(null);
      await loadData();
      showToast(t(isEdit ? "roleUpdated" : "roleCreated"));
    } catch (error) {
      if (error instanceof TypeError) { await enqueueOperation({ path: roleDraft.id ? `roles/${roleDraft.id}` : "roles", method: roleDraft.id ? "PUT" : "POST", payload: { nom: roleDraft.nom, description: roleDraft.description, permissions: roleDraft.permissions }, permission: "gerer-les-roles-et-permissions", lastError: error.message }); setOfflineCount((await getQueue()).length); setRoleDraft(null); showToast(t("operationQueued")); return; }
      Alert.alert("Erreur", error instanceof Error ? error.message : "Erreur lors de la sauvegarde du rôle");
    }
  }

  async function deleteRoleMobile(id: number) {
    Alert.alert("Confirmation", t("deleteRoleConfirm"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("delete"),
        style: "destructive",
        onPress: async () => {
          try {
            if (isDisconnected) {
              await enqueueOperation({ path: `roles/${id}`, method: "DELETE", payload: null, permission: "gerer-les-roles-et-permissions" });
              setOfflineCount((await getQueue()).length);
              showToast(t("operationQueued"));
              return;
            }
            await api(`roles/${id}`, { method: "DELETE" });
            await loadData();
            showToast(t("roleDeleted"));
          } catch (error) {
            if (error instanceof TypeError) { await enqueueOperation({ path: `roles/${id}`, method: "DELETE", payload: null, permission: "gerer-les-roles-et-permissions", lastError: error.message }); setOfflineCount((await getQueue()).length); showToast(t("operationQueued")); return; }
            Alert.alert("Erreur", error instanceof Error ? error.message : "Erreur lors de la suppression du rôle");
          }
        }
      }
    ]);
  }

  async function submitPermissionMobile() {
    if (!permissionDraft?.nom) {
      Alert.alert("Information manquante", "Renseignez le nom de la permission.");
      return;
    }

    try {
      const isEdit = Boolean(permissionDraft.id);
      if (isDisconnected) {
        await enqueueOperation({ path: permissionDraft.id ? `permissions/${permissionDraft.id}` : "permissions", method: permissionDraft.id ? "PUT" : "POST", payload: { nom: permissionDraft.nom, roles: permissionDraft.roles }, permission: "gerer-les-roles-et-permissions" });
        setOfflineCount((await getQueue()).length);
        setPermissionDraft(null);
        showToast(t("operationQueued"));
        return;
      }
      if (permissionDraft.id) {
        await api(`permissions/${permissionDraft.id}`, { method: "PUT", body: JSON.stringify({ nom: permissionDraft.nom, roles: permissionDraft.roles }) });
      } else {
        await api("permissions", { method: "POST", body: JSON.stringify({ nom: permissionDraft.nom, roles: permissionDraft.roles }) });
      }
      setPermissionDraft(null);
      await loadData();
      showToast(t(isEdit ? "permissionUpdated" : "permissionCreated"));
    } catch (error) {
      if (error instanceof TypeError) { await enqueueOperation({ path: permissionDraft.id ? `permissions/${permissionDraft.id}` : "permissions", method: permissionDraft.id ? "PUT" : "POST", payload: { nom: permissionDraft.nom, roles: permissionDraft.roles }, permission: "gerer-les-roles-et-permissions", lastError: error.message }); setOfflineCount((await getQueue()).length); setPermissionDraft(null); showToast(t("operationQueued")); return; }
      Alert.alert("Erreur", error instanceof Error ? error.message : "Erreur lors de la sauvegarde de la permission");
    }
  }

  async function deletePermissionMobile(id: number) {
    Alert.alert("Confirmation", t("deletePermissionConfirm"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("delete"),
        style: "destructive",
        onPress: async () => {
          try {
            if (isDisconnected) {
              await enqueueOperation({ path: `permissions/${id}`, method: "DELETE", payload: null, permission: "gerer-les-roles-et-permissions" });
              setOfflineCount((await getQueue()).length);
              showToast(t("operationQueued"));
              return;
            }
            await api(`permissions/${id}`, { method: "DELETE" });
            await loadData();
            showToast(t("permissionDeleted"));
          } catch (error) {
            if (error instanceof TypeError) { await enqueueOperation({ path: `permissions/${id}`, method: "DELETE", payload: null, permission: "gerer-les-roles-et-permissions", lastError: error.message }); setOfflineCount((await getQueue()).length); showToast(t("operationQueued")); return; }
            Alert.alert("Erreur", error instanceof Error ? error.message : "Erreur lors de la suppression de la permission");
          }
        }
      }
    ]);
  }

  async function submitParametresMobile() {
    if (!can("gerer-les-parametres")) { Alert.alert(t("permissionDenied")); return; }
    setSettingsSaving(true);
    const payload = parametres.map((parametre) => ({
      cle: parametre.cle,
      valeur: paramDrafts[parametre.cle] ?? parametre.valeur ?? "",
      description: parametre.description ?? "",
    }));
    try {
      if (isDisconnected) {
        await enqueueOperation({ path: "parametres", method: "PUT", payload: { parametres: payload, jours_versement: paymentDayDraft }, permission: "gerer-les-parametres" });
        setOfflineCount((await getQueue()).length);
        showToast(t("operationQueued"));
        return;
      }
      const response = await api<{ donnees: Parametre[]; activites: ActivityPaymentDays[] }>("parametres", { method: "PUT", body: JSON.stringify({ parametres: payload, jours_versement: paymentDayDraft }) });
      setParametres(response.donnees);
      setParamDrafts(Object.fromEntries(response.donnees.map((item) => [item.cle, item.valeur ?? ""])));
      setPaymentDayActivities(response.activites ?? []);
      setPaymentDayDraft(Object.fromEntries((response.activites ?? []).map((item) => [String(item.id), item.jours_versement ?? []])));
      showToast(t("settingsSaved"));
    } catch (error) {
      if (error instanceof TypeError) { await enqueueOperation({ path: "parametres", method: "PUT", payload: { parametres: payload, jours_versement: paymentDayDraft }, permission: "gerer-les-parametres", lastError: error.message }); setOfflineCount((await getQueue()).length); showToast(t("operationQueued")); return; }
      Alert.alert(t("error"), error instanceof Error ? error.message : t("saveFailed"));
    }
    finally { setSettingsSaving(false); }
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
    await new Promise((resolve) => setTimeout(resolve, 300));
    setApplyingPaymentDays(false);
  }

  async function marquerNotificationLue(notificationId: number) {
    await api(`notifications/${notificationId}/lue`, { method: "PATCH", body: "{}" });
    await openRoute("notifications");
  }

  async function validerTransactionMobile(transactionId: number, statut: "valide" | "rejete") {
    if (isDisconnected) {
      Alert.alert(t("offline"), t("transactionValidationOnlineOnly"));
      return;
    }
    if (!can("valider-des-transactions")) {
      Alert.alert(t("permissionDenied"));
      return;
    }
    try {
      await api(`transactions/${transactionId}/validation`, { method: "PATCH", body: JSON.stringify({ statut_validation: statut }) });
      await openRoute("depenses");
    } catch (error) {
      Alert.alert(t("syncErrorTitle"), error instanceof Error ? error.message : t("syncError"));
    }
  }

  async function appliquerFiltresGraphiques() {
    setChartFilters(chartFiltersDraft);
    setRefreshing(true);
    try {
      const response = await api<{ graphiques: Graphique[] }>(`graphiques/vue-ensemble?${filtersToQuery(chartFiltersDraft)}`);
      setVueEnsemble(response.graphiques ?? []);
    } catch (error) {
      Alert.alert("Chargement impossible", error instanceof Error ? error.message : "Erreur inconnue");
    } finally {
      setRefreshing(false);
    }
  }

  function presentQueueConflict(operation: OfflineOperation) {
    Alert.alert(
      t("syncConflictTitle"),
      `${operation.path} · ${operation.createdAt}\n${operation.lastError ?? t("syncError")}`,
      [
        ...(operation.path === "transactions" && operation.method === "POST" ? [{
          text: t("edit"),
          onPress: () => {
            const payload = (operation.payload ?? {}) as Record<string, unknown>;
            const field = (key: string) => {
              const value = payload[key];
              return Array.isArray(value) ? String(value[0] ?? "") : String(value ?? "");
            };
            setTransactionDraft((draft) => ({
              ...draft,
              activite_id: field("activite_id"),
              categorie_id: field("categorie_id"),
              echeance_id: field("echeance_id"),
              montant: field("montant"),
              date_transaction: field("date_transaction") || today(),
              mode_paiement: field("mode_paiement") || "especes",
              note: field("note"),
            }));
            setMontant(field("montant"));
            setResolvingOperationId(operation.id);
            setRoute(field("type") === "decaissement" ? "depenses" : "versements");
            setMenuOpen(false);
          },
        }] : []),
        {
          text: t("retrySync"),
          onPress: () => {
            void (async () => {
              await updateQueuedOperation(operation.id, { status: "pending", lastError: undefined });
              await retryQueueSync();
            })();
          },
        },
        {
          text: t("delete"),
          style: "destructive",
          onPress: () => Alert.alert(t("discardQueuedTitle"), t("discardQueuedText"), [
            { text: t("cancel"), style: "cancel" },
            { text: t("delete"), style: "destructive", onPress: () => {
              void (async () => {
                await removeQueuedOperation(operation.id);
                const remaining = await getQueue();
                setOfflineCount(remaining.length);
                const nextConflict = remaining.find((item) => item.status === "conflict");
                if (nextConflict) presentQueueConflict(nextConflict);
              })();
            } },
          ]),
        },
      ],
    );
  }

  async function retryQueueSync() {
    if (queueSyncLock.current) return;
    queueSyncLock.current = true;
    setOfflineLoading(true);
    try {
      const result = await flushQueue(api, can);
      const queue = await getQueue();
      setOfflineCount(queue.length);
      if (result.interrupted) Alert.alert(t("syncErrorTitle"), result.interrupted);
      const conflict = result.conflicts[0];
      if (conflict) presentQueueConflict(conflict);
      await loadData();
      await openRoute(route);
    } catch (error) {
      Alert.alert(t("syncErrorTitle"), error instanceof Error ? error.message : t("syncError"));
    } finally {
      setOfflineLoading(false);
      queueSyncLock.current = false;
    }
  }

  async function toggleOfflineMode() {
    setOfflineLoading(true);
    const goingOffline = !offlineMode;
    setOfflineMode(goingOffline);
    try {
      if (goingOffline) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        showToast(t("connectionOffline"));
      } else {
        if (connectionAvailable) {
          await retryQueueSync();
          showToast(t("connectionOnline"));
        } else {
          showToast(t("connectionOffline"));
        }
      }
    } catch (error) {
      Alert.alert(t("syncErrorTitle"), error instanceof Error ? error.message : t("syncError"));
    } finally {
      setOfflineLoading(false);
    }
  }

  async function logout() {
    const pushToken = await AsyncStorage.getItem(pushTokenStorageKey);
    if (pushToken) {
      try {
        await api("notifications/push-device", { method: "DELETE", body: JSON.stringify({ expo_push_token: pushToken }) });
      } catch {
        // Le serveur retirera les jetons périmés dès qu’il recevra leur prochain échec d’envoi.
      }
      await AsyncStorage.removeItem(pushTokenStorageKey);
      setPushEnabled(false);
    }
    await clearToken();
    setOfflineQueueOwner(null);
    setArticles([]);
    setDashboard({});
    setUserState(null);
    setRoute("tableau-bord");
    setMenuOpen(false);
  }

  async function togglePushNotifications() {
    if (pushSaving) return;
    setPushSaving(true);
    try {
      if (pushEnabled) {
        const pushToken = await AsyncStorage.getItem(pushTokenStorageKey);
        if (pushToken) {
          await api("notifications/push-device", { method: "DELETE", body: JSON.stringify({ expo_push_token: pushToken }) });
          await AsyncStorage.removeItem(pushTokenStorageKey);
        }
        setPushEnabled(false);
        showToast(t("pushDisabled"));
        return;
      }

      if (Platform.OS !== "android" && Platform.OS !== "ios") {
        Alert.alert(t("notifications"), t("pushMobileOnly"));
        return;
      }

      const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
      if (!projectId) {
        Alert.alert(t("notifications"), t("pushProjectMissing"));
        return;
      }

      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("default", {
          name: t("notifications"),
          importance: Notifications.AndroidImportance.HIGH,
        });
      }

      let permission = await Notifications.getPermissionsAsync();
      if (permission.status !== "granted") permission = await Notifications.requestPermissionsAsync();
      if (permission.status !== "granted") {
        Alert.alert(t("notifications"), t("pushPermissionDenied"));
        return;
      }

      const expoPushToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
      await api("notifications/push-device", {
        method: "POST",
        body: JSON.stringify({ expo_push_token: expoPushToken, plateforme: Platform.OS }),
      });
      await AsyncStorage.setItem(pushTokenStorageKey, expoPushToken);
      setPushEnabled(true);
      showToast(t("pushEnabled"));
    } catch (error) {
      Alert.alert(t("notifications"), error instanceof Error ? error.message : t("pushFailed"));
    } finally {
      setPushSaving(false);
    }
  }

  function handleLogout() {
    setUserMenuOpen(false);
    Alert.alert(
      t("logoutConfirmTitle") || "Confirmation",
      t("logoutConfirmText") || "Voulez-vous vraiment vous deconnecter ?",
      [
        {
          text: t("cancel") || "Annuler",
          style: "cancel"
        },
        { 
          text: t("logout") || "Deconnexion", 
          onPress: () => logout(), 
          style: "destructive" 
        }
      ]
    );
  }

  if (!ready) {
    return themed(<Splash />);
  }

  if (!user) {
    return themed(
      <SafeAreaView style={styles.loginScreen}>
        <Animated.View pointerEvents="none" style={[styles.loginAnimatedBackdrop, { transform: [{ translateX: loginMotion.interpolate({ inputRange: [0, 1], outputRange: [-24, 24] }) }, { translateY: loginMotion.interpolate({ inputRange: [0, 1], outputRange: [18, -18] }) }, { scale: loginMotion.interpolate({ inputRange: [0, 1], outputRange: [1.02, 1.12] }) }, { rotate: loginMotion.interpolate({ inputRange: [0, 1], outputRange: ["-2deg", "2deg"] }) }] }]}>
          <Svg width="100%" height="100%" viewBox="0 0 600 1000" preserveAspectRatio="xMidYMid slice">
            <Defs>
              <LinearGradient id="login-gradient" x1="0%" y1="100%" x2="100%" y2="0%"><Stop offset="0%" stopColor={colors.loginBg} /><Stop offset="52%" stopColor={colors.blue} /><Stop offset="100%" stopColor={colors.navy} /></LinearGradient>
              <LinearGradient id="login-glow-gold" x1="0%" y1="0%" x2="100%" y2="100%"><Stop offset="0%" stopColor={colors.gold} stopOpacity="0.4" /><Stop offset="100%" stopColor={colors.gold} stopOpacity="0" /></LinearGradient>
              <LinearGradient id="login-glow-green" x1="100%" y1="0%" x2="0%" y2="100%"><Stop offset="0%" stopColor={colors.green} stopOpacity="0.32" /><Stop offset="100%" stopColor={colors.green} stopOpacity="0" /></LinearGradient>
            </Defs>
            <Rect width="600" height="1000" fill="url(#login-gradient)" />
            <Ellipse cx="100" cy="170" rx="310" ry="300" fill="url(#login-glow-gold)" />
            <Ellipse cx="530" cy="850" rx="340" ry="360" fill="url(#login-glow-green)" />
          </Svg>
        </Animated.View>
        <View pointerEvents="none" style={styles.loginWatermark}><LoginWatermark color={colors.onPrimary} /></View>
        <View style={styles.loginContent}>
          <View style={styles.mobileHero}>
            <View style={styles.loginBrandRow}>
              <View style={styles.mobileLogo}>
                <ZigzagMark color={colors.blue} size={35} />
              </View>
              <View style={styles.loginBrandCopy}>
                <Text style={styles.loginBrandName}>KOUE MANAGER</Text>
                <Text style={styles.loginBrandCompany}>KOUECONSOLIDATED</Text>
              </View>
            </View>
            <Text style={styles.mobileKicker}>{t("loginKicker")}</Text>
            <Text style={styles.mobileTitle}>{t("loginWelcome")}</Text>
            <Text style={styles.mobileSubtitle}>{t("loginSubtitle")}</Text>
            <View style={styles.loginFeatureGrid}>
              <View style={styles.loginFeatureCard}>
                <Text style={styles.loginFeatureIcon}>◈</Text>
                <Text style={styles.loginFeatureTitle}>{t("loginFeatureActivities")}</Text>
              </View>
              <View style={styles.loginFeatureCard}>
                <Text style={styles.loginFeatureIcon}>↗</Text>
                <Text style={styles.loginFeatureTitle}>{t("loginFeatureFinance")}</Text>
              </View>
              <View style={styles.loginFeatureCard}>
                <Text style={styles.loginFeatureIcon}>⇄</Text>
                <Text style={styles.loginFeatureTitle}>{t("loginFeatureOffline")}</Text>
              </View>
            </View>
          </View>

          <View style={styles.loginCard}>
            <View>
              <Text style={styles.loginCardKicker}>{t("secureAccess")}</Text>
              <View style={styles.loginTrustPoints}>
                <Text style={styles.loginTrustItem}><Text style={styles.loginTrustCheck}>✓ </Text>{t("loginTrustProtected")}</Text>
                <Text style={styles.loginTrustItem}><Text style={styles.loginTrustCheck}>⌁ </Text>{t("loginTrustAccount")}</Text>
                <Text style={styles.loginTrustItem}><Text style={styles.loginTrustCheck}>↻ </Text>{t("loginTrustOffline")}</Text>
              </View>
            <Text style={styles.loginCardTitle}>{t("loginHeading")}</Text>
              <Text style={styles.loginCardText}>{t("loginHelp")}</Text>
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>{t("emailAddress")}</Text>
              <TextInput style={styles.loginInput} value={email} onChangeText={setEmail} autoCapitalize="none" />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>{t("password")}</Text>
              <View style={{ position: "relative", flexDirection: "row", alignItems: "center" }}>
                <TextInput style={[styles.loginInput, { flex: 1 }]} value={password} onChangeText={setPassword} secureTextEntry={!showLoginPassword} />
                <Pressable onPress={() => setShowLoginPassword(!showLoginPassword)} style={{ position: "absolute", right: 12, padding: 8 }} accessibilityLabel={t(showLoginPassword ? "hidePassword" : "showPassword")}>
                  <Text style={{ fontSize: 18 }}>{showLoginPassword ? "🙈" : "👁️"}</Text>
                </Pressable>
              </View>
            </View>
            <Pressable style={styles.loginPrimary} onPress={handleLogin} disabled={loginSubmitting} accessibilityState={{ busy: loginSubmitting, disabled: loginSubmitting }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }}>
                {loginSubmitting && <ActivityIndicator size="small" color={colors.onPrimary} />}
                <Text style={styles.primaryText}>{loginSubmitting ? t("loginLoading") : t("signIn")}</Text>
              </View>
            </Pressable>
            <Text style={styles.loginOfflineNote}>{t("offlineReady")}</Text>
          </View>
        </View>
        <ThemePicker
          loginMode
          open={themePickerOpen}
          activeId={themeId}
          colors={colors}
          fontId={fontId}
          lang={lang}
          t={t}
          onToggle={() => setThemePickerOpen((value) => !value)}
          onClose={() => setThemePickerOpen(false)}
          onSelect={changeTheme}
          onSelectFont={changeFont}
          onLanguageChange={changeLanguage}
        />
      </SafeAreaView>
    );
  }

  return themed(
    <SafeAreaView style={styles.screen}>
      <OfflineLoader visible={offlineLoading} colors={colors} label={t("loadingData")} />
      <View style={styles.appContainer}>
        <View style={styles.appHeader}>
          <View style={styles.headerLeft}>
            <Pressable style={styles.menuToggle} onPress={() => { setNotifPopupOpen(false); setUserMenuOpen(false); setMenuOpen((value) => !value); }} accessibilityLabel={menuOpen ? t("close") : t("openMenu")} accessibilityRole="button" accessibilityState={{ expanded: menuOpen }}>
              <View style={styles.menuIconCanvas}>
                <Animated.View style={[styles.menuPanelMark, { opacity: menuIconProgress.interpolate({ inputRange: [0, 0.35, 0.65, 1], outputRange: [1, 1, 0, 0] }), transform: [{ scaleY: menuIconProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }) }] }]} />
                <View style={styles.menuGlyphLines}>
                  <Animated.View style={[styles.menuBar, { transform: [
                    { translateX: menuIconProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) },
                    { translateY: menuIconProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 3] }) },
                    { rotate: menuIconProgress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-45deg"] }) },
                  ] }]} />
                  <Animated.View style={[styles.menuBar, { opacity: menuIconProgress.interpolate({ inputRange: [0, 0.4, 0.75, 1], outputRange: [1, 1, 0, 0] }), transform: [{ translateX: menuIconProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 5] }) }, { scaleX: menuIconProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) }] }]} />
                  <Animated.View style={[styles.menuBar, { transform: [
                    { translateX: menuIconProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) },
                    { translateY: menuIconProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
                    { rotate: menuIconProgress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "45deg"] }) },
                  ] }]} />
                </View>
              </View>
            </Pressable>
            <View style={styles.headerSearchWrap}>
              <View style={styles.headerSearchField}>
                <View style={styles.headerSearchLogo}>
                  {user?.plateforme?.image_url
                    ? <Image source={{ uri: resolveApiAssetUrl(user.plateforme.image_url) }} style={styles.headerSearchLogoImage} resizeMode="cover" />
                    : <Text style={styles.headerSearchLogoFallback}>K</Text>}
                </View>
                <TextInput
                  style={styles.headerSearchInput}
                  placeholder={t("search")}
                  placeholderTextColor={colors.muted}
                  value={headerSearch}
                  onChangeText={setHeaderSearch}
                  onFocus={() => setHeaderSearchFocused(true)}
                  onSubmitEditing={() => {
                    const result = headerSearchResults[0];
                    if (result) { void openRoute(result[0]); setHeaderSearch(""); setHeaderSearchFocused(false); }
                  }}
                  returnKeyType="search"
                  accessibilityLabel={t("search")}
                />
                {headerSearch.length > 0 && <Pressable style={styles.headerSearchClear} onPress={() => setHeaderSearch("")} accessibilityLabel={t("clearSearch")}><Text style={styles.headerSearchClearText}>×</Text></Pressable>}
              </View>
              {headerSearchFocused && headerSearch.trim().length > 0 && <View style={styles.headerSearchResults}>
                {headerSearchResults.length > 0 ? headerSearchResults.map(([key, label]) => <Pressable key={key} style={styles.headerSearchResult} onPress={() => { void openRoute(key); setHeaderSearch(""); setHeaderSearchFocused(false); }}><Text style={styles.headerSearchResultText}>{t(label)}</Text><Text style={styles.headerSearchResultArrow}>›</Text></Pressable>) : <Text style={styles.headerSearchEmpty}>{t("noResults")}</Text>}
              </View>}
            </View>
          </View>
          <View style={styles.headerActions}>
            <View style={{ position: "relative" }}>
              <Pressable style={styles.logout} onPress={() => { setUserMenuOpen(false); setNotifPopupOpen((value) => !value); }}>
                <Text style={{ fontSize: 16 }}>🔔</Text>
              </Pressable>
              {notifPopupOpen && (
                <View style={{ position: "absolute", top: 35, right: 0, width: 250, backgroundColor: colors.surface, borderRadius: 8, padding: 12, zIndex: 1000, borderWidth: 1, borderColor: colors.line }}>
                  <Text style={{ color: colors.text, fontWeight: "600", marginBottom: 10 }}>{t("notifications")}</Text>
                  <Text style={{ color: colors.muted, fontSize: 13, textAlign: "center", paddingVertical: 10 }}>{t("noNotifications")}</Text>
                </View>
              )}
            </View>

            <View style={{ position: "relative" }}>
              {syncTooltip && (
                <View style={[styles.syncTooltip, { right: 0, bottom: -40, width: 140 }]} pointerEvents="none">
                  <Text style={styles.syncTooltipText}>{t("sync")} ({offlineCount})</Text>
                </View>
              )}
              <Pressable
                style={[styles.syncBtn, offlineCount > 0 && styles.syncBtnActive, isDisconnected && styles.syncBtnOffline]}
                onPress={() => { setNotifPopupOpen(false); setUserMenuOpen(false); setSyncTooltip(false); void toggleOfflineMode(); }}
                onLongPress={() => setSyncTooltip(true)}
                onPressOut={() => setSyncTooltip(false)}
                accessibilityLabel={isDisconnected ? t("connectionOffline") : t("connectionOnline")}
              >
                <SyncIcon offline={isDisconnected} />
                {offlineCount > 0 && (
                  <View style={styles.syncBadge}>
                    <Text style={styles.syncBadgeText}>{offlineCount}</Text>
                  </View>
                )}
              </Pressable>
            </View>

            <View style={{ position: "relative", zIndex: 2000 }}>
              <Pressable style={styles.logout} onPress={() => { setNotifPopupOpen(false); setUserMenuOpen((value) => !value); }} accessibilityLabel={t("myAccount")}>
                <Text style={{ fontSize: 20, lineHeight: 22, textAlign: "center" }}>👤</Text>
              </Pressable>
              {userMenuOpen && (
                <View style={{ position: "absolute", top: 40, right: 0, width: 180, backgroundColor: colors.surface, borderRadius: 8, padding: 8, zIndex: 2001, borderWidth: 1, borderColor: colors.line, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 10, elevation: 15 }}>
                  <Pressable style={{ padding: 12, borderBottomWidth: 1, borderBottomColor: colors.line }} onPress={() => { setRoute("info-compte"); setUserMenuOpen(false); }}>
                    <Text style={{ color: colors.text, fontWeight: "600", fontSize: 15 }}>{t("myAccount")}</Text>
                  </Pressable>
                  <Pressable style={{ padding: 12 }} onPress={handleLogout}>
                    <Text style={{ color: colors.red, fontWeight: "600", fontSize: 15 }}>{t("logout")}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          </View>
        </View>

        {showConnectionSummary && <ConnectionSummaryBar
          colors={colors}
          t={t}
          offline={isDisconnected}
          minutes={connectionSummary ? connectionSummary.minutes_since_connection + Math.floor(Math.max(0, connectionSummaryClock - connectionSummary.receivedAt) / 60_000) : null}
          weeklyExpenses={connectionSummary?.weekly_expenses ?? null}
          activities={connectionSummary?.activities_total ?? null}
          connectedUsers={connectionSummary?.connected_users ?? null}
          usersTotal={connectionSummary?.users_total ?? null}
        />}

        {(notifPopupOpen || userMenuOpen) && <Pressable style={styles.headerPopoverBackdrop} onPress={() => { setNotifPopupOpen(false); setUserMenuOpen(false); }} accessibilityLabel={t("close")} />}

        {menuOpen && (
          <View style={[StyleSheet.absoluteFill, { zIndex: 999 }]} pointerEvents="box-none">
            <Pressable style={styles.menuOverlay} onPress={() => setMenuOpen(false)} />
            <Animated.View style={[styles.menuWrap, { opacity: menuProgress, transform: [
              { translateX: menuProgress.interpolate({ inputRange: [0, 0.68, 1], outputRange: [-340, 5, 0] }) },
              { rotateY: menuProgress.interpolate({ inputRange: [0, 1], outputRange: ["9deg", "0deg"] }) },
              { scale: menuProgress.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] }) },
            ] }]}>
              <ScrollView style={styles.menuScroll} contentContainerStyle={styles.menuList} keyboardShouldPersistTaps="handled">
              {routes.filter(([key]) => canOpenRoute(key)).map(([key, label]) => {
                const isUsersRoot = key === "utilisateurs";
                const isAccountingRoot = key === "comptabilite";
                const usersActive = route === "utilisateurs" || route === "roles" || route === "permissions";
                const infoOpen = key === "infos" && (route === "infos" || route === "info-plateforme" || route === "info-compte");
                return (
                <View key={key}>
                  <Pressable style={[styles.menuItem, (route === key || (isUsersRoot && usersActive) || (isAccountingRoot && (accountingMenuOpen || route === "plan-comptable" || route === "budgets" || route === "rapports-financiers")) || (key === "infos" && (route === "info-plateforme" || route === "info-compte"))) && styles.menuItemActive]} onPress={() => {
                    if (isAccountingRoot) { setAccountingMenuOpen((value) => !value); return; }
                    if (isUsersRoot) {
                      setUsersMenuOpen((value) => !value);
                      return;
                    }
                    if (key === "infos") {
                      void openRoute("info-plateforme");
                      return;
                    }
                    void openRoute(key);
                  }}>
                    <Text style={[styles.menuText, (route === key || (isUsersRoot && usersActive) || (isAccountingRoot && (accountingMenuOpen || route === "plan-comptable" || route === "budgets" || route === "rapports-financiers")) || (key === "infos" && (route === "info-plateforme" || route === "info-compte"))) && styles.menuTextActive]}>{t(label)}</Text>
                    {(isUsersRoot || isAccountingRoot || key === "infos") && <Text style={[styles.menuChevron, (isUsersRoot ? (usersMenuOpen || usersActive) : isAccountingRoot ? (accountingMenuOpen || route === "plan-comptable" || route === "budgets" || route === "rapports-financiers") : infoOpen) && styles.menuChevronOpen]}>⌄</Text>}
                  </Pressable>
                  {isUsersRoot && (usersMenuOpen || usersActive) && (
                    <View style={styles.submenuWrap}>
                      <Pressable
                        style={[styles.submenuItem, route === "utilisateurs" && styles.submenuItemActive]}
                        onPress={() => { void openRoute("utilisateurs"); }}
                      >
                        <Text style={[styles.submenuText, route === "utilisateurs" && styles.submenuTextActive]}>{t("users")}</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.submenuItem, route === "roles" && styles.submenuItemActive]}
                        onPress={() => { void openRoute("roles"); }}
                      >
                        <Text style={[styles.submenuText, route === "roles" && styles.submenuTextActive]}>{t("roles")}</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.submenuItem, route === "permissions" && styles.submenuItemActive]}
                        onPress={() => { void openRoute("permissions"); }}
                      >
                        <Text style={[styles.submenuText, route === "permissions" && styles.submenuTextActive]}>{t("permissions")}</Text>
                      </Pressable>
                    </View>
                  )}
                  {isAccountingRoot && accountingMenuOpen && <View style={{ marginLeft: 18, marginBottom: 8, paddingVertical: 4, paddingLeft: 8, borderLeftWidth: 2, borderLeftColor: colors.line, backgroundColor: colors.surface, borderRadius: 8 }}>{([["plan-comptable", "chartOfAccounts"], ["budgets", "budgets"], ["rapports-financiers", "financialReports"]] as const).map(([child, label]) => <Pressable key={child} accessibilityRole="button" style={{ minHeight: 42, justifyContent: "center", paddingVertical: 9, paddingHorizontal: 12 }} onPress={() => { setAccountingMenuOpen(false); void openRoute(child); }}><Text style={{ color: route === child ? colors.blue : colors.text, fontWeight: route === child ? "700" : "500" }}>{t(label)}</Text></Pressable>)}</View>}
                  {key === "infos" && infoOpen && (
                    <View style={{ position: "absolute", top: 40, left: 10, width: 200, backgroundColor: colors.surface, borderRadius: 8, padding: 8, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 10, elevation: 10, zIndex: 1000, borderWidth: 1, borderColor: colors.line }}>
                      <Pressable
                        style={{ padding: 10, borderBottomWidth: 1, borderBottomColor: colors.line }}
                        onPress={() => { void openRoute("info-plateforme"); }}
                      >
                        <Text style={{ color: route === "info-plateforme" ? colors.blue : colors.muted, fontWeight: "600" }}>{t("platform")}</Text>
                      </Pressable>
                      <Pressable
                        style={{ padding: 10 }}
                        onPress={() => { setRoute("info-compte"); setMenuOpen(false); }}
                      >
                        <Text style={{ color: route === "info-compte" ? colors.blue : colors.muted, fontWeight: "600" }}>{t("myAccount")}</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              )})}
              </ScrollView>
              <View style={styles.menuFooter}>
                <Text style={styles.menuFooterTitle}>KOUECONSOLIDATED</Text>
                <Text style={styles.menuFooterSubtitle}>{t("loginKicker")}</Text>
              </View>
            </Animated.View>
          </View>
        )}

        <ScrollView contentContainerStyle={styles.content}>
        {renderRoute()}
        </ScrollView>
        <ThemePicker
          open={themePickerOpen}
          activeId={themeId}
          colors={colors}
          fontId={fontId}
          lang={lang}
          t={t}
          onToggle={() => { setNotifPopupOpen(false); setUserMenuOpen(false); setThemePickerOpen((value) => !value); }}
          onClose={() => setThemePickerOpen(false)}
          onSelect={changeTheme}
          onSelectFont={changeFont}
          onLanguageChange={changeLanguage}
          onRefresh={() => { setThemePickerOpen(false); void refreshCurrentPage(); }}
          refreshing={refreshing}
        />
        {toast && (
          <View style={styles.toast} pointerEvents="none">
            <View style={styles.toastIcon}><Text style={styles.toastCheck}>✓</Text></View>
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        )}
        {loadingOverlayVisible && (
          <View style={styles.globalLoadingOverlay} pointerEvents="auto">
            <View style={styles.globalLoadingCard}>
              <KoueSpinner compact />
              <View style={{ width: "100%", height: 28, marginTop: 5 }}>
                <Svg width="100%" height="28" viewBox="0 0 320 28" preserveAspectRatio="none" accessibilityLabel={`${loadingProgress}%`}>
                  <Path d="M4 22 L20 6 L36 22 L52 6 L68 22 L84 6 L100 22 L116 6 L132 22 L148 6 L164 22 L180 6 L196 22 L212 6 L228 22 L244 6 L260 22 L276 6 L292 22 L308 6 L316 14" fill="none" stroke={colors.line} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                  <Path d="M4 22 L20 6 L36 22 L52 6 L68 22 L84 6 L100 22 L116 6 L132 22 L148 6 L164 22 L180 6 L196 22 L212 6 L228 22 L244 6 L260 22 L276 6 L292 22 L308 6 L316 14" fill="none" stroke={colors.blue} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={[loadingProgress * 6, 600]} />
                </Svg>
              </View>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: "800", marginTop: 1 }}>{loadingProgress}%</Text>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );

  function renderRoute() {
    if (user && !canOpenRoute(route)) {
      return <View style={[styles.card, { padding: 20 }]}><Text style={{ color: colors.text, fontWeight: "700" }}>{t("permissionDenied")}</Text></View>;
    }
    if (route === "plan-comptable") {
      const accountClasses = ["all", "actif", "passif", "revenu", "depense"];
      const classForAccount = (item: CompteComptable) => item.classe === "capital" ? "passif" : item.classe;
      const filteredAccounts = comptesComptables.filter((item) => (accountClassFilter === "all" || classForAccount(item) === accountClassFilter) && `${item.code} ${item.nom}`.toLocaleLowerCase().includes(accountSearch.trim().toLocaleLowerCase()));
      const activeAccountCount = comptesComptables.filter((item) => item.actif).length;
      const accountsWithBalance = comptesComptables.filter((item) => Number(item.solde ?? 0) !== 0).length;
      const accountClassRows = [["actif", t("accountAssets"), comptesComptables.filter((item) => classForAccount(item) === "actif").length], ["passif", t("accountLiabilities"), comptesComptables.filter((item) => classForAccount(item) === "passif").length], ["revenu", t("accountRevenues"), comptesComptables.filter((item) => classForAccount(item) === "revenu").length], ["depense", t("accountExpenses"), comptesComptables.filter((item) => classForAccount(item) === "depense").length]] as const;
      const maxAccountClassCount = Math.max(1, ...accountClassRows.map((item) => item[2]));
      return <>
      <SectionTitle title={t("chartOfAccounts")} subtitle={t("chartOfAccountsSubtitle")} />
      <View style={{ flexDirection: "row", gap: 10 }}><View style={{ flex: 1 }}><Stat label={t("accountsList")} value={comptesComptables.length} /></View><View style={{ flex: 1 }}><Stat label={t("activeAccounts")} value={activeAccountCount} /></View></View>
      <View style={{ flexDirection: "row", gap: 10, marginTop: 10, marginBottom: 14 }}><View style={{ flex: 1 }}><Stat label={t("accountsWithBalance")} value={accountsWithBalance} /></View><View style={{ flex: 1 }}><Stat label={t("balance")} value={money(comptesComptables.reduce((sum, item) => sum + Number(item.solde ?? 0), 0))} /></View></View>
      <View style={[styles.card, { padding: 15, marginBottom: 14, backgroundColor: colors.surface, borderColor: colors.line }]}><Text style={{ color: colors.text, fontSize: 17, fontWeight: "800" }}>{t("classDistribution")}</Text><Text style={{ color: colors.muted, marginTop: 3, marginBottom: 14 }}>{t("accountCount").replace("{{count}}", String(comptesComptables.length))}</Text>{accountClassRows.map(([key, label, count]) => <View key={key} style={{ flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 12 }}><Text style={{ color: colors.text, width: 78, fontSize: 12 }}>{label}</Text><View style={{ flex: 1, height: 8, borderRadius: 8, backgroundColor: colors.line, overflow: "hidden" }}><View style={{ width: `${count / maxAccountClassCount * 100}%`, height: 8, borderRadius: 8, backgroundColor: key === "revenu" ? colors.green : key === "depense" ? colors.red : key === "passif" ? colors.gold : colors.blue }} /></View><Text style={{ color: colors.text, width: 24, textAlign: "right", fontWeight: "700" }}>{count}</Text></View>)}<Text style={{ color: colors.muted, marginTop: 2 }}>{t("activeAccounts")}: {comptesComptables.length ? Math.round(activeAccountCount / comptesComptables.length * 100) : 0}%</Text></View>
      {can("gerer-plan-comptable") && <Pressable style={[styles.primary, { alignSelf: "flex-end", marginBottom: 12, paddingHorizontal: 16 }]} onPress={() => { setEditingAccount(null); setAccountFormOpen((open) => !open); }}><Text style={styles.primaryText}>＋ {t("newAccount")}</Text></Pressable>}
      <View style={[styles.card, { padding: 14, marginBottom: 14 }]}>
        <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800" }}>{t("chartOfAccounts")}</Text>
        <Text style={{ color: colors.muted, marginTop: 4 }}>{t("accountCount").replace("{{count}}", String(filteredAccounts.length))}</Text>
        <Field label={t("searchAccounts")} value={accountSearch} onChangeText={setAccountSearch} placeholder={t("searchAccounts")} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>{accountClasses.map((value) => { const count = value === "all" ? comptesComptables.length : comptesComptables.filter((item) => classForAccount(item) === value).length; const label = value === "all" ? t("all") : value === "actif" ? t("accountAssets") : value === "passif" ? t("accountLiabilities") : value === "revenu" ? t("accountRevenues") : t("accountExpenses"); return <Pressable key={value} onPress={() => setAccountClassFilter(value)} style={{ paddingHorizontal: 13, paddingVertical: 9, borderRadius: 18, backgroundColor: accountClassFilter === value ? colors.blue : colors.bg, borderWidth: 1, borderColor: accountClassFilter === value ? colors.blue : colors.line }}><Text style={{ color: accountClassFilter === value ? colors.onPrimary : colors.text, fontWeight: "700" }}>{label} · {count}</Text></Pressable>; })}</ScrollView>
      </View>
      {can("gerer-plan-comptable") && accountFormOpen && <FormCard title={t(editingAccount ? "editAccount" : "addAccount")}>
        <Field label={t("accountCode")} value={accountDraft.code} onChangeText={(code) => setAccountDraft((draft) => ({ ...draft, code }))} />
        <Field label={t("accountName")} value={accountDraft.nom} onChangeText={(nom) => setAccountDraft((draft) => ({ ...draft, nom }))} />
        <Field label={t("description")} value={accountDraft.description} onChangeText={(description) => setAccountDraft((draft) => ({ ...draft, description }))} />
        <ChoiceGroup label={t("class")} items={[{ id: "actif", nom: t("accountAsset") }, { id: "passif", nom: t("accountLiability") }, { id: "capital", nom: t("accountEquity") }, { id: "revenu", nom: t("accountIncome") }, { id: "depense", nom: t("accountExpense") }]} selected={accountDraft.classe} onSelect={(classe) => setAccountDraft((draft) => ({ ...draft, classe }))} />
        <Text style={{ color: colors.muted, marginBottom: 8 }}>{t("assignCategories")}</Text>
        {references.categories_transactions.map((item) => <Pressable key={item.id} onPress={() => setAccountCategoryIds((ids) => ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id])} style={{ padding: 11, marginBottom: 6, borderRadius: 10, borderWidth: 1, borderColor: accountCategoryIds.includes(item.id) ? colors.blue : colors.line, backgroundColor: accountCategoryIds.includes(item.id) ? `${colors.blue}12` : colors.surface }}><Text style={{ color: colors.text }}>{accountCategoryIds.includes(item.id) ? "✓  " : "　"}{item.nom}</Text></Pressable>)}
        <Pressable disabled={accountSaving} style={[styles.primary, accountSaving && { opacity: 0.7 }]} onPress={() => void sauvegarderCompteMobile()}>{accountSaving ? <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 }}><ActivityIndicator size="small" color={colors.onPrimary} /><Text style={styles.primaryText}>{t("saving")}</Text></View> : <Text style={styles.primaryText}>{t("save")}</Text>}</Pressable>
        <Pressable disabled={accountSaving} style={styles.secondary} onPress={() => { setEditingAccount(null); setAccountFormOpen(false); setAccountDraft({ code: "", nom: "", classe: "depense", description: "" }); setAccountCategoryIds([]); }}><Text style={styles.secondaryText}>{t("cancel")}</Text></Pressable>
      </FormCard>}
      <DataTable loading={refreshing} title={t("accountsList")} empty={t("noData")} heads={[t("accountCode"), t("accountName"), t("status"), t("balance"), t("actions")]} rows={filteredAccounts.map((item) => [item.code, item.nom, <Pill key={`status-${item.id}`} value={t(item.actif ? "userActive" : "userInactive")} />, money(item.solde ?? 0), can("gerer-plan-comptable") ? <View key={item.id} style={{ flexDirection: "row", gap: 8 }}><ActionIconButton icon="edit" label={t("edit")} onPress={() => { setEditingAccount(item); setAccountFormOpen(true); setAccountDraft({ code: item.code, nom: item.nom, classe: item.classe, description: item.description ?? "" }); setAccountCategoryIds(item.categories?.map((category) => category.id) ?? []); }} /><ActionIconButton icon="delete" label={t("delete")} danger onPress={() => void supprimerComptabiliteMobile("plan", item.id)} /></View> : "-"])} />
    </>;
    }

    if (route === "budgets") {
      const filteredBudgets = budgets.filter((item) => (!budgetActivityFilter || String(item.activite_id ?? "") === budgetActivityFilter) && `${item.activite?.nom ?? ""} ${(item.categories ?? []).map((category) => category.nom).join(" ")} ${item.categorie?.nom ?? ""} ${item.compte?.nom ?? ""} ${item.libelle ?? ""}`.toLocaleLowerCase().includes(budgetSearch.trim().toLocaleLowerCase()));
      const planned = filteredBudgets.reduce((sum, item) => sum + Number(item.montant_prevu), 0);
      const spent = filteredBudgets.reduce((sum, item) => sum + Number(item.consomme ?? 0), 0);
      const remaining = planned - spent;
      return <>
        <SectionTitle title={t("budgets")} subtitle={t("budgetsSubtitle")} />
        {can("gerer-budgets") && <Pressable style={[styles.primary, { alignSelf: "flex-end", marginBottom: 12, paddingHorizontal: 16 }]} onPress={() => { setEditingBudget(null); setBudgetFormOpen((open) => !open); }}><Text style={styles.primaryText}>＋ {t("addBudget")}</Text></Pressable>}
        {can("gerer-budgets") && budgetFormOpen && <FormCard title={t(editingBudget ? "editBudget" : "addBudget")}>
          <Field label={t("year")} value={budgetDraft.annee} onChangeText={(annee) => setBudgetDraft((d) => ({ ...d, annee }))} keyboardType="numeric" />
          <MonthSelect label={t("month")} value={budgetDraft.mois} onSelect={(mois) => setBudgetDraft((d) => ({ ...d, mois }))} />
          <ChoiceGroup label={t("activity")} items={references.activites} selected={budgetDraft.activite_id} onSelect={(activite_id) => setBudgetDraft((d) => ({ ...d, activite_id }))} optional />
          <ChoiceGroup label={t("category")} items={references.categories_transactions} selected={budgetDraft.categorie_ids} onSelect={(categorie_ids) => setBudgetDraft((d) => ({ ...d, categorie_ids }))} optional />
          <Field label={t("plannedAmount")} value={budgetDraft.montant_prevu} onChangeText={(montant_prevu) => setBudgetDraft((d) => ({ ...d, montant_prevu }))} keyboardType="decimal-pad" />
          <Field label={t("description")} value={budgetDraft.libelle} onChangeText={(libelle) => setBudgetDraft((d) => ({ ...d, libelle }))} />
          <Pressable disabled={budgetSaving} style={[styles.primary, budgetSaving && { opacity: 0.7 }]} onPress={() => void sauvegarderBudgetMobile()}>{budgetSaving ? <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 }}><ActivityIndicator size="small" color={colors.onPrimary} /><Text style={styles.primaryText}>{t("saving")}</Text></View> : <Text style={styles.primaryText}>{t("save")}</Text>}</Pressable>
          <Pressable disabled={budgetSaving} style={styles.secondary} onPress={() => { setEditingBudget(null); setBudgetFormOpen(false); setBudgetDraft({ annee: String(new Date().getFullYear()), mois: "", activite_id: "", categorie_id: "", categorie_ids: "", montant_prevu: "", libelle: "" }); }}><Text style={styles.secondaryText}>{t("cancel")}</Text></Pressable>
        </FormCard>}
        <View style={{ flexDirection: "row", gap: 10, marginBottom: 10 }}><View style={{ flex: 1 }}><Stat label={t("plannedAmount")} value={money(planned)} /></View><View style={{ flex: 1 }}><Stat label={t("spent")} value={money(spent)} /></View></View>
        <View style={{ flexDirection: "row", gap: 10, marginBottom: 10 }}><View style={{ flex: 1 }}><Stat label={t("remaining")} value={money(remaining)} /></View><View style={{ flex: 1 }}><Stat label={t("budgetUsage")} value={`${planned ? Math.round(spent / planned * 100) : 0}%`} /></View></View>
        <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}><View style={{ flex: 1 }}><Stat label={t("budgetCount")} value={filteredBudgets.length} /></View><View style={{ flex: 1 }}><Stat label={t("budgetAlerts")} value={filteredBudgets.filter((item) => Number(item.montant_prevu) > 0 && Number(item.consomme ?? 0) >= Number(item.montant_prevu) * .8).length} /></View></View>
        <View style={[styles.card, { padding: 15, marginBottom: 14 }]}>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800" }}>{t("budgetProgress")}</Text>
          <Text style={{ color: colors.muted, marginTop: 3, marginBottom: 12 }}>{t("budgetProgressSubtitle")}</Text>
          <Field label={t("year")} value={financeFilters.annee} onChangeText={(annee) => setFinanceFilters((f) => ({ ...f, annee }))} keyboardType="numeric" />
          <MonthSelect label={t("month")} value={financeFilters.mois} onSelect={(mois) => setFinanceFilters((f) => ({ ...f, mois }))} />
          <ChoiceGroup label={t("activity")} items={references.activites} selected={budgetActivityFilter} onSelect={setBudgetActivityFilter} optional />
          <Pressable style={styles.secondary} onPress={() => void openRoute("budgets")}><Text style={styles.secondaryText}>{t("filter")}</Text></Pressable>
          {filteredBudgets.map((item) => { const ratio = Number(item.montant_prevu) > 0 ? Number(item.consomme ?? 0) / Number(item.montant_prevu) : 0; const used = Math.min(20, Math.round(Math.min(1, ratio) * 20)); const categoryLabel = item.categories?.length ? item.categories.map((category) => category.nom).join(", ") : item.categorie?.nom; return <View key={item.id} style={{ marginTop: 17, paddingTop: 13, borderTopWidth: 1, borderTopColor: colors.line }}><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10, marginBottom: 8 }}><Text style={{ color: colors.text, fontWeight: "700", flex: 1 }}>{item.activite?.nom ?? item.compte?.nom ?? categoryLabel ?? item.libelle ?? t("budgetWithoutActivity")} · {item.mois ?? t("allMonths")}/{item.annee}</Text><Text style={{ color: ratio > 1 ? colors.gold : colors.muted, fontWeight: "700" }}>{Math.round(ratio * 100)}%</Text></View><View style={{ flexDirection: "row", gap: 4, flexWrap: "wrap" }}>{Array.from({ length: 20 }, (_, index) => <View key={index} style={{ width: 13, height: 13, borderRadius: 4, backgroundColor: index < used ? (ratio > 1 ? colors.gold : colors.blue) : colors.surface, borderWidth: index < used ? 0 : 1, borderColor: colors.line, borderStyle: index < used ? "solid" : "dashed" }} />)}</View><Text style={{ color: colors.muted, marginTop: 7 }}>{money(item.consomme ?? 0)} / {money(item.montant_prevu)}</Text></View>; })}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 16 }}><Text style={{ color: colors.muted }}>● {t("spent")}</Text><Text style={{ color: colors.muted }}>◌ {t("remaining")}</Text><Text style={{ color: colors.muted }}>● {t("overBudget")}</Text></View>
        </View>
        <View style={[styles.card, { padding: 14 }]}><Text style={{ color: colors.text, fontSize: 18, fontWeight: "800" }}>{t("recentBudgets")}</Text><Text style={{ color: colors.muted, marginTop: 3, marginBottom: 10 }}>{t("budgetRecentSubtitle")}</Text><Field label={t("filterBudgets")} value={budgetSearch} onChangeText={setBudgetSearch} placeholder={t("filterBudgets")} /></View>
        <DataTable loading={refreshing} title={t("recentBudgets")} empty={t("noData")} heads={[t("period"), t("activity"), t("category"), t("plannedAmount"), t("spent"), t("remaining"), t("actions")]} rows={filteredBudgets.map((item) => [`${item.mois ?? t("allMonths")}/${item.annee}`, item.activite?.nom ?? "—", item.categories?.length ? item.categories.map((category) => category.nom).join(", ") : item.categorie?.nom ?? "—", money(item.montant_prevu), money(item.consomme ?? 0), money(item.solde ?? 0), can("gerer-budgets") ? <View key={item.id} style={{ flexDirection: "row", gap: 8 }}><ActionIconButton icon="edit" label={t("edit")} onPress={() => { setEditingBudget(item); setBudgetFormOpen(true); setBudgetDraft({ annee: String(item.annee), mois: item.mois ? String(item.mois) : "", activite_id: item.activite_id ? String(item.activite_id) : "", categorie_id: item.categorie_id ? String(item.categorie_id) : "", categorie_ids: (item.categories?.length ? item.categories.map((category) => category.id) : item.categorie ? [item.categorie.id] : []).join(","), montant_prevu: String(item.montant_prevu), libelle: item.libelle ?? "" }); }} /><ActionIconButton icon="delete" label={t("delete")} danger onPress={() => void supprimerComptabiliteMobile("budgets", item.id)} /></View> : "-"])} />
      </>;
    }

    if (route === "rapports-financiers") {
      const monthlyRows = rapportFinancier?.mensuel ?? [];
      const maxMonthlyValue = Math.max(1, ...monthlyRows.flatMap((item) => [item.revenus, item.depenses]));
      const topActivity = [...(rapportFinancier?.activites ?? [])].sort((a, b) => (b.revenus - b.depenses) - (a.revenus - a.depenses))[0];
      const expenseShare = (rapportFinancier?.totaux.revenus ?? 0) > 0 ? Math.round((rapportFinancier?.totaux.depenses ?? 0) / (rapportFinancier?.totaux.revenus ?? 1) * 100) : 0;
      return <>
      <SectionTitle title={t("financialReports")} subtitle={t("financialReportsSubtitle")} />
      <FormCard title={t("periodFilter")}>
        <Field label={t("year")} value={financeFilters.annee} onChangeText={(annee) => setFinanceFilters((f) => ({ ...f, annee }))} keyboardType="numeric" />
        <MonthSelect label={t("month")} value={financeFilters.mois} onSelect={(mois) => setFinanceFilters((f) => ({ ...f, mois }))} />
        <ChoiceGroup label={t("activity")} items={references.activites} selected={financeFilters.activite_id} onSelect={(activite_id) => setFinanceFilters((f) => ({ ...f, activite_id }))} optional />
        <ChoiceGroup label={t("user")} items={references.utilisateurs} selected={financeFilters.utilisateur_id} onSelect={(utilisateur_id) => setFinanceFilters((f) => ({ ...f, utilisateur_id }))} optional />
        <Pressable style={styles.primary} onPress={() => void chargerRapportFinancierMobile()}><Text style={styles.primaryText}>{t("filter")}</Text></Pressable>
      </FormCard>
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 10 }}><View style={{ flex: 1 }}><Stat label={t("income")} value={money(rapportFinancier?.totaux.revenus)} /></View><View style={{ flex: 1 }}><Stat label={t("decaissements")} value={money(rapportFinancier?.totaux.depenses)} /></View></View>
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 10 }}><View style={{ flex: 1 }}><Stat label={t("result")} value={money(rapportFinancier?.totaux.resultat)} /></View><View style={{ flex: 1 }}><Stat label={t("transactions")} value={rapportFinancier?.totaux.transactions ?? 0} /></View></View>
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 14 }}><View style={{ flex: 1 }}><Stat label={t("expenseRatio")} value={`${expenseShare}%`} /></View><View style={{ flex: 1 }}><Stat label={t("reportActivityCount")} value={rapportFinancier?.activites.length ?? 0} /></View></View>
      <View style={[styles.card, { padding: 15, backgroundColor: colors.surface, borderColor: colors.line }]}><Text style={{ color: colors.text, fontSize: 17, fontWeight: "800" }}>{t("reportHighlights")}</Text><Text style={{ color: colors.muted, marginTop: 3 }}>{t("financialReportsSubtitle")}</Text><View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line }}><Text style={{ color: colors.muted, fontSize: 12 }}>{t("bestActivity")}</Text><Text style={{ color: colors.text, fontSize: 16, fontWeight: "800", marginTop: 3 }}>{topActivity?.nom ?? "—"}</Text><Text style={{ color: colors.green, fontWeight: "700", marginTop: 2 }}>{topActivity ? money(topActivity.revenus - topActivity.depenses) : t("noFinancialData")}</Text></View><View style={{ marginTop: 15 }}><View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}><Text style={{ color: colors.muted }}>{t("expenseRatio")}</Text><Text style={{ color: colors.text, fontWeight: "700" }}>{expenseShare}%</Text></View><View style={{ height: 8, borderRadius: 8, overflow: "hidden", backgroundColor: colors.line }}><View style={{ width: `${Math.min(100, expenseShare)}%`, height: 8, backgroundColor: colors.red }} /></View></View></View>
      <View style={[styles.card, { padding: 15, backgroundColor: colors.surface, borderColor: colors.line }]}><Text style={{ color: colors.text, fontSize: 17, fontWeight: "800" }}>{t("monthlyTrend")}</Text><Text style={{ color: colors.muted, marginTop: 3, marginBottom: 14 }}>{t("incomeExpenseComparison")}</Text>{monthlyRows.length ? monthlyRows.map((item) => <View key={item.periode} style={{ marginBottom: 15 }}><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, marginBottom: 7 }}><Text style={{ color: colors.text, fontWeight: "700" }}>{item.periode}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{money(item.revenus - item.depenses)}</Text></View><View style={{ flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 4 }}><Text style={{ width: 56, color: colors.muted, fontSize: 11 }}>{t("income")}</Text><View style={{ flex: 1, height: 7, borderRadius: 7, overflow: "hidden", backgroundColor: colors.line }}><View style={{ width: `${Math.max(2, item.revenus / maxMonthlyValue * 100)}%`, height: 7, backgroundColor: colors.green }} /></View><Text style={{ width: 80, textAlign: "right", color: colors.text, fontSize: 11 }}>{money(item.revenus)}</Text></View><View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><Text style={{ width: 56, color: colors.muted, fontSize: 11 }}>{t("decaissements")}</Text><View style={{ flex: 1, height: 7, borderRadius: 7, overflow: "hidden", backgroundColor: colors.line }}><View style={{ width: `${Math.max(2, item.depenses / maxMonthlyValue * 100)}%`, height: 7, backgroundColor: colors.red }} /></View><Text style={{ width: 80, textAlign: "right", color: colors.text, fontSize: 11 }}>{money(item.depenses)}</Text></View></View>) : <Text style={{ color: colors.muted, paddingVertical: 14 }}>{t("noFinancialData")}</Text>}</View>
      <DataTable loading={refreshing} title={t("byActivity")} empty={t("noData")} heads={[t("activity"), t("income"), t("decaissements"), t("result")]} rows={(rapportFinancier?.activites ?? []).map((item) => [item.nom, money(item.revenus), money(item.depenses), money(item.revenus - item.depenses)])} />
      <DataTable loading={refreshing} title={t("byAccount")} empty={t("noData")} heads={[t("accountCode"), t("accountName"), t("income"), t("decaissements"), t("result")]} rows={(rapportFinancier?.comptes ?? []).map((item) => [item.code, item.nom, money(item.revenus), money(item.depenses), money(item.revenus - item.depenses)])} />
      <DataTable loading={refreshing} title={t("byUser")} empty={t("noData")} heads={[t("user"), t("transactions"), t("income"), t("decaissements")]} rows={(rapportFinancier?.utilisateurs ?? []).map((item) => [item.nom, item.nombre, money(item.revenus), money(item.depenses)])} />
      </>;
    }

    if (route === "tableau-bord") {
      const resume = dashboard.resume;
      return (
        <>
          <SectionTitle title={t("dashboard")} subtitle={t("dashboardSubtitle")} />
          <View style={styles.stats}>
            <Stat label={t("activitiesCount")} value={resume?.activites ?? 0} />
            <Stat label={t("delays")} value={resume?.retards ?? 0} />
            <Stat label={t("result")} value={money(resume?.resultat)} />
          </View>
          <View style={styles.stats}>
            <Stat label={t("income")} value={money(resume?.revenus)} />
            <Stat label={t("decaissements")} value={money(resume?.decaissements)} />
            <Stat label={t("inventoryValue")} value={money(resume?.inventaire)} />
          </View>
          <ChartGrid graphiques={dashboard.graphiques ?? []} compact colors={colors} emptyText={t("noCharts")} />
          <DataTable
            loading={refreshing}
            title={t("recentDeadlines")}
            empty={t("noDeadlines")}
            heads={[t("activity"), t("code"), t("status")]}
            rows={(dashboard.echeances ?? []).slice(0, 5).map((item) => [
              item.activite?.nom ?? "-",
              item.activite?.code ?? "-",
              <Pill key="pill" value={t(item.statut)} />
            ])}
          />
        </>
      );
    }

    if (route === "vue-ensemble") {
      return (
        <>
          <SectionTitle title={t("overview")} subtitle={t("overviewSubtitle")} />
          <ChartFiltersBar
            filters={chartFiltersDraft}
            activites={references.activites}
            onChange={setChartFiltersDraft}
            onApply={() => void appliquerFiltresGraphiques()}
            colors={colors}
            t={t}
            loading={refreshing}
          />
          <ChartGrid graphiques={vueEnsemble} colors={colors} emptyText={t("noCharts")} />
        </>
      );
    }

    if (route === "activites") {
      return (
        <>
          <SectionTitle title={t("activities")} subtitle={t("activitiesSubtitle")} />
          <FormCard title={t("newActivity")}>
            <SingleChoice label={t("type")} items={references.types_activites} value={activiteDraft.type_activite_id} onSelect={(value) => setActiviteDraft((draft) => ({ ...draft, type_activite_id: value }))} />
            <SingleChoice label={t("assignedManager")} items={references.utilisateurs} value={activiteDraft.gerant_utilisateur_id} onSelect={(value) => setActiviteDraft((draft) => ({ ...draft, gerant_utilisateur_id: value }))} optional />
            <Field label={t("code")} value={activiteDraft.code} onChangeText={(value) => setActiviteDraft((draft) => ({ ...draft, code: value }))} placeholder="MOTO-04" />
            <Field label={t("name")} value={activiteDraft.nom} onChangeText={(value) => setActiviteDraft((draft) => ({ ...draft, nom: value }))} placeholder={t("newActivity")} />
            <Field label={t("expectedInstallment")} value={activiteDraft.montant_versement} onChangeText={(value) => setActiviteDraft((draft) => ({ ...draft, montant_versement: value }))} keyboardType="numeric" />
            <Field label={t("startDate")} value={activiteDraft.date_demarrage} onChangeText={(value) => setActiviteDraft((draft) => ({ ...draft, date_demarrage: value }))} placeholder="YYYY-MM-DD" />
            <SingleChoice label={t("status")} items={statusOptions} value={activiteDraft.statut} onSelect={(value) => setActiviteDraft((draft) => ({ ...draft, statut: value }))} />
            <Field label={t("jsonAttributes")} value={activiteDraft.attributs} onChangeText={(value) => setActiviteDraft((draft) => ({ ...draft, attributs: value }))} placeholder='Ecrire un commentaire....' multiline />
            <Pressable disabled={recordSaving} style={[styles.primary, recordSaving && { opacity: 0.65 }]} onPress={() => void submitActiviteMobile()}>{recordSaving ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Text style={styles.primaryText}>{editingActivityId ? t("saveChanges") : t("save")}</Text>}</Pressable>
            {editingActivityId !== null && <Pressable style={styles.secondary} onPress={() => { setEditingActivityId(null); setActiviteDraft({ type_activite_id: "", gerant_utilisateur_id: "", code: "", nom: "", montant_versement: "0", date_demarrage: today(), statut: "actif", attributs: "" }); }}><Text style={styles.secondaryText}>{t("cancel")}</Text></Pressable>}
          </FormCard>
          <DataTable
            loading={refreshing}
            title={t("activitiesList")}
            empty={t("noActivities")}
            heads={[t("name"), t("code"), t("type"), t("assignedManager"), t("paymentDays"), t("status"), t("actions")]}
            rows={activites.map((item) => [
              item.nom,
              item.code,
              item.type_activite?.nom ?? t("typeFallback"),
              item.gerant?.nom ?? t("noManager"),
              item.jours_versement?.length ? item.jours_versement.map((day) => t(day)).join(", ") : t("noDaysSelected"),
              <Pill key="pill" value={t(item.statut)} />,
              can("gerer-les-activites") ? <View key="actions" style={{ flexDirection: "row", gap: 8 }}><ActionIconButton icon="edit" label={t("edit")} onPress={() => modifierActivite(item)} /><ActionIconButton icon="delete" label={t("delete")} danger onPress={() => confirmerSuppression("activites", item.id)} />{deletingRecordId === item.id && <ActivityIndicator size="small" color={colors.blue} />}</View> : "-"
            ])}
          />
        </>
      );
    }

    if (route === "versements") {
      return (
        <>
          <SectionTitle title={t("installments")} subtitle={t("installmentsSubtitle")} />
          {renderTransactionFormCard("revenu")}
          <DataTable
            loading={refreshing}
            title={t("deadlines")}
            empty={t("noInstallments")}
            heads={[t("activity"), t("paye"), t("attendu"), t("status")]}
            rows={echeances.map((item) => [
              item.activite?.nom ?? "-",
              money(item.montant_paye),
              money(item.montant_attendu),
              <Pill key="pill" value={t(item.statut)} />
            ])}
          />
          <DataTable loading={refreshing} title={t("history")} empty={t("noInstallments")} heads={[t("date"), t("activity"), t("category"), t("amount"), t("actions")]} rows={transactions.map((item) => [date(item.date_transaction), item.activite?.nom ?? "-", item.categorie?.nom ?? "-", money(item.montant), can("gerer-les-transactions") ? <View key="actions" style={{ flexDirection: "row", gap: 8 }}><ActionIconButton icon="edit" label={t("edit")} onPress={() => modifierTransaction(item)} /><ActionIconButton icon="delete" label={t("delete")} danger onPress={() => confirmerSuppression("transactions", item.id)} />{deletingRecordId === item.id && <ActivityIndicator size="small" color={colors.blue} />}</View> : "-"])} />
        </>
      );
    }

    if (route === "depenses") {
      return (
        <>
          <SectionTitle title={t("expenses")} subtitle={t("expensesSubtitle")} />
          {renderTransactionFormCard("decaissement")}
          <DataTable
            loading={refreshing}
            title={t("history")}
            empty={t("noExpenses")}
            heads={[t("category"), t("date"), t("activity"), t("mode"), t("amount"), t("actions")]}
            rows={transactions.map((item) => [
              item.categorie?.nom ?? "Depense",
              date(item.date_transaction),
              item.activite?.nom ?? "-",
              item.mode_paiement,
              money(item.montant),
              <View key="acts" style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                {item.statut_validation === "en_attente" && can("valider-des-transactions") && !isDisconnected ? <><ActionIconButton icon="check" label={t("validate")} onPress={() => void validerTransactionMobile(item.id, "valide")} /><ActionIconButton icon="close" label={t("reject")} danger onPress={() => void validerTransactionMobile(item.id, "rejete")} /></> : <TransactionStatusPill status={item.statut_validation ?? "valide"} />}
                {can("gerer-les-transactions") && <><ActionIconButton icon="edit" label={t("edit")} onPress={() => modifierTransaction(item)} /><ActionIconButton icon="delete" label={t("delete")} danger onPress={() => confirmerSuppression("transactions", item.id)} /></>}
                {deletingRecordId === item.id && <ActivityIndicator size="small" color={colors.blue} />}
              </View>
            ])}
          />
        </>
      );
    }

    if (route === "inventaire") {
      const lowStockCount = articles.filter((item) => item.seuil_alerte !== null && item.seuil_alerte !== undefined && Number(item.quantite) <= Number(item.seuil_alerte)).length;
      const totalInventoryValue = articles.reduce((total, item) => total + Number(item.quantite) * Number(item.valeur_unitaire), 0);
      return (
        <>
          <SectionTitle title={t("inventory")} subtitle={t("inventorySubtitle")} />
          <View style={styles.stats}>
            <Stat label={t("articles")} value={articles.length} />
            <Stat label={t("lowStock")} value={lowStockCount} />
            <Stat label={t("inventoryValue")} value={money(totalInventoryValue)} />
          </View>
          {can("gerer-l-inventaire") && <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable style={[styles.primary, { flex: 1, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 7 }]} onPress={() => { setEditingArticleId(null); setArticleDraft({ activite_id: "", nom: "", type_article: "bien_durable", quantite: "1", unite: "unite", valeur_unitaire: "0", seuil_alerte: "" }); setInventoryFormView(inventoryFormView === "article" ? null : "article"); }}>
              <Text style={{ color: colors.onPrimary, fontSize: 18, fontWeight: "900" }}>＋</Text><Text style={styles.primaryText}>{t("newArticle")}</Text>
            </Pressable>
            <Pressable style={[styles.secondary, { flex: 1, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 7 }]} onPress={() => setInventoryFormView(inventoryFormView === "movement" ? null : "movement")}>
              <Text style={{ color: colors.blue, fontSize: 17, fontWeight: "900" }}>↕</Text><Text style={styles.secondaryText}>{t("stockMovement")}</Text>
            </Pressable>
          </View>}
          {inventoryFormView === "article" && can("gerer-l-inventaire") && <FormCard title={editingArticleId !== null ? t("editArticle") : t("newArticle")}>
            <ChoiceGroup label={t("activity")} items={references.activites} selected={articleDraft.activite_id} onSelect={(value) => setArticleDraft((draft) => ({ ...draft, activite_id: value }))} />
            <Field label={t("articleName")} value={articleDraft.nom} onChangeText={(value) => setArticleDraft((draft) => ({ ...draft, nom: value }))} placeholder={t("articleName")} />
            <ChoiceGroup label={t("itemType")} items={[{ id: "bien_durable", nom: t("durableGood") }, { id: "stock_consommable", nom: t("consumableStock") }, { id: "cheptel", nom: t("livestock") }]} selected={articleDraft.type_article} onSelect={(value) => setArticleDraft((draft) => ({ ...draft, type_article: value }))} />
            <Field label={t("quantity")} value={articleDraft.quantite} onChangeText={(value) => setArticleDraft((draft) => ({ ...draft, quantite: value }))} keyboardType="numeric" />
            <Field label={t("unit")} value={articleDraft.unite} onChangeText={(value) => setArticleDraft((draft) => ({ ...draft, unite: value }))} />
            <Field label={t("unitValue")} value={articleDraft.valeur_unitaire} onChangeText={(value) => setArticleDraft((draft) => ({ ...draft, valeur_unitaire: value }))} keyboardType="numeric" />
            <Field label={t("alertThreshold")} value={articleDraft.seuil_alerte} onChangeText={(value) => setArticleDraft((draft) => ({ ...draft, seuil_alerte: value }))} keyboardType="numeric" />
            <Pressable disabled={recordSaving} style={[styles.primary, recordSaving && { opacity: 0.65 }]} onPress={() => void submitArticleMobile()}>{recordSaving ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Text style={styles.primaryText}>{editingArticleId ? t("saveChanges") : t("save")}</Text>}</Pressable>
            <Pressable style={styles.secondary} onPress={() => { setEditingArticleId(null); setInventoryFormView(null); }}><Text style={styles.secondaryText}>{t("cancel")}</Text></Pressable>
          </FormCard>}
          {inventoryFormView === "movement" && can("gerer-l-inventaire") && <FormCard title={t("stockMovement")}>
            <ChoiceGroup label={t("article")} items={articles} selected={mouvementDraft.article_id} onSelect={(value) => setMouvementDraft((draft) => ({ ...draft, article_id: value }))} />
            <ChoiceGroup label={t("movementType")} items={[{ id: "entree", nom: t("movementEntry") }, { id: "sortie", nom: t("movementExit") }, { id: "ajustement", nom: t("movementAdjustment") }]} selected={mouvementDraft.type_mouvement} onSelect={(value) => setMouvementDraft((draft) => ({ ...draft, type_mouvement: value }))} />
            <Field label={t("quantity")} value={mouvementDraft.quantite} onChangeText={(value) => setMouvementDraft((draft) => ({ ...draft, quantite: value }))} keyboardType="numeric" />
            <Field label={t("reason")} value={mouvementDraft.motif} onChangeText={(value) => setMouvementDraft((draft) => ({ ...draft, motif: value }))} />
            <Field label={t("movementDate")} value={mouvementDraft.date_mouvement} onChangeText={(value) => setMouvementDraft((draft) => ({ ...draft, date_mouvement: value }))} placeholder="YYYY-MM-DD" />
            <Pressable style={styles.primary} onPress={() => void submitMouvementMobile()}><Text style={styles.primaryText}>{t("save")}</Text></Pressable>
            <Pressable style={styles.secondary} onPress={() => setInventoryFormView(null)}><Text style={styles.secondaryText}>{t("cancel")}</Text></Pressable>
          </FormCard>}
          <DataTable
            loading={refreshing}
            title={t("articles")}
            empty={t("noArticles")}
            heads={[t("activity"), t("articleName"), t("itemType"), t("quantity"), t("unitValue"), t("total"), t("actions")]}
            rows={articles.map((item) => [
              item.activite?.nom ?? "-",
              item.nom,
              t(item.type_article),
              `${item.quantite} ${item.unite}`,
              money(item.valeur_unitaire),
              money(Number(item.quantite) * Number(item.valeur_unitaire)),
              can("gerer-l-inventaire") ? <View key="actions" style={{ flexDirection: "row", gap: 8 }}><ActionIconButton icon="edit" label={t("edit")} onPress={() => modifierArticle(item)} /><ActionIconButton icon="delete" label={t("delete")} danger onPress={() => confirmerSuppression("inventaire", item.id)} />{deletingRecordId === item.id && <ActivityIndicator size="small" color={colors.blue} />}</View> : "-"
            ])}
          />
        </>
      );
    }

    if (route === "rapports") {
      return (
        <>
          <SectionTitle title={t("reports")} subtitle={t("reportsSubtitle")} />
          <FormCard title={t("periodFilter")}>
            <Field label={t("start")} value={rapportDraft.debut} onChangeText={(value) => setRapportDraft((draft) => ({ ...draft, debut: value }))} placeholder="YYYY-MM-DD" />
            <Field label={t("end")} value={rapportDraft.fin} onChangeText={(value) => setRapportDraft((draft) => ({ ...draft, fin: value }))} placeholder="YYYY-MM-DD" />
            <View style={styles.actionRowButtons}>
              <Pressable style={[styles.primary, styles.actionButton]} onPress={() => void filtrerRapportMobile()}><Text style={styles.primaryText}>{t("filter")}</Text></Pressable>
              {can("figer-les-rapports") && <Pressable disabled={isDisconnected} style={[styles.secondary, styles.actionButton, isDisconnected && { opacity: 0.6 }]} onPress={() => void figerRapportMobile()}><Text style={styles.secondaryText}>{t("freeze")}</Text></Pressable>}
            </View>
            <View style={[styles.actionRowButtons, { marginTop: 10 }]}>
              <Pressable disabled={!rapport?.activites?.length} style={[styles.primary, styles.actionButton, { opacity: rapport?.activites?.length ? 1 : 0.55 }]} onPress={() => void exporterRapportExcelMobile()}><ReportExportIcon format="excel" /><Text style={styles.primaryText}>{t("exportExcel")}</Text></Pressable>
              <Pressable disabled={!rapport?.activites?.length} style={[styles.secondary, styles.actionButton, { opacity: rapport?.activites?.length ? 1 : 0.55 }]} onPress={() => void exporterRapportPdfMobile()}><ReportExportIcon format="pdf" /><Text style={styles.secondaryText}>{t("exportPdf")}</Text></Pressable>
            </View>
          </FormCard>
          <View style={styles.stats}>
            <Stat label={t("income")} value={money(rapport?.totaux?.revenus)} />
            <Stat label={t("decaissements")} value={money(rapport?.totaux?.decaissements)} />
            <Stat label={t("result")} value={money(rapport?.totaux?.resultat)} />
          </View>
          <DataTable
            loading={refreshing}
            title={t("byActivity")}
            empty={t("noData")}
            heads={[t("name"), t("type"), t("result")]}
            rows={(rapport?.activites ?? []).map((item) => [
              item.nom,
              item.type_activite ?? item.code,
              money(item.resultat)
            ])}
          />
          <DataTable
            loading={refreshing}
            title={t("archivedReports")}
            empty={t("noData")}
            heads={[t("start"), t("end"), t("actions")]}
            rows={rapportsArchives.map((snapshot) => [
              date(snapshot.periode_debut),
              date(snapshot.periode_fin),
              <Pressable key={snapshot.id} style={[styles.secondary, { paddingHorizontal: 12 }]} onPress={() => setRapport(snapshot.donnees)}><Text style={styles.secondaryText}>{t("openReport")}</Text></Pressable>,
            ])}
          />
        </>
      );
    }

    if (route === "utilisateurs") {
      const filteredUsers = utilisateurs.filter(u => !searchUser || u.nom.toLowerCase().includes(searchUser.toLowerCase()) || u.email.toLowerCase().includes(searchUser.toLowerCase()));
      return (
        <>
          <SectionTitle title={t("users")} subtitle={t("usersSubtitle")} />
          
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <TextInput 
              style={[styles.input, { flex: 1, minHeight: 40 }]} 
              placeholder={t("search")} 
              value={searchUser} 
              onChangeText={setSearchUser} 
            />
            <Pressable 
              style={[styles.primary, { minHeight: 40, paddingHorizontal: 16 }]} 
              onPress={() => { setEditingUserId(null); setShowUserForm(true); setUserDraft({ role_id: "", nom: "", email: "", mot_de_passe: "", telephone: "", statut: "actif" }); }}
            >
              <Text style={styles.primaryText}>+ {t("add")}</Text>
            </Pressable>
          </View>

          {showUserForm && (
            <FormCard title={editingUserId ? t("userEditTitle") : t("newUser")}>
              <ChoiceGroup label={t("role")} items={references.roles} selected={userDraft.role_id} onSelect={(value) => setUserDraft((draft) => ({ ...draft, role_id: value }))} />
              <Field label={t("name")} value={userDraft.nom} onChangeText={(value) => setUserDraft((draft) => ({ ...draft, nom: value }))} />
              <Field label={t("email")} value={userDraft.email} onChangeText={(value) => setUserDraft((draft) => ({ ...draft, email: value }))} autoCapitalize="none" keyboardType="email-address" />
              <Field label={editingUserId ? t("userNewPassword") : `${t("password")} (8 caractères minimum)`} value={userDraft.mot_de_passe} onChangeText={(value) => setUserDraft((draft) => ({ ...draft, mot_de_passe: value }))} secureTextEntry showPassword={showUserPassword} onTogglePassword={() => setShowUserPassword(!showUserPassword)} />
              <Field label={t("phone")} value={userDraft.telephone} onChangeText={(value) => setUserDraft((draft) => ({ ...draft, telephone: value }))} keyboardType="phone-pad" />
              <ChoiceGroup label={t("status")} items={[
                { id: "actif", nom: t("userActive") },
                { id: "suspendu", nom: t("userSuspended") },
                { id: "desactive", nom: t("userInactive") },
              ]} selected={userDraft.statut} onSelect={(value) => setUserDraft((draft) => ({ ...draft, statut: value }))} />
              <View style={{ flexDirection: "row", gap: 12, marginTop: 10 }}>
                <Pressable style={[styles.primary, { flex: 1, opacity: userSaving ? 0.75 : 1 }]} disabled={userSaving} onPress={() => { void submitUtilisateurMobile(); }} accessibilityRole="button" accessibilityState={{ disabled: userSaving, busy: userSaving }}>
                  {userSaving ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Text style={styles.primaryText}>{t("save")}</Text>}
                </Pressable>
                <Pressable style={[styles.secondary, { flex: 1, opacity: userSaving ? 0.6 : 1 }]} disabled={userSaving} onPress={() => { setShowUserForm(false); setEditingUserId(null); }}><Text style={styles.secondaryText}>{t("cancel")}</Text></Pressable>
              </View>
            </FormCard>
          )}

          <DataTable
            loading={refreshing}
            title={t("accounts")}
            empty={t("noUsers")}
            heads={[t("name"), t("email"), t("phone"), t("role"), "Statut", t("userActions")]}
            rows={filteredUsers.map((item) => [
              item.nom,
              item.email,
              item.telephone ?? "-",
              <Pill key="pill" value={item.role?.nom ?? t("roleFallback")} />,
              <UserStatusPill key="status" status={item.statut ?? "actif"} labels={{ active: t("userActive"), inactive: t("userInactive"), suspended: t("userSuspended") }} />,
              <View key={`actions-${item.id}`} style={{ flexDirection: "row", alignItems: "center", gap: 5, minWidth: 112 }}>
                <UserActionIcon icon="edit" color={colors.blue} label={`${t("edit")} ${item.nom}`} onPress={() => modifierUtilisateurMobile(item)} />
                <UserActionIcon icon={item.statut === "actif" ? "deactivate" : "activate"} color={item.statut === "actif" ? colors.gold : colors.green} label={`${item.statut === "actif" ? t("userDisable") : t("userEnable")} ${item.nom}`} onPress={() => demanderChangementStatutUtilisateur(item)} />
                {canDeleteUsers && <UserActionIcon icon="delete" color={colors.red} label={`${t("delete")} ${item.nom}`} onPress={() => demanderSuppressionUtilisateur(item)} />}
              </View>,
            ])}
          />
        </>
      );
    }

    if (route === "roles") {
      const filteredRoles = roles.filter(r => !searchRole || r.nom.toLowerCase().includes(searchRole.toLowerCase()));
      return (
        <>
          <SectionTitle title={t("roles")} subtitle={t("rolesSubtitle")} />
          
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <TextInput 
              style={[styles.input, { flex: 1, minHeight: 40 }]} 
              placeholder={t("search")} 
              value={searchRole} 
              onChangeText={setSearchRole} 
            />
            <Pressable 
              style={[styles.primary, { minHeight: 40, paddingHorizontal: 16 }]} 
              onPress={() => { setShowRoleForm(true); setRoleDraft(null); }}
            >
              <Text style={styles.primaryText}>+ {t("add")}</Text>
            </Pressable>
          </View>

          {showRoleForm && (
            <FormCard title={roleDraft ? t("editRole") : t("addRole")}>
              <Field label={t("roleName")} value={roleDraft?.nom ?? ""} onChangeText={(value) => setRoleDraft((draft) => draft ? { ...draft, nom: value } : { nom: value, description: "", permissions: [] })} />
              <Field label={t("roleDescription")} value={roleDraft?.description ?? ""} onChangeText={(value) => setRoleDraft((draft) => draft ? { ...draft, description: value } : { nom: "", description: value, permissions: [] })} multiline />
              <Text style={styles.inputLabel}>{t("permissions")}</Text>
              <View style={{ gap: 8, maxHeight: 200 }}>
                <ScrollView nestedScrollEnabled>
                  {permissions.map((perm) => {
                    const isChecked = (roleDraft?.permissions ?? []).includes(perm.id);
                    return (
                      <Pressable 
                        key={perm.id} 
                        style={styles.checkRow} 
                        onPress={() => {
                          const currentPerms = roleDraft?.permissions ?? [];
                          const newPerms = isChecked ? currentPerms.filter((id) => id !== perm.id) : [...currentPerms, perm.id];
                          setRoleDraft((draft) => draft ? { ...draft, permissions: newPerms } : { nom: "", description: "", permissions: newPerms });
                        }}
                      >
                        <View style={[styles.checkBox, isChecked && styles.checkBoxActive]}>
                          {isChecked && <View style={styles.checkMark} />}
                        </View>
                        <Text style={styles.checkText}>{perm.nom}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
              <View style={{ flexDirection: "row", gap: 12 }}>
                <Pressable style={[styles.primary, { flex: 1 }]} onPress={() => { void submitRoleMobile(); setShowRoleForm(false); }}><Text style={styles.primaryText}>{t("save")}</Text></Pressable>
                <Pressable style={[styles.secondary, { flex: 1 }]} onPress={() => { setRoleDraft(null); setShowRoleForm(false); }}><Text style={styles.secondaryText}>{t("cancel")}</Text></Pressable>
              </View>
            </FormCard>
          )}

          <DataTable
            loading={refreshing}
            title={t("existingRoles")}
            empty={t("noData")}
            heads={[t("name"), t("description"), t("permissions"), t("actions")]}
            rows={filteredRoles.map((item) => [
              item.nom,
              item.description ?? "-",
              <Pill key="pill" value={`${item.permissions?.length ?? 0} ${t("permissions")}`} />,
              <View key="acts" style={{ flexDirection: "row", gap: 8 }}>
                <ActionIconButton icon="edit" label={t("editRole")} onPress={() => { setRoleDraft({ id: item.id, nom: item.nom, description: item.description ?? "", permissions: item.permissions?.map((p) => p.id) ?? [] }); setShowRoleForm(true); }} />
                <ActionIconButton icon="delete" label={t("delete")} danger onPress={() => void deleteRoleMobile(item.id)} />
              </View>
            ])}
          />
        </>
      );
    }

    if (route === "permissions") {
      const filteredPermissions = permissions.filter(p => !searchPermission || p.nom.toLowerCase().includes(searchPermission.toLowerCase()));
      return (
        <>
          <SectionTitle title={t("permissions")} subtitle={t("permissionsSubtitle")} />
          
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <TextInput 
              style={[styles.input, { flex: 1, minHeight: 40 }]} 
              placeholder={t("search")} 
              value={searchPermission} 
              onChangeText={setSearchPermission} 
            />
            <Pressable 
              style={[styles.primary, { minHeight: 40, paddingHorizontal: 16 }]} 
              onPress={() => { setShowPermissionForm(true); setPermissionDraft(null); }}
            >
              <Text style={styles.primaryText}>+ {t("add")}</Text>
            </Pressable>
          </View>

          {showPermissionForm && (
            <FormCard title={permissionDraft ? t("editPermission") : t("addPermission")}>
              <Field label={t("permissionName")} value={permissionDraft?.nom ?? ""} onChangeText={(value) => setPermissionDraft((draft) => draft ? { ...draft, nom: value } : { nom: value, roles: [] })} />
              <Text style={styles.inputLabel}>{t("assignedRoles")}</Text>
              <View style={{ gap: 8, maxHeight: 200 }}>
                <ScrollView nestedScrollEnabled>
                  {roles.map((role) => {
                    const isChecked = (permissionDraft?.roles ?? []).includes(role.id);
                    return (
                      <Pressable 
                        key={role.id} 
                        style={styles.checkRow} 
                        onPress={() => {
                          const currentRoles = permissionDraft?.roles ?? [];
                          const newRoles = isChecked ? currentRoles.filter((id) => id !== role.id) : [...currentRoles, role.id];
                          setPermissionDraft((draft) => draft ? { ...draft, roles: newRoles } : { nom: "", roles: newRoles });
                        }}
                      >
                        <View style={[styles.checkBox, isChecked && styles.checkBoxActive]}>
                          {isChecked && <View style={styles.checkMark} />}
                        </View>
                        <Text style={styles.checkText}>{role.nom}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
              <View style={{ flexDirection: "row", gap: 12 }}>
                <Pressable style={[styles.primary, { flex: 1 }]} onPress={() => { void submitPermissionMobile(); setShowPermissionForm(false); }}><Text style={styles.primaryText}>{t("save")}</Text></Pressable>
                <Pressable style={[styles.secondary, { flex: 1 }]} onPress={() => { setPermissionDraft(null); setShowPermissionForm(false); }}><Text style={styles.secondaryText}>{t("cancel")}</Text></Pressable>
              </View>
            </FormCard>
          )}

          <DataTable
            loading={refreshing}
            title={t("existingPermissions")}
            empty={t("noData")}
            heads={[t("name"), t("slug"), t("roles"), t("actions")]}
            rows={filteredPermissions.map((item) => [
              item.nom,
              item.slug,
              <Pill key="pill" value={`${item.roles?.length ?? 0} rôle(s)`} />,
              <View key="acts" style={{ flexDirection: "row", gap: 8 }}>
                <ActionIconButton icon="edit" label={t("editPermission")} onPress={() => { setPermissionDraft({ id: item.id, nom: item.nom, roles: item.roles?.map((r) => r.id) ?? [] }); setShowPermissionForm(true); }} />
                <ActionIconButton icon="delete" label={t("delete")} danger onPress={() => void deletePermissionMobile(item.id)} />
              </View>
            ])}
          />
        </>
      );
    }

    if (route === "types-activites") {
      return (
        <>
          <SectionTitle title={t("typeActivities")} subtitle={t("typeActivitiesSubtitle")} />
          <FormCard title={t("newType")}>
            <Field label={t("name")} value={typeDraft.nom} onChangeText={(value) => setTypeDraft((draft) => ({ ...draft, nom: value }))} />
            <Field label={t("slug")} value={typeDraft.slug} onChangeText={(value) => setTypeDraft((draft) => ({ ...draft, slug: value }))} />
            <ChoiceGroup label={t("frequency")} items={frequencyOptions} selected={typeDraft.frequence_versement} onSelect={(value) => setTypeDraft((draft) => ({ ...draft, frequence_versement: value }))} />
            <Pressable style={styles.checkRow} onPress={() => setTypeDraft((draft) => ({ ...draft, a_versement_recurrent: !draft.a_versement_recurrent }))}>
              <View style={[styles.checkBox, typeDraft.a_versement_recurrent && styles.checkBoxActive]} />
              <Text style={styles.checkText}>{t("recurrentInstallment")}</Text>
            </Pressable>
            <Field label={t("icon")} value={typeDraft.icone} onChangeText={(value) => setTypeDraft((draft) => ({ ...draft, icone: value }))} />
            <Field label={t("color")} value={typeDraft.couleur} onChangeText={(value) => setTypeDraft((draft) => ({ ...draft, couleur: value }))} placeholder={colors.blue} />
            <Field label={t("dynamicFields")} value={typeDraft.schema_champs} onChangeText={(value) => setTypeDraft((draft) => ({ ...draft, schema_champs: value }))} placeholder={"plaque:texte\nnombre_tetes:nombre"} multiline />
            <Pressable style={styles.primary} onPress={() => void submitTypeActiviteMobile()}><Text style={styles.primaryText}>{t("save")}</Text></Pressable>
          </FormCard>
          <DataTable
            loading={refreshing}
            title={t("configuredTypes")}
            empty={t("noTypes")}
            heads={[t("name"), t("frequency"), t("status")]}
            rows={typesActivites.map((item) => [
              item.nom,
              `${item.frequence_versement} - ${item.a_versement_recurrent ? t("recurrentInstallment") : t("withoutInstallment")}`,
              <Pill key="pill" value={item.actif ? `${item.activites_count ?? 0} ${t("actShort")}` : t("inactive")} />
            ])}
          />
        </>
      );
    }

    if (route === "notifications") {
      return (
        <>
          <SectionTitle title={t("notifications")} subtitle={t("notificationsSubtitle")} />
          <View style={[styles.card, { padding: 14, marginBottom: 14 }]}>
            <Text style={{ color: colors.muted, marginBottom: 10 }}>{t("pushHint")}</Text>
            <Pressable
              disabled={pushSaving || isDisconnected}
              style={[styles.primary, (pushSaving || isDisconnected) && { opacity: 0.6 }]}
              onPress={() => void togglePushNotifications()}
            >
              {pushSaving ? <ActivityIndicator size="small" color={colors.onPrimary} /> : (
                <Text style={styles.primaryText}>{t(pushEnabled ? "pushDisable" : "pushEnable")}</Text>
              )}
            </Pressable>
          </View>
          <DataTable
            loading={refreshing}
            title={t("alertCenter")}
            empty={t("noNotifications")}
            heads={[t("title"), t("message"), t("status"), t("actions")]}
            rows={notifications.map((item) => [
              item.titre,
              item.message,
              <Pill key="pill" value={item.lu ? t("read") : item.type_notification} />,
              item.lu ? "-" : (
                <View key="acts" style={{ flexDirection: "row", gap: 8 }}>
                  <ActionIconButton icon="check" label={t("markRead")} onPress={() => void marquerNotificationLue(item.id)} />
                </View>
              )
            ])}
          />
        </>
      );
    }

    if (route === "audit") {
      return (
        <>
          <SectionTitle title={t("audit")} subtitle={t("auditSubtitle")} />
          <DataTable
            loading={refreshing}
            title={t("lastActions")}
            empty={t("noActions")}
            heads={[t("action"), t("entity"), t("user"), t("date"), "ID"]}
            rows={auditLogs.map((item) => [
              item.action,
              item.entite,
              item.utilisateur?.nom ?? t("system"),
              item.created_at ? date(item.created_at) : "-",
              item.entite_id ? `#${item.entite_id}` : "-"
            ])}
          />
        </>
      );
    }

    if (route === "info-plateforme" || route === "infos") {
      const plateforme = user?.plateforme ?? {};
      return (
        <>
          <SectionTitle title={t("platform")} subtitle={t("platformSubtitle")} />
          <FormCard title={t("platform")}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <View style={{ width: 92, height: 92, borderRadius: 20, backgroundColor: colors.accentBg, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                {plateforme.image_url ? (
                  <Image source={{ uri: resolveApiAssetUrl(plateforme.image_url) }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                ) : (
                  <Text style={{ color: colors.blue, fontSize: 42, fontWeight: "900" }}>K</Text>
                )}
              </View>
              {can("gerer-les-plateformes") && <Pressable style={styles.secondary} onPress={() => setEditingPlatform((value) => !value)}>
                <Text style={styles.secondaryText}>{editingPlatform ? t("cancel") : t("edit")}</Text>
              </Pressable>}
            </View>

            {!editingPlatform ? (
              <>
                <DataRow title={t("platformId")} subtitle={t("uniqueIdentifier")} value={user?.plateforme?.id?.toString() ?? "-"} />
                <DataRow title={t("name")} subtitle={t("platformName")} value={plateforme.nom ?? "-"} />
                <DataRow title={t("slugUrl")} subtitle={t("uniqueLink")} value={user?.plateforme?.slug ?? "-"} />
                <DataRow title={t("contactEmail")} subtitle={t("publicEmail")} value={user?.plateforme?.email_contact ?? "-"} />
                <DataRow title={t("phone")} subtitle={t("contactNumber")} value={user?.plateforme?.telephone_contact ?? "-"} />
                <DataRow title={t("address")} subtitle={t("location")} value={user?.plateforme?.adresse ?? "-"} />
                <DataRow title={t("status")} subtitle={t("accountState")} value={user?.plateforme?.statut ? t(user.plateforme.statut) : "-"} />
              </>
            ) : (
              <>
                <Field label={t("name")} value={platformForm.nom} onChangeText={(value) => setPlatformForm((prev) => ({ ...prev, nom: value }))} />
                <Field label={t("slug")} value={platformForm.slug} onChangeText={(value) => setPlatformForm((prev) => ({ ...prev, slug: value }))} />
                <Field label={t("email")} value={platformForm.email_contact} onChangeText={(value) => setPlatformForm((prev) => ({ ...prev, email_contact: value }))} keyboardType="email-address" autoCapitalize="none" />
                <Field label={t("phone")} value={platformForm.telephone_contact} onChangeText={(value) => setPlatformForm((prev) => ({ ...prev, telephone_contact: value }))} keyboardType="phone-pad" />
                <Field label={t("address")} value={platformForm.adresse} onChangeText={(value) => setPlatformForm((prev) => ({ ...prev, adresse: value }))} />
                <Pressable
                  style={{ borderWidth: 1, borderStyle: "dashed", borderColor: colors.blue, borderRadius: 10, padding: 16, alignItems: "center", gap: 8, backgroundColor: colors.primaryLight }}
                  onPress={async () => {
                    if (!can("gerer-les-plateformes") || platformLogoSaving) return;
                    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
                    if (!permission.granted) return;
                    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.7, preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible });
                    if (!result.canceled && result.assets[0]) await uploadPlatformLogo(result.assets[0].uri, result.assets[0]);
                  }}
                >
                  {platformForm.imageUri ? <Image source={{ uri: resolveApiAssetUrl(platformForm.imageUri) }} style={{ width: 76, height: 76, borderRadius: 12 }} /> : <Text style={{ color: colors.blue, fontSize: 42, fontWeight: "900" }}>K</Text>}
                  {platformLogoSaving && <ActivityIndicator color={colors.blue} />}
                  <Text style={{ color: colors.text, fontWeight: "700" }}>{t("platformLogo")}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>{can("gerer-les-plateformes") ? t(platformForm.imageUri ? "changeLogo" : "addLogo") : t("dropLogo")}</Text>
                </Pressable>
                {!!plateforme.image_url && can("gerer-les-plateformes") && <Pressable style={styles.secondary} onPress={removePlatformLogo} disabled={platformLogoSaving}><Text style={styles.secondaryText}>{t("removeLogo")}</Text></Pressable>}
                <Pressable style={styles.primary} onPress={() => void savePlatform()} disabled={platformSaving || !can("gerer-les-plateformes")}>
                  {platformSaving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.primaryText}>{t("save")}</Text>}
                </Pressable>
              </>
            )}
          </FormCard>
          <FormCard title={t("activityPaymentDays")}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.primaryLight }}>
              <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.onPrimary, fontWeight: "900", fontSize: 20 }}>◷</Text></View>
              <Text style={{ color: colors.text, flex: 1, fontSize: 12, lineHeight: 18 }}>{t("clientActivityDaysSubtitle")}</Text>
              <Text style={{ color: colors.blue, fontWeight: "900", fontSize: 16 }}>{clientPaymentActivities.length}</Text>
            </View>
            {clientPaymentActivities.length ? clientPaymentActivities.map((activity) => {
              const days = PAYMENT_WEEKDAYS.filter((day) => activity.jours_versement?.includes(day));
              return <View key={activity.id} style={{ gap: 11, borderWidth: 1, borderColor: colors.line, borderRadius: 15, padding: 13, backgroundColor: colors.surface }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.blue, fontWeight: "900", fontSize: 17 }}>{activity.nom.trim().charAt(0).toUpperCase() || "A"}</Text></View>
                  <View style={{ flex: 1 }}><Text style={{ color: colors.text, fontWeight: "800" }}>{activity.nom}</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{activity.code}</Text></View>
                  <View style={{ paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12, backgroundColor: colors.primaryLight }}><Text style={{ color: colors.blue, fontWeight: "800", fontSize: 11 }}>{days.length}/7</Text></View>
                </View>
                {days.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{days.map((day) => <View key={day} style={{ paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9, backgroundColor: colors.primaryLight }}><Text style={{ color: colors.blue, fontWeight: "700", fontSize: 11 }}>{t(day)}</Text></View>)}</View> : <Text style={{ color: colors.muted, fontSize: 12 }}>{t("noDaysSelected")}</Text>}
              </View>;
            }) : <View style={{ alignItems: "center", gap: 8, padding: 20, borderRadius: 14, backgroundColor: colors.bg }}><Text style={{ color: colors.muted, textAlign: "center", fontSize: 12 }}>{isDisconnected ? t("offlineSchedulesUnavailable") : t("noActivities")}</Text></View>}
          </FormCard>
        </>
      );
    }

    if (route === "info-compte") {
      return (
        <>
          <SectionTitle title={t("myAccount")} subtitle={t("myAccountSubtitle")} />
          <FormCard title={t("account")}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: colors.blue, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: colors.onPrimary, fontWeight: "900", fontSize: 22 }}>{user?.nom?.charAt(0)?.toUpperCase() ?? "U"}</Text>
              </View>
              <Pressable style={styles.secondary} onPress={() => setEditingProfile((value) => !value)}>
                <Text style={styles.secondaryText}>{editingProfile ? t("cancel") : t("edit")}</Text>
              </Pressable>
            </View>

            {!editingProfile ? (
              <>
                <Field label={t("name")} value={user?.nom ?? ""} editable={false} />
                <Field label={t("email")} value={user?.email ?? ""} editable={false} />
                <Field label={t("phone")} value={user?.telephone ?? "-"} editable={false} />
                <Field label={t("role")} value={user?.role?.nom ?? "-"} editable={false} />
                <Field label={t("platform")} value={user?.plateforme?.nom ?? "-"} editable={false} />
              </>
            ) : (
              <>
                <Field label={t("name")} value={profileForm.nom} onChangeText={(value) => setProfileForm((prev) => ({ ...prev, nom: value }))} />
                <Field label={t("email")} value={profileForm.email} onChangeText={(value) => setProfileForm((prev) => ({ ...prev, email: value }))} autoCapitalize="none" keyboardType="email-address" />
                <Field label={t("phone")} value={profileForm.telephone} onChangeText={(value) => setProfileForm((prev) => ({ ...prev, telephone: value }))} keyboardType="phone-pad" />
                <Field label={t("status")} value={profileForm.statut} onChangeText={(value) => setProfileForm((prev) => ({ ...prev, statut: value }))} />
                <Pressable style={styles.primary} onPress={() => void saveProfile()}>
                  <Text style={styles.primaryText}>{t("save")}</Text>
                </Pressable>
              </>
            )}
          </FormCard>
        </>
      );
    }

    return (
      <>
        <SectionTitle title={t("settings")} subtitle={t("settingsSubtitle")} />
        <FormCard title={t("platformSettings")}>
          <Pressable
            style={{ minHeight: 150, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", gap: 10, padding: 18 }}
            disabled={!can("gerer-les-plateformes") || platformLogoSaving}
            onPress={async () => {
              const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
              if (!permission.granted) { Alert.alert(t("permissionDenied")); return; }
              const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.7, preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible });
              if (!result.canceled && result.assets[0]) await uploadPlatformLogo(result.assets[0].uri, result.assets[0]);
            }}
          >
            {platformForm.imageUri ? <Image source={{ uri: resolveApiAssetUrl(platformForm.imageUri) }} style={{ width: 72, height: 72, borderRadius: 18 }} /> : <View style={{ width: 72, height: 72, borderRadius: 18, backgroundColor: colors.primaryLight, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.blue, fontSize: 40, fontWeight: "900" }}>K</Text></View>}
            {platformLogoSaving ? <ActivityIndicator color={colors.blue} /> : <Text style={{ color: colors.text, fontWeight: "700" }}>{t(platformForm.imageUri ? "changeLogo" : "addLogo")}</Text>}
            <Text style={{ color: colors.muted, fontSize: 12 }}>{t("dropLogo")}</Text>
          </Pressable>
          {!!user?.plateforme?.image_url && can("gerer-les-plateformes") && <Pressable style={styles.secondary} onPress={removePlatformLogo} disabled={platformLogoSaving}><Text style={styles.secondaryText}>{t("removeLogo")}</Text></Pressable>}
          <Field label={t("name")} value={platformForm.nom} onChangeText={(value) => setPlatformForm((prev) => ({ ...prev, nom: value }))} editable={can("gerer-les-plateformes")} />
          <Field label={t("slug")} value={platformForm.slug} onChangeText={(value) => setPlatformForm((prev) => ({ ...prev, slug: value }))} editable={can("gerer-les-plateformes")} />
          <Field label={t("email")} value={platformForm.email_contact} onChangeText={(value) => setPlatformForm((prev) => ({ ...prev, email_contact: value }))} editable={can("gerer-les-plateformes")} keyboardType="email-address" autoCapitalize="none" />
          <Field label={t("phone")} value={platformForm.telephone_contact} onChangeText={(value) => setPlatformForm((prev) => ({ ...prev, telephone_contact: value }))} editable={can("gerer-les-plateformes")} keyboardType="phone-pad" />
          <Field label={t("address")} value={platformForm.adresse} onChangeText={(value) => setPlatformForm((prev) => ({ ...prev, adresse: value }))} editable={can("gerer-les-plateformes")} />
          {can("gerer-les-plateformes") && <Pressable style={styles.primary} onPress={() => void savePlatform()} disabled={platformSaving}>{platformSaving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.primaryText}>{t("save")}</Text>}</Pressable>}
        </FormCard>
        <FormCard title={t("settings")}>
          {parametres.map((item) => (
            <Field key={item.cle} label={t(item.cle) === item.cle ? (item.description ?? item.cle) : t(item.cle)} value={paramDrafts[item.cle] ?? item.valeur ?? ""} editable={can("gerer-les-parametres")} onChangeText={(value) => setParamDrafts((drafts) => ({ ...drafts, [item.cle]: value }))} placeholder={item.description ?? ""} />
          ))}
          <View style={{ gap: 12, padding: 14, borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.surface }}>
            <View style={{ gap: 4 }}>
              <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}>{t("activityPaymentDays")}</Text>
              <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>{t("activityPaymentDaysHint")}</Text>
            </View>
            {!paymentDayActivities.length ? <Text style={{ color: colors.muted, fontSize: 12 }}>{t("noActivities")}</Text> : paymentDayActivities.map((activity) => {
              const selected = selectedPaymentActivityIds.includes(activity.id);
              const days = paymentDayDraft[String(activity.id)] ?? [];
              return <Pressable key={activity.id} onPress={() => togglePaymentActivity(activity.id)} disabled={!can("gerer-les-parametres")} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderWidth: 1, borderColor: selected ? colors.blue : colors.line, borderRadius: 10, backgroundColor: selected ? colors.primaryLight : colors.bg }}>
                <View style={{ width: 20, height: 20, borderRadius: 5, borderWidth: 1, borderColor: selected ? colors.blue : colors.muted, backgroundColor: selected ? colors.blue : colors.surface, alignItems: "center", justifyContent: "center" }}>
                  {selected && <Text style={{ color: colors.onPrimary, fontSize: 13, fontWeight: "900" }}>✓</Text>}
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ color: colors.text, fontWeight: "700", fontSize: 12 }}>{activity.nom}</Text>
                  <Text style={{ color: colors.muted, fontSize: 10 }}>{activity.code} · {days.length ? days.map((day) => t(day)).join(", ") : t("noDaysSelected")}</Text>
                </View>
              </Pressable>;
            })}
            {!!selectedPaymentActivityIds.length && <>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {PAYMENT_WEEKDAYS.map((day) => {
                  const checked = selectedPaymentDays.includes(day);
                  return <Pressable key={day} onPress={() => setSelectedPaymentDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day])} disabled={!can("gerer-les-parametres")} style={{ minWidth: "30%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: checked ? colors.blue : colors.line, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 9, backgroundColor: checked ? colors.primaryLight : colors.bg }}>
                    <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1, borderColor: checked ? colors.blue : colors.muted, backgroundColor: checked ? colors.blue : colors.surface, alignItems: "center", justifyContent: "center" }}>{checked && <Text style={{ color: colors.onPrimary, fontSize: 10, fontWeight: "900" }}>✓</Text>}</View>
                    <Text style={{ color: checked ? colors.blue : colors.text, fontWeight: "700", fontSize: 11 }}>{t(day)}</Text>
                  </Pressable>;
                })}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Pressable style={styles.secondary} onPress={() => setSelectedPaymentDays([...PAYMENT_WEEKDAYS])}><Text style={styles.secondaryText}>{t("allDays")}</Text></Pressable>
                <Pressable style={styles.secondary} onPress={() => setSelectedPaymentDays([])}><Text style={styles.secondaryText}>{t("noDaysSelected")}</Text></Pressable>
                <Pressable style={styles.primary} onPress={() => void applyPaymentDaysToSelectedActivities()} disabled={applyingPaymentDays} accessibilityState={{ busy: applyingPaymentDays }}>
                  {applyingPaymentDays ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><ActivityIndicator color={colors.onPrimary} /><Text style={styles.primaryText}>{t("applying")}</Text></View> : <Text style={styles.primaryText}>{t("applyDaysToActivities").replace("{{count}}", String(selectedPaymentActivityIds.length))}</Text>}
                </Pressable>
              </View>
            </>}
          </View>
          {can("gerer-les-parametres") && <Pressable style={styles.primary} onPress={() => void submitParametresMobile()} disabled={settingsSaving}>{settingsSaving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.primaryText}>{t("saveSettings")}</Text>}</Pressable>}
        </FormCard>
      </>
    );
  }

  function renderTransactionFormCard(type: "revenu" | "decaissement") {
    const categories = references.categories_transactions.filter((item) => item.nature === type);
    return (
      <FormCard title={editingTransactionId ? t("edit") : type === "revenu" ? t("newInstallment") : t("newExpense")}>
        <ChoiceGroup label={t("activity")} items={references.activites} selected={transactionDraft.activite_id} onSelect={(value) => setTransactionDraft((draft) => ({ ...draft, activite_id: value }))} />
        <ChoiceGroup label={t("category")} items={categories} selected={transactionDraft.categorie_id} onSelect={(value) => setTransactionDraft((draft) => ({ ...draft, categorie_id: value }))} />
        {type === "revenu" && (
          <ChoiceGroup label={t("linkedDeadline")} items={echeances.map((item) => ({ id: item.id, nom: `${item.activite?.code ?? t("activity")} - ${item.debut_periode ? date(item.debut_periode) : t("period")}` }))} selected={transactionDraft.echeance_id} onSelect={(value) => setTransactionDraft((draft) => ({ ...draft, echeance_id: value }))} optional />
        )}
        <Field label={t("amount")} value={transactionDraft.montant} onChangeText={(value) => setTransactionDraft((draft) => ({ ...draft, montant: value }))} keyboardType="numeric" />
        <Field label={t("date")} value={transactionDraft.date_transaction} onChangeText={(value) => setTransactionDraft((draft) => ({ ...draft, date_transaction: value }))} placeholder="YYYY-MM-DD" />
        <ChoiceGroup label={t("payment")} items={paymentOptions} selected={transactionDraft.mode_paiement} onSelect={(value) => setTransactionDraft((draft) => ({ ...draft, mode_paiement: value }))} />
        <Field label={t("noteReceipt")} value={transactionDraft.note} onChangeText={(value) => setTransactionDraft((draft) => ({ ...draft, note: value }))} multiline />
        <View style={styles.receiptPicker}>
          <Text style={styles.inputLabel}>{t("transactionReceipt")}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Pressable disabled={recordSaving} style={styles.secondary} onPress={() => void choisirJustificatif()}><Text style={styles.secondaryText}>{transactionReceipt ? t("changeReceipt") : t("chooseReceipt")}</Text></Pressable>
            {transactionReceipt && <Pressable accessibilityLabel={t("removeReceipt")} onPress={() => setTransactionReceipt(null)}><Text style={{ color: colors.red }}>{t("removeReceipt")}</Text></Pressable>}
          </View>
          {transactionReceipt && <Text style={styles.receiptFileName} numberOfLines={1}>{transactionReceipt.name}</Text>}
        </View>
        <Pressable disabled={recordSaving} style={[styles.primary, recordSaving && { opacity: 0.65 }]} onPress={() => void submitTransactionRapide(type)}>
          {recordSaving ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Text style={styles.primaryText}>{editingTransactionId ? t("saveChanges") : type === "revenu" ? t("saveInstallment") : t("saveExpense")}</Text>}
        </Pressable>
        {editingTransactionId !== null && <Pressable style={styles.secondary} onPress={() => { setEditingTransactionId(null); setTransactionReceipt(null); setTransactionDraft({ activite_id: "", categorie_id: "", echeance_id: "", montant: "", date_transaction: today(), mode_paiement: "especes", note: "" }); }}><Text style={styles.secondaryText}>{t("cancel")}</Text></Pressable>}
      </FormCard>
    );
  }

  function QuickAmountCard({ title, actionLabel, onSubmit }: { title: string; actionLabel: string; onSubmit: () => void }) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.muted}>{references.activites[0]?.nom ?? t("noActivities")}</Text>
        <TextInput style={styles.input} value={montant} onChangeText={setMontant} keyboardType="numeric" placeholder={t("amount")} />
        <Pressable style={styles.primary} onPress={onSubmit}>
          <Text style={styles.primaryText}>{actionLabel}</Text>
        </Pressable>
      </View>
    );
  }
}

function Splash({ compact = false }: { compact?: boolean }) {
  const { styles } = useAppTheme();
  const { t } = useAppLocale();
  return (
    <View style={[styles.splash, compact && styles.splashCompact]}>
      <KoueSpinner compact={compact} />
      {!compact && <Text style={styles.brand}>KOUE MANAGER</Text>}
      {!compact && <Text style={styles.muted}>{t("loading")}</Text>}
    </View>
  );
}

function FormCard({ title, children }: { title: string; children: React.ReactNode }) {
  const { styles } = useAppTheme();
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.formStack}>{children}</View>
    </View>
  );
}

function Field({ label, multiline = false, showPassword = false, onTogglePassword, secureTextEntry = false, ...props }: { label: string; multiline?: boolean; showPassword?: boolean; onTogglePassword?: () => void; secureTextEntry?: boolean } & ComponentProps<typeof TextInput>) {
  const { styles, colors } = useAppTheme();
  return (
    <View style={styles.field}>
      <Text style={styles.inputLabel}>{label}</Text>
      {secureTextEntry && onTogglePassword ? (
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <TextInput
            style={[styles.input, multiline && styles.inputMultiline, { flex: 1 }]}
            multiline={multiline}
            textAlignVertical={multiline ? "top" : "center"}
            placeholderTextColor={colors.muted}
            secureTextEntry={!showPassword}
            {...props}
          />
          <Pressable onPress={onTogglePassword} style={{ position: "absolute", right: 12, padding: 8 }}>
            <Text style={{ fontSize: 16 }}>{showPassword ? "🙈" : "👁️"}</Text>
          </Pressable>
        </View>
      ) : (
        <TextInput
          style={[styles.input, multiline && styles.inputMultiline]}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          placeholderTextColor={colors.muted}
          secureTextEntry={secureTextEntry}
          {...props}
        />
      )}
    </View>
  );
}

function ChoiceGroup({
  label,
  items,
  selected,
  onSelect,
  optional = false,
}: {
  label: string;
  items: Array<{ id: string | number; nom: string; code?: string }>;
  selected: string;
  onSelect: (value: string) => void;
  optional?: boolean;
}) {
  const { styles, colors } = useAppTheme();
  const { t, loading } = useAppLocale();
  const fontFamily = useAppFontFamily();
  const selectedValues = selected ? selected.split(",").filter(Boolean) : [];
  return (
    <View style={styles.field}>
      <Text style={styles.inputLabel}>{label}</Text>
      <MultiSelect
        data={items.map((item) => {
          const value = String(item.id);
          const translatedName = t(value);
          const displayName = translatedName !== value ? translatedName : item.nom;
          return { value, label: item.code ? `${item.code} - ${displayName}` : displayName };
        })}
        labelField="label"
        valueField="value"
        value={selectedValues}
        onChange={(values) => onSelect(values.join(","))}
        search
        placeholder={loading ? t("loadingData") : optional ? t("none") : label}
        searchPlaceholder={t("filter")}
        style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 8, borderColor: colors.line, backgroundColor: colors.bg }}
        containerStyle={{ borderRadius: 10, borderColor: colors.line, backgroundColor: colors.surface }}
        selectedStyle={{ borderRadius: 7, borderColor: colors.blue, backgroundColor: colors.surface }}
        selectedTextStyle={{ color: colors.text, fontSize: 12, fontFamily }}
        itemTextStyle={{ color: colors.text, fontSize: 13, fontFamily }}
        itemContainerStyle={{ backgroundColor: colors.surface }}
        activeColor={`${colors.blue}22`}
        placeholderStyle={{ color: colors.muted, fontSize: 13, fontFamily }}
        inputSearchStyle={{ borderRadius: 8, color: colors.text, borderColor: colors.line, fontFamily }}
        searchPlaceholderTextColor={colors.muted}
        fontFamily={fontFamily}
        renderRightIcon={() => loading ? <ActivityIndicator size="small" color={colors.blue} /> : null}
        accessibilityLabel={label}
        mode="modal"
      />
    </View>
  );
}

function MonthSelect({ label, value, onSelect }: { label: string; value: string; onSelect: (value: string) => void }) {
  const { styles, colors } = useAppTheme();
  const { t, loading } = useAppLocale();
  const fontFamily = useAppFontFamily();
  const items = [
    { value: "", label: t("allMonths") },
    ...Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), label: t(`month${index + 1}`) })),
  ];
  return <View style={styles.field}>
    <Text style={styles.inputLabel}>{label}</Text>
    <Dropdown
      data={items}
      labelField="label"
      valueField="value"
      value={value}
      onChange={(item) => onSelect(String(item.value))}
      placeholder={loading ? t("loadingData") : t("allMonths")}
      style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg }}
      containerStyle={{ borderRadius: 10, borderColor: colors.line, backgroundColor: colors.surface }}
      selectedTextStyle={{ color: colors.text, fontSize: 14, fontFamily }}
      itemTextStyle={{ color: colors.text, fontSize: 14, fontFamily }}
      itemContainerStyle={{ backgroundColor: colors.surface }}
      activeColor={`${colors.blue}22`}
      placeholderStyle={{ color: colors.muted, fontSize: 14, fontFamily }}
      fontFamily={fontFamily}
      renderRightIcon={() => loading ? <ActivityIndicator size="small" color={colors.blue} /> : <Text style={{ color: colors.muted }}>⌄</Text>}
      accessibilityLabel={label}
    />
  </View>;
}

function SingleChoice({ label, items, value, onSelect, optional = false }: { label: string; items: Array<{ id: string | number; nom: string; code?: string }>; value: string; onSelect: (value: string) => void; optional?: boolean }) {
  const { styles, colors } = useAppTheme();
  const { t, loading } = useAppLocale();
  const fontFamily = useAppFontFamily();
  const data = items.map((item) => {
    const itemValue = String(item.id);
    const translatedName = t(itemValue);
    const name = translatedName !== itemValue ? translatedName : item.nom;
    return { value: itemValue, label: item.code ? `${item.code} - ${name}` : name };
  });
  return <View style={styles.field}>
    <Text style={styles.inputLabel}>{label}</Text>
    <Dropdown
      data={data}
      labelField="label"
      valueField="value"
      value={value}
      onChange={(item) => onSelect(String(item.value))}
      placeholder={loading ? t("loadingData") : optional ? t("none") : label}
      search
      searchPlaceholder={t("filter")}
      style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg }}
      containerStyle={{ borderRadius: 10, borderColor: colors.line, backgroundColor: colors.surface }}
      selectedTextStyle={{ color: colors.text, fontSize: 14, fontFamily }}
      itemTextStyle={{ color: colors.text, fontSize: 14, fontFamily }}
      itemContainerStyle={{ backgroundColor: colors.surface }}
      activeColor={`${colors.blue}22`}
      placeholderStyle={{ color: colors.muted, fontSize: 14, fontFamily }}
      inputSearchStyle={{ borderRadius: 8, color: colors.text, borderColor: colors.line, fontFamily }}
      searchPlaceholderTextColor={colors.muted}
      fontFamily={fontFamily}
      renderRightIcon={() => loading ? <ActivityIndicator size="small" color={colors.blue} /> : <Text style={{ color: colors.muted }}>⌄</Text>}
      accessibilityLabel={label}
    />
  </View>;
}

function KoueSpinner({ compact = false }: { compact?: boolean }) {
  const { styles } = useAppTheme();
  const outer = useRef(new Animated.Value(0)).current;
  const inner = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const outerLoop = Animated.loop(
      Animated.timing(outer, {
        toValue: 1,
        duration: 1160,
        easing: linear,
        useNativeDriver: false,
      }),
    );
    const innerLoop = Animated.loop(
      Animated.timing(inner, {
        toValue: 1,
        duration: 1800,
        easing: linear,
        useNativeDriver: false,
      }),
    );

    outerLoop.start();
    innerLoop.start();

    return () => {
      outerLoop.stop();
      innerLoop.stop();
    };
  }, [inner, outer]);

  const outerRotation = outer.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const innerRotation = inner.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-360deg"] });

  return (
    <View style={[styles.spinnerStage, compact && styles.spinnerStageCompact]}>
      <Animated.View style={[styles.spinnerOrbit, compact && styles.spinnerOrbitCompact, { transform: [{ rotate: outerRotation }] }]}>
        <View style={[styles.spinnerArrow, styles.spinnerArrowOne, compact && styles.spinnerArrowCompact, compact && styles.spinnerArrowOneCompact]} />
        <View style={[styles.spinnerArrow, styles.spinnerArrowTwo, compact && styles.spinnerArrowCompact, compact && styles.spinnerArrowTwoCompact]} />
        <View style={[styles.spinnerArrow, styles.spinnerArrowThree, compact && styles.spinnerArrowCompact, compact && styles.spinnerArrowThreeCompact]} />
      </Animated.View>
      <Animated.View style={[styles.spinnerInnerOrbit, compact && styles.spinnerInnerOrbitCompact, { transform: [{ rotate: innerRotation }] }]} />
      <View style={[styles.spinnerLogoDisk, compact && styles.spinnerLogoDiskCompact]}>
        <Text style={[styles.spinnerLogoText, compact && styles.spinnerLogoTextCompact]}>KC</Text>
      </View>
    </View>
  );
}

function SectionTitle({ title, subtitle }: { title: string; subtitle: string }) {
  const { styles } = useAppTheme();
  return (
    <View style={styles.sectionTitle}>
      <Text style={styles.pageTitle}>{title}</Text>
      <Text style={styles.muted}>{subtitle}</Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  const { styles } = useAppTheme();
  return (
    <View style={styles.stat}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function SkeletonRow() {
  const { colors } = useAppTheme();
  const pulse = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: linear, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 700, easing: linear, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  const skelColor = colors.line ?? "#dde5ef";

  return (
    <Animated.View
      style={{
        opacity: pulse,
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 12,
        paddingHorizontal: 4,
        borderBottomWidth: 1,
        borderBottomColor: skelColor + "55",
        gap: 12,
      }}
    >
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: skelColor, flexShrink: 0 }} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ height: 12, borderRadius: 6, backgroundColor: skelColor, width: "70%" }} />
        <View style={{ height: 10, borderRadius: 5, backgroundColor: skelColor, width: "45%" }} />
      </View>
      <View style={{ height: 20, width: 52, borderRadius: 10, backgroundColor: skelColor }} />
    </Animated.View>
  );
}

function OfflineLoader({ visible, colors, label }: { visible: boolean; colors: ThemeColors; label: string }) {
  if (!visible) return null;
  return (
    <View style={{ position: "absolute", inset: 0, zIndex: 3000, alignItems: "center", justifyContent: "center", backgroundColor: `${colors.bg}ee` }} accessibilityLabel={label}>
      <View style={{ minWidth: 270, minHeight: 170, paddingHorizontal: 28, paddingVertical: 18, alignItems: "center", justifyContent: "center", gap: 10, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, elevation: 10 }}>
        <Text style={{ color: colors.text, fontSize: 15, textAlign: "center" }}>{label}</Text>
        <KoueSpinner compact />
      </View>
    </View>
  );
}

function ConnectionSummaryBar({
  colors,
  t,
  offline,
  minutes,
  weeklyExpenses,
  activities,
  connectedUsers,
  usersTotal,
}: {
  colors: ThemeColors;
  t: (key: string) => string;
  offline: boolean;
  minutes: number | null;
  weeklyExpenses: number | null;
  activities: number | null;
  connectedUsers: number | null;
  usersTotal: number | null;
}) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.42, duration: 760, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 760, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [opacity]);

  const metrics: Array<[string, string, string]> = [
    ["◷", t("connectedFor"), minutes === null ? "—" : formatConnectionDuration(minutes)],
    ["₣", t("weeklyExpenses"), weeklyExpenses === null ? "—" : money(weeklyExpenses)],
    ["▣", t("clientActivities"), activities === null ? "—" : String(activities)],
    ["♙", t("usersOnline"), connectedUsers === null || usersTotal === null ? "—" : `${connectedUsers} / ${usersTotal}`],
  ];

  return (
    <View style={{ marginHorizontal: 12, marginTop: 8, marginBottom: 2, minHeight: 46, borderRadius: 14, backgroundColor: "#102d39", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", overflow: "hidden" }} accessibilityRole="summary">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: "center", minHeight: 44, paddingHorizontal: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", minHeight: 34, paddingHorizontal: 10, borderRightWidth: 1, borderRightColor: "rgba(255,255,255,0.16)" }}>
          <Animated.View style={{ width: 9, height: 9, borderRadius: 5, marginRight: 8, backgroundColor: offline ? colors.red : colors.green, opacity }} />
          <Text style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}>Live</Text>
        </View>
        {metrics.map(([icon, label, value]) => (
          <View key={label} accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: "row", alignItems: "center", gap: 7, minHeight: 34, paddingHorizontal: 12 }}>
            <Text style={{ color: offline ? colors.red : colors.gold, fontSize: 15 }}>{icon}</Text>
            <Text style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}>{value}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function DataTable({
  title,
  heads,
  rows,
  loading = false,
  empty = "Aucune donnée",
  pageSize = 10,
}: {
  title?: string;
  heads: string[];
  rows: (string | number | React.ReactNode)[][];
  loading?: boolean;
  empty?: string;
  pageSize?: number;
}) {
  const { styles, colors } = useAppTheme();
  const { t } = useAppLocale();
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Record<number, string>>({});
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const cellText = (cell: React.ReactNode): string => {
    if (cell === null || cell === undefined || typeof cell === "boolean") return "";
    if (typeof cell === "string" || typeof cell === "number") return String(cell);
    if (Array.isArray(cell)) return cell.map(cellText).join(" ");
    if (isValidElement(cell)) {
      const props = cell.props as { value?: React.ReactNode; children?: React.ReactNode };
      return cellText(props.value ?? props.children);
    }
    return "";
  };

  const indexedRows = useMemo(() => rows.map((row, index) => ({
    row,
    index,
    text: row.map(cellText),
  })), [rows]);
  const filterOptions = useMemo(() => heads.map((_, column) => {
    const values = Array.from(new Set(indexedRows.map((item) => item.text[column]).filter(Boolean)));
    return values.length > 1 && values.length <= 18 ? values.sort((a, b) => a.localeCompare(b)) : [];
  }), [heads, indexedRows]);
  const filteredRows = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return indexedRows.filter((item) => {
      const matchesSearch = !normalizedQuery || item.text.join(" ").toLocaleLowerCase().includes(normalizedQuery);
      const matchesFilters = Object.entries(filters).every(([column, value]) => !value || item.text[Number(column)] === value);
      return matchesSearch && matchesFilters;
    });
  }, [filters, indexedRows, query]);
  const sortedRows = useMemo(() => {
    if (sortCol === null) return filteredRows;
    return [...filteredRows].sort((a, b) => {
      const comparison = a.text[sortCol].localeCompare(b.text[sortCol], undefined, { numeric: true, sensitivity: "base" });
      return (sortDir === "asc" ? comparison : -comparison) || a.index - b.index;
    });
  }, [filteredRows, sortCol, sortDir]);

  useEffect(() => setPage(0), [query, filters, rows.length, pageSize]);

  const rowCount = sortedRows.length;
  const totalPages = Math.max(1, Math.ceil(rowCount / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pagedRows = sortedRows.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const effectiveEmpty = loading ? false : rowCount === 0;

  const COL_WIDTH = 130;

  const pulse = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    if (!loading) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: linear, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 700, easing: linear, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [loading, pulse]);
  const skelColor = colors.line ?? "#dde5ef";

  const handleSort = (column: number) => {
    if (sortCol === column) {
      setSortDir((direction) => direction === "asc" ? "desc" : "asc");
    } else {
      setSortCol(column);
      setSortDir("asc");
    }
    setPage(0);
  };

  return (
    <View style={[styles.card, { padding: 0, paddingBottom: 0, overflow: "hidden" }]}>
      {title && <Text style={[styles.title, { padding: 16, paddingBottom: 8 }]}>{title}</Text>}
      <View style={{ padding: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t("tableSearch")}
          placeholderTextColor={colors.muted}
          accessibilityLabel={t("tableSearch")}
          style={{ minHeight: 40, borderWidth: 1, borderColor: colors.line, borderRadius: 7, paddingHorizontal: 12, color: colors.text, backgroundColor: colors.bg }}
        />
        {filterOptions.some((options) => options.length > 0) && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {filterOptions.map((options, column) => options.length > 0 && (
              <View key={heads[column]} style={{ gap: 4 }}>
                <Text style={{ color: colors.muted, fontSize: 10, textTransform: "uppercase" }}>{heads[column]}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {["", ...options].map((value) => (
                    <Pressable
                      key={value || "all"}
                      onPress={() => setFilters((current) => ({ ...current, [column]: value }))}
                      style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6, borderWidth: 1, borderColor: filters[column] === value ? colors.blue : colors.line, backgroundColor: filters[column] === value ? colors.primaryLight : colors.surface }}
                    >
                      <Text style={{ color: filters[column] === value ? colors.blue : colors.muted, fontSize: 12 }}>{value || t("all")}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ))}
          </ScrollView>
        )}
      </View>
      
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: "column", minWidth: "100%" }}>
          {/* HEAD */}
          <View style={{ flexDirection: "row", backgroundColor: colors.accentBg, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            {heads.map((h, i) => (
              <View key={i} style={{ width: COL_WIDTH, padding: 12, justifyContent: "center" }}>
                <Pressable onPress={() => handleSort(i)} accessibilityRole="button" accessibilityLabel={`${h} ${t(sortDir === "asc" ? "sortAsc" : "sortDesc")}`}>
                  <Text style={{ color: sortCol === i ? colors.blue : colors.muted, fontSize: 11, fontWeight: "bold", textTransform: "uppercase" }}>{h} {sortCol === i ? (sortDir === "asc" ? "▲" : "▼") : "⇅"}</Text>
                </Pressable>
              </View>
            ))}
          </View>
          
          {/* SKELETON */}
          {loading && (
             <Animated.View style={{ opacity: pulse }}>
               <View accessibilityLabel={t("loadingData")} style={{ minHeight: 58, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 }}>
                 {[0, 1, 2].map((bar) => (
                   <Animated.View key={bar} style={{ width: 64, height: 7, borderRadius: 999, backgroundColor: colors.green, transform: [{ translateY: bar === 1 ? 8 : 0 }] }} />
                 ))}
               </View>
               {[0, 1, 2].map((r) => (
                 <View key={r} style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.line }}>
                    {heads.map((_, i) => (
                      <View key={i} style={{ width: COL_WIDTH, padding: 14 }}>
                        <View style={{ height: 12, backgroundColor: skelColor, borderRadius: 4, width: i === 0 ? "80%" : "60%" }} />
                      </View>
                    ))}
                 </View>
               ))}
             </Animated.View>
          )}

          {/* EMPTY */}
          {effectiveEmpty && !loading && (
             <View style={{ padding: 24, alignItems: "center", width: heads.length * COL_WIDTH }}>
               <Text style={{ color: colors.muted, fontStyle: "italic" }}>{empty}</Text>
             </View>
          )}

          {/* ROWS */}
          {!loading && !effectiveEmpty && pagedRows.map((item, i) => (
             <View key={item.index} style={{ flexDirection: "row", borderBottomWidth: i === pagedRows.length - 1 ? 0 : 1, borderBottomColor: colors.line }}>
               {item.row.map((cell, j) => (
                 <View key={j} style={{ width: COL_WIDTH, padding: 12, justifyContent: "center" }}>
                   {typeof cell === "string" || typeof cell === "number" ? (
                     <Text style={{ color: colors.text, fontSize: 13 }} numberOfLines={2}>{cell}</Text>
                   ) : (
                     cell
                   )}
                 </View>
               ))}
             </View>
          ))}
        </View>
      </ScrollView>
      
      {/* PAGINATION */}
      {!loading && totalPages > 1 && (
         <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface }}>
            <Text style={{ color: colors.muted, fontSize: 12 }}>{t("totalRows").replace("{{count}}", String(rowCount))}</Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
               <Pressable disabled={safePage === 0} onPress={() => setPage(p => p - 1)} style={{ paddingHorizontal: 16, paddingVertical: 8, backgroundColor: safePage === 0 ? colors.accentBg : colors.surface, borderRadius: 6, borderWidth: 1, borderColor: colors.line }}>
                 <Text style={{ color: safePage === 0 ? colors.muted : colors.text }}>{"<"}</Text>
               </Pressable>
               <Text style={{ color: colors.text, fontSize: 13, alignSelf: "center" }}>{safePage + 1} / {totalPages}</Text>
               <Pressable disabled={safePage === totalPages - 1} onPress={() => setPage(p => p + 1)} style={{ paddingHorizontal: 16, paddingVertical: 8, backgroundColor: safePage === totalPages - 1 ? colors.accentBg : colors.surface, borderRadius: 6, borderWidth: 1, borderColor: colors.line }}>
                 <Text style={{ color: safePage === totalPages - 1 ? colors.muted : colors.text }}>{">"}</Text>
               </Pressable>
            </View>
         </View>
      )}
    </View>
  );
}

function ListCard({ title, empty, loading = false, children }: { title: string; empty: string; loading?: boolean; children?: React.ReactNode }) {
  const { styles } = useAppTheme();
  const items = Array.isArray(children) ? children.filter(Boolean) : children;
  const isEmpty = Array.isArray(items) ? items.length === 0 : !items;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      {loading ? (
        <>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </>
      ) : isEmpty ? (
        <Text style={styles.empty}>{empty}</Text>
      ) : (
        items
      )}
    </View>
  );
}


function Pill({ value }: { value: string | number }) {
  const { styles } = useAppTheme();
  return <Text style={[styles.pill, { alignSelf: "flex-start" }]} numberOfLines={1}>{value}</Text>;
}

function TransactionStatusPill({ status }: { status: string }) {
  const { colors, styles } = useAppTheme();
  const { t } = useAppLocale();
  const color = status === "valide" || status === "paye" ? colors.green : status === "rejete" || status === "en_retard" || status === "impaye" ? colors.red : colors.gold;
  return <Text style={[styles.pill, { alignSelf: "flex-start", color, backgroundColor: `${color}20` }]} numberOfLines={1}>{t(status)}</Text>;
}

function UserStatusPill({ status, labels }: { status: string; labels: { active: string; inactive: string; suspended: string } }) {
  const { colors, styles } = useAppTheme();
  const inactive = status === "desactive";
  const suspended = status === "suspendu";
  const label = inactive ? labels.inactive : suspended ? labels.suspended : labels.active;
  const backgroundColor = inactive ? `${colors.red}20` : suspended ? `${colors.gold}35` : `${colors.green}24`;
  const color = inactive ? colors.red : suspended ? colors.text : colors.green;
  return <Text style={[styles.pill, { alignSelf: "flex-start", backgroundColor, color }]} numberOfLines={1}>{label}</Text>;
}

function UserActionIcon({ icon, color, label, onPress }: { icon: "edit" | "activate" | "deactivate" | "delete"; color: string; label: string; onPress: () => void }) {
  const backgroundColor = `${color}16`;
  return (
    <Pressable
      style={{ width: 34, height: 32, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: `${color}44`, borderRadius: 7, backgroundColor }}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={label}
    >
      <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" accessibilityLabel={label}>
        {icon === "edit" ? <Path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
          : icon === "delete" ? <Path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 5v5m4-5v5" />
            : <><Rect x="2.5" y="5.5" width="19" height="13" rx="6.5" /><Path d={icon === "activate" ? "M15.5 12h.01" : "M8.5 12h.01"} strokeWidth={5} /></>}
      </Svg>
    </Pressable>
  );
}

function DataRow({ title, subtitle, value }: { title: string; subtitle: string; value: string | number }) {
  const { styles } = useAppTheme();
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
      </View>
      <Text style={styles.pill} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function ActionRow({
  title,
  subtitle,
  value,
  actions,
}: {
  title: string;
  subtitle: string;
  value: string | number;
  actions: Array<[string, () => void]>;
}) {
  const { styles } = useAppTheme();
  return (
    <View style={styles.actionRow}>
      <DataRow title={title} subtitle={subtitle} value={value} />
      <View style={styles.actionRowButtons}>
        {actions.map(([label, action]) => (
          <Pressable key={label} style={[styles.secondary, styles.actionButton]} onPress={action}>
            <Text style={styles.secondaryText}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ReportExportIcon({ format }: { format: "excel" | "pdf" }) {
  const color = format === "excel" ? "#168447" : "#dc3545";
  return (
    <Svg width={21} height={24} viewBox="0 0 22 24" style={{ marginRight: 6 }}>
      <Path d="M5 1.5h8l4 4v16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-19a1 1 0 0 1 1-1Z" fill="white" fillOpacity={0.16} stroke={color} strokeWidth={1.7} />
      <Path d="M13 1.8v4h4M7 11h8M7 14h8M7 17h6" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ActionIconButton({ icon, label, danger = false, onPress }: { icon: "edit" | "delete" | "check" | "close"; label: string; danger?: boolean; onPress: () => void }) {
  const { styles } = useAppTheme();
  return (
    <Pressable
      style={[styles.actionIconButton, danger && styles.actionIconButtonDanger]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {icon === "edit" ? <EditIcon danger={danger} /> : icon === "delete" ? <DeleteIcon danger={danger} /> : icon === "check" ? <Text style={{ color: danger ? "red" : "#22c55e", fontWeight: "bold" }}>✓</Text> : <Text style={{ color: danger ? "red" : "#64748b", fontWeight: "bold" }}>✕</Text>}
    </Pressable>
  );
}

function EditIcon({ danger = false }: { danger?: boolean }) {
  const { styles } = useAppTheme();
  return (
    <View style={styles.editIcon} pointerEvents="none">
      <View style={[styles.editIconBody, danger && styles.iconDanger]} />
      <View style={[styles.editIconTip, danger && styles.iconDangerBorder]} />
    </View>
  );
}

function DeleteIcon({ danger = false }: { danger?: boolean }) {
  const { styles } = useAppTheme();
  return (
    <View style={styles.deleteIcon} pointerEvents="none">
      <View style={[styles.deleteIconLid, danger && styles.iconDanger]} />
      <View style={[styles.deleteIconCan, danger && styles.iconDangerBorder]}>
        <View style={[styles.deleteIconLine, danger && styles.iconDanger]} />
        <View style={[styles.deleteIconLine, danger && styles.iconDanger]} />
      </View>
    </View>
  );
}

function LogoutIcon() {
  const { styles } = useAppTheme();
  return (
    <View style={styles.logoutIcon} pointerEvents="none">
      <View style={styles.logoutDoor} />
      <View style={styles.logoutArrowStem} />
      <View style={styles.logoutArrowHead} />
    </View>
  );
}

function SyncIcon({ offline = false }: { offline?: boolean }) {
  const { styles } = useAppTheme();
  const offlineArc = { borderColor: "#fff" as const };
  const offlineArrow = { borderLeftColor: "#fff" as const };
  return (
    <View style={styles.syncIcon} pointerEvents="none">
      {/* Arc superieur */}
      <View style={[styles.syncArcTop, offline && offlineArc, offline && { borderBottomColor: "transparent", borderLeftColor: "transparent" }]} />
      {/* Arc inferieur */}
      <View style={[styles.syncArcBottom, offline && offlineArc, offline && { borderTopColor: "transparent", borderRightColor: "transparent" }]} />
      {/* Fleche haut droite */}
      <View style={[styles.syncArrowTop, offline && offlineArrow]} />
      {/* Fleche bas gauche */}
      <View style={[styles.syncArrowBottom, offline && offlineArrow]} />
    </View>
  );
}

function formatUserSaveError(message: string, translate?: (key: Parameters<typeof getTranslation>[1]) => string) {
  if (message === "validation.min.string" || /mot_de_passe.*at least|password.*at least/i.test(message)) return translate?.("userPasswordShort") ?? "Le mot de passe doit contenir au moins 8 caractères.";
  if (message === "validation.unique" || /already been taken|must be unique/i.test(message)) return translate?.("userEmailTaken") ?? "Cette adresse email est déjà utilisée.";
  if (message === "validation.email" || /must be a valid email|email address is invalid/i.test(message)) return translate?.("userEmailInvalid") ?? "L’adresse email n’est pas valide.";
  if (message === "validation.required" || /field is required|field.*required/i.test(message)) return translate?.("userRequired") ?? "Veuillez remplir tous les champs obligatoires.";
  if (message.startsWith("Seuls le Propriétaire")) return translate?.("userDeletePermission") ?? message;
  return message;
}

function formatConnectionDuration(minutes: number) {
  const totalMinutes = Math.floor(Math.abs(minutes));
  return `${Math.floor(totalMinutes / 60)}h${String(totalMinutes % 60).padStart(2, "0")}`;
}

function money(value?: string | number) {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Number(value ?? 0))} FCFA`;
}

function date(value: string) {
  return new Intl.DateTimeFormat("fr-FR").format(new Date(value));
}

function parseJsonObject(value: string) {
  const text = value.trim();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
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
        const [key, type = "texte"] = line.split(":").map((part) => part.trim());
        return [key, type];
      })
      .filter(([key]) => Boolean(key)),
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f5f7fb" },
  loginScreen: { flex: 1, backgroundColor: "#061a37" },
  appContainer: { flex: 1, position: "relative" },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  appHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#dde5ef",
  },
  headerLeft: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8, position: "relative" },
  logout: {
    width: 32,
    height: 32,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffebee",
    borderWidth: 1,
    borderColor: "#ffcdd2",
  },
  syncBtn: {
    width: 32,
    height: 32,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eaf3ff",
    borderWidth: 1,
    borderColor: "#cfe4ff",
  },
  syncBtnActive: {
    backgroundColor: "#fff7e6",
    borderColor: "#f3b20b",
  },
  syncBadge: {
    position: "absolute",
    top: 5,
    right: 5,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#f3b20b",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  syncBadgeText: { color: "#1c2431", fontSize: 9, fontWeight: "900" },
  syncTooltip: {
    position: "absolute",
    bottom: 50,
    right: 0,
    backgroundColor: "#162033",
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    zIndex: 99,
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 8,
    minWidth: 200,
  },
  syncTooltipText: { color: "#fff", fontSize: 12, fontWeight: "700", textAlign: "center" },
  syncIcon: { width: 22, height: 22, position: "relative", alignItems: "center", justifyContent: "center" },
  syncArcTop: {
    position: "absolute",
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2.5,
    borderColor: "#0757a6",
    borderBottomColor: "transparent",
    borderLeftColor: "transparent",
    top: 1,
    left: 1,
  },
  syncArcBottom: {
    position: "absolute",
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2.5,
    borderColor: "#0757a6",
    borderTopColor: "transparent",
    borderRightColor: "transparent",
    bottom: 1,
    right: 1,
  },
  syncArrowTop: {
    position: "absolute",
    top: 0,
    right: 2,
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderLeftWidth: 5,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderLeftColor: "#0757a6",
    transform: [{ rotate: "-45deg" }],
  },
  syncArrowBottom: {
    position: "absolute",
    bottom: 0,
    left: 2,
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderLeftWidth: 5,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderLeftColor: "#0757a6",
    transform: [{ rotate: "135deg" }],
  },
  menuToggle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eaf3ff",
    borderWidth: 1,
    borderColor: "#cfe4ff",
  },
  menuIconCanvas: {
    width: 22,
    height: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  menuPanelMark: {
    width: 3,
    height: 16,
    borderRadius: 2,
    backgroundColor: "#0757a6",
  },
  menuGlyphLines: {
    height: 18,
    width: 15,
    alignItems: "center",
    justifyContent: "space-between",
  },
  menuBar: {
    width: 14,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: "#0757a6",
  },
  menuOverlay: {
    position: "absolute",
    top: 68,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.24)",
    zIndex: 10,
  },
  menuWrap: {
    position: "absolute",
    top: 68,
    left: 0,
    width: "82%",
    maxWidth: 320,
    zIndex: 11,
    gap: 4,
    padding: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#dde5ef",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 12,
  },
  menuItem: {
    minHeight: 44,
    justifyContent: "center",
    borderRadius: 7,
    paddingHorizontal: 14,
    backgroundColor: "#edf2f7",
  },
  menuItemActive: { backgroundColor: "#0757a6" },
  menuText: { color: "#42516a", fontWeight: "800", fontSize: 13 },
  menuTextActive: { color: "#fff" },
  submenuWrap: {
    marginTop: 2,
    marginLeft: 14,
    gap: 3,
    borderLeftWidth: 2,
    borderLeftColor: "#cfe4ff",
    paddingLeft: 10,
  },
  submenuItem: {
    minHeight: 38,
    justifyContent: "center",
    borderRadius: 6,
    paddingHorizontal: 12,
    backgroundColor: "#f0f5ff",
  },
  submenuItemActive: { backgroundColor: "#0757a6" },
  submenuText: { color: "#3a5a8c", fontWeight: "700", fontSize: 13 },
  submenuTextActive: { color: "#fff" },
  loginContent: { flexGrow: 1, padding: 22, justifyContent: "center", gap: 22 },
  loginCircleOne: {
    position: "absolute",
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: "rgba(243, 178, 11, 0.24)",
    top: -86,
    right: -82,
  },
  loginCircleTwo: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "rgba(22, 163, 74, 0.18)",
    bottom: -72,
    left: -72,
  },
  mobileHero: { gap: 10, alignItems: "flex-start" },
  mobileLogo: {
    width: 86,
    height: 86,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    borderWidth: 3,
    borderColor: "#f3b20b",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 8,
  },
  mobileLogoText: { color: "#0757a6", fontSize: 30, fontWeight: "900" },
  mobileKicker: {
    overflow: "hidden",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    color: "#172554",
    backgroundColor: "#fde68a",
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  mobileTitle: { color: "#fff", fontSize: 42, lineHeight: 44, fontWeight: "900" },
  mobileSubtitle: { color: "rgba(255,255,255,0.82)", fontSize: 16, lineHeight: 24 },
  loginCard: {
    gap: 16,
    padding: 20,
    borderRadius: 8,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.72)",
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 28,
    elevation: 10,
  },
  loginCardTitle: { color: "#0b2144", fontSize: 26, fontWeight: "900" },
  loginCardText: { marginTop: 5, color: "#708094", lineHeight: 21 },
  inputGroup: { gap: 7 },
  inputLabel: { color: "#26384f", fontSize: 13, fontWeight: "800" },
  loginInput: {
    height: 54,
    borderWidth: 1,
    borderColor: "#cbd7e6",
    borderRadius: 7,
    paddingHorizontal: 14,
    backgroundColor: "#f8fbff",
    color: "#162033",
    fontSize: 16,
  },
  loginPrimary: {
    minHeight: 56,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0757a6",
    shadowColor: "#0757a6",
    shadowOpacity: 0.26,
    shadowRadius: 16,
    elevation: 5,
  },
  loginBadges: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  loginBadge: {
    overflow: "hidden",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    color: "#0757a6",
    backgroundColor: "#eaf3ff",
    fontSize: 12,
    fontWeight: "800",
  },
  splash: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  splashCompact: { flex: 0, paddingVertical: 12 },
  spinnerStage: { width: 188, height: 188, alignItems: "center", justifyContent: "center" },
  spinnerStageCompact: { width: 96, height: 96 },
  spinnerOrbit: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 94,
    borderWidth: 8,
    borderColor: "#f3b20b",
    borderTopColor: "transparent",
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 22,
    elevation: 8,
  },
  spinnerOrbitCompact: { borderRadius: 48, borderWidth: 5 },
  spinnerInnerOrbit: {
    position: "absolute",
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 5,
    borderColor: "#4a3cd7",
    borderRightColor: "transparent",
  },
  spinnerInnerOrbitCompact: { width: 42, height: 42, borderRadius: 21, borderWidth: 3 },
  spinnerLogoDisk: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.96)",
  },
  spinnerLogoDiskCompact: { width: 38, height: 38, borderRadius: 19 },
  spinnerLogoText: { color: "#0757a6", fontSize: 24, fontWeight: "900" },
  spinnerLogoTextCompact: { fontSize: 13 },
  spinnerArrow: {
    position: "absolute",
    width: 0,
    height: 0,
    borderTopWidth: 12,
    borderBottomWidth: 12,
    borderLeftWidth: 24,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderLeftColor: "#f3b20b",
  },
  spinnerArrowCompact: { borderTopWidth: 7, borderBottomWidth: 7, borderLeftWidth: 14 },
  spinnerArrowOne: { left: 24, top: 20, transform: [{ rotate: "138deg" }] },
  spinnerArrowTwo: { left: 14, bottom: 32, transform: [{ rotate: "14deg" }] },
  spinnerArrowThree: { right: 8, top: 86 },
  spinnerArrowOneCompact: { left: 12, top: 10 },
  spinnerArrowTwoCompact: { left: 7, bottom: 16 },
  spinnerArrowThreeCompact: { right: 4, top: 42 },
  brand: { fontSize: 24, fontWeight: "900", color: "#0757a6" },
  muted: { color: "#708094" },
  sectionTitle: { gap: 4 },
  pageTitle: { fontSize: 27, fontWeight: "900", color: "#162033" },
  card: { backgroundColor: "#fff", borderRadius: 8, padding: 16, gap: 12, borderWidth: 1, borderColor: "#dde5ef" },
  title: { fontSize: 18, fontWeight: "800", color: "#162033" },
  formStack: { gap: 12 },
  field: { gap: 7 },
  input: { minHeight: 46, borderWidth: 1, borderColor: "#dde5ef", borderRadius: 7, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#fff", color: "#162033" },
  inputMultiline: { minHeight: 92 },
  choiceWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choiceChip: {
    maxWidth: "100%",
    minHeight: 36,
    justifyContent: "center",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#dde5ef",
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: "#f8fafc",
  },
  choiceChipActive: { borderColor: "#0757a6", backgroundColor: "#0757a6" },
  choiceText: { maxWidth: 220, color: "#42516a", fontSize: 12, fontWeight: "800" },
  choiceTextActive: { color: "#fff" },
  checkRow: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#dde5ef",
    borderRadius: 7,
    paddingHorizontal: 12,
    backgroundColor: "#f8fafc",
  },
  checkBox: { width: 18, height: 18, borderRadius: 5, borderWidth: 2, borderColor: "#9aa8ba", backgroundColor: "#fff" },
  checkBoxActive: { borderColor: "#0757a6", backgroundColor: "#0757a6" },
  checkText: { color: "#42516a", fontWeight: "800" },
  primary: { minHeight: 46, borderRadius: 7, alignItems: "center", justifyContent: "center", backgroundColor: "#0757a6" },
  primaryText: { color: "#fff", fontWeight: "800" },
  secondary: { minHeight: 46, borderRadius: 7, alignItems: "center", justifyContent: "center", backgroundColor: "#f3b20b" },
  secondaryText: { color: "#1c2431", fontWeight: "800" },
  actionRow: { borderBottomWidth: 1, borderBottomColor: "#edf2f7", paddingBottom: 10, gap: 8 },
  actionRowButtons: { flexDirection: "row", gap: 8 },
  actionButton: { flex: 1, minHeight: 40 },

  logoutIcon: { position: "relative", width: 25, height: 25 },
  logoutDoor: {
    position: "absolute",
    left: 2,
    top: 3,
    width: 10,
    height: 19,
    borderWidth: 2,
    borderRightWidth: 0,
    borderColor: "#0757a6",
    borderRadius: 2,
  },
  logoutArrowStem: {
    position: "absolute",
    left: 9,
    top: 12,
    width: 13,
    height: 2,
    borderRadius: 2,
    backgroundColor: "#0757a6",
  },
  logoutArrowHead: {
    position: "absolute",
    right: 2,
    top: 8,
    width: 8,
    height: 8,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: "#0757a6",
    transform: [{ rotate: "45deg" }],
  },
  stats: { flexDirection: "row", gap: 10 },
  stat: { flex: 1, backgroundColor: "#fff", borderRadius: 8, padding: 12, borderWidth: 1, borderColor: "#dde5ef" },
  statValue: { marginTop: 6, fontSize: 16, fontWeight: "900", color: "#162033" },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#edf2f7" },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { color: "#162033", fontWeight: "800" },
  rowSubtitle: { marginTop: 3, color: "#708094", fontSize: 12 },
  empty: { color: "#708094", paddingVertical: 10 },
  pill: {
    maxWidth: 124,
    overflow: "hidden",
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: "#fef3c7",
    color: "#854d0e",
    fontWeight: "800",
    fontSize: 12,
  },
});

