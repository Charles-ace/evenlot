import { APP_NAME } from "@/lib/config";

interface BrandMarkProps {
  tone?: "dark" | "light";
}

export function BrandMark({ tone = "light" }: BrandMarkProps) {
  const isDark = tone === "dark";
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      {/* Enoch208 continuous curvature squircle with dual-layered luminous border */}
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[22%] bg-gradient-to-br from-[#c7175f] via-[#7c1d6f] to-[#3b2149] p-[1px] ring-1 ring-white/20 shadow-md shadow-[#c7175f]/15"
      >
        <span className="flex h-full w-full items-center justify-center rounded-[20%] bg-[#020202] font-mono text-[12px] font-bold tracking-tight text-white">
          E<span className="text-[#c7175f]">//</span>
        </span>
      </span>
      <span
        className={`text-[15px] font-semibold tracking-tight ${
          isDark ? "text-white" : "text-[#0c1424]"
        }`}
      >
        {APP_NAME}
      </span>
    </span>
  );
}
