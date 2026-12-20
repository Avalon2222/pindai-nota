"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { business } from "@/data/business";
import { translate } from "@/lib/i18n";
import { useLedger } from "@/lib/store";
import type { Lang } from "@/lib/types";
import { Dues } from "./Dues";
import { Ledger } from "./Ledger";
import { HeroVisual } from "./HeroVisual";
import { Scan } from "./Scan";
import { IconBell, IconBook, IconCamera, IconCheck, IconPlay, IconScan, IconSparkle, LangContext, Logo } from "./ui";

type Tab = "scan" | "ledger" | "dues";
const TABS: Tab[] = ["scan", "ledger", "dues"];
const HASH: Record<Tab, string> = { scan: "", ledger: "#buku-kas", dues: "#jatuh-tempo" };

export function App({ initialLang, clock }: { initialLang: Lang | null; clock?: number }) {
  const [lang, setLangState] = useState<Lang>(initialLang ?? "id");
  const [tab, setTab] = useState<Tab>("scan");
  const [ai, setAi] = useState(false);
  const [aiKnown, setAiKnown] = useState(false);
  const [demoRun, setDemoRun] = useState(0);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; undo?: () => void } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ledger = useLedger(clock);
  const t = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate(lang, key, vars);

  useEffect(() => {
    if (!initialLang) {
      const stored = localStorage.getItem("pindai:lang");
      const preferred = stored === "en" || stored === "id" ? stored : navigator.languages?.some((l) => l.toLowerCase().startsWith("id")) ? "id" : "en";
      setLangState(preferred);
    }
    const fromHash = () => setTab((Object.entries(HASH).find(([, h]) => h && h === location.hash)?.[0] as Tab) ?? "scan");
    fromHash();
    window.addEventListener("hashchange", fromHash);
    fetch("/api/status")
      .then((r) => r.json())
      .then((s: { ai?: boolean }) => setAi(Boolean(s.ai)))
      .catch(() => setAi(false))
      .finally(() => setAiKnown(true));
    return () => window.removeEventListener("hashchange", fromHash);
  }, [initialLang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    localStorage.setItem("pindai:lang", next);
    const url = new URL(location.href);
    url.searchParams.set("lang", next);
    history.replaceState(null, "", url);
  }, []);

  const go = (next: Tab) => {
    setTab(next);
    history.replaceState(null, "", `${location.pathname}${location.search}${HASH[next]}`);
    window.scrollTo({ top: next === "scan" ? 0 : (document.getElementById("app-top")?.offsetTop ?? 0) - 8, behavior: "smooth" });
  };

  const showToast = (text: string, undo?: () => void) => {
    clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text, undo });
    toastTimer.current = setTimeout(() => setToast(null), 4200);
  };

  const icons = { scan: IconScan, ledger: IconBook, dues: IconBell };
  const labels = { scan: t("tabScan"), ledger: t("tabLedger"), dues: t("tabDues") };

  return (
    <LangContext.Provider value={{ lang, setLang }}>
      <div className="bg-glow" aria-hidden="true" />
      <header className="top">
        <a className="brand" href="/" onClick={(e) => (e.preventDefault(), go("scan"))}>
          <Logo />
          <span>
            <b>Pindai</b>
            <small>{business.name}</small>
          </span>
        </a>
        <nav className="tabs" aria-label="Menu">
          {TABS.map((key) => {
            const Icon = icons[key];
            return (
              <button type="button" key={key} className={tab === key ? "on" : ""} aria-current={tab === key ? "page" : undefined} onClick={() => go(key)}>
                <Icon size={17} /> {labels[key]}
              </button>
            );
          })}
        </nav>
        <div className="top-right">
          <span className={`mode-pill${ai ? " ai" : ""}${aiKnown ? "" : " loading"}`} title={ai ? t("modeAiTip") : t("modeQuickTip")}>
            <span className="dot" />
            {ai ? t("modeAi") : t("modeQuick")}
          </span>
          <div className="lang" role="group" aria-label="Language">
            <button type="button" className={lang === "en" ? "on" : ""} onClick={() => setLang("en")} aria-pressed={lang === "en"}>
              ENG
            </button>
            <span aria-hidden="true">|</span>
            <button type="button" className={lang === "id" ? "on" : ""} onClick={() => setLang("id")} aria-pressed={lang === "id"}>
              ID
            </button>
          </div>
        </div>
      </header>

      <main>
        {tab === "scan" && (
          <section className="hero">
            <div className="hero-text">
              <span className="eyebrow">
                <IconSparkle size={14} /> {t("heroEyebrow")}
              </span>
              <h1>
                {t("heroTitleA")}
                <span>{t("heroTitleB")}</span>
              </h1>
              <p>{t("heroSub")}</p>
              <div className="hero-cta">
                <button type="button" className="btn primary big glow" onClick={() => setDemoRun((n) => n + 1)}>
                  <IconPlay size={16} /> {t("heroPlay")}
                </button>
                <button type="button" className="btn ghost big" onClick={() => document.querySelector<HTMLButtonElement>(".pick.upload")?.click()}>
                  <IconCamera size={18} /> {t("heroOwn")}
                </button>
              </div>
              <ol className="steps">
                {[t("step1"), t("step2"), t("step3")].map((text, i) => (
                  <li key={i}>
                    <span>{i + 1}</span>
                    {text}
                  </li>
                ))}
              </ol>
            </div>
            <HeroVisual today={ledger.today} />
            <dl className="stats">
              <div>
                <dt>8 {lang === "id" ? "dtk" : "sec"}</dt>
                <dd>{t("stat1")}</dd>
              </div>
              <div>
                <dt>3 {lang === "id" ? "cek" : "checks"}</dt>
                <dd>{t("stat2")}</dd>
              </div>
              <div>
                <dt>H-3</dt>
                <dd>{t("stat3")}</dd>
              </div>
            </dl>
          </section>
        )}

        <div id="app-top" />
        {ledger.ready && tab === "scan" && (
          <Scan
            ledger={ledger}
            ai={ai}
            demoRun={demoRun}
            onSaved={(entry) => showToast(t("toastSaved", { supplier: entry.supplier }))}
            onSeeDues={() => go("dues")}
            onDemoDone={(id) => {
              setHighlight(id);
              go("dues");
              setTimeout(() => setHighlight(null), 6000);
            }}
          />
        )}
        {ledger.ready && tab === "ledger" && <Ledger ledger={ledger} onToast={showToast} />}
        {ledger.ready && tab === "dues" && <Dues ledger={ledger} highlight={highlight} onToast={showToast} />}
      </main>

      <footer className="foot">
        <p>
          {t("footerConcept")}{" "}
          <a href="https://adfa-stones.vercel.app" target="_blank" rel="noopener">
            ADFA STONES
          </a>
          . {t("footerFiction")}
        </p>
        <p className="muted">{t("footerPrivacy")}</p>
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            ledger.reset();
            go("scan");
          }}
        >
          {t("reset")}
        </button>
      </footer>

      <nav className="bottom-nav" aria-label="Menu">
        {TABS.map((key) => {
          const Icon = icons[key];
          return (
            <button type="button" key={key} className={tab === key ? "on" : ""} aria-current={tab === key ? "page" : undefined} onClick={() => go(key)}>
              <Icon size={20} />
              <span>{labels[key]}</span>
            </button>
          );
        })}
      </nav>

      {toast && (
        <div className="toast" role="status" key={toast.id}>
          <IconCheck size={16} />
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo!();
                setToast(null);
              }}
            >
              {t("undo")}
            </button>
          )}
        </div>
      )}
    </LangContext.Provider>
  );
}
