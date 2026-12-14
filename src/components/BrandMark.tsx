import { APP_NAME } from "@/lib/config";

export function BrandMark({
  symbol = "E//",
  name = APP_NAME,
  badge = "v1.0-devnet",
  sub = "LST TAX HARVESTER",
}: {
  symbol?: string;
  name?: string;
  badge?: string;
  sub?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-8 w-8 items-center justify-center rounded-[22%] bg-gradient-to-br from-[#1f4fe0] via-blue-600 to-indigo-800 p-[1px] ring-1 ring-black/10 shadow-sm">
        <div className="flex h-full w-full items-center justify-center rounded-[20%] bg-[#1c1c1f]">
          <span className="font-mono text-xs font-bold tracking-tighter text-white">
            {symbol}
          </span>
        </div>
      </div>
      <div className="flex flex-col leading-none">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold tracking-tight text-[#1c1c1f]">
            {name}
          </span>
          {badge && (
            <span className="rounded border border-[#d6d6dc] bg-white/80 px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#5a5a64]">
              {badge}
            </span>
          )}
        </div>
        {sub && (
          <span className="mt-1 font-mono text-[10px] uppercase tracking-widest text-[#7c7c88]">
            {sub}
          </span>
        )}
      </div>
    </div>
  );
}
