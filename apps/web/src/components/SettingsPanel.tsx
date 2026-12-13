import { useRef, useState, type FormEvent } from "react";
import { LATEST_SCHEMA_VERSION } from "@refiner/contract";

import { LESSONS } from "../content/lessons";
import type { Store } from "../data/types";
import { applyBackup, readBackup, saveBackup } from "../lib/backup";
import { LOCK_CHOICES, lockLine, type LockMinutes } from "../lib/lock";
import { changePassword, passwordMessage } from "../lib/password";
import {
  APP_NAME,
  DENSITY_LABEL,
  MODE_LABEL,
  SCHEME_LABEL,
  TEXT_SIZE_LABEL,
  deviceName,
  withAdded,
  withRemoved,
  type Density,
  type Mode,
  type Scheme,
  type Settings,
  type TextSize,
} from "../settings/settings";

const APP_VERSION = "1.4.0";

type Props = {
  settings: Settings;
  update: (change: (current: Settings) => Settings) => void;
  uid: string;
  mode: "firestore" | "local";
  /** True when the shelf is kept in the shop's cloud database. */
  cloud: boolean;
  store: Store | null;
  /** Saves recorded by the quick count this week, from this device. */
  countsThisWeek: number;
  /** The person's saved name, or "" when it was skipped. */
  personName: string;
  /** The sign-in label: the email, or the demo label. */
  login: string;
  onSaveName: (name: string) => void;
  /** Opens the five-step tour again. */
  onTour: () => void;
  /** True when "Open a lesson" asked for the list to be shown. */
  learnOpen: boolean;
  /** The quiet spell before the phone asks for the password again. */
  lockMinutes: LockMinutes;
  /** Owner and Manager may pick the wait; Staff may only read it. */
  canChangeLock: boolean;
  onLockMinutes: (minutes: LockMinutes) => void;
  onSignOut: () => Promise<void>;
};

function Choice<T extends string>({
  value,
  current,
  label,
  onPick,
}: {
  value: T;
  current: T;
  label: string;
  onPick: (value: T) => void;
}) {
  return (
    <button
      type="button"
      className={value === current ? "choice is-on" : "choice"}
      aria-pressed={value === current}
      onClick={() => onPick(value)}
    >
      {label}
    </button>
  );
}

function Switch({
  on,
  onLabel,
  offLabel,
  onToggle,
  label,
}: {
  on: boolean;
  onLabel: string;
  offLabel: string;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={on ? "switch is-on" : "switch"}
      onClick={onToggle}
    >
      {on ? onLabel : offLabel}
    </button>
  );
}

function ListEditor({
  title,
  values,
  addLabel,
  onAdd,
  onRemove,
}: {
  title: string;
  values: readonly string[];
  addLabel: string;
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
}) {
  const [draft, setDraft] = useState("");

  return (
    <div className="list-block">
      <div className="list-block__head">
        <h3>{title}</h3>
        <span className="muted small">
          {values.length === 1 ? "1 value" : `${String(values.length)} values`}
        </span>
      </div>

      <div className="list-chips">
        {values.length === 0 ? (
          <p className="note">The list is empty. Add a value below.</p>
        ) : (
          values.map((value) => (
            <span className="list-chip" key={value}>
              {value}
              <button
                type="button"
                className="list-chip__cross"
                aria-label={`Remove ${value}`}
                onClick={() => onRemove(value)}
              >
                ×
              </button>
            </span>
          ))
        )}
      </div>

      <form
        className="list-add"
        onSubmit={(event) => {
          event.preventDefault();
          onAdd(draft);
          setDraft("");
        }}
      >
        <input
          value={draft}
          aria-label={addLabel}
          placeholder={addLabel}
          maxLength={40}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button className="btn btn--ghost btn--small" type="submit">
          Add
        </button>
      </form>
    </div>
  );
}

export function SettingsPanel({
  settings,
  update,
  uid,
  mode,
  cloud,
  store,
  countsThisWeek,
  personName,
  login,
  onSaveName,
  onTour,
  learnOpen,
  lockMinutes,
  canChangeLock,
  onLockMinutes,
  onSignOut,
}: Props) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [passwordOk, setPasswordOk] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  /** The one line under the backup buttons: what happened, or what to do. */
  const [backupLine, setBackupLine] = useState<string | null>(null);

  const appearance = settings.appearance;
  const notifications = settings.notifications;
  const shop = settings.shop;

  const setAppearance = <K extends keyof Settings["appearance"]>(
    key: K,
    value: Settings["appearance"][K],
  ) =>
    update((now) => ({
      ...now,
      appearance: { ...now.appearance, [key]: value },
    }));

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordOk(null);
    setPasswordError(null);

    if (next.length < 6) {
      setPasswordError("Use at least six characters for the new password.");
      return;
    }
    if (next !== confirm) {
      setPasswordError("The two new passwords do not match.");
      return;
    }

    setPasswordBusy(true);
    try {
      await changePassword(current, next);
      setPasswordOk("Password changed. Use the new one next time you sign in.");
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (caught) {
      setPasswordError(passwordMessage(caught));
    } finally {
      setPasswordBusy(false);
    }
  }

  const backupFile = useRef<HTMLInputElement>(null);

  function saveBackupFile() {
    setBackupLine(null);
    try {
      saveBackup(shop.name.trim() || store?.name || "shop", new Date());
      setBackupLine("Backup saved. Keep the file somewhere safe.");
    } catch {
      setBackupLine("The backup could not be saved. Try again.");
    }
  }

  async function loadBackupFile(file: File) {
    setBackupLine(null);
    const yes = window.confirm(
      "Load this backup? The shop data on this phone will be replaced.",
    );
    if (!yes) return;

    try {
      const backup = readBackup(await file.text());
      applyBackup(backup);
      setBackupLine("Backup loaded. The app will start again so the shop shows.");
      window.setTimeout(() => window.location.reload(), 1200);
    } catch (caught) {
      setBackupLine(
        caught instanceof Error
          ? caught.message
          : "This file could not be read. Pick another backup file.",
      );
    }
  }

  return (
    <div className="settings stack">
      {/* -------------------------------------------------------- saves */}
      <section className="card group">
        <header className="group__head">
          <h2>Saves</h2>
          <p className="note">
            Every count you save is a check on the shelf. If this number stays
            low, dates are not being kept.
          </p>
        </header>
        <p className="savedline">
          Counts saved this week: <b>{countsThisWeek}</b>
        </p>
      </section>

      {/* ---------------------------------------------------- appearance */}
      <section className="card group">
        <header className="group__head">
          <h2>Appearance</h2>
          <p className="note">
            Your choices save on this device and on your account. Every screen
            changes the moment you pick one.
          </p>
        </header>

        <div className="preview">
          <span className="preview__label">Live preview</span>
          <div className="preview__card">
            <div>
              <b>Clover Full Cream Milk</b>
              <small>1L · 2 days left</small>
            </div>
            <span className="preview__btn">Action</span>
          </div>
        </div>

        <div className="rows">
          <div className="row">
            <div className="row__label">
              <b>Mode</b>
              <small>Light, dark, or the same as your phone.</small>
            </div>
            <div className="choices">
              {(Object.keys(MODE_LABEL) as Mode[]).map((value) => (
                <Choice
                  key={value}
                  value={value}
                  current={appearance.mode}
                  label={MODE_LABEL[value]}
                  onPick={(picked) => setAppearance("mode", picked)}
                />
              ))}
            </div>
          </div>

          <div className="row">
            <div className="row__label">
              <b>Scheme</b>
              <small>Each scheme has a light set and a dark set.</small>
            </div>
            <div className="choices">
              {(Object.keys(SCHEME_LABEL) as Scheme[]).map((value) => (
                <Choice
                  key={value}
                  value={value}
                  current={appearance.scheme}
                  label={SCHEME_LABEL[value]}
                  onPick={(picked) => setAppearance("scheme", picked)}
                />
              ))}
            </div>
          </div>

          <div className="row">
            <div className="row__label">
              <b>Text size</b>
              <small>Bigger words on every screen.</small>
            </div>
            <div className="choices">
              {(Object.keys(TEXT_SIZE_LABEL) as TextSize[]).map((value) => (
                <Choice
                  key={value}
                  value={value}
                  current={appearance.textSize}
                  label={TEXT_SIZE_LABEL[value]}
                  onPick={(picked) => setAppearance("textSize", picked)}
                />
              ))}
            </div>
          </div>

          <div className="row">
            <div className="row__label">
              <b>Row density</b>
              <small>Compact fits more lines on the screen.</small>
            </div>
            <div className="choices">
              {(Object.keys(DENSITY_LABEL) as Density[]).map((value) => (
                <Choice
                  key={value}
                  value={value}
                  current={appearance.density}
                  label={DENSITY_LABEL[value]}
                  onPick={(picked) => setAppearance("density", picked)}
                />
              ))}
            </div>
          </div>

          <div className="row">
            <div className="row__label">
              <b>Photos on rows</b>
              <small>Show a product photo when the line has one.</small>
            </div>
            <Switch
              label="Photos on rows"
              on={appearance.photos}
              onLabel="On"
              offLabel="Off"
              onToggle={() => setAppearance("photos", !appearance.photos)}
            />
          </div>

          <div className="row">
            <div className="row__label">
              <b>Freshness strip</b>
              <small>One bar on the dashboard: red, amber and green counts.</small>
            </div>
            <Switch
              label="Freshness strip on the dashboard"
              on={appearance.freshnessStrip}
              onLabel="On"
              offLabel="Off"
              onToggle={() =>
                setAppearance("freshnessStrip", !appearance.freshnessStrip)
              }
            />
          </div>

          <div className="row">
            <div className="row__label">
              <b>Motion</b>
              <small>Quiet movement only: panels slide in, lists settle.</small>
            </div>
            <Switch
              label="Motion"
              on={appearance.motion}
              onLabel="On"
              offLabel="Off"
              onToggle={() => setAppearance("motion", !appearance.motion)}
            />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- lists */}
      <section className="card group">
        <header className="group__head">
          <h2>Lists</h2>
          <p className="note">
            The sizes and categories the product form offers. A new value goes
            to the end of its list, and stays on this device.
          </p>
        </header>

        <ListEditor
          title="Sizes"
          values={settings.lists.sizes}
          addLabel="New size"
          onAdd={(value) =>
            update((now) => ({
              ...now,
              lists: { ...now.lists, sizes: withAdded(now.lists.sizes, value) },
            }))
          }
          onRemove={(value) =>
            update((now) => ({
              ...now,
              lists: {
                ...now.lists,
                sizes: withRemoved(now.lists.sizes, value),
              },
            }))
          }
        />

        <ListEditor
          title="Categories"
          values={settings.lists.categories}
          addLabel="New category"
          onAdd={(value) =>
            update((now) => ({
              ...now,
              lists: {
                ...now.lists,
                categories: withAdded(now.lists.categories, value),
              },
            }))
          }
          onRemove={(value) =>
            update((now) => ({
              ...now,
              lists: {
                ...now.lists,
                categories: withRemoved(now.lists.categories, value),
              },
            }))
          }
        />
      </section>

      {/* ------------------------------------------------- notifications */}
      <section className="card group">
        <header className="group__head">
          <h2>Notifications</h2>
          <p className="note">
            These choices are saved now. Reminders are not sent yet.
          </p>
        </header>

        <div className="rows">
          <div className="row">
            <div className="row__label">
              <b>Use by date warnings</b>
              <small>A warning when a line comes close to its date.</small>
            </div>
            <Switch
              label="Use by date warnings"
              on={notifications.expiryWarnings}
              onLabel="On"
              offLabel="Off"
              onToggle={() =>
                update((now) => ({
                  ...now,
                  notifications: {
                    ...now.notifications,
                    expiryWarnings: !now.notifications.expiryWarnings,
                  },
                }))
              }
            />
          </div>

          <div className="row">
            <div className="row__label">
              <b>Tips</b>
              <small>One short card on Today, built from your own shelf.</small>
            </div>
            <Switch
              label="Tips"
              on={notifications.tips}
              onLabel="On"
              offLabel="Off"
              onToggle={() =>
                update((now) => ({
                  ...now,
                  notifications: {
                    ...now.notifications,
                    tips: !now.notifications.tips,
                  },
                }))
              }
            />
          </div>

          <div className="row">
            <div className="row__label">
              <b>Daily reminder time</b>
              <small>The time you want the shelf check.</small>
            </div>
            <input
              type="time"
              aria-label="Daily reminder time"
              value={notifications.reminderTime}
              onChange={(event) =>
                update((now) => ({
                  ...now,
                  notifications: {
                    ...now.notifications,
                    reminderTime: event.target.value,
                  },
                }))
              }
            />
          </div>

          <div className="row">
            <div className="row__label">
              <b>Quiet hours</b>
              <small>No reminders between these times.</small>
            </div>
            <div className="choices">
              <input
                type="time"
                aria-label="Quiet hours from"
                value={notifications.quietFrom}
                onChange={(event) =>
                  update((now) => ({
                    ...now,
                    notifications: {
                      ...now.notifications,
                      quietFrom: event.target.value,
                    },
                  }))
                }
              />
              <input
                type="time"
                aria-label="Quiet hours to"
                value={notifications.quietTo}
                onChange={(event) =>
                  update((now) => ({
                    ...now,
                    notifications: {
                      ...now.notifications,
                      quietTo: event.target.value,
                    },
                  }))
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- learn */}
      <section className="card group">
        <header className="group__head">
          <h2>Learn</h2>
          <p className="note">
            One lesson on Today. A new one every three hours, and none twice in
            the same day.
          </p>
        </header>

        <div className="rows">
          <div className="row">
            <div className="row__label">
              <b>Lessons</b>
              <small>
                {LESSONS.length} lessons in the file. Off hides the card and
                stops the day's slots.
              </small>
            </div>
            <Switch
              label="Lessons"
              on={settings.learn.enabled}
              onLabel="On"
              offLabel="Off"
              onToggle={() =>
                update((now) => ({
                  ...now,
                  learn: { ...now.learn, enabled: !now.learn.enabled },
                }))
              }
            />
          </div>
        </div>

        <details className="learn-list" open={learnOpen || undefined}>

          <summary>List all {LESSONS.length} lessons</summary>
          <ul>
            {LESSONS.map((entry) => (
              <li key={entry.id}>
                <b>{entry.title}</b>
                <small>
                  {entry.theme} · {entry.where}
                </small>
                <p>{entry.lesson}</p>
              </li>
            ))}
          </ul>
        </details>
      </section>

      {/* --------------------------------------------------------- helper */}
      <section className="card group">
        <header className="group__head">
          <h2>Helper</h2>
          <p className="note">
            A chat on Today that answers questions about this app. It sends
            your typed question to a free service, and nothing else.
          </p>
        </header>

        <div className="rows">
          <div className="row">
            <div className="row__label">
              <b>Ask button</b>
              <small>
                Off hides the button on Today. No account, no card, no key.
              </small>
            </div>
            <Switch
              label="Ask button"
              on={settings.helper.enabled}
              onLabel="On"
              offLabel="Off"
              onToggle={() =>
                update((now) => ({
                  ...now,
                  helper: { ...now.helper, enabled: !now.helper.enabled },
                }))
              }
            />
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- account */}
      <section className="card group">
        <header className="group__head">
          <h2>Account</h2>
          <p className="note">
            You are on {deviceName()}. Signed in as {login.trim() || "Local demo"}.
          </p>
          <p className="savedline">
            This shop: <b>{cloud ? "in the cloud" : "on this phone"}</b>
          </p>

          <div className="row">
            <div className="row__label">
              <b>Password lock</b>
              <small>{lockLine(lockMinutes)}</small>
            </div>
            {canChangeLock ? (
              <div className="choices">
                {LOCK_CHOICES.map((minutes) => (
                  <Choice
                    key={minutes}
                    value={String(minutes)}
                    current={String(lockMinutes)}
                    label={`${String(minutes)} min`}
                    onPick={() => onLockMinutes(minutes)}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </header>

        {mode === "firestore" ? (
          <form className="rows" onSubmit={submitPassword}>
            <div className="row">
              <div className="row__label">
                <b>Change password</b>
                <small>Your current password, then the new one twice.</small>
              </div>
            </div>
            <div className="row">
              <label className="field grow">
                <span>Current password</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={current}
                  onChange={(event) => setCurrent(event.target.value)}
                />
              </label>
              <label className="field grow">
                <span>New password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={next}
                  onChange={(event) => setNext(event.target.value)}
                />
              </label>
              <label className="field grow">
                <span>Repeat new password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              </label>
            </div>
            {passwordError ? (
              <p className="alert alert--error">{passwordError}</p>
            ) : null}
            {passwordOk ? <p className="alert alert--ok">{passwordOk}</p> : null}
            <button
              className="btn btn--primary"
              type="submit"
              disabled={passwordBusy}
            >
              {passwordBusy ? "Changing…" : "Change password"}
            </button>
          </form>
        ) : (
          <p className="alert alert--soft">
            The password belongs to the sign-in service. The demo has none.
          </p>
        )}

        <div className="row">
          <div className="row__label">
            <b>Sign out</b>
            <small>Leave this device signed in? Signing out ends it here.</small>
          </div>
          <button
            className="btn btn--ghost"
            type="button"
            onClick={() => void onSignOut()}
          >
            Sign out
          </button>
        </div>
      </section>

      {/* ----------------------------------------------------------- shop */}
      <section className="card group">
        <header className="group__head">
          <h2>Shop</h2>
          <p className="note">
            These are the values the app uses now, not a copy of them.
          </p>
        </header>

        <div className="rows">
          <div className="row">
            <label className="field grow">
              <span>Shop name</span>
              <input
                value={shop.name}
                placeholder={store?.name ?? "Sediba Express"}
                maxLength={80}
                onChange={(event) =>
                  update((now) => ({
                    ...now,
                    shop: { ...now.shop, name: event.target.value },
                  }))
                }
              />
            </label>
          </div>

          <div className="row">
            <label className="field">
              <span>Money</span>
              <input
                value={shop.currency}
                placeholder={store?.currency ?? "ZAR"}
                maxLength={3}
                size={4}
                onChange={(event) =>
                  update((now) => ({
                    ...now,
                    shop: {
                      ...now.shop,
                      currency: event.target.value.toUpperCase(),
                    },
                  }))
                }
              />
            </label>
            <label className="field grow">
              <span>Address for receipts</span>
              <input
                value={shop.address}
                placeholder="12 Main Road, Sediba"
                maxLength={120}
                onChange={(event) =>
                  update((now) => ({
                    ...now,
                    shop: { ...now.shop, address: event.target.value },
                  }))
                }
              />
            </label>
          </div>

          <div className="row">
            <label className="field">
              <span>Low stock number</span>
              <input
                type="number"
                min={0}
                step={1}
                value={shop.lowStockUnits}
                onChange={(event) =>
                  update((now) => ({
                    ...now,
                    shop: {
                      ...now.shop,
                      lowStockUnits: Number(event.target.value),
                    },
                  }))
                }
              />
            </label>
            <label className="field">
              <span>Urgent days</span>
              <input
                type="number"
                min={0}
                step={1}
                value={shop.urgentDays}
                onChange={(event) =>
                  update((now) => ({
                    ...now,
                    shop: {
                      ...now.shop,
                      urgentDays: Number(event.target.value),
                    },
                  }))
                }
              />
            </label>
          </div>


          <div className="help">
            <b>Help</b>
            <span>
              Add: scan or type the barcode, then fill in the name, quantity and
              date. A barcode already on the shelf offers a merge.
            </span>
            <span>
              Stock: search, filter and sort. Edit opens the line. Delete puts it
              back with Undo.
            </span>
            <span>
              Report: copy the text for WhatsApp, or export a file.
            </span>
            <span>
              Team: paste the person's sign-in code to give them access, then
              pick their role.
            </span>
          </div>

          <div className="version">
            <span>
              {APP_NAME} · version {APP_VERSION}
            </span>
            <span>data generation {LATEST_SCHEMA_VERSION}</span>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- backup */}
      {mode === "local" ? (
        <section className="card group">
          <header className="group__head">
            <h2>Backup</h2>
            <p className="note">
              The shop data is saved on this phone. Keep a copy in case the
              phone is lost or cleaned.
            </p>
          </header>

          <div className="row">
            <div className="row__label">
              <b>Save a copy</b>
              <small>One file with the stock, the counts, the plan and the settings.</small>
            </div>
            <button className="btn btn--ghost" type="button" onClick={saveBackupFile}>
              Save backup
            </button>
          </div>

          <div className="row">
            <div className="row__label">
              <b>Load a copy</b>
              <small>Put a saved file back on this phone. It asks first.</small>
            </div>
            <button
              className="btn btn--ghost"
              type="button"
              onClick={() => backupFile.current?.click()}
            >
              Load backup
            </button>
            <input
              ref={backupFile}
              type="file"
              accept=".json,application/json"
              style={{ display: "none" }}
              aria-label="Backup file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void loadBackupFile(file);
              }}
            />
          </div>

          {backupLine ? (
            <p className="note" role="status">
              {backupLine}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* ------------------------------------------------------------ tour */}
      <section className="card group">
        <header className="group__head">
          <h2>Tour</h2>
          <p className="note">Five short steps about the tabs.</p>
        </header>
        <div className="row">
          <div className="row__label">
            <b>Show the tour again</b>
            <small>One line for each tab. Nothing changes on the shelf.</small>
          </div>
          <button className="btn btn--ghost" type="button" onClick={onTour}>
            Show tour
          </button>
        </div>
      </section>

      {/* ---------------------------------------------------------- people */}
      <section className="card group">
        <header className="group__head">
          <h2>People</h2>
          <p className="note">This name shows on every check and count.</p>
        </header>

        <div className="rows">
          <div className="row">
            <div className="row__label">
              <b>Your name</b>
              <small>{personName.trim() || "Not set yet"}</small>
            </div>
            {editingName ? (
              <form
                className="name-edit"
                onSubmit={(event) => {
                  event.preventDefault();
                  onSaveName(draftName);
                  setEditingName(false);
                }}
              >
                <input
                  value={draftName}
                  aria-label="Your name"
                  placeholder="Katlego"
                  maxLength={40}
                  autoFocus
                  onChange={(event) => setDraftName(event.target.value)}
                />
                <button className="btn btn--primary btn--small" type="submit">
                  Save
                </button>
                <button
                  className="btn btn--ghost btn--small"
                  type="button"
                  onClick={() => setEditingName(false)}
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                className="btn btn--ghost btn--small"
                type="button"
                onClick={() => {
                  setDraftName(personName);
                  setEditingName(true);
                }}
              >
                Edit
              </button>
            )}
          </div>

          <div className="row">
            <div className="row__label">
              <b>Signed in as</b>
              <small>{login.trim() || "Local demo"}</small>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
