import { Select } from "@base-ui/react/select"
import clsx from "clsx"
import { Check, ChevronDown } from "lucide-react"

export interface SelectOption {
  value: string
  label: string
}

interface AppSelectProps {
  id?: string
  ariaLabel?: string
  value: string
  onValueChange: (value: string) => void
  options: SelectOption[]
  mono?: boolean
  className?: string
  placeholder?: string
}

/**
 * Animated accessible dropdown built on `@base-ui/react/select`.
 */
export function AppSelect({
  id,
  ariaLabel,
  value,
  onValueChange,
  options,
  mono = false,
  className,
  placeholder = "Select..."
}: AppSelectProps) {
  return (
    <Select.Root
      value={value}
      onValueChange={(nextValue) => {
        if (typeof nextValue === "string") onValueChange(nextValue)
      }}
      items={options}
    >
      <Select.Trigger
        id={id}
        aria-label={ariaLabel}
        className={clsx(
          "ui-press inline-flex items-center justify-between gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:focus:ring-zinc-600 cursor-pointer",
          mono && "font-mono",
          className
        )}
      >
        <Select.Value placeholder={placeholder} className="truncate" />
        <Select.Icon className="text-zinc-400 dark:text-zinc-500 shrink-0 transition-transform duration-150 [[data-popup-open]_&]:rotate-180">
          <ChevronDown className="h-3.5 w-3.5" />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Positioner sideOffset={6} align="start" alignItemWithTrigger={false} className="z-[60]">
          <Select.Popup
            className="min-w-[var(--anchor-width)] max-h-72 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1 shadow-xl outline-none origin-[var(--transform-origin)] transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] data-[starting-style]:scale-95 data-[starting-style]:opacity-0 data-[ending-style]:scale-95 data-[ending-style]:opacity-0"
          >
            <Select.List className="space-y-0.5 outline-none">
              {options.map((opt) => (
                <Select.Item
                  key={opt.value}
                  value={opt.value}
                  className={clsx(
                    "flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-200 outline-none select-none cursor-pointer transition-colors data-[highlighted]:bg-zinc-100 dark:data-[highlighted]:bg-zinc-800 data-[selected]:font-semibold data-[selected]:text-zinc-950 dark:data-[selected]:text-white",
                    mono && "font-mono"
                  )}
                >
                  <Select.ItemText className="truncate">{opt.label}</Select.ItemText>
                  <Select.ItemIndicator className="shrink-0 text-emerald-600 dark:text-emerald-400">
                    <Check className="h-3.5 w-3.5" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}
