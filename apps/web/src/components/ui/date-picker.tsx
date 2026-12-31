import { useState } from "react";
import { format, isValid } from "date-fns";
import { enUS, km } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "cn";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

interface DatePickerProps {
  value?: string;
  onChange: (value: string) => void;
  label: string;
  id?: string;
  className?: string;
  disabled?: boolean;
}

export function DatePicker({ value, onChange, label, id, className, disabled }: DatePickerProps) {
  const { t, i18n } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const locale = i18n.language.startsWith("km") ? km : enUS;
  const parsed = value ? new Date(`${value.slice(0, 10)}T12:00:00`) : undefined;
  const selected = parsed && isValid(parsed) ? parsed : undefined;
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger render={<Button id={id} type="button" variant="outline" disabled={disabled} className={cn("w-full justify-between font-normal", !selected && "text-muted-foreground", className)} aria-label={label} />}>
      <span className="truncate">{selected ? format(selected, "PPP", { locale }) : label}</span>
      <CalendarDays className="size-4 opacity-70" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverContent align="start" className="w-auto p-1">
      <Calendar key={value?.slice(0, 7) ?? "empty"} mode="single" selected={selected} defaultMonth={selected} onSelect={(date) => {
        if (date) { onChange(format(date, "yyyy-MM-dd")); setOpen(false); }
      }} captionLayout="dropdown" startMonth={new Date(1900, 0)} endMonth={new Date(new Date().getFullYear() + 100, 11)} locale={locale} />
      {selected && <Button type="button" size="sm" variant="ghost" className="w-full" onClick={() => { onChange(""); setOpen(false); }}>{t("datePicker.clear")}</Button>}
    </PopoverContent>
  </Popover>;
}

export function DateTimePicker({ value, onChange, label, id, className, disabled }: DatePickerProps) {
  const { t } = useTranslation("common");
  const date = value?.slice(0, 10) ?? "";
  const time = value?.slice(11, 16) || "00:00";
  return <div className={cn("flex gap-2", className)}>
    <DatePicker id={id} value={date} onChange={(next) => onChange(next ? `${next}T${time}` : "")} label={label} disabled={disabled} className="min-w-0 flex-1" />
    <Input type="time" value={date ? time : ""} onChange={(event) => onChange(`${date}T${event.target.value}`)} disabled={disabled || !date} aria-label={`${label}: ${t("datePicker.time")}`} className="w-28 shrink-0" />
  </div>;
}
