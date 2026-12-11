import { useState } from "react";

import type { Product } from "../data/types";
import { countFromText, stepCount } from "../lib/count";
import { Sheet } from "./Sheet";

type Props = {
  product: Product;
  busy: boolean;
  onSave: (count: number) => void;
  onClose: () => void;
};

/**
 * Quick count: a tap on a stock row opens this. The number is big, the two
 * buttons are big, and a tap changes the number at once. A typed number is
 * there for a big change. Nothing is written until Save.
 */
export function CountSheet({ product, busy, onSave, onClose }: Props) {
  const [text, setText] = useState(String(product.qty));
  const count = countFromText(text);
  const changed = count !== product.qty;

  return (
    <Sheet
      title="Change the units"
      subtitle={`${product.name} · ${product.size}`}
      onClose={onClose}
    >
      <div className="sheet__body">
        <p className="muted small">Change the units on the shelf.</p>

        <div className="countbox">
          <button
            type="button"
            className="countbox__btn"
            onClick={() => setText(String(stepCount(count, -1)))}
            disabled={count === 0}
            aria-label="One less"
          >
            −
          </button>
          <p className="countbox__num" aria-live="polite">
            {count}
          </p>
          <button
            type="button"
            className="countbox__btn"
            onClick={() => setText(String(stepCount(count, 1)))}
            disabled={count === 999}
            aria-label="One more"
          >
            +
          </button>
        </div>

        <label className="field">
          <span>Units on the shelf</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={999}
            step={1}
            value={text}
            aria-label="Units on the shelf"
            onChange={(event) => setText(event.target.value)}
            onBlur={() => setText(String(count))}
          />
          <small className="field__hint">Type a number for a big change.</small>
        </label>

        <button
          type="button"
          className="btn btn--primary"
          onClick={() => onSave(count)}
          disabled={busy || !changed}
        >
          Save
        </button>
      </div>
    </Sheet>
  );
}
