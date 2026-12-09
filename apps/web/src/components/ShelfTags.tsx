import type { MarkdownRecord, Product } from "../data/types";
import { formatMoney, shortDate } from "../lib/format";

export type Tag = { product: Product; markdown: MarkdownRecord };

type Props = {
  tags: Tag[];
  shopName: string;
  currency: string;
  onBack: () => void;
};

/**
 * Printable shelf tags, four to a row on A4.
 *
 * The same markup is the screen preview and the printed sheet: the print rules
 * in styles.css change sizes to millimetres and force black on white paper, so
 * what the person sees is what the printer puts out.
 */
export function ShelfTags({ tags, shopName, currency, onBack }: Props) {
  return (
    <div className="stack tags-view">
      <section className="card no-print">
        <header className="card__head">
          <h2>Shelf tags</h2>
          <span className="muted small">
            {tags.length === 1 ? "1 tag" : `${String(tags.length)} tags`} · 4 to a
            row on A4
          </span>
        </header>
        <p className="note">
          The browser's print dialog opens next. Choose A4 and turn off headers
          and footers for a clean sheet.
        </p>
        <div className="form__actions">
          <button
            className="btn btn--primary"
            type="button"
            onClick={() => window.print()}
          >
            Print
          </button>
          <button className="btn btn--ghost" type="button" onClick={onBack}>
            Back
          </button>
        </div>
      </section>

      <div className="tag-scroll">
        <div className="tag-sheet" aria-label="Shelf tags">
        {tags.map(({ product, markdown }) => (
          <article className="shelf-tag" key={product.id}>
            <span className="shelf-tag__name">{product.name}</span>
            <span className="shelf-tag__old">{formatMoney(markdown.oldSell, currency)}</span>
            <span className="shelf-tag__new">{formatMoney(markdown.newSell, currency)}</span>
            <span className="shelf-tag__date">Best before {shortDate(product.expiry)}</span>
            <span className="shelf-tag__shop">{shopName}</span>
          </article>
          ))}
        </div>
      </div>
    </div>
  );
}
