"use client";

import type { Rendered } from "@/lib/receipt-svg";
import type { FieldKey } from "@/lib/types";
import { useT } from "./ui";

type Props = {
  rendered?: Rendered;
  image?: string;
  scanning: boolean;
  revealed: FieldKey[];
  flagged: FieldKey[];
  stageLabel?: string;
  progress?: number;
};

const LABEL: Record<FieldKey, "f_supplier" | "f_number" | "f_date" | "f_items" | "f_total" | "f_due"> = {
  supplier: "f_supplier",
  number: "f_number",
  date: "f_date",
  items: "f_items",
  total: "f_total",
  due: "f_due",
};

/** Where the field label goes: above big boxes, beside small ones (so neighbours don't overlap). */
function tagSide(box: { x: number; y: number; w: number; h: number }, width: number, height: number): string {
  if (box.h < 34) return box.x + box.w / 2 > width * 0.55 ? "side-left" : "side-right";
  return box.y / height < 0.06 ? "below" : "";
}

/** The receipt on the desk, with the scan beam and the boxes of what was read. */
export function ReceiptStage({ rendered, image, scanning, revealed, flagged, stageLabel, progress }: Props) {
  const { t } = useT();
  const ratio = rendered ? rendered.height / rendered.width : undefined;
  return (
    <div className={`paper-wrap${scanning ? " is-scanning" : ""}`}>
      <div className="paper" style={ratio ? { aspectRatio: `${rendered!.width} / ${rendered!.height}` } : undefined}>
        {rendered ? (
          <div className="paper-svg" dangerouslySetInnerHTML={{ __html: rendered.svg }} />
        ) : image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="paper-img" src={image} alt={t("yourPhoto")} />
        ) : null}
        {rendered &&
          rendered.boxes.map((box, index) => {
            const shown = revealed.includes(box.key);
            const bad = flagged.includes(box.key);
            return (
              <div
                key={`${box.key}-${index}`}
                className={`hl${shown ? " on" : ""}${bad ? " bad" : ""}`}
                style={{
                  left: `${(box.x / rendered.width) * 100}%`,
                  top: `${(box.y / rendered.height) * 100}%`,
                  width: `${(box.w / rendered.width) * 100}%`,
                  height: `${(box.h / rendered.height) * 100}%`,
                  transitionDelay: shown ? `${revealed.indexOf(box.key) * 40}ms` : "0ms",
                }}
              >
                <span className={`hl-tag ${tagSide(box, rendered.width, rendered.height)}`}>{t(LABEL[box.key])}</span>
              </div>
            );
          })}
        {scanning && (
          <>
            <div className="beam" />
            <div className="scan-grid" />
          </>
        )}
      </div>
      {scanning && stageLabel && (
        <div className="scan-status" role="status" aria-live="polite">
          <span className="pulse-dot" />
          {stageLabel}
          {progress !== undefined && progress > 0 && <b>{Math.round(progress * 100)}%</b>}
        </div>
      )}
    </div>
  );
}

/** Miniature for the sample picker. */
export function ReceiptThumb({ rendered }: { rendered: Rendered }) {
  return <div className="thumb-svg" style={{ aspectRatio: `${rendered.width} / ${Math.min(rendered.height, rendered.width * 1.3)}` }} dangerouslySetInnerHTML={{ __html: rendered.svg }} />;
}
