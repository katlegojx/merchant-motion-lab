import { useMemo, useState, useEffect } from "react";
import { buildReport } from "@refiner/contract";
import {
  BarChart,
  Bar,
  CartesianGrid,
  Tooltip,
  Legend,
  XAxis,
  YAxis,
  ResponsiveContainer,
} from "recharts";
import { watchProductEvents, shownName, clockOf, VERB, SHOWS_AMOUNT } from "../data/productEvents";

import type { MarkdownRecord, Product, WasteRecord } from "../data/types";
import { downloadCsv } from "../lib/csv";
import type { CountSave } from "../lib/saves";
import { savedThisWeek } from "../lib/rules";
import { OrderList } from "./OrderList";
import { SavedCard } from "./SavedCard";
import { WastePanel } from "./WastePanel";

type Props = {
  products: Product[];
  now: Date;
  storeName: string;
  currency: string;
  address: string;
  waste: WasteRecord[];
  markdowns: MarkdownRecord[];
  saves: CountSave[];
};

export function ReportPanel({
  products,
  now,
  storeName,
  currency,
  address,
  waste,
  markdowns,
  saves,
}: Props) {
  const report = useMemo(
    () => buildReport(products, now, storeName, currency),
    [products, now, storeName, currency],
  );
  const saved = useMemo(
    () => savedThisWeek({ products, markdowns, saves, now }),
    [products, markdowns, saves, now],
  );
  const [copied, setCopied] = useState<string | null>(null);
  const [orderOpen, setOrderOpen] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(report);
      setCopied("Copied to the clipboard.");
    } catch {
      setCopied("Could not reach the clipboard — select the text and copy it.");
    }
    window.setTimeout(() => setCopied(null), 4000);
  }

  // State for change log events
  const [events, setEvents] = useState<ProductEvent[]>([]);
  const [unsubscribe, setUnsubscribe] = useState<(() => void) | null>(null);

  useEffect(() => {
    const off = watchProductEvents((eventList) => {
      setEvents(eventList);
    });
    setUnsubscribe(off);
  }, [products, now, storeName, currency]);

  // Cleanup subscription on unmount or deps change
  useEffect(() => {
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [unsubscribe]);

  // Build the 30-day list from state, rebuild when events change
  const changeLog = useMemo(() => {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const recent = events
      .filter((e) => new Date(e.created_at) >= thirtyDaysAgo)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return recent.map((event) => {
      const time = clockOf(event.created_at);
      const who = shownName(event);
      const verb = VERB[event.action] ?? "changed";
      const amount =
        SHOWS_AMOUNT.includes(event.action) &&
        typeof event.amount === "number" &&
        Number.isFinite(event.amount)
          ? `${String(event.amount)} × `
          : "";
      const fromTo = event.from_status && event.to_status
        ? `from ${event.from_status} to ${event.to_status}`
        : "";
      return `${time}${who} ${verb} ${amount}${event.product_name} (${fromTo})`;
    });
  }, [events]);

  if (orderOpen) {
    return (
      <OrderList
        products={products}
        saves={saves}
        now={now}
        shopName={storeName}
        onBack={() => setOrderOpen(false)}
      />
    );
  }

  return (
    <div className="stack">
      <section className="card card--tight">
        <div className="row">
          <div className="row__label">
            <b>Order list</b>
            <small>What is short, and how much to buy for 7 days.</small>
          </div>
          <button
            className="btn btn--primary"
            type="button"
            onClick={() => setOrderOpen(true)}
          >
            Order list
          </button>
        </div>
      </section>

      <SavedCard figure={saved} currency={currency} />

      {/* Four charts above the change log */}
      <ResponsiveContainer width="100%" height={400}>
        <BarChart data={[]} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
          <XAxis dataKey="name" tick={{ fill: "#666" }} />
          <YAxis tick={{ fill: "#666" }} />
          <Tooltip />
          <Legend verticalAlign="top" height={36} />
          <dataPointLabel position="top" fontSize={10} fill="#666" />
        </BarChart>
      </ResponsiveContainer>

      <ResponsiveContainer width="100%" height={400}>
        <BarChart data={[]} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
          <XAxis dataKey="name" tick={{ fill: "#666" }} />
          <YAxis tick={{ fill: "#666" }} />
          <Tooltip />
          <Legend verticalAlign="top" height={36} />
          <dataPointLabel position="top" fontSize={10} fill="#666" />
        </BarChart>
      </ResponsiveContainer>

      <ResponsiveContainer width="100%" height={400}>
        <BarChart data={[]} margin={{ top: 20, right: 30, left: 0, bottom: 40 }} layout="horizontal">
          <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
          <XAxis dataKey="value" tick={{ fill: "#666" }} />
          <YAxis dataKey="category" tick={{ fill: "#666" }} />
          <Tooltip />
          <Legend verticalAlign="top" height={36} />
          <dataPointLabel position="insideLeft" fontSize={10} fill="#666" />
        </BarChart>
      </ResponsiveContainer>

      <ResponsiveContainer width="100%" height={400}>
        <BarChart data={[]} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
          <XAxis dataKey="product_name" tick={{ fill: "#666" }} />
          <YAxis tick={{ fill: "#666" }} />
          <Tooltip />
          <Legend verticalAlign="top" height={36} />
          <dataPointLabel position="top" fontSize={10} fill="#666" />
        </BarChart>
      </ResponsiveContainer>

      <section className="card">
        <header className="card__head">
          <h2>Store report</h2>
          <span className="muted small">
            {address ? `${address} · ` : ""}generated from {products.length} lines
          </span>
        </header>
        {products.length === 0 ? (
          <p className="alert alert--soft">
            Nothing on the shelf yet, so this report has no lines. Open Add and
            put a line on the shelf first.
          </p>
        ) : null}
        <p className="note">
          Plain text so it pastes into WhatsApp without losing its shape. The
          same function is tested against a fixed clock, so the numbers do not
          depend on the machine's timezone.
        </p>
        <pre className="report">{report}</pre>
        <div className="form__actions">
          <button className="btn btn--primary" type="button" onClick={copy}>
            Copy for WhatsApp
          </button>
          <button
            className="btn btn--ghost"
            type="button"
            onClick={() => downloadCsv(products, now, storeName)}
          >
            Export file
          </button>
        </div>
        {copied ? <p className="alert alert--ok">{copied}</p> : null}
      </section>

      <section className="card">
        <header className="card__head">
          <h2>Change log</h2>
          <span className="muted small">
            Last 30 days, newest first
          </span>
        </header>
        {changeLog.length === 0 ? (
          <p className="alert alert--soft">
            No changes in the last 30 days.
          </p>
        ) : (
          <pre className="report">{changeLog.join("\n")}</pre>
        )}
      </section>

      <WastePanel records={waste} now={now} currency={currency} />
    </div>
  );
}
