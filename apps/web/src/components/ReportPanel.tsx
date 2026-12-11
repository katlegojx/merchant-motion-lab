import { useMemo, useState } from "react";
import { buildReport } from "@refiner/contract";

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

      <section className="card">
        <header className="card__head">
          <h2>Manager report</h2>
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
            Export CSV
          </button>
        </div>
        {copied ? <p className="alert alert--ok">{copied}</p> : null}
      </section>

      <WastePanel records={waste} now={now} currency={currency} />
    </div>
  );
}
