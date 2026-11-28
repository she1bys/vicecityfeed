import { LOGO_HEIGHT, LOGO_PNG, LOGO_SVG, LOGO_WIDTH } from "@/lib/logo-paths";

type BrandMarkSize = "header" | "footer";

type BrandMarkProps = {
  src?: string;
  size?: BrandMarkSize;
  className?: string;
};

const sizeClass: Record<BrandMarkSize, string> = {
  header:
    "h-[46px] w-auto shrink-0 object-contain object-center sm:h-[64px] md:h-[84px]",
  footer:
    "h-[46px] w-auto shrink-0 object-contain object-left sm:h-[50px] md:h-[58px]",
};

export function BrandMark({
  src = LOGO_PNG,
  size = "header",
  className = "",
}: BrandMarkProps) {
  const classes = `${sizeClass[size]} ${className}`.trim();
  if (src === LOGO_SVG) {
    return (
      <picture>
        <source srcSet={LOGO_SVG} type="image/svg+xml" />
        <img src={LOGO_PNG} alt="" width={LOGO_WIDTH} height={LOGO_HEIGHT} className={classes} />
      </picture>
    );
  }

  // A plain img: it is tiny and shown in the header on every page, so it loads first (not lazily).
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      alt=""
      width={LOGO_WIDTH}
      height={LOGO_HEIGHT}
      fetchPriority={size === "header" ? "high" : "auto"}
      decoding="async"
      className={classes}
    />
  );
}
