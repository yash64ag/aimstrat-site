"use client";

import { useActionState } from "react";
import { inputClass } from "@/components/forms";
import type { Profile } from "@/lib/profile";
import { saveProfileAction, type ProfileFormState } from "./actions";

type Lists = { regions: readonly string[]; ranks: readonly string[]; roles: readonly string[] };

function Row({ label, name, error, hint, children }: { label: string; name: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {error ? <p className="text-xs text-danger">{error}</p> : hint && <p className="text-xs text-text-3">{hint}</p>}
    </div>
  );
}

function Select({ name, value, options, disabled }: { name: string; value: string | null; options: readonly string[]; disabled: boolean }) {
  return (
    <select id={name} name={name} defaultValue={value ?? ""} disabled={disabled} className={inputClass}>
      <option value="">Not set</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

export function ProfileForm({ profile, lists, disabled }: { profile: Profile; lists: Lists; disabled: boolean }) {
  const [state, action, pending] = useActionState<ProfileFormState, FormData>(saveProfileAction, { saved: false, errors: {} });
  const e = state.errors;
  return (
    <form action={action} className="space-y-5 rounded-xl border border-line bg-surface p-5" data-testid="profile-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <Row label="Name" name="name" error={e.name} hint="What AimStrat calls you.">
          <input id="name" name="name" required maxLength={60} defaultValue={profile.name} disabled={disabled} className={inputClass} />
        </Row>
        <Row label="Riot ID" name="riotId" error={e.riotId} hint="Name#TAG. Only you see it.">
          <input id="riotId" name="riotId" maxLength={40} placeholder="Name#TAG" defaultValue={profile.riotId ?? ""} disabled={disabled} className={inputClass} />
        </Row>
        <Row label="Region" name="region" error={e.region}>
          <Select name="region" value={profile.region} options={lists.regions} disabled={disabled} />
        </Row>
        <Row label="Role you play most" name="role" error={e.role}>
          <Select name="role" value={profile.role} options={lists.roles} disabled={disabled} />
        </Row>
        <Row label="Current rank" name="rank" error={e.rank}>
          <Select name="rank" value={profile.rank} options={lists.ranks} disabled={disabled} />
        </Row>
        <Row label="Peak rank" name="peakRank" error={e.peakRank}>
          <Select name="peakRank" value={profile.peakRank} options={lists.ranks} disabled={disabled} />
        </Row>
      </div>
      <Row label="Agents you main" name="mainAgents" error={e.mainAgents}>
        <input id="mainAgents" name="mainAgents" maxLength={80} defaultValue={profile.mainAgents ?? ""} disabled={disabled} className={inputClass} />
      </Row>
      <Row label="Your goal" name="goal" error={e.goal} hint="In your words, e.g. “reach Diamond this act” or “stop losing first fights”.">
        <textarea id="goal" name="goal" rows={2} maxLength={200} defaultValue={profile.goal ?? ""} disabled={disabled} className={inputClass} />
      </Row>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={disabled || pending} className="rounded-lg bg-accent px-5 py-2.5 font-semibold text-accent-ink disabled:opacity-60">
          {pending ? "Saving…" : "Save profile"}
        </button>
        {state.saved && !pending && (
          <span className="text-sm text-accent" role="status">
            Saved
          </span>
        )}
      </div>
    </form>
  );
}
