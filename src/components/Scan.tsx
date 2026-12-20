"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { samples } from "@/data/samples";
import { checkMath, findDuplicate } from "@/lib/checks";
import type { Key } from "@/lib/i18n";
import { prepareImage, rasterizeSvg, readReceipt } from "@/lib/pipeline";
import type { Stage } from "@/lib/pipeline";
import { renderReceipt } from "@/lib/receipt-svg";
import type { Ledger } from "@/lib/store";
import type { Entry, Extract, FieldKey, ReadMode } from "@/lib/types";
import { ReceiptStage, ReceiptThumb } from "./Receipt";
import { Result } from "./Result";
import { IconCamera, IconPlay, IconUpload, IconX, useT } from "./ui";

type Selected = { kind: "sample"; id: string } | { kind: "photo"; image: string; thumb: string };
type Outcome = { mode: ReadMode; model?: string; ms: number; note?: string; data: Extract };

const ORDER: FieldKey[] = ["supplier", "number", "date", "items", "total", "due"];
const MIN_SCAN_MS = 2600;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Props = {
  ledger: Ledger;
  ai: boolean;
  demoRun: number;
  onDemoDone: (entryId: string) => void;
  onSaved: (entry: Entry) => void;
  onSeeDues: () => void;
};

export function Scan({ ledger, ai, demoRun, onDemoDone, onSaved, onSeeDues }: Props) {
  const { t, lang } = useT();
  const { today, entries } = ledger;
  const [selected, setSelected] = useState<Selected>({ kind: "sample", id: samples[0]!.id });
  const [phase, setPhase] = useState<"idle" | "scanning" | "done" | "error">("idle");
  const [stage, setStage] = useState<Stage>("prep");
  const [progress, setProgress] = useState<number | undefined>();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [revealed, setRevealed] = useState<FieldKey[]>([]);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<"not_receipt" | "unreadable" | null>(null);
  const [caption, setCaption] = useState<number>(0);
  const [dragging, setDragging] = useState(false);
  const run = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const rendered = useMemo(() => Object.fromEntries(samples.map((s) => [s.id, renderReceipt(s, today)])), [today]);
  const current = selected.kind === "sample" ? rendered[selected.id] : undefined;
  // Checks against the ledger as it was before this receipt was saved.
  const others = useMemo(() => entries.filter((entry) => entry.id !== savedId), [entries, savedId]);

  const reset = () => {
    run.current++;
    setPhase("idle");
    setOutcome(null);
    setRevealed([]);
    setSavedId(null);
    setError(null);
    setProgress(undefined);
  };

  const scan = useCallback(
    async (target: Selected = selected) => {
      const id = ++run.current;
      setPhase("scanning");
      setOutcome(null);
      setRevealed([]);
      setSavedId(null);
      setError(null);
      setStage("prep");
      setProgress(undefined);
      const started = performance.now();
      let image = target.kind === "photo" ? target.image : "";
      if (target.kind === "sample" && ai) {
        const r = rendered[target.id]!;
        try {
          image = await rasterizeSvg(r.svg, r.width, r.height);
        } catch {
          image = "";
        }
      }
      const result = await readReceipt({ image, sampleId: target.kind === "sample" ? target.id : undefined, today, lang, ai: ai && Boolean(image) }, (s, pct) => {
        if (run.current !== id) return;
        setStage(s);
        setProgress(pct);
      });
      if (run.current !== id) return;
      const elapsed = performance.now() - started;
      if (elapsed < MIN_SCAN_MS) await wait(MIN_SCAN_MS - elapsed);
      if (run.current !== id) return;
      if ("error" in result) {
        setError(result.error);
        setPhase("error");
        return;
      }
      setStage("check");
      setProgress(undefined);
      await wait(650);
      if (run.current !== id) return;
      setOutcome({ mode: result.mode, model: result.model, ms: result.ms, note: result.note, data: result.data });
      setPhase("done");
      for (const key of ORDER) {
        await wait(170);
        if (run.current !== id) return;
        setRevealed((prev) => [...prev, key]);
      }
    },
    [ai, lang, rendered, selected, today],
  );

  const pick = (next: Selected) => {
    reset();
    setSelected(next);
  };

  const onFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const prepared = await prepareImage(file);
      const next: Selected = { kind: "photo", image: prepared.dataUrl, thumb: prepared.thumb };
      pick(next);
      void scan(next);
    } catch {
      setError("unreadable");
      setPhase("error");
    }
  };

  const save = (data = outcome?.data, mode = outcome?.mode) => {
    if (!data || !mode) return null;
    const entry: Entry = {
      ...data,
      id: `scan-${Date.now().toString(36)}`,
      source: mode === "sample" ? "sample" : mode,
      savedAt: Date.now(),
      paidOn: null,
      sampleId: selected.kind === "sample" ? selected.id : undefined,
      thumb: selected.kind === "photo" ? selected.thumb : undefined,
    };
    ledger.add(entry);
    setSavedId(entry.id);
    onSaved(entry);
    return entry;
  };

  const manual = () => {
    setError(null);
    setOutcome({
      mode: "manual",
      ms: 0,
      data: { docType: "nota", supplier: "", supplierPhone: "", number: "", date: today, items: [{ name: "", qty: 1, unit: "pcs", price: 0, total: 0 }], subtotal: 0, discount: 0, tax: 0, fees: 0, total: 0, paidAmount: 0, method: "tempo", termsDays: 7, dueDate: null, bank: null, category: "bahan", confidence: {}, note: "" },
    });
    setPhase("done");
    setRevealed(ORDER);
  };

  /* ---------- the 30-second autoplay ---------- */
  const demoStopped = useRef(false);
  useEffect(() => {
    if (!demoRun) return;
    demoStopped.current = false;
    let cancelled = false;
    const target: Selected = { kind: "sample", id: "nota-darmi" };
    (async () => {
      pick(target);
      setCaption(1);
      document.getElementById("scanner")?.scrollIntoView({ behavior: "smooth", block: "start" });
      await wait(1600);
      if (cancelled || demoStopped.current) return;
      setCaption(2);
      await scan(target);
      if (cancelled || demoStopped.current) return;
      setCaption(3);
      resultRef.current?.querySelector(".check.warn")?.scrollIntoView({ behavior: "smooth", block: "center" });
      await wait(4200);
      if (cancelled || demoStopped.current) return;
      setCaption(4);
      await wait(400);
      const entry = save(outcomeRef.current?.data, outcomeRef.current?.mode);
      await wait(2600);
      if (cancelled || demoStopped.current) return;
      setCaption(0);
      if (entry) onDemoDone(entry.id);
    })();
    return () => {
      cancelled = true;
      setCaption(0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoRun]);
  const outcomeRef = useRef<Outcome | null>(null);
  outcomeRef.current = outcome;

  const flagged: FieldKey[] = [];
  if (outcome) {
    if (!checkMath(outcome.data).ok) flagged.push("total");
    if (findDuplicate(outcome.data, others)) flagged.push("number");
  }

  return (
    <section className="scanner" id="scanner" aria-label={t("tabScan")}>
      <div className="picker">
        <div className="picker-head">
          <div>
            <h2>{t("pickTitle")}</h2>
            <p>{t("pickSub")}</p>
          </div>
        </div>
        <div className="picker-row" role="list">
          {samples.map((sample) => {
            const active = selected.kind === "sample" && selected.id === sample.id;
            return (
              <button type="button" role="listitem" key={sample.id} className={`pick${active ? " active" : ""}`} onClick={() => pick({ kind: "sample", id: sample.id })} aria-pressed={active}>
                <ReceiptThumb rendered={rendered[sample.id]!} />
                <span className="pick-text">
                  <b>{sample.label[lang]}</b>
                  <small>{sample.hint[lang]}</small>
                </span>
              </button>
            );
          })}
          <button type="button" role="listitem" className={`pick upload${selected.kind === "photo" ? " active" : ""}`} onClick={() => fileInput.current?.click()}>
            <span className="upload-ico">
              <IconCamera size={26} />
            </span>
            <span className="pick-text">
              <b>{t("upload")}</b>
              <small>{t("uploadHint")}</small>
            </span>
          </button>
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => void onFile(e.target.files?.[0] ?? undefined)} />
        </div>
      </div>

      <div className="scan-grid-layout">
        <div
          className={`stage${dragging ? " dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void onFile(e.dataTransfer.files?.[0]);
          }}
        >
          <ReceiptStage
            rendered={current}
            image={selected.kind === "photo" ? selected.image : undefined}
            scanning={phase === "scanning"}
            revealed={revealed}
            flagged={flagged}
            stageLabel={t(`stage_${stage}` as Key)}
            progress={stage === "ocr" ? progress : undefined}
          />
          {dragging && (
            <div className="drop-hint">
              <IconUpload size={30} /> {t("dropHere")}
            </div>
          )}
          <div className="stage-actions">
            {phase === "idle" || phase === "error" ? (
              <button type="button" className="btn primary big glow" onClick={() => void scan()}>
                <IconScanBeam /> {t("scanThis")}
              </button>
            ) : phase === "done" ? (
              <button type="button" className="btn ghost" onClick={() => void scan()}>
                {t("scanAgain")}
              </button>
            ) : null}
          </div>
        </div>

        <div className="panel result-panel" ref={resultRef} aria-live="polite">
          <div className="panel-title">
            <h2>{t("resultTitle")}</h2>
          </div>
          {phase === "done" && outcome ? (
            <Result
              key={`${outcome.mode}-${outcome.ms}-${selected.kind === "sample" ? selected.id : "photo"}`}
              data={outcome.data}
              mode={outcome.mode}
              model={outcome.model}
              ms={outcome.ms}
              note={outcome.note}
              entries={others}
              today={today}
              hour={ledger.settings.hour}
              saved={Boolean(savedId)}
              onChange={(data) => setOutcome((prev) => (prev ? { ...prev, data } : prev))}
              onSave={() => save()}
              onScanOther={() => {
                const index = selected.kind === "sample" ? samples.findIndex((s) => s.id === selected.id) : -1;
                pick({ kind: "sample", id: samples[(index + 1) % samples.length]!.id });
              }}
              onSeeDues={onSeeDues}
            />
          ) : phase === "error" ? (
            <div className="result-empty err">
              <p>{error === "not_receipt" ? t("errNotReceipt") : t("errUnreadable")}</p>
              <button type="button" className="btn" onClick={manual}>
                {t("manual")}
              </button>
            </div>
          ) : phase === "scanning" ? (
            <div className="skeleton" aria-hidden="true">
              {Array.from({ length: 7 }, (_, i) => (
                <span key={i} style={{ width: `${[70, 45, 90, 82, 88, 60, 75][i]}%`, animationDelay: `${i * 90}ms` }} />
              ))}
            </div>
          ) : (
            <div className="result-empty">
              <p>{t("resultEmpty")}</p>
              <ul className="empty-list">
                <li>{t("mathOk")}</li>
                <li>{t("dupNone")}</li>
                <li>{t("priceStable")}</li>
                <li>{t("f_due")}</li>
              </ul>
            </div>
          )}
        </div>
      </div>

      {caption > 0 && (
        <div className="demo-caption" role="status">
          <span className="demo-step">{caption}/4</span>
          <span>{t(`demo${caption}` as Key)}</span>
          <button type="button" className="icon-btn" onClick={() => {
              demoStopped.current = true;
              setCaption(0);
            }}
            aria-label={t("demoStop")}>
            <IconX size={16} />
          </button>
        </div>
      )}
    </section>
  );
}

function IconScanBeam() {
  return <IconPlay size={16} />;
}
