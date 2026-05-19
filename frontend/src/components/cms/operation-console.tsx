import type { ButtonHTMLAttributes, ReactNode } from "react";

type Tone = "blue" | "green" | "amber" | "red" | "neutral";
type ButtonTone = "primary" | "secondary" | "blue" | "green" | "amber" | "danger" | "ghost";

export function OperationStatusPill({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <span className={`operation-status-pill operation-status-pill--${tone}`}>{children}</span>;
}

export function OperationHero({
  eyebrow,
  title,
  description,
  meta,
  actions,
  tone = "blue",
}: {
  eyebrow: string;
  title: string;
  description: string;
  meta?: ReactNode;
  actions?: ReactNode;
  tone?: Tone;
}) {
  return (
    <section className={`operation-hero operation-hero--${tone}`}>
      <div className="operation-hero__content">
        <p className="operation-hero__eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="operation-hero__description">{description}</p>
        {meta ? <div className="operation-hero__meta">{meta}</div> : null}
      </div>
      {actions ? <div className="operation-hero__actions">{actions}</div> : null}
    </section>
  );
}

export function OperationActionBar({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="operation-action-bar">
      <div className="operation-action-bar__buttons">{children}</div>
      {hint ? <p className="operation-action-bar__hint">{hint}</p> : null}
    </div>
  );
}

export function OperationButton({
  children,
  tone = "secondary",
  isLoading = false,
  icon,
  disabled,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: ButtonTone;
  isLoading?: boolean;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      className={["operation-button", `operation-button--${tone}`, className].filter(Boolean).join(" ")}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? <span className="operation-button__spinner" aria-hidden="true" /> : icon ? <span className="operation-button__icon">{icon}</span> : null}
      <span>{children}</span>
    </button>
  );
}

export function OperationDangerZone({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action: ReactNode;
}) {
  return (
    <section className="operation-danger-zone">
      <div>
        <p className="operation-panel__muted">Zona berisiko</p>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <div className="operation-danger-zone__action">{action}</div>
    </section>
  );
}

export function OperationMetricCard({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
}) {
  return (
    <div className={`operation-metric-card operation-metric-card--${tone}`}>
      <p>{label}</p>
      <strong>{value}</strong>
      {hint ? <span>{hint}</span> : null}
    </div>
  );
}

export function OperationRiskCard({
  title,
  description,
  tone = "neutral",
}: {
  title: string;
  description: string;
  tone?: Tone;
}) {
  return (
    <div className={`operation-risk-card operation-risk-card--${tone}`}>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

export function OperationStep({
  index,
  title,
  description,
  tone = "neutral",
}: {
  index: number;
  title: string;
  description: string;
  tone?: Tone;
}) {
  return (
    <div className={`operation-step operation-step--${tone}`}>
      <span>{index}</span>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </div>
  );
}
