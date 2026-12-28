import { cn } from "@/lib/utils";

interface LogoProps {
  size?: number;
  className?: string;
  showWordmark?: boolean;
  wordmarkClassName?: string;
}

export function Logo({
  size = 22,
  className,
  showWordmark = true,
  wordmarkClassName,
}: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo-icon-48.webp"
        srcSet="/logo-icon-48.webp 48w, /logo-icon-96.webp 96w"
        sizes={`${size}px`}
        alt="Brio Visual Bug Reporter logo"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="shrink-0 object-contain invert dark:invert-0"
      />
      {showWordmark ? (
        <span
          className={cn(
            "text-[13px] font-semibold tracking-tight text-foreground",
            wordmarkClassName
          )}
        >
          Brio
        </span>
      ) : null}
    </span>
  );
}
