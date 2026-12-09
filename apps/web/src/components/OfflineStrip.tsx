type Props = {
  offline: boolean;
  pending: number;
  mode: "firestore" | "local";
};

/**
 * A thin, quiet line. It never covers the screen and never opens a box.
 *
 * The local demo writes straight to this phone, so nothing can be lost there.
 * With Firebase, writes made offline are held by the data layer and sent when
 * the network returns; until then the strip says plainly what is happening.
 */
export function OfflineStrip({ offline, pending, mode }: Props) {
  if (!offline) return null;

  const saved =
    mode === "local"
      ? "Changes are saved on this phone."
      : "Changes are kept on this phone and sent when the network returns.";

  return (
    <div className="offline" role="status">
      <span className="dot dot--warn" aria-hidden="true" />
      <span>
        You are offline. {saved}
        {pending > 0
          ? ` ${String(pending)} ${pending === 1 ? "change is" : "changes are"} waiting.`
          : ""}
      </span>
    </div>
  );
}
