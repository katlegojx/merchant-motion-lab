import { useEffect, useState, type ReactNode } from "react";

import type { MarkdownRecord, Product } from "../data/types";
import type { TodayTask } from "../today/tasks";
import { ShelfSpine } from "./ShelfSpine";
import { motion } from "motion/react";

type Props = {
  products: Product[];
  now: Date;
  tasks: TodayTask[];
  doneIds: string[];
  showStrip: boolean;
  canEdit: boolean;
  currency: string;
  markdowns: MarkdownRecord[];
  shift: ReactNode;
  saved: ReactNode;
  onTick: (task: TodayTask) => void;
  onAct: (task: TodayTask) => void;
  onSeeAll: () => void;
  onCount: (product: Product) => void;
  lesson: ReactNode;
  tip: ReactNode;
};

function useCountUp(target: number, duration = 600): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const from = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      setValue(Math.round(from + (target - from) * p));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

export function TodayPanel({
  products,
  now,
  tasks,
  doneIds,
  showStrip,
  canEdit,
  currency,
  markdowns,
  shift,
  saved,
  onTick,
  onAct,
  onSeeAll,
  onCount,
  lesson,
  tip,
}: Props) {
  const [pick, setPick] = useState<number | null>(null);

  const totalLines = products.length;
  const expiring2 = products.filter((p) => {
    if (!p.expiry) return false;
    const days = Math.ceil(
      (new Date(p.expiry).getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
    );
    return days <= 2;
  }).length;
  const expiring7 = products.filter((p) => {
    if (!p.expiry) return false;
    const days = Math.ceil(
      (new Date(p.expiry).getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
    );
    return days <= 7;
  }).length;
  const lowStock = products.filter((p) => p.qty <= 2).length;

  const k1 = useCountUp(totalLines);
  const k2 = useCountUp(expiring2);
  const k3 = useCountUp(expiring7);
  const k4 = useCountUp(tasks.length);

  // 14-day expiry counts
  const dayCounts: number[] = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    return products.filter((p) => p.expiry && p.expiry.slice(0, 10) === key).length;
  });
  const maxDay = Math.max(1, ...dayCounts);

  return (
    <div className="stack">
      <motion.div
        className="kpi-grid"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className="kpi-card">
          <span className="kpi-card__label">Lines</span>
          <b className="kpi-card__value">{k1}</b>
        </div>
        <div className="kpi-card kpi-card--danger">
          <span className="kpi-card__label">Expiring 2d</span>
          <b className="kpi-card__value">{k2}</b>
        </div>
        <div className="kpi-card kpi-card--warn">
          <span className="kpi-card__label">Expiring 7d</span>
          <b className="kpi-card__value">{k3}</b>
        </div>
        <div className="kpi-card">
          <span className="kpi-card__label">Tasks</span>
          <b className="kpi-card__value">{k4}</b>
        </div>
      </motion.div>

      <div className="expiry-bar" aria-label="14-day expiry">
        {dayCounts.map((c, i) => {
          const daysLeft = i;
          const tone = daysLeft <= 2 ? "danger" : daysLeft <= 7 ? "warn" : "ok";
          const h = Math.round((c / maxDay) * 100);
          return (
            <div
              key={i}
              className="expiry-bar__col"
              title={`${c} lines`}
            >
              <div
                className={`expiry-bar__fill expiry-bar__fill--${tone}`}
                style={{ height: `${h}%` }}
              />
            </div>
          );
        })}
      </div>

      {shift}

      <ShelfSpine
        products={products}
        now={now}
        tasks={tasks}
        doneIds={doneIds}
        showStrip={showStrip}
        canEdit={canEdit}
        currency={currency}
        markdowns={markdowns}
        pick={pick}
        onPick={setPick}
        onTick={onTick}
        onAct={onAct}
        onCount={onCount}
        onSeeAll={onSeeAll}
      />

      {saved}
      {lesson}
      {tip}
    </div>
  );
}