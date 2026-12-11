import { isLowStock } from "@refiner/contract";
import type { ReactNode } from "react";

import type { Product } from "../data/types";
import { dateRule } from "../lib/rules";
import { FreshnessBar } from "./FreshnessStrip";
import type { TodayTask } from "../today/tasks";

type Props = {
  products: Product[];
  now: Date;
  tasks: TodayTask[];
  doneIds: string[];
  showStrip: boolean;
  canEdit: boolean;
  /** "This shift", the three jobs built from the shop's own rows. */
  shift: ReactNode;
  /** The "Saved this week" card, built from this week's counts and markdowns. */
  saved: ReactNode;
  onTick: (task: TodayTask) => void;
  onAct: (task: TodayTask) => void;
  onSeeAll: () => void;
  lesson: ReactNode;
  tip: ReactNode;
};

/**
 * The home screen: the day's numbers, the five most urgent jobs, one lesson and
 * at most one tip. The dashboard's old figures live in the strip at the top.
 */
export function TodayPanel({
  products,
  now,
  tasks,
  doneIds,
  showStrip,
  canEdit,
  shift,
  saved,
  onTick,
  onAct,
  onSeeAll,
  lesson,
  tip,
}: Props) {
  const expiringToday = products.filter(
    (product) => dateRule(product.expiry, now).state === "today",
  ).length;
  const low = products.filter((product) => isLowStock(product.qty)).length;

  return (
    <div className="stack">
      {shift}

      <section className="card" aria-label="Today at a glance">
        <div className="stats stats--today">
          <div className={expiringToday > 0 ? "stat stat--danger" : "stat"}>
            <span className="stat__label">Use by today</span>
            <b>{expiringToday}</b>
            <small>{expiringToday > 0 ? "act before close" : "nothing today"}</small>
          </div>
          <div className={low > 0 ? "stat stat--warn" : "stat"}>
            <span className="stat__label">Low stock</span>
            <b>{low}</b>
            <small>at or below the low number</small>
          </div>
          <div className="stat stat--dark">
            <span className="stat__label">Stock lines</span>
            <b>{products.length}</b>
            <small>{products.reduce((sum, item) => sum + item.qty, 0)} units</small>
          </div>
        </div>

        {showStrip ? (
          products.length > 0 ? (
            <FreshnessBar products={products} now={now} />
          ) : null
        ) : null}
      </section>

      {saved}

      <section className="card">
        <header className="card__head">
          <h2>Needs you now</h2>
          <button type="button" className="link" onClick={onSeeAll}>
            See all
          </button>
        </header>

        {products.length === 0 ? (
          <p className="empty">
            The shelf is empty. Open Add and put your first line on it.
          </p>
        ) : tasks.length === 0 ? (
          <p className="empty">
            Nothing needs you right now. Every date is more than a week away and
            every count is above the low number.
          </p>
        ) : (
          <ul className="tasks">
            {tasks.map((task) => (
              <li key={task.id} className={`task task--${task.tone}`}>
                <label className="task__tick">
                  <input
                    type="checkbox"
                    checked={doneIds.includes(task.id)}
                    onChange={() => onTick(task)}
                    aria-label={`Done: ${task.title}`}
                  />
                </label>
                <div className="task__body">
                  <strong>{task.title}</strong>
                  <small>{task.detail}</small>
                </div>
                {canEdit ? (
                  <button
                    type="button"
                    className="btn btn--small btn--ghost"
                    onClick={() => onAct(task)}
                  >
                    {task.action}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {tasks.length > 0 ? (
          <p className="note">
            Ticking a line puts it away until tomorrow. It does not change the
            shelf.
          </p>
        ) : null}
      </section>

      {lesson}
      {tip}
    </div>
  );
}
