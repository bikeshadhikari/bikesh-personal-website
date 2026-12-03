import { ImageResponse } from 'next/og';

/*
 * The Simplified Tech by Bikesh thumbnail: dark ground, accent glow, a topic
 * icon chosen from the words of the post, the title large, a few topic chips,
 * and the wordmark with @bikesh.adh along the bottom. Drawn on request (no
 * image service, no cost) as 1200×630 for covers and share previews, or
 * 1080×1080 for square cards.
 */

const ICONS: Record<string, string[]> = {
  wifi: ['M5 12.55a11 11 0 0 1 14.08 0', 'M1.42 9a16 16 0 0 1 21.16 0', 'M8.53 16.11a6 6 0 0 1 6.95 0', 'M12 20h.01'],
  play: ['M4 4h16v16H4z', 'M10 8.5v7l5.5-3.5z'],
  sparkle: ['M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z', 'M19 3v4', 'M21 5h-4'],
  shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', 'M9 12l2 2 4-4'],
  phone: ['M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z', 'M11 18h2'],
  file: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h5'],
  code: ['M16 18l6-6-6-6', 'M8 6l-6 6 6 6', 'M14 4l-4 16'],
  money: ['M12 2v20', 'M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'],
  laptop: ['M4 5h16v11H4z', 'M2 20h20'],
};

/** A topic icon picked from the words of the post. */
export function pickIcon(text: string): string {
  const t = text.toLowerCase();
  if (/wi-?fi|internet|router|network|speed|broadband|5g|4g|ntc|ncell/.test(t)) return 'wifi';
  if (/video|clip|youtube|reel|shorts|tiktok|gta|stream|edit/.test(t)) return 'play';
  if (/secur|password|hack|scam|fraud|privacy|2fa|virus|safe/.test(t)) return 'shield';
  if (/phone|android|iphone|mobile|whatsapp|sim\b|battery/.test(t)) return 'phone';
  if (/pdf|file|document|word|excel|sheet|resume|cv\b/.test(t)) return 'file';
  if (/install|setup|code|github|docker|python|terminal|command|developer/.test(t)) return 'code';
  if (/money|bank|esewa|khalti|pay|income|earn|price/.test(t)) return 'money';
  if (/laptop|windows|mac\b|macos|computer|pc\b/.test(t)) return 'laptop';
  return 'sparkle';
}

export type ThumbInput = {
  title: string;
  label: string;
  chips: string[];
  icon: string;
  accent: string;
  handle: string;
  format: 'wide' | 'square';
};

function Icon({ name, size, color }: { name: string; size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.6}
         strokeLinecap="round" strokeLinejoin="round">
      {(ICONS[name] ?? ICONS.sparkle).map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

// The site's own typeface, bundled with the code so a thumbnail never waits on
// a font server. Read once per server instance.
let fonts: Promise<{ name: string; data: ArrayBuffer; weight: 500 | 800; style: 'normal' }[]> | null = null;
function loadFonts() {
  fonts ??= (async () => {
    const { readFile } = await import('node:fs/promises');
    const { join } = await import('node:path');
    const dir = join(process.cwd(), 'src', 'fonts', 'og');
    const [bold, medium] = await Promise.all([
      readFile(join(dir, 'plus-jakarta-sans-latin-800-normal.woff')),
      readFile(join(dir, 'plus-jakarta-sans-latin-500-normal.woff')),
    ]);
    const buf = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    return [
      { name: 'Jakarta', data: buf(bold), weight: 800 as const, style: 'normal' as const },
      { name: 'Jakarta', data: buf(medium), weight: 500 as const, style: 'normal' as const },
    ];
  })().catch((error) => { fonts = null; throw error; });
  return fonts;
}

export async function renderThumb({ title, label, chips, icon, accent, handle, format }: ThumbInput) {
  const square = format === 'square';
  const width = square ? 1080 : 1200;
  const height = square ? 1080 : 630;
  const pad = square ? 72 : 64;
  const inner = width - pad * 2;
  const clean = title.replace(/\s+/g, ' ').trim();
  const titleSize = square
    ? (clean.length > 70 ? 62 : clean.length > 45 ? 74 : 90)
    : (clean.length > 80 ? 46 : clean.length > 60 ? 52 : clean.length > 40 ? 60 : 72);
  const badge = square ? 220 : 220;
  const textWidth = square ? inner : inner - badge - 48;

  let fontData: Awaited<ReturnType<typeof loadFonts>> | undefined;
  try { fontData = await loadFonts(); } catch { fontData = undefined; }
  const family = fontData ? 'Jakarta' : 'sans-serif';

  const labelEl = label
    ? <div style={{ display: 'flex', fontSize: square ? 28 : 24, fontWeight: 800, color: accent, letterSpacing: 4, textTransform: 'uppercase' }}>{`/${label}`}</div>
    : null;

  const titleEl = (
    <div style={{ display: 'flex', width: textWidth, fontSize: titleSize, fontWeight: 800, lineHeight: 1.06, letterSpacing: -1.5, color: '#f1f6f4' }}>
      {clean}
    </div>
  );

  const chipsEl = chips.length > 0
    ? (
      <div style={{ display: 'flex', gap: 12, width: textWidth, flexWrap: 'wrap' }}>
        {chips.slice(0, 3).map((c) => (
          <div key={c} style={{
            display: 'flex', fontSize: square ? 24 : 20, fontWeight: 500, color: '#d6e2df', padding: '7px 16px',
            borderRadius: 999, border: '1px solid rgba(255,255,255,.2)', background: 'rgba(255,255,255,.06)',
          }}>{c}</div>
        ))}
      </div>
    )
    : null;

  const badgeEl = (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      width: badge, height: badge, borderRadius: 999, border: `3px solid ${accent}`,
      background: 'rgba(255,255,255,.04)', boxShadow: `0 0 110px ${accent}66`,
    }}>
      <Icon name={icon} size={badge * 0.52} color={accent} />
    </div>
  );

  const brandEl = (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', width: inner }}>
      <div style={{ display: 'flex', alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', fontSize: square ? 44 : 36, fontWeight: 800, letterSpacing: -1.5, color: '#eef4f2' }}>simplified tech</div>
        <div style={{ display: 'flex', width: 7, height: square ? 50 : 42, background: accent, transform: 'skewX(-20deg)', marginLeft: 10 }} />
        <div style={{ display: 'flex', fontSize: square ? 20 : 17, fontWeight: 500, letterSpacing: 5, color: '#8a9a97', marginLeft: 16, marginBottom: 5 }}>BY BIKESH</div>
      </div>
      <div style={{ display: 'flex', fontSize: square ? 26 : 22, fontWeight: 500, color: '#b9c7c4' }}>{handle}</div>
    </div>
  );

  const textColumn = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: square ? 28 : 20, width: textWidth }}>
      {labelEl}
      {titleEl}
      {chipsEl}
    </div>
  );

  const body = square
    ? (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: inner, height: height - pad * 2 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', width: inner }}>{badgeEl}</div>
        {textColumn}
        {brandEl}
      </div>
    )
    : (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: inner, height: height - pad * 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: inner, flexGrow: 1 }}>
          {textColumn}
          {badgeEl}
        </div>
        {brandEl}
      </div>
    );

  return new ImageResponse(
    (
      <div style={{
        width, height, display: 'flex', padding: pad, fontFamily: family, color: '#eef4f2',
        backgroundColor: '#0a0f10',
        backgroundImage: `radial-gradient(circle at ${square ? '82% 16%' : '86% 42%'}, ${accent}59 0%, transparent 42%), radial-gradient(circle at 6% 100%, ${accent}26 0%, transparent 38%)`,
      }}>
        {body}
      </div>
    ),
    {
      width, height,
      fonts: fontData,
      headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400' },
    },
  );
}
