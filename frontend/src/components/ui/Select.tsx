import type { SelectHTMLAttributes } from "react";

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  hideLabel?: boolean;
}

export function Select({ label, options, hideLabel = false, id, className = "", ...rest }: SelectProps) {
  const selectId = id ?? `select-${label.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <div className={`field ${className}`.trim()}>
      <label className={hideLabel ? "sr-only" : "field__label"} htmlFor={selectId}>
        {label}
      </label>
      <select id={selectId} className="field__select" {...rest}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
