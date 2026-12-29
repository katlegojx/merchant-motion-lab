import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
} from "react";
import {
  LATEST_SCHEMA_VERSION,
  ROLE_LABEL,
  can,
  roleFor,
  type MemberRole,
  type ProductInput,
} from "@refiner/contract";

import { AuthScreen } from "./components/AuthScreen";
import { CodeGateScreen } from "./components/CodeGateScreen";
import { LockScreen } from "./components/LockScreen";
import { RecoveryScreen } from "./components/RecoveryScreen";
import { CountSheet } from "./components/CountSheet";
import { HelperChat } from "./components/HelperChat";
import { LessonCard } from "./components/LessonCard";
import { MarkdownSheet } from "./components/MarkdownSheet";
import { NameSetup } from "./components/NameSetup";
import { OfflineStrip } from "./components/OfflineStrip";
import { PlanogramPanel } from "./components/PlanogramPanel";
import { MilestonesPanel } from "./components/MilestonesPanel";
import { ShelfTags } from "./components/ShelfTags";
import { WriteOffSheet } from "./components/WriteOffSheet";
import {
  AddIcon,
  PlanogramIcon,
  ProgressIcon,
  ReportIcon,
  SettingsIcon,
  StockIcon,
  TeamIcon,
  TodayIcon,
} from "./components/icons";
import { ProductForm } from "./components/ProductForm";
import { ReportPanel } from "./components/ReportPanel";
import { SavedCard } from "./components/SavedCard";
import { SettingsPanel } from "./components/SettingsPanel";
import { ShiftPanel } from "./components/ShiftPanel";
import { StockTable } from "./components/StockTable";
import { StoreSetup } from "./components/StoreSetup";
import { TeamPanel } from "./components/TeamPanel";
import { TipCard } from "./components/TipCard";
import { TourCard } from "./components/TourCard";
import { TodayPanel } from "./components/TodayPanel";
import { AmbientBg } from "./motion/AmbientBg";
import { FxLayer } from "./motion/FxLayer";
import { UndoBar } from "./components/UndoBar";
import {
  loadDismissed,
  loadSeen,
  pickTip,
  saveDismissed,
  saveSeen,
  tipCandidates,
  type Tip,
} from "./content/tips";
import type { LessonTarget } from "./content/lessons";
import { createCloudRepository } from "./data/cloud";
import {
  watchProductEvents,
  type ProductEvent,
} from "./data/productEvents";
import { createFirestoreRepository } from "./data/firestore";
import { createLocalRepository } from "./data/local";
import type {
  MarkdownRecord,
  Member,
  Product,
  ShopRepository,
  Store,
  WasteRecord,
} from "./data/types";
import { mergeInput } from "./lib/duplicates";
import { createErrorLanes } from "./lib/errorLanes";
import { formatMoney } from "./lib/format";
import { buildJumpEntries, searchJump, type JumpEntry } from "./lib/jump";
import { usageFor } from "./lib/order";
import {
  loadPersonName,
  personParts,
  savePersonName,
} from "./lib/person";
import {
  loadCountSaves,
  recordCountSave,
  type CountSave,
} from "./lib/saves";
import { savedThisWeek } from "./lib/rules";
import { TAB_LABEL, type Tab } from "./lib/tabs";
import { markTourSeen, tourSeen } from "./lib/tour";
import { buildWasteRecord } from "./money/waste";
import type { Planogram } from "./planogram/plan";
import { checkPassword, endAuth } from "./lib/auth";
import {
  DEFAULT_LOCK_MINUTES,
  isLockDue,
  loadLockMinutes,
  saveLockMinutes,
  type LockMinutes,
} from "./lib/lock";
import { needsPhoneCode } from "./lib/mfa";
import { clearRecoveryUrl, isRecoveryLink } from "./lib/recovery";
import type { Session } from "./lib/session";
import { getSupabase, supabaseConfigured } from "./lib/supabase";
import {
  APP_NAME,
  applyShopPolicy,
  withAdded,
  withMissing,
} from "./settings/settings";
import { useSettings } from "./settings/useSettings";
import {
  buildTodayTasks,
  loadDone,
  saveDone,
  todayKey,
  type TodayTask,
} from "./today/tasks";
import {
  appendShiftLog,
  buildShiftJobs,
  loadShiftTicks,
  saveShiftTicks,
  type ShiftJobId,
  type ShiftTicks,
} from "./today/shift";

export type { Session };

const TABS: {
  id: Tab;
  label: string;
  Icon: (props: { size?: number }) => ReactElement;
}[] = [
  { id: "today", label: TAB_LABEL.today, Icon: TodayIcon },
  { id: "stock", label: TAB_LABEL.stock, Icon: StockIcon },
  { id: "planogram", label: TAB_LABEL.planogram, Icon: PlanogramIcon },
  { id: "add", label: TAB_LABEL.add, Icon: AddIcon },
  { id: "report", label: TAB_LABEL.report, Icon: ReportIcon },
  { id: "progress", label: TAB_LABEL.progress, Icon: ProgressIcon },
  { id: "team", label: TAB_LABEL.team, Icon: TeamIcon },
  { id: "settings", label: TAB_LABEL.settings, Icon: SettingsIcon },
];

type StockFilter = "all" | "expired" | "urgent" | "soon" | "low";

type PendingUndo = {
  message: string;
  run: () => Promise<void>;
  /** The person who made the change, so the bar can name them. */
  by: string;
  login: string;
};

/** Which small sheet is open, and on which line. */
type OpenSheet = { kind: "writeoff" | "markdown" | "count"; product: Product };

/** Back to the plain input the contract's builders expect. */
function inputOf(product: Product): ProductInput {
  return {
    barcode: product.barcode,
    name: product.name,
    size: product.size,
    category: product.category,
    qty: product.qty,
    buy: product.buy,
    sell: product.sell,
    expiry: product.expiry,
    note: product.note,
  };
}

const UNDO_MS = 5000;

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [locked, setLocked] = useState(false);
  const [codeGate, setCodeGate] = useState<boolean | null>(false);
  const [lockMinutes, setLockMinutes] = useState<LockMinutes>(
    DEFAULT_LOCK_MINUTES,
  );
  const lastActive = useRef(Date.now());
  const [authNote, setAuthNote] = useState<string | null>(null);
  const [recovery, setRecovery] = useState(
    () => supabaseConfigured && isRecoveryLink(window.location.href),
  );
  const [stores, setStores] = useState<Store[] | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [waste, setWaste] = useState<WasteRecord[]>([]);
  const [markdowns, setMarkdowns] = useState<MarkdownRecord[]>([]);
  const [plan, setPlan] = useState<Planogram | null>(null);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [helperOpen, setHelperOpen] = useState(false);
  const [learnOpen, setLearnOpen] = useState(false);
  const [tagsFor, setTagsFor] = useState<"all" | string | null>(null);
  const [productsLoaded, setProductsLoaded] = useState(false);

  const [tab, setTab] = useState<Tab>(() => {
    try {
      const saved = sessionStorage.getItem("merchant.lastTab");
      return (saved as Tab) || "today";
    } catch {
      return "today";
    }
  });
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [scanMenuOpen, setScanMenuOpen] = useState(false);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState("");
  const [jumpActive, setJumpActive] = useState(0);
  const [pendingAnchor, setPendingAnchor] = useState<string | null>(null);
  const jumpInputRef = useRef<HTMLInputElement>(null);
  const jumpPanelRef = useRef<HTMLDivElement>(null);
  const jumpWasOpen = useRef(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [readProblems, setReadProblems] = useState<Record<string, boolean>>({});
  const lanes = useMemo(
    () =>
      createErrorLanes({
        banner: (line) => setError(line),
        quiet: (label, failing) =>
          setReadProblems((current) => {
            if (Boolean(current[label]) === failing) return current;
            const next = { ...current };
            if (failing) next[label] = true;
            else delete next[label];
            return next;
          }),
      }),
    [],
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const [personName, setPersonName] = useState(() => loadPersonName());
  const [nameStep, setNameStep] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);

  const [countSaves, setCountSaves] = useState<CountSave[]>([]);

  const [shiftTicks, setShiftTicks] = useState<ShiftTicks>({});

  const [events, setEvents] = useState<ProductEvent[]>([]);
  const [eventsNote, setEventsNote] = useState<string | null>(null);

  const [undo, setUndo] = useState<PendingUndo | null>(null);
  const [doneTasks, setDoneTasks] = useState<string[]>([]);
  const [stockPreset, setStockPreset] = useState<{
    filter: StockFilter;
    at: number;
  } | null>(null);
  const [firstRun, setFirstRun] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem("merchant.lastTab", tab);
    } catch {
      // ignore
    }
  }, [tab]);

  useEffect(() => {
    if (!session || !storeId) {
      setCountSaves([]);
      return;
    }
    setCountSaves(loadCountSaves(session.uid, storeId));
  }, [session, storeId]);

  const savedFigure = useMemo(
    () => savedThisWeek({ products, markdowns, saves: countSaves, now }),
    [products, markdowns, countSaves, now],
  );

  const shiftJobs = useMemo(
    () => buildShiftJobs({ products, plan, now }),
    [products, plan, now],
  );

  const [offline, setOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );
  const offlineRef = useRef(offline);
  const [pendingChanges, setPendingChanges] = useState(0);

  const [tip, setTip] = useState<Tip | null>(null);
  const tipChosen = useRef(false);
  const [pendingInvites, setPendingInvites] = useState<Array<{ email: string; role: MemberRole; id: string }>>([]);

  const { settings, update } = useSettings(session?.uid ?? null);
  const shopName = settings.shop.name.trim() || store?.name || "Your shop";
  const currency = settings.shop.currency.trim() || store?.currency || "ZAR";
  const markLetter = (shopName.trim()[0] ?? "M").toUpperCase();
  const person = personParts(personName, session?.label ?? "");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const repository = useMemo<ShopRepository | null>(() => {
    if (!session) return null;
    if (session.signedIn) {
      return createCloudRepository(
        session.uid,
        session.label,
        session.name,
        (line) => setNotice(line),
      );
    }
    return session.mode === "firestore"
      ? createFirestoreRepository()
      : createLocalRepository();
  }, [session]);

  useEffect(() => {
    if (!repository || !session) return;
    let cancelled = false;
    setStores(null);
    repository
      .listStores(session.uid)
      .then((list) => {
        if (cancelled) return;
        lanes.backgroundOk("stores");
        setStores(list);
        setStoreId((current) =>
          current && list.some((entry) => entry.id === current)
            ? current
            : (list[0]?.id ?? null),
        );
      })
      .catch((caught) => {
        if (cancelled) return;
        setStores([]);
        lanes.background("stores")(caught);
      });
    return () => {
      cancelled = true;
    };
  }, [repository, session, lanes]);

  useEffect(() => {
    if (!repository || !storeId || !session) return;
    const isOwner = session.uid === store?.ownerId;
    const userMember = members.find((m) => m.uid === session.uid);
    const isManager = userMember?.role === "manager";
    if (!isOwner && !isManager) return;
    void (async () => {
      try {
        if (!repository.listPendingInvites) return;
        const invites = await repository.listPendingInvites(storeId);
        lanes.backgroundOk("invites");
        setPendingInvites(invites);
      } catch (caught) {
        lanes.background("invites")(caught);
      }
    })();
  }, [repository, storeId, session, members, store, lanes]);

  useEffect(() => {
    if (!repository || !storeId) {
      setStore(null);
      setMembers([]);
      setProducts([]);
      setWaste([]);
      setMarkdowns([]);
      setPlan(null);
      setReadProblems({});
      return;
    }
    setEditing(null);
    setProductsLoaded(false);
    setReadProblems({});
    const offStore = repository.watchStore(
      storeId,
      (next) => {
        lanes.backgroundOk("store");
        setStore(next);
      },
      lanes.background("store"),
    );
    const offMembers = repository.watchMembers(
      storeId,
      (list) => {
        lanes.backgroundOk("members");
        setMembers(list);
      },
      lanes.background("members"),
    );
    const offProducts = repository.watchProducts(
      storeId,
      (list) => {
        lanes.backgroundOk("products");
        setProducts(list);
        setProductsLoaded(true);
      },
      lanes.background("products"),
    );
    const offWaste = repository.watchWaste(
      storeId,
      (list) => {
        lanes.backgroundOk("waste");
        setWaste(list);
      },
      lanes.background("waste"),
    );
    const offMarkdowns = repository.watchMarkdowns(
      storeId,
      (list) => {
        lanes.backgroundOk("markdowns");
        setMarkdowns(list);
      },
      lanes.background("markdowns"),
    );
    const offPlan = repository.watchPlanogram(
      storeId,
      (next) => {
        lanes.backgroundOk("planogram");
        setPlan(next);
      },
      lanes.background("planogram"),
    );
    return () => {
      offStore();
      offMembers();
      offProducts();
      offWaste();
      offMarkdowns();
      offPlan();
    };
  }, [repository, storeId, lanes]);

  const role = store && session ? roleFor(store, session.uid, members) : null;

  const visibleTabs = useMemo(
    () =>
      TABS.filter((entry) => {
        if (entry.id === "add") return can(role, "writeStock");
        if (entry.id === "team") return role !== "staff";
        if (entry.id === "settings") return session?.shopRole !== "Staff";
        return true;
      }),
    [role, session?.shopRole],
  );

  const visibleTabIds = useMemo(
    () => visibleTabs.map((entry) => entry.id),
    [visibleTabs],
  );

  const jumpEntries = useMemo(
    () => buildJumpEntries(visibleTabIds),
    [role, visibleTabIds],
  );

  const jumpResults = useMemo(
    () => searchJump(jumpEntries, jumpQuery),
    [jumpEntries, jumpQuery],
  );

  const jumpActiveIndex =
    jumpResults.length === 0 ? -1 : Math.min(jumpActive, jumpResults.length - 1);
  const jumpActiveEntry =
    jumpActiveIndex >= 0 ? jumpResults[jumpActiveIndex] : undefined;

  const shellReady =
    Boolean(session) &&
    !recovery &&
    codeGate === false &&
    stores !== null &&
    stores.length > 0 &&
    !nameStep &&
    role !== null;

  function openJump(): void {
    setJumpOpen(true);
    setJumpQuery("");
    setJumpActive(0);
  }

  function closeJump(): void {
    setJumpOpen(false);
    setJumpQuery("");
    setJumpActive(0);
  }

  function goTo(entry: JumpEntry): void {
    if (!visibleTabIds.includes(entry.tab)) return;
    closeJump();
    if (tab !== entry.tab) {
      setTab(entry.tab);
      setLearnOpen(false);
      if (entry.id !== "add") setEditing(null);
      setError(null);
      setNotice(null);
    }
    setPendingAnchor(entry.anchor ?? null);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!shellReady) return;
      const key = event.key.toLowerCase();
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        key === "k"
      ) {
        event.preventDefault();
        openJump();
        return;
      }
      if (jumpOpen && event.key === "Escape") {
        event.preventDefault();
        closeJump();
        return;
      }
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target?.isContentEditable
        ) {
          return;
        }
        event.preventDefault();
        openJump();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shellReady, jumpOpen]);

  useEffect(() => {
    if (!shellReady && jumpOpen) closeJump();
  }, [shellReady, jumpOpen]);

  useEffect(() => {
    if (!jumpOpen) return;
    document.body.classList.add("is-sheet");
    return () => {
      window.setTimeout(() => {
        if (!document.querySelector(".sheet")) {
          document.body.classList.remove("is-sheet");
        }
      }, 0);
    };
  }, [jumpOpen]);

  useEffect(() => {
    if (!jumpOpen) return;
    jumpInputRef.current?.focus();
  }, [jumpOpen]);

  useEffect(() => {
    if (jumpOpen) {
      jumpWasOpen.current = true;
      return;
    }
    if (!jumpWasOpen.current) return;
    jumpWasOpen.current = false;
    document.getElementById("jumpto-btn")?.focus();
  }, [jumpOpen]);

  useEffect(() => {
    if (!pendingAnchor) return;
    if (tab !== "settings") {
      setPendingAnchor(null);
      return;
    }
    let cancelled = false;
    let tries = 0;
    let frame = 0;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const attempt = () => {
      if (cancelled) return;
      const target = document.getElementById(pendingAnchor);
      if (target) {
        target.scrollIntoView({
          block: "start",
          behavior: reduced ? "auto" : "smooth",
        });
        target.focus({ preventScroll: true });
        setPendingAnchor(null);
        return;
      }
      if (tries >= 10) {
        setPendingAnchor(null);
        return;
      }
      tries += 1;
      frame = window.requestAnimationFrame(attempt);
    };
    attempt();
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [tab, pendingAnchor]);

  function onJumpKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeJump();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (jumpResults.length === 0) return;
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next =
        (jumpActiveIndex + step + jumpResults.length) % jumpResults.length;
      setJumpActive(next);
      jumpInputRef.current?.focus();
      return;
    }
    if (event.key === "Enter" && event.target === jumpInputRef.current) {
      event.preventDefault();
      const picked = jumpActiveEntry;
      if (picked) goTo(picked);
      return;
    }
    if (event.key === "Tab") {
      const panel = jumpPanelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault();
          last?.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        event.preventDefault();
        first?.focus();
      }
    }
  }

  useEffect(() => {
    if (!role) return;
    if (tab === "add" && !can(role, "writeStock")) setTab("today");
    if (tab === "team" && role === "staff") setTab("today");
  }, [role, tab]);

  useEffect(() => {
    if (session?.shopRole === "Staff" && tab === "settings") setTab("today");
  }, [session, tab]);

  useEffect(() => {
    applyShopPolicy(settings.shop);
  }, [settings.shop]);

  useEffect(() => {
    if (!productsLoaded) return;
    const sizes = withMissing(
      settings.lists.sizes,
      products.map((product) => product.size),
    );
    const categories = withMissing(
      settings.lists.categories,
      products.map((product) => product.category),
    );
    if (
      sizes === settings.lists.sizes &&
      categories === settings.lists.categories
    ) {
      return;
    }
    update((now) => ({ ...now, lists: { sizes, categories } }));
  }, [products, productsLoaded, settings.lists, update]);

  function addListValue(kind: "size" | "category", value: string) {
    update((now) =>
      kind === "size"
        ? {
            ...now,
            lists: { ...now.lists, sizes: withAdded(now.lists.sizes, value) },
          }
        : {
            ...now,
            lists: {
              ...now.lists,
              categories: withAdded(now.lists.categories, value),
            },
          },
    );
  }

  useEffect(() => {
    if (!session || !storeId || !role || nameStep) return;
    if (tourSeen(session.uid)) return;
    markTourSeen(session.uid);
    setTourStep(0);
  }, [session, storeId, role, nameStep]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!recovery) return;
    void getSupabase()
      .auth.getSession()
      .catch(() => null);
  }, [recovery]);

  useEffect(() => {
    setLockMinutes(
      session?.signedIn ? loadLockMinutes(session.uid) : DEFAULT_LOCK_MINUTES,
    );
  }, [session]);

  useEffect(() => {
    if (!session?.signedIn) {
      setLocked(false);
      return;
    }
    const touch = () => {
      lastActive.current = Date.now();
    };
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    window.addEventListener("touchstart", touch);
    window.addEventListener("wheel", touch, { passive: true });
    const timer = window.setInterval(() => {
      if (isLockDue(lastActive.current, Date.now(), lockMinutes)) {
        setLocked(true);
      }
    }, 15_000);
    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      window.removeEventListener("touchstart", touch);
      window.removeEventListener("wheel", touch);
      window.clearInterval(timer);
    };
  }, [session, lockMinutes]);

  useEffect(() => {
    if (!session?.signedIn) {
      setCodeGate(false);
      return;
    }
    let active = true;
    setCodeGate(null);
    needsPhoneCode()
      .then((needed) => {
        if (active) setCodeGate(needed);
      })
      .catch(() => {
        if (active) setCodeGate(false);
      });
    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    setEvents([]);
    setEventsNote(null);
    if (!session?.signedIn || !storeId) return;
    return watchProductEvents(
      (list) => {
        setEvents(list);
        setEventsNote(null);
      },
      () =>
        setEventsNote(
          "The shop's list could not be read. This phone's list is below.",
        ),
    );
  }, [session, storeId]);

  useEffect(() => {
    if (!session) {
      setDoneTasks([]);
      return;
    }
    setDoneTasks(loadDone(session.uid, now));
  }, [session, now]);

  const day = todayKey(now);

  useEffect(() => {
    setShiftTicks(session ? loadShiftTicks(session.uid, now) : {});
  }, [session, day]);

  useEffect(() => {
    if (!session) return;
    setDoneTasks(loadDone(session.uid, now));
    tipChosen.current = false;
    setTip(null);
  }, [session, day]);

  useEffect(() => {
    if (!session || tipChosen.current) return;
    if (!settings.notifications.tips) return;
    if (stores === null || !productsLoaded) return;
    tipChosen.current = true;
    const dismissed = loadDismissed(session.uid);
    const seen = loadSeen(session.uid, day);
    const found = pickTip(tipCandidates(products, now), dismissed, seen);
    if (found) {
      saveSeen(session.uid, day, [...seen, found.id]);
      setTip(found);
    }
  }, [session, settings.notifications.tips, stores, productsLoaded, products, now, day]);

  useEffect(() => {
    const goOffline = () => {
      offlineRef.current = true;
      setOffline(true);
    };
    const goOnline = () => {
      offlineRef.current = false;
      setOffline(false);
      setPendingChanges((count) => {
        if (count > 0) {
          setNotice(
            count === 1
              ? "Back online. Your change is saved."
              : `Back online. Your ${String(count)} changes are saved.`,
          );
        }
        return 0;
      });
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  function noteChange(): void {
    if (offlineRef.current) setPendingChanges((count) => count + 1);
  }

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undo]);

  function offerUndo(message: string, run: () => Promise<void>) {
    setUndo({ message, run, by: person.name, login: person.login });
  }

  async function runUndo() {
    if (!undo) return;
    const action = undo;
    setUndo(null);
    try {
      await action.run();
      setNotice("Put back exactly as it was.");
    } catch (caught) {
      lanes.action(caught);
    }
  }

  async function createStore(name: string, money: string) {
    if (!repository || !session) return;
    setCreating(true);
    setError(null);
    try {
      const created = await repository.createStore(session.uid, name);
      update((current) => ({
        ...current,
        shop: { ...current.shop, name, currency: money },
      }));
      setStores((current) => [...(current ?? []), created]);
      setStoreId(created.id);
      setFirstRun(true);
      setNameStep(personName.trim() === "");
      setTab("add");
    } catch (caught) {
      lanes.action(caught);
    } finally {
      setCreating(false);
    }
  }

  async function saveProduct(input: ProductInput) {
    if (!repository || !session || !storeId) return;
    if (editing) {
      const before = editing;
      await repository.updateProduct(storeId, before, input);
      noteChange();
      setNotice(null);
      offerUndo(`Updated ${input.name.trim()}.`, () =>
        repository.restoreProduct(storeId, before),
      );
    } else {
      await repository.createProduct(storeId, session.uid, input);
      noteChange();
      setFirstRun(false);
      setNotice(`Added ${input.name.trim()}.`);
    }
    setEditing(null);
    setTab("stock");
  }

  async function mergeProduct(existing: Product, input: ProductInput) {
    if (!repository || !storeId) throw new Error("No store is open.");
    const merged = mergeInput(existing, input);
    await repository.updateProduct(storeId, existing, merged);
    noteChange();
    setNotice(null);
    offerUndo(
      `Merged ${String(merged.qty - existing.qty)} into ${existing.name} (${String(merged.qty)} in stock).`,
      () => repository.restoreProduct(storeId, existing),
    );
    setEditing(null);
    setTab("stock");
  }

  async function removeProduct(product: Product) {
    if (!repository || !storeId) return;
    try {
      await repository.removeProduct(storeId, product);
      noteChange();
      setNotice(null);
      offerUndo(`Deleted ${product.name}.`, () =>
        repository.restoreProduct(storeId, product),
      );
    } catch (caught) {
      lanes.action(caught);
    }
  }

  async function addMember(uid: string, memberRole: MemberRole) {
    if (!repository || !storeId || !session) return;
    await repository.addMember(storeId, uid, memberRole, session.uid);
    noteChange();
    setNotice(`Added ${uid} as ${memberRole}.`);
  }

  async function changeMemberRole(member: Member, memberRole: MemberRole) {
    if (!repository || !storeId) throw new Error("No store is open.");
    await repository.setMemberRole(storeId, member, memberRole);
    noteChange();
    setNotice(`${member.uid} is now ${memberRole}.`);
  }

  async function removeMember(member: Member) {
    if (!repository || !storeId) throw new Error("No store is open.");
    await repository.removeMember(storeId, member);
    noteChange();
    setNotice(null);
    offerUndo(`Removed ${member.uid}.`, () =>
      repository.restoreMember(storeId, member),
    );
  }

  async function handleInvite(email: string, role: MemberRole) {
    if (!repository || !storeId || !session) return;
    if (!repository.createTeamInvite) {
      throw new Error("Email invites are not available in this mode.");
    }
    const inviteId = await repository.createTeamInvite(storeId, email, role, session.uid);
    setPendingInvites((prev) => [...prev, { email, role, id: inviteId }]);
    setNotice(`Invite sent to ${email}`);
  }

  async function handleCancelInvite(inviteId: string) {
    if (!repository || !storeId) return;
    if (!repository.cancelTeamInvite) {
      throw new Error("Email invites are not available in this mode.");
    }
    await repository.cancelTeamInvite(storeId, inviteId);
    setPendingInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
    setNotice("Invite canceled.");
  }

  function tickShift(id: ShiftJobId) {
    if (!session) return;
    const job = shiftJobs.find((entry) => entry.id === id);
    if (!job || job.autoDone) return;
    const at = new Date().toISOString();
    setShiftTicks((current) => {
      const next: ShiftTicks = { ...current };
      if (next[id]) {
        delete next[id];
      } else {
        next[id] = at;
        appendShiftLog(session.uid, id, at);
      }
      saveShiftTicks(session.uid, now, next);
      return next;
    });
  }

  function tickTask(task: TodayTask) {
    if (!session) return;
    setDoneTasks((current) => {
      const next = current.includes(task.id)
        ? current.filter((id) => id !== task.id)
        : [...current, task.id];
      saveDone(session.uid, now, next);
      return next;
    });
  }

  function actOnTask(task: TodayTask) {
    const product = products.find((entry) => entry.id === task.productId);
    if (!product) return;
    if (task.action === "Pull") {
      setSheet({ kind: "writeoff", product });
      return;
    }
    if (task.action === "Mark down") {
      setSheet({ kind: "markdown", product });
      return;
    }
    setEditing(product);
    setTab("add");
  }

  async function savePlan(next: Planogram) {
    if (!repository || !storeId) return;
    setPlan(next);
    try {
      await repository.savePlanogram(storeId, next);
      noteChange();
    } catch (caught) {
      lanes.action(caught);
    }
  }

  async function writeOff(quantity: number, reason: WasteRecord["reason"], note: string) {
    if (!sheet || !repository || !storeId || !session) return;
    const product = sheet.product;
    setSheetBusy(true);
    try {
      const record = buildWasteRecord({
        storeId,
        product,
        quantity,
        reason,
        note,
        user: session.uid,
        now: new Date(),
      });
      const wasteId = await repository.addWaste(storeId, record);
      if (quantity >= product.qty) {
        await repository.removeProduct(storeId, product);
      } else {
        await repository.updateProduct(storeId, product, {
          ...inputOf(product),
          qty: product.qty - quantity,
        });
      }
      noteChange();
      setSheet(null);
      setNotice(null);
      offerUndo(
        `Pulled ${String(quantity)} × ${product.name} · ${formatMoney(record.costValue, currency)}.`,
        async () => {
          await repository.removeWaste(storeId, wasteId);
          await repository.restoreProduct(storeId, product);
        },
      );
    } catch (caught) {
      lanes.action(caught);
    } finally {
      setSheetBusy(false);
    }
  }

  async function saveCount(product: Product, qty: number, expiry: string) {
    if (!repository || !storeId || !session) return;
    if (qty === product.qty && expiry === product.expiry) {
      setSheet(null);
      return;
    }
    setSheetBusy(true);
    try {
      await repository.updateProduct(storeId, product, {
        ...inputOf(product),
        qty,
        expiry,
      });
      noteChange();
      recordCountSave(session.uid, storeId, {
        at: new Date().toISOString(),
        productId: product.id,
        name: product.name,
        by: person.name,
        login: person.login,
        before: product.qty,
        after: qty,
        buy: product.buy,
        expiry,
      });
      setCountSaves(loadCountSaves(session.uid, storeId));
      setSheet(null);
      setNotice(null);
      offerUndo(`${product.name}: ${String(qty)} units.`, () =>
        repository.restoreProduct(storeId, product),
      );
    } finally {
      setSheetBusy(false);
    }
  }

  async function saveMarkdown(product: Product, newSell: number, andPrint: boolean) {
    if (!repository || !storeId || !session) return;
    setSheetBusy(true);
    try {
      await repository.setMarkdown(storeId, {
        id: product.id,
        productId: product.id,
        oldSell: product.sell,
        newSell,
        at: new Date().toISOString(),
        createdBy: session.uid,
      });
      await repository.updateProduct(storeId, product, {
        ...inputOf(product),
        sell: newSell,
      });
      noteChange();
      setSheet(null);
      setNotice(null);
      offerUndo(
        `Marked ${product.name} down to ${formatMoney(newSell, currency)}.`,
        async () => {
          await repository.removeMarkdown(storeId, product.id);
          await repository.restoreProduct(storeId, product);
        },
      );
      if (andPrint) setTagsFor(product.id);
    } catch (caught) {
      lanes.action(caught);
    } finally {
      setSheetBusy(false);
    }
  }

  const tagList = useMemo(
    () =>
      markdowns
        .map((markdown) => {
          const product = products.find((entry) => entry.id === markdown.productId);
          return product ? { product, markdown } : null;
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null),
    [markdowns, products],
  );

  const shownTags =
    tagsFor === null || tagsFor === "all"
      ? tagList
      : tagList.filter((entry) => entry.product.id === tagsFor);

  function openWhere(where: LessonTarget) {
    if (where === "stock") setStockPreset({ filter: "soon", at: Date.now() });
    setTab(where);
    if (where !== "add") setEditing(null);
  }

  async function endSession(note: string | null = null) {
    if (session?.signedIn) await endAuth();
    setLocked(false);
    setCodeGate(false);
    setAuthNote(note);
    setSession(null);
    setStores(null);
    setStoreId(null);
    setStore(null);
    setMembers([]);
    setProducts([]);
    setWaste([]);
    setMarkdowns([]);
    setPlan(null);
    setSheet(null);
    setTagsFor(null);
    setProductsLoaded(false);
    setEditing(null);
    setNameStep(false);
    setTab("today");
    setNotice(null);
    setError(null);
    setReadProblems({});
    setUndo(null);
    setDoneTasks([]);
    setTip(null);
  }

  if (recovery) {
    return <RecoveryScreen onClose={() => { clearRecoveryUrl(); setRecovery(false); }} />;
  }

  if (!session) {
    return (
      <AuthScreen
        notice={authNote}
        onSession={(next) => {
          setSession(next);
          setTab("today");
          setAuthNote(null);
          if (next.name) {
            setPersonName(savePersonName(next.name));
            setNameStep(false);
          }
        }}
      />
    );
  }

  if (session.signedIn && codeGate !== false) {
    return (
      <CodeGateScreen
        email={session.label}
        checking={codeGate === null}
        onOpen={() => {
          lastActive.current = Date.now();
          setCodeGate(false);
        }}
        onSignOut={() => void endSession()}
      />
    );
  }

  if (session.signedIn && locked) {
    return (
      <LockScreen
        email={session.label}
        check={(password) => checkPassword(session.label, password)}
        onOpen={() => {
          lastActive.current = Date.now();
          setLocked(false);
        }}
        onSignOut={() => void endSession()}
        onTooMany={() => void endSession("Too many tries. Please sign in again.")}
      />
    );
  }

  const noStoresYet = stores !== null && stores.length === 0;
  const tasks = buildTodayTasks(products, now);

  return (
    <div
      className={
        tab === "today" && settings.helper.enabled ? "shell shell--helper" : "shell"
      }
    >
      <AmbientBg />
      <FxLayer />
      <header className="topbar appbar">
        <button
          type="button"
          className="launcher-btn"
          aria-label="Open launcher"
          aria-expanded={launcherOpen}
          onClick={() => setLauncherOpen(true)}
        >
          <span />
          <span />
          <span />
        </button>
        <div className="brand brand--small">
          <span className="brand__mark" aria-hidden="true">
            {markLetter}
          </span>
          <div>
            <span className="appname">{APP_NAME}</span>
            <h1>{shopName}</h1>
            <p>
              {store
                ? `${ROLE_LABEL[role ?? "staff"]} · ${products.length} lines`
                : "Stock and use by dates"}
            </p>
          </div>
        </div>
        <span className="appbar__title">{TAB_LABEL[tab]}</span>

        <div className="topbar__side">
          {stores && stores.length > 1 ? (
            <select
              className="store-switch"
              value={storeId ?? ""}
              aria-label="Switch store"
              onChange={(event) => setStoreId(event.target.value)}
            >
              {stores.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          ) : null}
          {role ? (
            <span className={role === "owner" ? "tag tag--owner" : "tag tag--local"}>
              {ROLE_LABEL[role]}
            </span>
          ) : null}
          <span className={session.signedIn ? "tag tag--live" : "tag tag--local"}>
            {session.signedIn ? "Signed in" : "Demo, no sign-in"}
          </span>
          <button
            className="btn btn--small btn--ghost"
            onClick={() => void endSession()}
          >
            Sign out
          </button>
        </div>
      </header>

      <OfflineStrip
        offline={offline}
        pending={pendingChanges}
        mode={session.mode}
        readTrouble={Object.keys(readProblems).length > 0}
      />

      {!noStoresYet && !nameStep ? (
        <div className="jumpto-row">
          <button
            type="button"
            id="jumpto-btn"
            className="jumpto"
            aria-haspopup="dialog"
            aria-expanded={jumpOpen}
            aria-controls="jump-panel"
            onClick={openJump}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m16.5 16.5 4 4" />
            </svg>
            <span className="jumpto__label">Jump to a section</span>
            <kbd className="jumpto__kbd" aria-hidden="true">
              /
            </kbd>
          </button>
        </div>
      ) : null}

      <main className="main">
        {error ? (
          <div className="alert alert--error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setError(null)}
            >
              Dismiss
            </button>
          </div>
        ) : null}
        {notice ? <p className="alert alert--ok">{notice}</p> : null}

        {tourStep !== null ? (
          <TourCard
            step={tourStep}
            onNext={() =>
              setTourStep((current) => {
                if (current === null) return null;
                return current >= 4 ? null : current + 1;
              })
            }
            onSkip={() => setTourStep(null)}
          />
        ) : null}

        {stores === null ? <p className="empty">Loading your stores…</p> : null}

        {noStoresYet ? (
          <StoreSetup label={session.label} onCreate={createStore} busy={creating} />
        ) : null}

        {nameStep ? (
          <NameSetup
            label={session.label}
            onSave={(name) => {
              setPersonName(savePersonName(name));
              setNameStep(false);
              setTab("add");
            }}
            onSkip={() => {
              setNameStep(false);
              setTab("add");
            }}
          />
        ) : null}

        {store && role === null ? (
          <p className="alert alert--error">
            You no longer have access to this store. Switch to another one, or
            ask the owner to add you back.
          </p>
        ) : null}

        {store && role !== null && !nameStep ? (
          tagsFor !== null ? (
            <ShelfTags
              tags={shownTags}
              shopName={shopName}
              currency={currency}
              onBack={() => setTagsFor(null)}
            />
          ) : (
          <>
            {tab === "today" ? (
              <TodayPanel
                products={products}
                now={now}
                tasks={tasks}
                doneIds={doneTasks}
                showStrip={settings.appearance.freshnessStrip}
                canEdit={can(role, "writeStock")}
                currency={currency}
                markdowns={markdowns}
                onCount={(product) => setSheet({ kind: "count", product })}
                shift={
                  <ShiftPanel
                    jobs={shiftJobs}
                    ticks={shiftTicks}
                    onTick={tickShift}
                    events={events}
                    eventsNote={eventsNote}
                  />
                }
                saved={
                  <SavedCard figure={savedFigure} currency={currency} />
                }
                onTick={tickTask}
                onAct={actOnTask}
                onSeeAll={() => {
                  setStockPreset({ filter: "soon", at: Date.now() });
                  setTab("stock");
                }}
                lesson={
                  settings.learn.enabled ? (
                    <LessonCard now={now} onOpen={openWhere} />
                  ) : null
                }
                tip={
                  settings.notifications.tips && tip ? (
                    <TipCard
                      tip={tip}
                      onAction={(chosen) => {
                        if (chosen.filter) {
                          setStockPreset({
                            filter: chosen.filter,
                            at: Date.now(),
                          });
                        }
                        setTab(chosen.action);
                      }}
                      onDismiss={(chosen) => {
                        if (session) {
                          const dismissed = loadDismissed(session.uid);
                          saveDismissed(session.uid, [...dismissed, chosen.id]);
                        }
                        setTip(null);
                      }}
                    />
                  ) : null
                }
              />
            ) : null}

            {tab === "stock" ? (
              <StockTable
                products={products}
                now={now}
                currency={currency}
                canEdit={can(role, "writeStock")}
                canDelete={can(role, "deleteStock")}
                preset={stockPreset}
                markdowns={markdowns}
                saves={countSaves}
                onEdit={(product) => {
                  setEditing(product);
                  setTab("add");
                }}
                onDelete={removeProduct}
                onPull={(product) => setSheet({ kind: "writeoff", product })}
                onMarkdown={(product) => setSheet({ kind: "markdown", product })}
                onCount={(product) => setSheet({ kind: "count", product })}
                onTags={() => setTagsFor("all")}
              />
            ) : null}

            {tab === "planogram" ? (
              <PlanogramPanel
                plan={plan}
                products={products}
                canEdit={can(role, "writeStock")}
                storeId={store.id}
                userName={personName}
                userLogin={session.label}
                onSave={savePlan}
              />
            ) : null}

            {tab === "add" ? (
              <ProductForm
                editing={editing}
                priceLocked={session.shopRole === "Staff"}
                products={products}
                currency={currency}
                sizes={settings.lists.sizes}
                categories={settings.lists.categories}
                onAddValue={addListValue}
                firstRun={firstRun || products.length === 0}
                onSubmit={saveProduct}
                onMerge={mergeProduct}
                onCancel={() => {
                  setEditing(null);
                  setTab("stock");
                }}
              />
            ) : null}

            {tab === "report" ? (
              <ReportPanel
                products={products}
                now={now}
                storeName={shopName}
                currency={currency}
                address={settings.shop.address}
                waste={waste}
                markdowns={markdowns}
                saves={countSaves}
              />
            ) : null}

            {tab === "progress" ? <MilestonesPanel /> : null}

            {tab === "team" ? (
              <TeamPanel
                ownerId={store.ownerId}
                me={session.uid}
                members={members}
                error={null}
                onAdd={addMember}
                onRole={changeMemberRole}
                onRemove={removeMember}
                pendingInvites={pendingInvites}
                onInvite={handleInvite}
                onCancelInvite={handleCancelInvite}
              />
            ) : null}

            {tab === "settings" ? (
              <SettingsPanel
                settings={settings}
                update={update}
                uid={session.uid}
                mode={session.mode}
                cloud={session.signedIn}
                store={store}
                countsThisWeek={savedFigure.counts}
                personName={personName}
                login={session.label}
                onSaveName={(name) => setPersonName(savePersonName(name))}
                onTour={() => setTourStep(0)}
                learnOpen={learnOpen}
                signedIn={session.signedIn}
                lockMinutes={lockMinutes}
                canChangeLock={
                  session.signedIn &&
                  (session.shopRole === "Owner" || session.shopRole === "Manager")
                }
                onLockMinutes={(minutes) => {
                  setLockMinutes(minutes);
                  saveLockMinutes(session.uid, minutes);
                }}
                onSignOut={endSession}
              />
            ) : null}
          </>
          )
        ) : null}
      </main>

      {!noStoresYet && !nameStep && can(role, "writeStock") ? (
        <div className="fab-scan">
          <button
            type="button"
            className="fab-scan__btn"
            aria-haspopup="menu"
            onClick={() => setScanMenuOpen((v) => !v)}
          >
            Scan
          </button>
          {scanMenuOpen ? (
            <div className="fab-scan__menu" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setScanMenuOpen(false);
                  setTab("add");
                }}
              >
                Scan
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setScanMenuOpen(false);
                  setTab("add");
                }}
              >
                Add
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setScanMenuOpen(false);
                  setTab("today");
                }}
              >
                Quick task
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {jumpOpen ? (
        <div className="sheet">
          <button
            type="button"
            className="sheet__backdrop"
            aria-label="Close search"
            onClick={closeJump}
          />
          <div
            ref={jumpPanelRef}
            className="sheet__panel"
            id="jump-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="jump-title"
            onKeyDown={onJumpKeyDown}
          >
            <header className="sheet__head">
              <h2 id="jump-title">Jump to a section</h2>
              <button type="button" className="icon-btn" onClick={closeJump}>
                Close
              </button>
            </header>
            <div className="sheet__body">
              <input
                ref={jumpInputRef}
                className="palette__input"
                type="search"
                autoFocus
                value={jumpQuery}
                placeholder="Search sections or tasks"
                aria-label="Search sections"
                aria-controls="jump-list"
                aria-activedescendant={
                  jumpActiveEntry
                    ? `jump-option-${jumpActiveEntry.id}`
                    : undefined
                }
                onChange={(event) => {
                  setJumpQuery(event.target.value);
                  setJumpActive(0);
                }}
              />
              {jumpResults.length > 0 ? (
                <ul
                  id="jump-list"
                  role="listbox"
                  aria-label="Sections"
                  className="palette__list"
                >
                  {jumpResults.map((entry, index) => {
                    const active = index === jumpActiveIndex;
                    return (
                      <li
                        key={entry.id}
                        id={`jump-option-${entry.id}`}
                        role="option"
                        aria-selected={active}
                      >
                        <button
                          type="button"
                          className={
                            active
                              ? "palette__option is-active"
                              : "palette__option"
                          }
                          onClick={() => goTo(entry)}
                          onMouseEnter={() => setJumpActive(index)}
                        >
                          <span className="palette__label">
                            {entry.label}
                          </span>
                          <span className="palette__group">
                            {entry.group}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="palette__empty" role="status">
                  No section matches &quot;{jumpQuery}&quot;.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {sheet ? (
        sheet.kind === "writeoff" ? (
          <WriteOffSheet
            product={sheet.product}
            currency={currency}
            busy={sheetBusy}
            onConfirm={(quantity, reason, note) => void writeOff(quantity, reason, note)}
            onClose={() => setSheet(null)}
          />
        ) : sheet.kind === "count" ? (
          <CountSheet
            product={sheet.product}
            now={now}
            currency={currency}
            markdown={
              markdowns.find(
                (entry) => entry.productId === sheet.product.id,
              ) ?? null
            }
            usage={usageFor(countSaves, sheet.product.id, now)}
            busy={sheetBusy}
            onSave={(count, expiry) => saveCount(sheet.product, count, expiry)}
            onPrintTag={() => {
              setSheet(null);
              setTagsFor(sheet.product.id);
            }}
            onClose={() => setSheet(null)}
          />
        ) : (
          <MarkdownSheet
            product={sheet.product}
            currency={currency}
            priceLocked={session.shopRole === "Staff"}
            busy={sheetBusy}
            onSave={(newSell) => void saveMarkdown(sheet.product, newSell, false)}
            onPrint={(newSell) => void saveMarkdown(sheet.product, newSell, true)}
            onClose={() => setSheet(null)}
          />
        )
      ) : null}

      {tab === "today" && settings.helper.enabled && store && role ? (
        <button
          type="button"
          className="helper-ask"
          onClick={() => setHelperOpen(true)}
        >
          Ask
        </button>
      ) : null}

      {helperOpen ? (
        <HelperChat
          onClose={() => setHelperOpen(false)}
          onOpenLearn={() => {
            setHelperOpen(false);
            setLearnOpen(true);
            setTab("settings");
          }}
        />
      ) : null}

      {undo ? (
        <UndoBar
          message={undo.message}
          by={undo.by}
          login={undo.login}
          onUndo={() => void runUndo()}
          onClose={() => setUndo(null)}
        />
      ) : null}

      {launcherOpen ? (
        <div className="launcher" role="dialog" aria-modal="true" aria-label="Launcher">
          <div className="launcher__backdrop" onClick={() => setLauncherOpen(false)} />
          <div className="launcher__panel">
            <div className="launcher__head">
              <h2>Launcher</h2>
              <button type="button" className="icon-btn" onClick={() => setLauncherOpen(false)}>
                Close
              </button>
            </div>
            <input
              className="launcher__search"
              type="search"
              placeholder="Jump to tab, product, action or report"
              value={jumpQuery}
              onChange={(e) => setJumpQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && jumpActiveEntry) {
                  goTo(jumpActiveEntry);
                  setLauncherOpen(false);
                }
              }}
            />
            {jumpQuery.trim() ? (
              <div className="launcher__results">
                {jumpResults.slice(0, 8).map((entry, idx) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={idx === jumpActiveIndex ? "is-active" : ""}
                    onClick={() => {
                      goTo(entry);
                      setLauncherOpen(false);
                    }}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="launcher__tiles" style={{ overflowX: "auto", scrollSnapType: "x mandatory", touchAction: "pan-x" }}>
              {([
                "today",
                "stock",
                "add",
                "planogram",
                "report",
                "progress",
                "team",
                "settings",
              ] as Tab[])
                .filter((id) => visibleTabIds.includes(id))
                .map((id) => {
                  const entry = TABS.find((t) => t.id === id)!;
                  let count: string | null = null;
                  if (id === "today") count = String(tasks.length);
                  if (id === "stock") {
                    const expiring = products.filter((p) => {
                      if (!p.expiry) return false;
                      const days = Math.ceil(
                        (new Date(p.expiry).getTime() - now.getTime()) /
                          (1000 * 60 * 60 * 24),
                      );
                      return days <= 7;
                    }).length;
                    count = String(expiring);
                  }
                  if (id === "add") count = String(products.length);
                  return (
                    <button
                      key={id}
                      type="button"
                      className="launcher__tile"
                      style={{ scrollSnapAlign: "start" }}
                      onClick={() => {
                        setTab(id);
                        setPendingAnchor(null);
                        setLearnOpen(false);
                        if (id !== "add") setEditing(null);
                        setError(null);
                        setNotice(null);
                        setLauncherOpen(false);
                      }}
                    >
                      <entry.Icon />
                      <span>{entry.label}</span>
                      {count !== null ? <b>{count}</b> : null}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      ) : null}

      <footer className="foot">
        <span>
          Data version <b>{LATEST_SCHEMA_VERSION}</b> · checked on read
        </span>
        <span>
          {session.signedIn
            ? "Saved to the shop's cloud"
            : "Demo: data stays in this browser"}
        </span>
      </footer>
    </div>
  );
}