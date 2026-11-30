"use client";

import { useEffect, useId, useState } from "react";
import { apiFetch } from "./firebase";
import { garmentMasks } from "./garment-masks";

export type Avatar = {
  seed: number;
  portrait: number;
  color: string;
  look?: number;
};
export const lookNames = ["Do cais", "De viagem", "De expedição"] as const;
export const palettes = [
  ["Âmbar", "#d6ae64", "#ba8a44"],
  ["Coral", "#d38376", "#b46955"],
  ["Azul névoa", "#7fb1b0", "#558b89"],
  ["Violeta", "#a697c6", "#89719d"],
  ["Musgo", "#81a381", "#698462"],
  ["Anil", "#9eadd0", "#607ba3"],
] as const;
const defaultAvatar: Avatar = { seed: 120, portrait: 1, color: palettes[0][1] };

export function savedLook(look?: number) {
  return typeof look === "number" &&
    Number.isInteger(look) &&
    look >= 0 &&
    look < lookNames.length
    ? look
    : 0;
}

// Map luminance to the selected fabric ink so folds, hatching and black lines keep their shading.
function fabricMatrix(color: string) {
  const ink =
    palettes.find(([, swatch]) => swatch === color)?.[2] ?? palettes[0][2];
  const rgb = [1, 3, 5].map((start) =>
    parseInt(ink.slice(start, start + 2), 16),
  );
  const weights = [0.2126, 0.7152, 0.0722];
  const light = rgb.reduce((sum, channel, i) => sum + channel * weights[i], 0);
  const rows = rgb.map((channel) => [
    ...weights.map((w) => (channel * w) / light),
    0,
    0,
  ]);
  return [...rows, [0, 0, 0, 1, 0]].flat().join(" ");
}

export default function AvatarImage({
  avatar = defaultAvatar,
  src,
  alt = "",
  className = "",
  loading,
}: {
  avatar?: Avatar;
  src?: string;
  alt?: string;
  className?: string;
  loading?: "eager" | "lazy";
}) {
  const id = useId();
  const [portrait, setPortrait] = useState<{
    source: string;
    objectUrl: string;
  } | null>(null);
  useEffect(() => {
    if (!src) return;
    const abort = new AbortController();
    let objectUrl: string | undefined;
    async function load(source: string) {
      const response = await apiFetch(source, { signal: abort.signal });
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith("image/webp")
      )
        return;
      const blob = await response.blob();
      if (abort.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setPortrait({ source, objectUrl });
    }
    void load(src).catch(() => {
      /* The illustrated preset is available offline. */
    });
    return () => {
      abort.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);
  const classes = `avatar-art ${className}`.trim();
  if (src && portrait?.source === src) {
    return (
      <img
        className={classes}
        src={portrait.objectUrl}
        alt={alt}
        loading={loading}
        onError={() => setPortrait(null)}
      />
    );
  }
  const look = savedLook(avatar.look);
  const image =
    look === 0
      ? `/art/portrait-${avatar.portrait}.webp`
      : `/art/looks/portrait-${avatar.portrait}-${look}.webp`;
  const mask = garmentMasks[`${avatar.portrait}-${look}`];

  return (
    <svg
      className={classes}
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      focusable="false"
    >
      <defs>
        <image id={`${id}-art`} href={image} width="100" height="100" />
        {mask && (
          <>
            <clipPath id={`${id}-cloth`}>
              <path d={mask} />
            </clipPath>
            <filter
              id={`${id}-ink`}
              x="0"
              y="0"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feColorMatrix
                type="matrix"
                values={fabricMatrix(avatar.color)}
              />
            </filter>
          </>
        )}
      </defs>
      <g
        transform={avatar.seed % 2 ? "translate(100 0) scale(-1 1)" : undefined}
      >
        <use href={`#${id}-art`} />
        {mask && (
          <g clipPath={`url(#${id}-cloth)`}>
            <use href={`#${id}-art`} filter={`url(#${id}-ink)`} />
          </g>
        )}
      </g>
    </svg>
  );
}
