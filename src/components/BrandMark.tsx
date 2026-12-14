import { APP_NAME } from "@/lib/config";

interface BrandMarkProps {
  tone?: "dark" | "light";
  compact?: boolean;
}

export function BrandMark({ tone = "light", compact = false }: BrandMarkProps) {
  const isDark = tone === "dark";
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        aria-hidden="true"
        className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] font-mono text-[12px] font-semibold tracking-tight transition-colors ${
          isDark
            ? "bg-[#c7175f] text-white"
            : "bg-[#0c1424] text-white"
        }`}
      >
        E//
      </span>
      <span className="flex items-center gap-2">
        <span
          className={`text-[16px] font-bold tracking-[-0.02em] ${
            isDark ? "text-white" : "text-[#0c1424]"
          }`}
        >
          {APP_NAME}
        </span>
        {!compact && (
          <span
            className={`hidden sm:inline-flex items-center rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.06em] uppercase ${
              isDark
                ? "border-white/15 bg-white/5 text-[#8c9bb5]"
                : "border-[#e3e8ef] bg-[#f6f7fa] text-[#4f5d75]"
            }`}
          >
            Solana LST
          </span>
        )}
      </span>
    </span>
  );
}
