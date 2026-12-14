import { APP_NAME, APP_TAGLINE } from "@/lib/config";

export default function HomePage() {
  return (
    <main className="p-8 font-sans">
      <h1 className="text-2xl font-bold">{APP_NAME}</h1>
      <p className="text-sm text-neutral-600">{APP_TAGLINE}</p>
    </main>
  );
}
