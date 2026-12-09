import { useEffect, useMemo, useState, type ReactElement } from "react";
import { signOut } from "firebase/auth";
import {
  LATEST_SCHEMA_VERSION,
  ROLE_LABEL,
  can,
  roleFor,
  type MemberRole,
  type ProductInput,
} from "@refiner/contract";

import { AuthScreen } from "./components/AuthScreen";
import { Dashboard } from "./components/Dashboard";
import { FreshnessStrip } from "./components/FreshnessStrip";
import {
  AddIcon,
  DashboardIcon,
  ReportIcon,
  SettingsIcon,
  StockIcon,
  TeamIcon,
} from "./components/icons";
import { ProductForm } from "./components/ProductForm";
import { ReportPanel } from "./components/ReportPanel";
import { SettingsPanel } from "./components/SettingsPanel";
import { StockTable } from "./components/StockTable";
import { StoreSetup } from "./components/StoreSetup";
import { TeamPanel } from "./components/TeamPanel";
import { createFirestoreRepository } from "./data/firestore";
import { createLocalRepository } from "./data/local";
import type {
  Member,
  Product,
  ShopRepository,
  Store,
} from "./data/types";
import { mergeInput } from "./lib/duplicates";
import { friendlyError } from "./lib/errors";
import { getFirebase } from "./lib/firebase";
import { APP_NAME, applyShopPolicy } from "./settings/settings";
import { useSettings } from "./settings/useSettings";

export type Session = {
  uid: string;
  label: string;
  mode: "firestore" | "local";
};

type Tab = "dashboard" | "stock" | "add" | "report" | "team" | "settings";

const TABS: {
  id: Tab;
  label: string;
  Icon: (props: { size?: number }) => ReactElement;
}[] = [
  { id: "dashboard", label: "Dashboard", Icon: DashboardIcon },
  { id: "stock", label: "Stock", Icon: StockIcon },
  { id: "add", label: "Add", Icon: AddIcon },
  { id: "report", label: "Report", Icon: ReportIcon },
  { id: "team", label: "Team", Icon: TeamIcon },
  { id: "settings", label: "Settings", Icon: SettingsIcon },
];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [stores, setStores] = useState<Store[] | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [tab, setTab] = useState<Tab>("dashboard");
  const [editing, setEditing] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [now, setNow] = useState(() => new Date());

  // The look and the shop numbers work before sign-in, from the device copy.
  const { settings, update } = useSettings(session?.uid ?? null);
  const shopName = settings.shop.name.trim() || store?.name || "Your shop";
  const currency = settings.shop.currency.trim() || store?.currency || "ZAR";
  const markLetter = (shopName.trim()[0] ?? "M").toUpperCase();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const repository = useMemo<ShopRepository | null>(() => {
    if (!session) return null;
    return session.mode === "firestore"
      ? createFirestoreRepository()
      : createLocalRepository();
  }, [session]);

  /* ------------------------------------------------------------ stores */

  useEffect(() => {
    if (!repository || !session) return;

    let cancelled = false;
    setStores(null);

    repository
      .listStores(session.uid)
      .then((list) => {
        if (cancelled) return;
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
        setError(friendlyError(caught));
      });

    return () => {
      cancelled = true;
    };
  }, [repository, session]);

  /* ------------------------------------------------- live store data */

  useEffect(() => {
    if (!repository || !storeId) {
      setStore(null);
      setMembers([]);
      setProducts([]);
      return;
    }

    setEditing(null);
    const offStore = repository.watchStore(storeId, setStore, (caught) =>
      setError(friendlyError(caught)),
    );
    const offMembers = repository.watchMembers(
      storeId,
      setMembers,
      (caught) => setError(friendlyError(caught)),
    );
    const offProducts = repository.watchProducts(
      storeId,
      setProducts,
      (caught) => setError(friendlyError(caught)),
    );

    return () => {
      offStore();
      offMembers();
      offProducts();
    };
  }, [repository, storeId]);

  const role = store && session ? roleFor(store, session.uid, members) : null;

  // A role change (or a removal) must not leave someone on a screen they can
  // no longer act on.
  useEffect(() => {
    if (tab === "add" && !can(role, "writeStock")) setTab("dashboard");
    if (tab === "team" && !can(role, "manageTeam")) setTab("dashboard");
  }, [role, tab]);

  // The shop's numbers are written into the live policy that every screen reads.
  useEffect(() => {
    applyShopPolicy(settings.shop);
  }, [settings.shop]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /* ---------------------------------------------------------- actions */

  async function createStore(name: string) {
    if (!repository || !session) return;
    setCreating(true);
    setError(null);
    try {
      const created = await repository.createStore(session.uid, name);
      setStores((current) => [...(current ?? []), created]);
      setStoreId(created.id);
      setTab("dashboard");
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setCreating(false);
    }
  }

  async function saveProduct(input: ProductInput) {
    if (!repository || !session || !storeId) return;

    if (editing) {
      await repository.updateProduct(storeId, editing, input);
      setNotice(`Updated ${input.name.trim()}.`);
    } else {
      await repository.createProduct(storeId, session.uid, input);
      setNotice(`Added ${input.name.trim()}.`);
    }

    setEditing(null);
    setTab("stock");
  }

  /**
   * Same barcode, second delivery: add the quantity to the saved line instead
   * of leaving two rows for one product on the shelf.
   */
  async function mergeProduct(existing: Product, input: ProductInput) {
    if (!repository || !storeId) throw new Error("No store is open.");
    const merged = mergeInput(existing, input);
    await repository.updateProduct(storeId, existing, merged);
    setNotice(
      `Merged ${String(merged.qty - existing.qty)} into ${existing.name} (${String(merged.qty)} in stock).`,
    );
    setEditing(null);
    setTab("stock");
  }

  async function removeProduct(product: Product) {
    if (!repository || !storeId) return;
    if (!window.confirm(`Delete "${product.name}" from stock?`)) return;
    try {
      await repository.removeProduct(storeId, product);
      setNotice(`Deleted ${product.name}.`);
    } catch (caught) {
      setError(friendlyError(caught));
    }
  }

  async function addMember(uid: string, memberRole: MemberRole) {
    if (!repository || !storeId || !session) return;
    await repository.addMember(storeId, uid, memberRole, session.uid);
    setNotice(`Added ${uid} as ${memberRole}.`);
  }

  async function changeMemberRole(member: Member, memberRole: MemberRole) {
    if (!repository || !storeId) return;
    try {
      await repository.setMemberRole(storeId, member, memberRole);
      setNotice(`${member.uid} is now ${memberRole}.`);
    } catch (caught) {
      // The team panel puts a plain sentence under the list; no second copy here.
      throw caught;
    }
  }

  async function removeMember(member: Member) {
    if (!repository || !storeId) return;
    if (!window.confirm(`Remove ${member.uid} from this store?`)) return;
    try {
      await repository.removeMember(storeId, member);
      setNotice(`Removed ${member.uid}.`);
    } catch (caught) {
      throw caught;
    }
  }

  async function endSession() {
    if (session?.mode === "firestore") {
      try {
        await signOut(getFirebase().auth);
      } catch {
        // The token expires on its own; the UI is already leaving.
      }
    }
    setSession(null);
    setStores(null);
    setStoreId(null);
    setStore(null);
    setMembers([]);
    setProducts([]);
    setEditing(null);
    setTab("dashboard");
    setNotice(null);
    setError(null);
  }

  /* ----------------------------------------------------------- render */

  if (!session) {
    return (
      <AuthScreen
        onSession={(next) => {
          setSession(next);
          setTab("dashboard");
        }}
      />
    );
  }

  const visibleTabs = TABS.filter((entry) => {
    if (entry.id === "add") return can(role, "writeStock");
    if (entry.id === "team") return can(role, "manageTeam");
    return true;
  });

  const noStoresYet = stores !== null && stores.length === 0;

  return (
    <div className="shell">
      <header className="topbar">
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
                : "Stock & expiry control"}
            </p>
          </div>
        </div>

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
          <span
            className={
              session.mode === "firestore" ? "tag tag--live" : "tag tag--local"
            }
          >
            {session.mode === "firestore" ? "Firestore" : "Local demo"}
          </span>
          <button className="btn btn--small btn--ghost" onClick={endSession}>
            Sign out
          </button>
        </div>
      </header>

      {!noStoresYet ? (
        <nav className="nav" aria-label="Sections">
          {visibleTabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={tab === entry.id ? "nav__item is-active" : "nav__item"}
              aria-current={tab === entry.id ? "page" : undefined}
              onClick={(event) => {
                setTab(entry.id);
                if (entry.id !== "add") setEditing(null);
                // A message about the screen you left is noise on the next one.
                setError(null);
                setNotice(null);
                // Six tabs do not fit a phone; keep the chosen one in view.
                event.currentTarget.scrollIntoView({
                  inline: "center",
                  block: "nearest",
                });
              }}
            >
              <entry.Icon />
              {entry.label}
            </button>
          ))}
        </nav>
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

        {stores === null ? <p className="empty">Loading your stores…</p> : null}

        {noStoresYet ? (
          <StoreSetup label={session.label} onCreate={createStore} busy={creating} />
        ) : null}

        {store && role === null ? (
          <p className="alert alert--error">
            You no longer have access to this store. Switch to another one, or
            ask the owner to add you back.
          </p>
        ) : null}

        {store && role !== null ? (
          <>
            {tab === "dashboard" ? (
              <>
                {settings.appearance.freshnessStrip ? (
                  <FreshnessStrip products={products} now={now} />
                ) : null}
                <Dashboard
                  products={products}
                  now={now}
                  currency={currency}
                  canEdit={can(role, "writeStock")}
                  onEdit={(product) => {
                    setEditing(product);
                    setTab("add");
                  }}
                />
              </>
            ) : null}

            {tab === "stock" ? (
              <StockTable
                products={products}
                now={now}
                currency={currency}
                canEdit={can(role, "writeStock")}
                canDelete={can(role, "deleteStock")}
                onEdit={(product) => {
                  setEditing(product);
                  setTab("add");
                }}
                onDelete={removeProduct}
              />
            ) : null}

            {tab === "add" ? (
              <ProductForm
                editing={editing}
                products={products}
                currency={currency}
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
              />
            ) : null}

            {tab === "team" ? (
              <TeamPanel
                ownerId={store.ownerId}
                me={session.uid}
                members={members}
                error={null}
                onAdd={addMember}
                onRole={changeMemberRole}
                onRemove={removeMember}
              />
            ) : null}

            {tab === "settings" ? (
              <SettingsPanel
                settings={settings}
                update={update}
                uid={session.uid}
                mode={session.mode}
                store={store}
                products={products}
                onSignOut={endSession}
              />
            ) : null}
          </>
        ) : null}
      </main>

      <footer className="foot">
        <span>
          Generation <b>{LATEST_SCHEMA_VERSION}</b> · validated on read
        </span>
        <span>
          {session.mode === "firestore"
            ? "Enforced by firestore.rules"
            : "Local demo: data stays in this browser"}
        </span>
      </footer>
    </div>
  );
}
