import { createFileRoute } from "@tanstack/react-router";
import { QrGenerator } from "@/components/qr-generator";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <main className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 pb-28 sm:px-6 sm:py-10 sm:pb-32 lg:gap-8 lg:pt-12">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              QR generator
            </p>
            <h1 className="font-display text-4xl font-medium tracking-tight text-foreground sm:text-5xl">
              Lattice
            </h1>
          </div>
          <p className="max-w-sm text-sm text-muted-foreground sm:text-right">
            Type a URL or any text. The code updates instantly — then download a PNG.
          </p>
        </header>
        <QrGenerator />
      </div>
    </main>
  );
}
