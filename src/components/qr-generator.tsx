import { useEffect, useId, useMemo, useState } from "react";
import { toDataURL } from "qrcode";
import type { QRCodeErrorCorrectionLevel } from "qrcode";
import { ArrowDownToLine, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const DEFAULT_FG = "#1c1b18";
const DEFAULT_BG = "#ffffff";
const MIN_SIZE = 128;
const MAX_SIZE = 1024;
const SIZE_STEP = 8;
const PREVIEW_PX = 320;
const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

const ECC_LEVELS: {
  value: QRCodeErrorCorrectionLevel;
  label: string;
  hint: string;
}[] = [
  { value: "L", label: "L", hint: "7%" },
  { value: "M", label: "M", hint: "15%" },
  { value: "Q", label: "Q", hint: "25%" },
  { value: "H", label: "H", hint: "30%" },
];

function hexToRgb(hex: string): [number, number, number] | null {
  if (!HEX_PATTERN.test(hex)) return null;
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance(hex: string): number | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const channels = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const r = channels[0] ?? 0;
  const g = channels[1] ?? 0;
  const b = channels[2] ?? 0;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number | null {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  if (la === null || lb === null) return null;
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

function downloadName(text: string): string {
  try {
    const url = new URL(text);
    const host = url.hostname.replace(/^www\./, "");
    if (host) return `lattice-${host.replace(/[^a-z0-9.-]+/gi, "-")}.png`;
  } catch {
    /* not a URL */
  }
  const slug = text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return slug ? `lattice-${slug}.png` : "lattice-qr.png";
}

function QrPlaceholder() {
  return (
    <div
      className="relative aspect-square w-full max-w-72 rounded-lg bg-muted"
      aria-hidden="true"
    >
      <span className="absolute left-6 top-6 size-14 rounded-sm border-8 border-foreground/15" />
      <span className="absolute right-6 top-6 size-14 rounded-sm border-8 border-foreground/15" />
      <span className="absolute bottom-6 left-6 size-14 rounded-sm border-8 border-foreground/15" />
      <span className="absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-foreground/10" />
    </div>
  );
}

function ColorField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={HEX_PATTERN.test(value) ? value : DEFAULT_FG}
          onChange={(event) => onChange(event.target.value)}
          className="size-11 shrink-0 cursor-pointer rounded-md border border-border bg-card p-1 shadow-[var(--shadow-border)]"
          aria-label={`${label} color picker`}
        />
        <Input
          id={`${id}-hex`}
          value={draft}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-label={`${label} hex value`}
          className="font-mono uppercase"
          onChange={(event) => {
            const next = event.target.value;
            setDraft(next);
            if (HEX_PATTERN.test(next)) onChange(next.toLowerCase());
          }}
          onBlur={() => {
            if (!HEX_PATTERN.test(draft)) setDraft(value);
          }}
        />
      </div>
    </div>
  );
}

export function QrGenerator() {
  const baseId = useId();
  const contentId = `${baseId}-content`;
  const fgId = `${baseId}-fg`;
  const bgId = `${baseId}-bg`;
  const sizeId = `${baseId}-size`;
  const eccId = `${baseId}-ecc`;
  const previewId = `${baseId}-preview`;

  const [text, setText] = useState("");
  const [fg, setFg] = useState(DEFAULT_FG);
  const [bg, setBg] = useState(DEFAULT_BG);
  const [size, setSize] = useState(256);
  const [ecc, setEcc] = useState<QRCodeErrorCorrectionLevel>("M");
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  const trimmed = text.trim();
  const contrast = useMemo(() => contrastRatio(fg, bg), [fg, bg]);
  const lowContrast = contrast !== null && contrast < 3;

  useEffect(() => {
    if (!trimmed) {
      setPreviewUrl(null);
      setError(null);
      return;
    }

    let cancelled = false;

    toDataURL(trimmed, {
      width: PREVIEW_PX,
      margin: 2,
      errorCorrectionLevel: ecc,
      color: { dark: fg, light: bg },
    })
      .then((url) => {
        if (cancelled) return;
        setError(null);
        setPreviewUrl(url);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setPreviewUrl(null);
        const message = err instanceof Error ? err.message : "Could not generate this QR code.";
        setError(
          message.includes("too long") || message.includes("capacity")
            ? "This text is too long for the selected error correction level. Try a lower level or shorter text."
            : "Could not generate this QR code. Try shorter text.",
        );
      });

    return () => {
      cancelled = true;
    };
  }, [trimmed, fg, bg, ecc]);

  async function handleDownload() {
    if (!trimmed || error) return;
    try {
      const dataUrl = await toDataURL(trimmed, {
        width: size,
        margin: 2,
        errorCorrectionLevel: ecc,
        color: { dark: fg, light: bg },
        type: "image/png",
      });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = downloadName(trimmed);
      link.click();
      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 1600);
    } catch {
      setError("Could not export this QR code. Try shorter text.");
    }
  }

  const showPreview = Boolean(trimmed && previewUrl && !error);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-8">
      <form
        className="flex flex-col gap-6 rounded-2xl bg-card p-5 shadow-[var(--shadow-border)] sm:p-6"
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor={contentId}>URL or text</Label>
          <Textarea
            id={contentId}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="https://example.com or any text"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            aria-describedby={`${contentId}-hint`}
          />
          <div className="flex items-center justify-between gap-3">
            <p id={`${contentId}-hint`} className="text-xs text-muted-foreground">
              Updates as you type. Nothing is uploaded.
            </p>
            <p className="tabular-nums text-xs text-subtle">{text.length} chars</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <ColorField id={fgId} label="Foreground" value={fg} onChange={setFg} />
          <ColorField id={bgId} label="Background" value={bg} onChange={setBg} />
        </div>
        {lowContrast ? (
          <p role="status" className="text-sm text-warn">
            These colors may be too similar to scan reliably. Increase contrast.
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor={sizeId}>Export size</Label>
            <p className="tabular-nums text-sm text-muted-foreground">{size} px</p>
          </div>
          <Slider
            id={sizeId}
            min={MIN_SIZE}
            max={MAX_SIZE}
            step={SIZE_STEP}
            value={[size]}
            onValueChange={(value) => {
              const next = value[0];
              if (typeof next === "number") setSize(next);
            }}
            aria-valuetext={`${size} pixels`}
            aria-describedby={`${sizeId}-hint`}
          />
          <p id={`${sizeId}-hint`} className="text-xs text-muted-foreground">
            Pixel size of the downloaded PNG. Preview stays a comfortable on-screen size.
          </p>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-foreground" id={eccId}>
            Error correction
          </legend>
          <RadioGroup
            value={ecc}
            onValueChange={(value) => setEcc(value as QRCodeErrorCorrectionLevel)}
            className="grid grid-cols-4 gap-2"
            aria-labelledby={eccId}
            aria-describedby={`${eccId}-hint`}
          >
            {ECC_LEVELS.map((level) => (
              <RadioGroupItem
                key={level.value}
                value={level.value}
                aria-label={`${level.label}, ${level.hint} recovery`}
              >
                <span className="flex flex-col items-center leading-tight">
                  <span>{level.label}</span>
                  <span
                    className={cn(
                      "text-xs font-normal",
                      ecc === level.value ? "text-primary-foreground/70" : "text-subtle",
                    )}
                  >
                    {level.hint}
                  </span>
                </span>
              </RadioGroupItem>
            ))}
          </RadioGroup>
          <p id={`${eccId}-hint`} className="text-xs text-muted-foreground">
            Higher levels survive damage and logos, but hold less data.
          </p>
        </fieldset>
      </form>

      <aside>
        <div className="flex flex-col gap-4 rounded-2xl bg-card p-5 shadow-[var(--shadow-border)] sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-lg font-medium tracking-tight">Preview</h2>
            <p className="text-xs text-muted-foreground">Live</p>
          </div>

          <div
            id={previewId}
            className="flex items-center justify-center rounded-xl bg-background p-5"
            aria-live="polite"
            aria-atomic="true"
          >
            {showPreview ? (
              <img
                src={previewUrl ?? undefined}
                alt={`QR code for ${trimmed}`}
                width={PREVIEW_PX}
                height={PREVIEW_PX}
                className="h-auto w-full max-w-72 rounded-md outline outline-1 -outline-offset-1 outline-foreground/10"
              />
            ) : error ? (
              <p role="alert" className="max-w-xs text-center text-sm text-destructive">
                {error}
              </p>
            ) : (
              <div className="flex w-full flex-col items-center gap-4">
                <QrPlaceholder />
                <p className="text-center text-sm text-muted-foreground">
                  Type a URL or message to see the code.
                </p>
              </div>
            )}
          </div>

          <Button
            type="button"
            className="w-full"
            onClick={() => {
              void handleDownload();
            }}
            disabled={!trimmed || Boolean(error)}
          >
            {downloaded ? <Check aria-hidden="true" /> : <ArrowDownToLine aria-hidden="true" />}
            {downloaded ? "Downloaded" : "Download PNG"}
          </Button>
        </div>
      </aside>
    </div>
  );
}
