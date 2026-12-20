import { App } from "@/components/App";

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const lang = params.lang === "en" || params.lang === "id" ? params.lang : null;
  // ?t=2026-12-21T09:00 freezes the clock (Jakarta time), for screenshots.
  const t = typeof params.t === "string" && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(params.t) ? Date.parse(`${params.t.length === 10 ? `${params.t}T09:00` : params.t}:00+07:00`) : undefined;
  return <App initialLang={lang} clock={t} />;
}
