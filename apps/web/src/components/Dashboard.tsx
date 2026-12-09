import { daysUntil, shelfPolicy, summarise } from "@refiner/contract";

import type { Product } from "../data/types";
import { describeExpiry, formatMoney, shortDate } from "../lib/format";

type Props = {
  products: Product[];
  now: Date;
  currency: string;
  canEdit: boolean;
  onEdit: (product: Product) => void;
};

export function Dashboard({ products, now, currency, canEdit, onEdit }: Props) {
  const summary = summarise(products, now);

  const attention = products
    .map((product) => ({ product, days: daysUntil(product.expiry, now) }))
    .filter(
      (entry): entry is { product: Product; days: number } =>
        entry.days !== null && entry.days <= shelfPolicy.soonDays,
    )
    .sort(
      (a, b) =>
        a.days - b.days || a.product.name.localeCompare(b.product.name),
    )
    .slice(0, 8);

  return (
    <div className="stack">
      <section className="stats" aria-label="Store summary">
        <article className="stat stat--danger">
          <span className="stat__label">Expired</span>
          <b>{summary.expired}</b>
          <small>{formatMoney(summary.expiredValue, currency)} at cost</small>
        </article>
        <article className="stat stat--warn">
          <span className="stat__label">
            Due in {shelfPolicy.urgentDays} days
          </span>
          <b>{summary.urgent}</b>
          <small>Act today</small>
        </article>
        <article className="stat stat--dark">
          <span className="stat__label">Stock lines</span>
          <b>{summary.lines}</b>
          <small>{summary.units} units</small>
        </article>
        <article className="stat">
          <span className="stat__label">Low stock</span>
          <b>{summary.lowStock}</b>
          <small>{shelfPolicy.lowStockUnits} units or fewer</small>
        </article>
      </section>

      <section className="card">
        <header className="card__head">
          <h2>Needs attention</h2>
          <span className="muted">next {shelfPolicy.soonDays} days</span>
        </header>

        {products.length === 0 ? (
          <p className="empty">
            The shelf is empty. Open Add and put your first line on it.
          </p>
        ) : attention.length === 0 ? (
          <p className="empty">
            Nothing expires within {shelfPolicy.soonDays} days. Good shelf.
          </p>
        ) : (
          <ul className="attention">
            {attention.map(({ product }) => {
              const badge = describeExpiry(product.expiry, now);
              return (
                <li key={product.id}>
                  <div>
                    <strong>{product.name}</strong>
                    <small>
                      {product.qty} × {product.size || "unit"} ·{" "}
                      {shortDate(product.expiry)}
                    </small>
                  </div>
                  <div className="row-actions">
                    <span className={`pill pill--${badge.tone}`}>
                      {badge.label}
                    </span>
                    {canEdit ? (
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onEdit(product)}
                        aria-label={`Edit ${product.name}`}
                      >
                        Edit
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <header className="card__head">
          <h2>Value at cost</h2>
          <span className="muted">money on the shelf</span>
        </header>
        <div className="money-row">
          <div>
            <span className="stat__label">Already expired</span>
            <b>{formatMoney(summary.expiredValue, currency)}</b>
          </div>
          <div>
            <span className="stat__label">At risk this week</span>
            <b>{formatMoney(summary.atRiskValue, currency)}</b>
          </div>
          <div>
            <span className="stat__label">Shelf value</span>
            <b>
              {formatMoney(
                products.reduce(
                  (total, product) => total + product.sell * product.qty,
                  0,
                ),
                currency,
              )}
            </b>
          </div>
        </div>
      </section>
    </div>
  );
}
