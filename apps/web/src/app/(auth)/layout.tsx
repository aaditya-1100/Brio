import Link from "next/link";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col bg-background text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[380px] bg-[radial-gradient(ellipse_at_top,rgba(94,106,210,0.14),transparent_65%)]"
      />

      <header className="relative z-10 flex h-14 w-full items-center px-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-icon.png"
            alt="BugSnap"
            width={24}
            height={24}
            className="h-6 w-6 rounded-md bg-white object-contain p-0.5"
          />
          <span className="text-[13px] font-semibold tracking-tight text-foreground">
            BugSnap
          </span>
        </Link>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-[400px]">{children}</div>
      </main>
    </div>
  );
}
