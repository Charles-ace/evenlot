import { APP_NAME } from "@/lib/config";

interface BrandMarkProps {
  tone?: "dark" | "light";
  compact?: boolean;
}

export function BrandMark({ tone = "light", compact = false }: BrandMarkProps) {
  const isDark = tone === "dark";
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="h-8 w-8 shrink-0"
      >
        <rect
          width="64"
          height="64"
          rx="14"
          fill={isDark ? "#131722" : "#090b11"}
        />
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="12"
          stroke="#c7175f"
          strokeOpacity="0.6"
          strokeWidth="2"
        />
        <rect x="14" y="18" width="24" height="8" rx="4" fill="#ffffff" />
        <rect x="26" y="38" width="24" height="8" rx="4" fill="#33e9da" />
        <path
          d="M18 32H46"
          stroke="#c7175f"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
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
