"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { isExternalHref } from "@/components/public/shared";

import type { QuickLink } from "@/lib/cms-types";

export function ServiceTile({ service }: { service: QuickLink }) {
  const [failedBackground, setFailedBackground] = useState<string>();
  const [failedIcon, setFailedIcon] = useState<string>();
  const background = service.backgroundImage && failedBackground !== service.backgroundImage;
  const external = isExternalHref(service.href) || service.target === "_blank";
  const className = `public-services__tile${background ? " public-services__tile--image" : ""}`;
  const body = (
    <>
      {background && service.backgroundImage ? (
        <Image
          src={service.backgroundImage}
          alt=""
          fill
          unoptimized
          sizes="(max-width: 767px) 50vw, 25vw"
          className="public-services__background"
          onError={() => setFailedBackground(service.backgroundImage)}
        />
      ) : null}
      {service.icon && failedIcon !== service.icon ? (
        <Image
          src={service.icon}
          alt=""
          width={40}
          height={40}
          unoptimized
          className="public-services__icon"
          onError={() => setFailedIcon(service.icon)}
        />
      ) : null}
      <span className="public-services__tile-name">{service.title}</span>
      {external ? <span className="sr-only">(terbuka di tab baru)</span> : null}
    </>
  );

  if (external) {
    return (
      <a href={service.href} target="_blank" rel="noopener noreferrer" className={className}>
        {body}
      </a>
    );
  }

  return (
    <Link href={service.href} className={className}>
      {body}
    </Link>
  );
}
