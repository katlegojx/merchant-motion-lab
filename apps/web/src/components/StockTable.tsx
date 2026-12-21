import { useEffect, useMemo, useState } from "react";

import { isInAttentionWindow, isLowStock, shelfPolicy } from "@refiner/contract";
import { motion } from "motion/react";

import type { MarkdownRecord, Product } from "../data/types";
import { isDateMissing } from "../lib/dates";
import { usageFor } from "../lib/order";
import { dateRule } from "../lib/rules";
import type { CountSave } from "../lib/saves";
import { formatMoney, shortDate } from "../lib/format";
import { hasNoPrice } from "../data/cloudProducts";
import { ProductRow } from "./ProductRow";
import { Sheet } from "./Sheet";
import "../stock.css";

type Props = {
  products: Product[];
  now: Date;
  currency: string;
  canEdit: boolean;
  canDelete: boolean;
  markdowns: MarkdownRecord[];
  /** The count saves on this phone, read for the order hint. */
  saves: CountSave[];
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
  onPull: (product: Product) => void;
  onMarkdown: (product: Product) => void;
  /** A tap on the row opens the quick count panel. */
  onCount: (product: Product) => void;
  /** Opens the print view for every marked-down line. */
  onTags: () => void;
  /** A filter chosen elsewhere (Today's "See all"), stamped so a repeat works. */
  preset?: { filter: Filter; at: number } | null;
};

type Filter = "all" | "expired" | "urgent" | "soon" | "low" | "nodate";
type Sort = "expiry" | "qty" | "name";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All lines" },
  { id: "expired", label: "Expired" },
  { id: "urgent", label: `≤ ${shelfPolicy.urgentDays} days` },
  { id: "soon", label: `≤ ${shelfPolicy.soonDays} days` },
  { id: "low", label: "Low stock" },
  { id: "nodate", label: "Date missing" },
];

export function StockTable({
  products,
  now,
  currency,
  canEdit,
  canDelete,
  markdowns,
  saves,
  onEdit,
  onDelete,
  onPull,
  onMarkdown,
  onCount,
  onTags,
  preset,
}: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>(preset?.filter ?? "all");
  const [sort, setSort] = useState<Sort>("expiry");
  const [detail, setDetail] = useState<Product | null>(null);

  // Today's "See all" opens the list already filtered to what needs work.
  useEffect(() => {
    if (preset) setFilter(preset.filter);
  }, [preset]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();

    const filtered = products.filter((product) => {
      if (needle) {
        const haystack = `${product.name} ${product.barcode} ${product.size}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }

      const rule = dateRule(product.expiry, now);
      switch (filter) {
        case "expired":
          return rule.state === "expired";
        case "urgent":
          return (
            rule.days !== null &&
            rule.days >= 0 &&
            rule.days <= shelfPolicy.urgentDays
          );
        case "soon":
          return rule.days !== null && isInAttentionWindow(rule.days);
        case "low":
          return isLowStock(product.qty);
        case "nodate":
          return rule.state === "missing";
        case "all":
          return true;
      }
    });

    return filtered.sort((a, b) => {
      if (sort === "qty") return a.qty - b.qty;
      if (sort === "name") return a.name.localeCompare(b.name);
      return a.expiry.localeCompare(b.expiry) || a.name.localeCompare(b.name);
    });
  }, [products, search, filter, sort, now]);

  const needDate = products.filter((product) =>
    isDateMissing(product.expiry),
  ).length;

  const markdownFor = (product: Product) =>
    markdowns.find((entry) => entry.productId === product.id) ?? null;

  const closeDetail = () => setDetail(null);

  return (
    <div className="stack">
      <section className="card card--tight">
        <div className="controls">
          <input
            className="grow"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, barcode or size"
            aria-label="Search stock"
          />
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as Sort)}
            aria-label="Sort stock"
          >
            <option value="expiry">Use by date first</option>
            <option value="qty">Fewest units</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
        <div className="chips" role="tablist" aria-label="Filter stock">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`chip ${filter === f.id ? "is-on" : ""}`}
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="controls__foot">
          {needDate > 0 ? (
            <button
              type="button"
              className="dateneed"
              onClick={() => setFilter("nodate")}
            >
              {needDate} {needDate === 1 ? "row needs" : "rows need"} a date.
            </button>
          ) : null}
          <p className="muted small">
            {visible.length} of {products.length} lines shown
            {markdowns.length > 0
              ? ` · ${String(markdowns.length)} marked down`
              : ""}
          </p>
          {markdowns.length > 0 ? (
            <button type="button" className="btn btn--small btn--ghost" onClick={onTags}>
              Tags
            </button>
          ) : null}
        </div>
      </section>

      <section className="card card--flush">
        {visible.length === 0 ? (
          <p className="empty">
            {products.length === 0
              ? "The shelf is empty. Open Add and put your first line on it."
              : "No lines match this view. Clear the search, or pick All lines."}
          </p>
        ) : (
          <>
            {/* Card list: phone */}
            <div className="stock-cards">
              {visible.map((product, i) => {
                const badge = dateRule(product.expiry, now);
                const md = markdownFor(product);
                const photo = (product as Product & { photo?: unknown }).photo;
                const photoSrc = typeof photo === "string" && photo.length > 0 ? photo : null;
                return (
                  <motion.div
                    key={product.id}
                    className="stock-card"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: Math.min(i, 8) * 0.03 }}
                    onClick={() => setDetail(product)}
                  >
                    <div className="stock-card__head">
                      <strong>{product.name}</strong>
                      <span className={`pill pill--${badge.tone}`}>{badge.label}</span>
                    </div>
                    <small>
                      {[product.barcode, product.size].filter(Boolean).join(" · ")}
                      {md ? (
                        <>
                          {" · "}
                          <span className="price-now">
                            {formatMoney(md.newSell, currency)}
                          </span>{" "}
                          <s className="price-was">
                            {formatMoney(md.oldSell, currency)}
                          </s>
                        </>
                      ) : hasNoPrice(product) ? null : (
                        <>
                          {" · "}
                          {formatMoney(product.sell, currency)}
                        </>
                      )}
                    </small>
                    {product.note ? <em className="note-line">{product.note}</em> : null}
                    <div className="stock-card__meta">
                      <span className={isLowStock(product.qty) ? "qty qty--low" : "qty"}>
                        {product.qty} units
                      </span>
                      <span>{product.expiry ? shortDate(product.expiry) : "no date"}</span>
                    </div>
                    {photoSrc ? (
                      <img className="row-photo" src={photoSrc} alt="" />
                    ) : null}
                  </motion.div>
                );
              })}
            </div>

            {/* Dense table: wide screens */}
            <div className="stock-table table-wrap table-wrap--stack stock-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Units</th>
                    <th>Use by date</th>
                    <th>Date</th>
                    {canEdit || canDelete ? <th aria-label="Actions" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((product) => (
                    <ProductRow
                      key={product.id}
                      product={product}
                      now={now}
                      currency={currency}
                      canEdit={canEdit}
                      canDelete={canDelete}
                      markdown={markdownFor(product)}
                      usage={
                        isLowStock(product.qty)
                          ? usageFor(saves, product.id, now)
                          : null
                      }
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onPull={onPull}
                      onMarkdown={onMarkdown}
                      onCount={onCount}
                      onOpen={setDetail}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {detail ? (
        <Sheet
          title={detail.name}
          subtitle={[detail.barcode, detail.size].filter(Boolean).join(" · ")}
          onClose={closeDetail}
        >
          <div className="stack">
            <div className="stock-detail__meta">
              <div>
                <span className="muted small">Units</span>
                <b className={isLowStock(detail.qty) ? "qty qty--low" : "qty"}>
                  {detail.qty}
                </b>
              </div>
              <div>
                <span className="muted small">Use by</span>
                <b>{detail.expiry ? shortDate(detail.expiry) : "no date"}</b>
              </div>
              <div>
                <span className="muted small">Price</span>
                <b>
                  {markdownFor(detail) ? (
                    <>
                      <span className="price-now">
                        {formatMoney(markdownFor(detail)!.newSell, currency)}
                      </span>{" "}
                      <s className="price-was">
                        {formatMoney(markdownFor(detail)!.oldSell, currency)}
                      </s>
                    </>
                  ) : hasNoPrice(detail) ? (
                    "—"
                  ) : (
                    formatMoney(detail.sell, currency)
                  )}
                </b>
              </div>
            </div>
            {detail.note ? <p className="note-line">{detail.note}</p> : null}
            <div className="row-actions">
              {canEdit ? (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    onCount(detail);
                    closeDetail();
                  }}
                >
                  Count
                </button>
              ) : null}
              {canEdit ? (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    onPull(detail);
                    closeDetail();
                  }}
                >
                  Pull
                </button>
              ) : null}
              {canEdit ? (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    onMarkdown(detail);
                    closeDetail();
                  }}
                >
                  Mark down
                </button>
              ) : null}
              {canEdit ? (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    onEdit(detail);
                    closeDetail();
                  }}
                >
                  Edit
                </button>
              ) : null}
              {canDelete ? (
                <button
                  type="button"
                  className="icon-btn icon-btn--danger"
                  onClick={() => {
                    onDelete(detail);
                    closeDetail();
                  }}
                >
                  Delete
                </button>
              ) : null}
            </div>
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}
