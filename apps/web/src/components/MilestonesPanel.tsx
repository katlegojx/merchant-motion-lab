import { motion, useReducedMotion } from "motion/react";
import {
  headlineScore,
  countMarks,
  MISSIONS,
  MARK_META,
  NEEDS_YOU,
  TOTAL_MILESTONES,
} from "../content/milestones";
import "../progress.css";

const MARK_COLOR: Record<string, string> = {
  done: "var(--ok)",
  part: "var(--warn)",
  next: "var(--accent)",
  hold: "var(--muted)",
  "not-started": "var(--line-strong)",
};

export function MilestonesPanel() {
  const reduce = useReducedMotion();
  const { done, part, open } = countMarks();
  const score = headlineScore();
  const overallPct = TOTAL_MILESTONES ? (score / TOTAL_MILESTONES) * 100 : 0;

  return (
    <div className="stack">
      <section className="card" aria-label="Progress">
        <header className="card__head">
          <h2>Progress</h2>
          <strong style={{ textTransform: "none" }}>
            {score} of {TOTAL_MILESTONES}
          </strong>
        </header>
        <p className="muted small" style={{ margin: 0 }}>
          {done} done · {part} part · {open} open
        </p>
        <div className="progress-bar" aria-label="Overall progress">
          <motion.div
            className="progress-bar__fill"
            initial={{ width: 0 }}
            animate={{ width: `${overallPct}%` }}
            transition={reduce ? { duration: 0 } : { duration: 0.7, ease: "easeOut" }}
          />
        </div>
      </section>

      {MISSIONS.map((mission) => {
        const total = mission.milestones.length || 1;
        const missionDone = mission.milestones.filter((m) => m.mark === "done").length;
        const missionPart = mission.milestones.filter((m) => m.mark === "part").length;
        const missionScore = missionDone + missionPart * 0.5;
        const pct = (missionScore / total) * 100;
        return (
          <section key={mission.id} className="card card--tight" aria-label={mission.title}>
            <header className="card__head" style={{ marginBottom: "var(--s-2)" }}>
              <h2>{mission.title}</h2>
              <span className="tag tag--local">{mission.id}</span>
            </header>
            <div className="progress-bar progress-bar--sm" aria-label={`${mission.title} progress`}>
              <motion.div
                className="progress-bar__fill"
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={reduce ? { duration: 0 } : { duration: 0.6, ease: "easeOut", delay: 0.05 }}
              />
            </div>
            <p className="muted small" style={{ margin: "var(--s-2) 0 0" }}>
              {missionScore} of {total} milestones
            </p>
            <ul className="progress-marks" style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {mission.milestones.map((milestone) => {
                const meta = MARK_META[milestone.mark];
                const color = MARK_COLOR[milestone.mark] ?? "var(--muted)";
                return (
                  <li key={milestone.id} className="progress-mark">
                    <span
                      className="progress-mark__badge"
                      style={{ color, borderColor: color, background: "transparent" }}
                      aria-label={meta.word}
                    >
                      {meta.symbol}
                    </span>
                    <div className="progress-mark__body">
                      <div className="progress-mark__title">
                        <span className="progress-mark__id">{milestone.id}</span>
                        {milestone.title}
                      </div>
                      <div className="progress-mark__note">
                        {meta.word} · {milestone.note}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <section className="card card--tight">
        <header className="card__head">
          <h2>What needs you</h2>
        </header>
        <ul style={{ margin: 0, paddingLeft: "var(--s-4)" }}>
          {NEEDS_YOU.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}