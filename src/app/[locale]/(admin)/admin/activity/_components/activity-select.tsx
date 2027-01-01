import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type ActivitySelectProps<T extends string> = {
  label: string;
  allLabel: string;
  value: T | undefined;
  options: { value: T; label: string }[];
  // null means all of them
  onChange: (value: T | null) => void;
};

export function ActivitySelect<T extends string>({ label, allLabel, value, options, onChange }: ActivitySelectProps<T>) {
  const id = useId();
  const items: { value: T | null; label: string }[] = [{ value: null, label: allLabel }, ...options];

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select items={items} value={value ?? null} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue dir="auto" className="block! flex-initial truncate" />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}
