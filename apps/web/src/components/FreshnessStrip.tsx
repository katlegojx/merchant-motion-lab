import { daysUntil, shelfPolicy } from "@refiner/contract";

import type { Product } from "../data/types";

type Props = { products: Product[]; now: Date };

/**
 * One bar, three colours, three counts. The colours are the same variables the
 * stock row dot and the dashboard figure use, so the shelf reads at a glance.
 */
export function FreshnessStrip({ products, now }: Props) {
  let red = 0;
  let amber = 0;
  let green = 0;

  for (const product of products) {
    const days = daysUntil(product.expiry, now);
    if (days === null || days <= 1) red += 1;
    else if (days <= shelfPolicy.soonDays) amber += 1;
    else green += 1;
  }

  const total = products.length;

  return (
    <section className="card" aria-label="Freshness strip">
      <header className="card__head">
        <h2>Freshness</h2>
        <span className="muted small">
          {total} {total === 1 ? "line" : "lines"} on the shelf
        </span>
      </header>

      {total === 0 ? (
        <p className="empty">
          The shelf is empty. Open Add and put your first line on it.
        </p>
      ) : (
        <div className="strip">
          <div
            className="strip__bar"
            role="img"
            aria-label={`${red} to act on now, ${amber} due this week, ${green} fine`}
          >
            {red > 0 ? (
              <span
                className="strip__seg strip__seg--danger"
                style={{ flexGrow: red }}
              />
            ) : null}
            {amber > 0 ? (
              <span
                className="strip__seg strip__seg--warn"
                style={{ flexGrow: amber }}
              />
            ) : null}
            {green > 0 ? (
              <span
                className="strip__seg strip__seg--ok"
                style={{ flexGrow: green }}
              />
            ) : null}
          </div>
          <div className="strip__legend">
            <span className="strip__key">
              <span className="dot dot--danger" /> Now or tomorrow <b>{red}</b>
            </span>
            <span className="strip__key">
              <span className="dot dot--warn" /> This week <b>{amber}</b>
            </span>
            <span className="strip__key">
              <span className="dot dot--ok" /> Fine <b>{green}</b>
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
