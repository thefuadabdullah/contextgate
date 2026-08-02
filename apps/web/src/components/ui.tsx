import { cn } from "@/lib/utils";

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
}) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[8px] font-medium transition disabled:opacity-50 disabled:cursor-not-allowed",
        size === "sm" ? "px-2.5 py-1.5 text-sm" : "px-3.5 py-2 text-sm",
        variant === "primary" &&
          "bg-[var(--accent)] text-white hover:brightness-110",
        variant === "secondary" &&
          "bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text)] hover:bg-[var(--bg-muted)]",
        variant === "ghost" && "hover:bg-[var(--bg-muted)] text-[var(--text)]",
        variant === "danger" &&
          "bg-[var(--danger)] text-white hover:brightness-110",
        className,
      )}
      {...props}
    />
  );
}

export function Input(
  props: React.InputHTMLAttributes<HTMLInputElement> & { label?: string },
) {
  const { label, className, id, ...rest } = props;
  const inputId = id ?? rest.name;
  return (
    <label className="grid gap-1.5 text-sm">
      {label ? <span className="text-[var(--text-muted)]">{label}</span> : null}
      <input
        id={inputId}
        className={cn(
          "w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-[var(--text)] placeholder:text-[var(--text-muted)]",
          className,
        )}
        {...rest}
      />
    </label>
  );
}

export function Textarea(
  props: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string },
) {
  const { label, className, ...rest } = props;
  return (
    <label className="grid gap-1.5 text-sm">
      {label ? <span className="text-[var(--text-muted)]">{label}</span> : null}
      <textarea
        className={cn(
          "w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-[var(--text)] placeholder:text-[var(--text-muted)]",
          className,
        )}
        {...rest}
      />
    </label>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger" | "info" | "accent";
}) {
  const tones: Record<string, string> = {
    neutral: "bg-[var(--bg-muted)] text-[var(--text)]",
    success: "bg-[var(--success-soft)] text-[var(--success)]",
    warning: "bg-[var(--warning-soft)] text-[var(--warning)]",
    danger: "bg-[var(--danger-soft)] text-[var(--danger)]",
    info: "bg-[var(--info-soft)] text-[var(--info)]",
    accent: "bg-[var(--accent-soft)] text-[var(--accent)]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[6px] px-2 py-0.5 text-xs font-medium",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Panel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-[12px] border border-[var(--border)] bg-[var(--bg-elevated)] shadow-[0_1px_0_rgba(28,25,22,0.04)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 p-8">
      <h3
        className="text-lg font-semibold"
        style={{ fontFamily: "var(--font-display)" }}
      >
        {title}
      </h3>
      <p className="max-w-md text-sm text-[var(--text-muted)]">{description}</p>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-[8px] bg-[var(--bg-muted)]",
        className,
      )}
    />
  );
}

export function StatusDot({
  tone,
  label,
}: {
  tone: "success" | "warning" | "danger" | "info" | "neutral";
  label: string;
}) {
  const colors = {
    success: "bg-[var(--success)]",
    warning: "bg-[var(--warning)]",
    danger: "bg-[var(--danger)]",
    info: "bg-[var(--info)]",
    neutral: "bg-[var(--border-strong)]",
  };
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span className={cn("h-2 w-2 rounded-full", colors[tone])} />
      {label}
    </span>
  );
}
