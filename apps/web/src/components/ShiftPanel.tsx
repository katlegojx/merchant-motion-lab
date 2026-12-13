import { eventLine, type ProductEvent } from "../data/productEvents";
import {
  shiftProgress,
  type ShiftJob,
  type ShiftJobId,
  type ShiftTicks,
} from "../today/shift";

type Props = {
  jobs: readonly ShiftJob[];
  ticks: ShiftTicks;
  onTick: (id: ShiftJobId) => void;
  /** The shop's own log, newest first. Empty for the demo. */
  events?: readonly ProductEvent[];
  /** One plain line when the shop's log could not be read. */
  eventsNote?: string | null;
};

/**
 * "This shift": three jobs at the top of Today. A tick is a big target, a job
 * with nothing to do shows a quiet tick, and the count says how the shift is
 * going. The list is built from the shop's rows, never from a new service.
 */
export function ShiftPanel({
  jobs,
  ticks,
  onTick,
  events = [],
  eventsNote = null,
}: Props) {
  const done = shiftProgress(jobs, ticks);

  return (
    <section className="card shift" aria-label="This shift">
      <header className="card__head">
        <h2>This shift</h2>
        <span className="muted small">
          {done} of {jobs.length} done
        </span>
      </header>

      <ul className="shift__jobs">
        {jobs.map((job) => {
          const ticked = Boolean(ticks[job.id]);
          const isDone = job.autoDone || ticked;
          const classes = ["shift-job"];
          if (isDone) classes.push("is-done");
          if (job.autoDone) classes.push("is-auto");

          return (
            <li key={job.id} className={classes.join(" ")}>
              <label className="shift-job__tick">
                <input
                  type="checkbox"
                  checked={isDone}
                  disabled={job.autoDone}
                  onChange={() => onTick(job.id)}
                  aria-label={`Done: ${job.title}`}
                />
                <span className="shift-job__box" aria-hidden="true">
                  ✓
                </span>
              </label>
              <div className="shift-job__body">
                <strong>{job.title}</strong>
                <small>{job.detail}</small>
              </div>
            </li>
          );
        })}
      </ul>

      {eventsNote ? <p className="note">{eventsNote}</p> : null}

      {events.length > 0 ? (
        <ol className="shift__log" aria-label="What changed">
          {events.map((event) => (
            <li key={event.id}>{eventLine(event)}</li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
