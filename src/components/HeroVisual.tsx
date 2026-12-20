"use client";

import { useMemo } from "react";
import { business } from "@/data/business";
import { sampleById } from "@/data/samples";
import { renderReceipt } from "@/lib/receipt-svg";
import { IconAlert, IconBell, IconCheck, useT } from "./ui";

/** The hero picture: a receipt under the scan beam, and what comes out of it. */
export function HeroVisual({ today }: { today: string }) {
  const { lang } = useT();
  const rendered = useMemo(() => renderReceipt(sampleById("nota-darmi")!, today), [today]);
  const id = lang === "id";
  return (
    <div className="hero-visual" aria-hidden="true">
      <div className="hv-paper">
        <div dangerouslySetInnerHTML={{ __html: rendered.svg }} />
        <div className="hv-beam" />
      </div>
      <div className="hv-card c1">
        <span className="hv-ico ok">
          <IconCheck size={16} />
        </span>
        <div>
          <b>{id ? "Masuk buku kas" : "Added to the ledger"}</b>
          <small>Toko Sayur Bu Darmi · 7 {id ? "barang" : "items"}</small>
        </div>
      </div>
      <div className="hv-card c2">
        <span className="hv-ico warn">
          <IconAlert size={16} />
        </span>
        <div>
          <b>{id ? "Selisih Rp 30.000" : "Off by Rp 30,000"}</b>
          <small>{id ? "Supplier salah jumlah" : "The supplier added it up wrong"}</small>
        </div>
      </div>
      <div className="hv-card c3 wa">
        <span className="hv-ico wa">
          <IconBell size={16} />
        </span>
        <div>
          <b>WhatsApp · {business.owner}</b>
          <small>{id ? "H-1: tagihan Bu Darmi jatuh tempo Jumat" : "1 day left: Bu Darmi's bill is due Friday"}</small>
        </div>
      </div>
    </div>
  );
}
