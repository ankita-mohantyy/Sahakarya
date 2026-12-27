"use client";

type ConditionChecklistProps = {
  value: Record<string, boolean>;
  onChange: (value: Record<string, boolean>) => void;
};

const items = ["Screen or surface intact", "All parts present", "Powers on and works", "No visible leaks or damage"];

export function ConditionChecklist({ value, onChange }: ConditionChecklistProps) {
  function toggle(label: string) {
    onChange({ ...value, [label]: !value[label] });
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">Condition checklist confirmation</legend>
      {items.map((item) => (
        <label className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-200 px-3" key={item}>
          <input
            checked={Boolean(value[item])}
            onChange={() => toggle(item)}
            type="checkbox"
          />
          <span className="text-sm">{item}</span>
        </label>
      ))}
    </fieldset>
  );
}
