import { cn } from "@/components/neraca/ui";

/**
 * Declared against estimated use on one line. Solid stop = declared; thick stretch between two ring stops =
 * estimated range; dashed orange = the distance between them. Labels belong to the caller.
 */
export function RouteLine({
  declared,
  low,
  high,
  max,
  label,
  size = "sm",
  onDark = false,
  className,
}: {
  declared?: number | null;
  low?: number | null;
  high?: number | null;
  /** Value at the right end of the line, in the same unit as the other values. */
  max: number;
  /** Full sentence for screen readers, with the figures and unit. */
  label: string;
  size?: "sm" | "lg";
  onDark?: boolean;
  className?: string;
}) {
  const at = (value: number) => Math.max(0, Math.min(100, (value / (max > 0 ? max : 1)) * 100));
  const lg = size === "lg";
  const stop = lg ? "size-4 border-4 md:size-6 md:border-[5px]" : "size-3 border-[3px]";
  const ground = onDark ? "bg-navy-900" : "bg-surface";
  const line = onDark ? "border-blue-200" : "border-blue-700";
  const hasRange = low != null && high != null;
  return (
    <div role="img" aria-label={label} className={cn(lg ? "h-6 px-3" : "h-3 px-1.5", className)}>
      <div className="relative h-full">
        <span
          className={cn("absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full", lg ? "h-1.5" : "h-[3px]", onDark ? "bg-white/20" : "bg-subtle")}
        />
        {declared != null && hasRange && low > declared && (
          <span
            className={cn("absolute top-1/2 -translate-y-1/2 border-dashed border-gap", lg ? "border-t-[6px]" : "border-t-[3px]")}
            style={{ left: `${at(declared)}%`, width: `${at(low) - at(declared)}%` }}
          />
        )}
        {hasRange && (
          <span
            className={cn("absolute top-1/2 -translate-y-1/2", lg ? "h-2.5" : "h-[5px]", onDark ? "bg-blue-200" : "bg-blue-700")}
            style={{ left: `${at(low)}%`, width: `${at(high) - at(low)}%` }}
          />
        )}
        {hasRange &&
          [low, high].map((value, index) => (
            <span
              key={index}
              className={cn("absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full", stop, ground, line)}
              style={{ left: `${at(value)}%` }}
            />
          ))}
        {declared != null && (
          <span
            className={cn(
              "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full",
              lg ? "size-4 md:size-6" : "size-3",
              onDark ? "bg-white" : "bg-navy-900",
            )}
            style={{ left: `${at(declared)}%` }}
          />
        )}
      </div>
    </div>
  );
}
