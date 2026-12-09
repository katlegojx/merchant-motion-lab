type Props = {
  message: string;
  onUndo: () => void;
  onClose: () => void;
};

/**
 * The bar that replaces "Are you sure?" for five seconds. A plain button, not
 * a blocking box, so the next job can start while it is up.
 */
export function UndoBar({ message, onUndo, onClose }: Props) {
  return (
    <div className="undobar" role="status">
      <span className="undobar__text">{message}</span>
      <button className="btn btn--small undobar__undo" type="button" onClick={onUndo}>
        Undo
      </button>
      <button
        type="button"
        className="icon-btn undobar__close"
        onClick={onClose}
        aria-label="Close"
      >
        ✕
      </button>
    </div>
  );
}
