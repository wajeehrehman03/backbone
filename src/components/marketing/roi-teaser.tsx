"use client";
import { useState } from "react";

function Field({
  label,
  hint,
  value,
  onChange,
  suffix,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
}) {
  const id = label.replace(/\W+/g, "-").toLowerCase();
  return (
    <label htmlFor={id} className="block">
      <span className="text-sm font-medium">{label}</span>
      <span className="mt-0.5 block text-xs text-muted">{hint}</span>
      <span className="mt-2 flex items-center rounded-[var(--radius-control)] border border-border bg-surface px-3 focus-within:ring-2 focus-within:ring-ring">
        <input
          id={id}
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-full bg-transparent text-sm tabular-nums outline-none"
          placeholder="Your number"
        />
        {suffix && <span className="text-xs text-muted">{suffix}</span>}
      </span>
    </label>
  );
}

const num = (s: string) => {
  const v = Number(s.replace(/,/g, ""));
  return Number.isFinite(v) && s.trim() !== "" ? v : null;
};

/** Expected monthly exposure = volume x share touching the policy x failure rate x cost per failure. All inputs user-supplied. */
export function RoiTeaser() {
  const [volume, setVolume] = useState("");
  const [share, setShare] = useState("");
  const [rate, setRate] = useState("");
  const [cost, setCost] = useState("");
  const v = num(volume);
  const s = num(share);
  const r = num(rate);
  const c = num(cost);
  const exposure = v != null && s != null && r != null && c != null ? v * (s / 100) * (r / 100) * c : null;

  return (
    <div className="grid gap-6 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-soft-md sm:p-8 lg:grid-cols-[1fr_auto]">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Monthly conversations" hint="Total bot conversations per month" value={volume} onChange={setVolume} />
        <Field label="Share touching policy" hint="Percent about refunds, fees, eligibility" value={share} onChange={setShare} suffix="%" />
        <Field label="Failure rate" hint="Measure it with a Backbone run; don't guess" value={rate} onChange={setRate} suffix="%" />
        <Field label="Cost per failure" hint="Refunds, credits, handling, legal" value={cost} onChange={setCost} suffix="USD" />
      </div>
      <div className="flex min-w-56 flex-col justify-center rounded-[var(--radius-control)] bg-surface-2 p-5 text-center">
        <span className="text-xs uppercase tracking-wide text-muted">Expected monthly exposure</span>
        <span className="mt-2 text-3xl font-semibold tabular-nums tracking-tight">
          {exposure == null ? "—" : exposure.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })}
        </span>
        <span className="mt-2 text-xs text-muted">Estimate based on your assumptions. The full ROI view adds low/high ranges from measured CIs.</span>
      </div>
    </div>
  );
}
