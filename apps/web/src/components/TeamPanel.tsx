import { useState, type FormEvent } from "react";
import { ROLE_LABEL, type MemberRole } from "@refiner/contract";

import type { Member } from "../data/types";
import { friendlyError } from "../lib/errors";

type Props = {
  ownerId: string;
  me: string;
  members: Member[];
  error: string | null;
  onAdd: (uid: string, role: MemberRole) => Promise<void>;
  onRole: (member: Member, role: MemberRole) => Promise<void>;
  onRemove: (member: Member) => Promise<void>;
};

export function TeamPanel({ ownerId, me, members, error, onAdd, onRole, onRemove }: Props) {
  const [uid, setUid] = useState("");
  const [role, setRole] = useState<MemberRole>("staff");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = uid.trim();
    if (!trimmed) return setLocalError("Paste the person's sign-in code.");
    if (trimmed === me) return setLocalError("You are already the owner.");
    if (members.some((member) => member.uid === trimmed)) {
      return setLocalError("That person is already on the team — change their role below.");
    }

    setBusy(true);
    setLocalError(null);
    try {
      await onAdd(trimmed, role);
      setUid("");
    } catch (caught) {
      setLocalError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(member: Member, next: MemberRole) {
    setLocalError(null);
    try {
      await onRole(member, next);
    } catch (caught) {
      setLocalError(friendlyError(caught));
    }
  }

  async function remove(member: Member) {
    setLocalError(null);
    try {
      await onRemove(member);
    } catch (caught) {
      setLocalError(friendlyError(caught));
    }
  }

  // Determine if the current user is a manager, to restrict the form.
  const userMember = members.find((m) => m.uid === me);
  const isCurrentUserManager = userMember?.role === "manager";

  return (
    <div className="stack">
      <section className="card">
        <header className="card__head">
          <h2>Owner</h2>
          <span className="muted small">automatic, not a membership</span>
        </header>
        <ul className="team">
          <li>
            <div>
              <strong>
                {ownerId === me ? "You" : ownerId.slice(0, 12) + "…"}
              </strong>
              <small>{ownerId}</small>
            </div>
            <span className="pill pill--owner">{ROLE_LABEL.owner}</span>
          </li>
        </ul>
        <p className="note">
          The owner is whoever created the store. Because ownership is read from
          the store document itself, there is no record anyone could write — not
          even a manager, not even you — to hand it over or take it away.
        </p>
      </section>

      <section className="card">
        <header className="card__head">
          <h2>Team</h2>
          <span className="muted small">{members.length} with access</span>
        </header>

        {members.length === 0 ? (
          <p className="empty">
            No managers or staff yet. Only you can see this store.
          </p>
        ) : (
          <ul className="team">
            {members.map((member) => (
              <li key={member.id}>
                <div>
                  <strong>{member.uid === me ? "You" : member.uid}</strong>
                  <small>
                    {ROLE_LABEL[member.role]} · added by {member.addedBy}
                  </small>
                </div>
                <div className="team__actions">
                  <select
                    value={member.role}
                    aria-label={`Role for ${member.uid}`}
                    onChange={(event) =>
                      void changeRole(member, event.target.value as MemberRole)
                    }
                  >
                    <option value="manager" disabled={isCurrentUserManager}>{ROLE_LABEL.manager}</option>
                    <option value="staff" disabled={isCurrentUserManager}>{ROLE_LABEL.staff}</option>
                  </select>
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    onClick={() => void remove(member)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form className="team__form" onSubmit={submit}>
          <label className="field grow">
            <span>Person's sign-in code</span>
            <input
              value={uid}
              onChange={(event) => setUid(event.target.value)}
              placeholder="Paste the id they send you"
              maxLength={128}
            />
            <small className="muted small">
              Ask them to sign up. Then ask them for the code shown under Owner
              on this screen. Paste it here.
            </small>
          </label>
          <label className="field">
            <span>Role</span>
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as MemberRole)}
            >
              <option value="staff">Staff can only look</option>
              {isCurrentUserManager ? null : (
                <option value="manager">Manager can change the shelf</option>
              )}
            </select>
          </label>
          <button className="btn btn--primary" type="submit" disabled={busy}>
            {busy ? "Adding…" : "Add to team"}
          </button>
        </form>

        {localError ?? error ? (
          <p className="alert alert--error">{localError ?? error}</p>
        ) : null}

        <p className="note">
          Only the owner can add people, change roles, or remove members.
          Managers can add staff members and view the team list.
          Staff can only view the shelf.
        </p>
      </section>
    </div>
  );
}
