import { useMemo, useState, type FormEvent } from "react";

import type { Product } from "../data/types";
import {
  FRIDGE_COUNT,
  POSITION_COUNT,
  SHELF_COUNT,
  categoryOf,
  clampFacings,
  clampUnits,
  clearSlot,
  emptyPlanogram,
  renameFridge,
  setSlot,
  shelfFacings,
  slotAt,
  type PlanFridge,
  type Planogram,
  type PlanSlot,
} from "../planogram/plan";
import { BinIcon } from "./icons";
import { Sheet } from "./Sheet";

type Props = {
  plan: Planogram | null;
  products: Product[];
  canEdit: boolean;
  onSave: (plan: Planogram) => Promise<void>;
};

type Spot = { shelf: number; position: number };

const SHELVES = Array.from({ length: SHELF_COUNT }, (_, index) => index + 1);
const POSITIONS = Array.from({ length: POSITION_COUNT }, (_, index) => index + 1);
const FACINGS = Array.from({ length: 8 }, (_, index) => index + 1);

function facingLine(count: number): string {
  return count === 1 ? "1 facing" : `${String(count)} facings`;
}

/**
 * The eight fridges, drawn shelf by shelf. One block is one product in one
 * position; a plus is an empty position. Everything is a tap away, never a
 * drag, because a plan is filled with one hand in a cold aisle.
 */
export function PlanogramPanel({ plan: stored, products, canEdit, onSave }: Props) {
  const plan = stored ?? emptyPlanogram();
  const [fridgeId, setFridgeId] = useState(1);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [draftName, setDraftName] = useState<string | null>(null);

  const fridge = plan.fridges.find((entry) => entry.id === fridgeId) ?? plan.fridges[0]!;

  function save(next: Planogram) {
    void onSave(next);
  }

  return (
    <div className="stack planogram">
      <section className="card planogram__head no-print">
        <header className="card__head">
          <h2>Planogram</h2>
          <button
            className="btn btn--ghost btn--small"
            type="button"
            onClick={() => window.print()}
          >
            Print
          </button>
        </header>

        <div className="fridge-pick" role="group" aria-label="Fridges">
          {Array.from({ length: FRIDGE_COUNT }, (_, index) => index + 1).map((id) => (
            <button
              key={id}
              type="button"
              className={id === fridge.id ? "fridge-pick__btn is-on" : "fridge-pick__btn"}
              aria-pressed={id === fridge.id}
              onClick={() => {
                setFridgeId(id);
                setDraftName(null);
              }}
            >
              Fridge {id}
            </button>
          ))}
        </div>

        {draftName === null ? (
          <div className="fridge-name">
            <h3>{fridge.name}</h3>
            {canEdit ? (
              <button
                type="button"
                className="link"
                aria-label={`Rename ${fridge.name}`}
                onClick={() => setDraftName(fridge.name)}
              >
                Rename
              </button>
            ) : null}
          </div>
        ) : (
          <form
            className="fridge-rename"
            onSubmit={(event) => {
              event.preventDefault();
              save(renameFridge(plan, fridge.id, draftName));
              setDraftName(null);
            }}
          >
            <input
              value={draftName}
              maxLength={40}
              aria-label="Fridge name"
              onChange={(event) => setDraftName(event.target.value)}
            />
            <button className="btn btn--primary btn--small" type="submit">
              Save name
            </button>
            <button
              className="btn btn--ghost btn--small"
              type="button"
              onClick={() => setDraftName(null)}
            >
              Cancel
            </button>
          </form>
        )}

        <p className="note">
          {FRIDGE_COUNT} fridges · {SHELF_COUNT} shelves · {POSITION_COUNT}{" "}
          positions a shelf. Tap a position to fill it.
        </p>
      </section>

      <section className="card planogram__shelves no-print" aria-label={fridge.name}>
        {SHELVES.map((shelf) => (
          <div className="shelf" key={shelf}>
            <div className="shelf__scroll">
              <div className="shelf__row">
                {POSITIONS.map((position) => {
                  const slot = slotAt(fridge, shelf, position);
                  const where = `shelf ${String(shelf)} position ${String(position)}`;
                  return slot ? (
                    <button
                      key={position}
                      type="button"
                      className={`plan-block plan-block--${categoryOf(slot.name)}`}
                      aria-label={`${slot.name} ${slot.size} on ${where}`}
                      onClick={() => setSpot({ shelf, position })}
                    >
                      <span className="plan-block__name">{slot.name}</span>
                      <span className="plan-block__size">{slot.size}</span>
                    </button>
                  ) : (
                    <button
                      key={position}
                      type="button"
                      className="plan-block plan-block--empty"
                      aria-label={`Add to ${where}`}
                      disabled={!canEdit}
                      onClick={() => setSpot({ shelf, position })}
                    >
                      <span aria-hidden="true">+</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="shelf__label">
              Shelf {shelf} · {facingLine(shelfFacings(fridge, shelf))}
            </p>
          </div>
        ))}
      </section>

      <PrintPlan plan={plan} />

      {spot ? (
        <SlotSheet
          plan={plan}
          fridge={fridge}
          spot={spot}
          products={products}
          canEdit={canEdit}
          onSave={save}
          onClose={() => setSpot(null)}
        />
      ) : null}
    </div>
  );
}

type SlotSheetProps = {
  plan: Planogram;
  fridge: PlanFridge;
  spot: Spot;
  products: Product[];
  canEdit: boolean;
  onSave: (plan: Planogram) => void;
  onClose: () => void;
};

/** Fill or clear one position. One product, one tap, one save. */
function SlotSheet({
  plan,
  fridge,
  spot,
  products,
  canEdit,
  onSave,
  onClose,
}: SlotSheetProps) {
  const existing = slotAt(fridge, spot.shelf, spot.position);
  const [query, setQuery] = useState("");
  const [chosenId, setChosenId] = useState(existing?.productId ?? "");
  const [facings, setFacings] = useState(String(existing?.facings ?? 1));
  const [units, setUnits] = useState(String(existing?.unitsPerFacing ?? 1));

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = needle
      ? products.filter((product) => product.name.toLowerCase().includes(needle))
      : products;
    return list.slice(0, 40);
  }, [products, query]);

  const chosen = products.find((product) => product.id === chosenId) ?? null;

  function commit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chosen) return;
    const slot: PlanSlot = {
      shelf: spot.shelf,
      position: spot.position,
      productId: chosen.id,
      name: chosen.name,
      size: chosen.size,
      facings: clampFacings(Number(facings)),
      unitsPerFacing: clampUnits(Number(units)),
    };
    onSave(setSlot(plan, fridge.id, slot));
    onClose();
  }

  return (
    <Sheet
      title={`Shelf ${String(spot.shelf)} · Position ${String(spot.position)}`}
      subtitle={fridge.name}
      onClose={onClose}
    >
      <form className="sheet__body" onSubmit={commit}>
        <label className="field">
          <span>Search stock</span>
          <input
            value={query}
            aria-label="Search stock"
            placeholder="Type a product name"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <div className="pick-list" role="group" aria-label="Stock lines">
          {matches.length === 0 ? (
            <p className="note">No stock line matches that name.</p>
          ) : (
            matches.map((product) => (
              <button
                key={product.id}
                type="button"
                className={product.id === chosenId ? "pick is-on" : "pick"}
                aria-pressed={product.id === chosenId}
                onClick={() => setChosenId(product.id)}
              >
                <span className="pick__name">{product.name}</span>
                <span className="pick__size">{product.size}</span>
              </button>
            ))
          )}
        </div>

        <div className="field-grid">
          <label className="field">
            <span>Facings</span>
            <select
              value={facings}
              aria-label="Facings"
              onChange={(event) => setFacings(event.target.value)}
            >
              {FACINGS.map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Units per facing</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={999}
              value={units}
              aria-label="Units per facing"
              onChange={(event) => setUnits(event.target.value)}
            />
          </label>
        </div>

        <div className="form__actions">
          <button
            className="btn btn--primary"
            type="submit"
            disabled={!canEdit || chosen === null}
          >
            Save position
          </button>
          <button className="btn btn--ghost" type="button" onClick={onClose}>
            Cancel
          </button>
        </div>

        {existing && canEdit ? (
          <div className="form__actions">
            <button
              className="btn btn--ghost planogram__bin"
              type="button"
              aria-label="Clear this position"
              onClick={() => {
                onSave(clearSlot(plan, fridge.id, spot.shelf, spot.position));
                onClose();
              }}
            >
              <BinIcon size={18} />
              Bin
            </button>
          </div>
        ) : null}
      </form>
    </Sheet>
  );
}

/** The A4 sheet: all eight fridges, one fridge per page, black on white. */
function PrintPlan({ plan }: { plan: Planogram }) {
  return (
    <div className="plan-print" aria-hidden="true">
      {plan.fridges.map((fridge) => (
        <section className="plan-page" key={fridge.id}>
          <h2>{fridge.name}</h2>
          {SHELVES.map((shelf) => (
            <div className="plan-page__shelf" key={shelf}>
              <span className="plan-page__no">Shelf {shelf}</span>
              <div className="plan-page__row">
                {POSITIONS.map((position) => {
                  const slot = slotAt(fridge, shelf, position);
                  return slot ? (
                    <span className="plan-page__block" key={position}>
                      <b>{slot.name}</b>
                      <small>{slot.size}</small>
                      <small>
                        {String(slot.facings)} × {String(slot.unitsPerFacing)}
                      </small>
                    </span>
                  ) : (
                    <span className="plan-page__block is-empty" key={position} />
                  );
                })}
              </div>
              <span className="plan-page__count">
                {facingLine(shelfFacings(fridge, shelf))}
              </span>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
