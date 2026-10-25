"use client";

import Image from "next/image";
import { useState } from "react";

export function IntegrityLogo({ src, label }: { src: string; label: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) return null;

  return (
    <Image
      src={src}
      alt={`Logo ${label}`}
      width={72}
      height={36}
      unoptimized
      className="utility-bar__integrity-logo"
      onError={() => setFailed(true)}
    />
  );
}
