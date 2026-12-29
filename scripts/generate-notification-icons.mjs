import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const OUT_DIR = path.resolve('public/icons/notifications');
const CANVAS = 384;
const TARGET_SIZE = 192;

function wrapBadgeSvg(bg, ring, innerSvg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS} ${CANVAS}" width="${CANVAS}" height="${CANVAS}">
  <circle cx="192" cy="192" r="184" fill="${bg}" />
  <circle cx="192" cy="192" r="182" fill="none" stroke="${ring}" stroke-width="5" />
  ${innerSvg}
</svg>`;
}

const ICONS = [
  {
    file: 'birthday.png',
    bg: '#FFF4DF',
    ring: '#F5D08A',
    inner: `
      <g fill="none" stroke="#92400E" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">
        <!-- Base do bolo -->
        <rect x="110" y="218" width="164" height="62" rx="16" fill="#FDE6B8" />
        <!-- Camada superior -->
        <path d="M126 218v-30a16 16 0 0 1 16-16h100a16 16 0 0 1 16 16v30" fill="#FFFDF7" />
        <!-- Cobertura ondulada -->
        <path d="M126 196c11 14 22 14 33 0s22-14 33 0 22 14 33 0 22-14 33 0" stroke="#D97706" stroke-width="11" />
        <!-- Velas -->
        <line x1="156" y1="172" x2="156" y2="140" />
        <line x1="192" y1="172" x2="192" y2="132" />
        <line x1="228" y1="172" x2="228" y2="140" />
        <!-- Chamas -->
        <path d="M156 122c7-11 0-20 0-20s-7 9 0 20Z" fill="#D97706" stroke="#D97706" stroke-width="6" />
        <path d="M192 114c8-12 0-22 0-22s-8 10 0 22Z" fill="#EA580C" stroke="#EA580C" stroke-width="6" />
        <path d="M228 122c7-11 0-20 0-20s-7 9 0 20Z" fill="#D97706" stroke="#D97706" stroke-width="6" />
        <!-- Prato -->
        <line x1="94" y1="282" x2="290" y2="282" />
      </g>
    `,
  },
  {
    file: 'attendance-reminder.png',
    bg: '#E0F2F1',
    ring: '#99D5CF',
    inner: `
      <g fill="none" stroke="#0F766E" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">
        <!-- Corpo do calendário -->
        <rect x="106" y="128" width="160" height="148" rx="22" fill="#FFFFFF" />
        <!-- Cabeçalho -->
        <path d="M106 172h160" />
        <path d="M106 150a22 22 0 0 1 22-22h116a22 22 0 0 1 22 22v22H106z" fill="#CCFBF1" stroke="none" />
        <rect x="106" y="128" width="160" height="148" rx="22" />
        <line x1="106" y1="172" x2="266" y2="172" />
        <!-- Argolas -->
        <line x1="150" y1="106" x2="150" y2="142" />
        <line x1="222" y1="106" x2="222" y2="142" />
        <!-- Linhas do calendário -->
        <circle cx="148" cy="206" r="6" fill="#0F766E" stroke="none" />
        <circle cx="184" cy="206" r="6" fill="#0F766E" stroke="none" />
        <circle cx="148" cy="240" r="6" fill="#0F766E" stroke="none" />
        <!-- Mini relógio sobreposto -->
        <circle cx="248" cy="246" r="42" fill="#0F766E" stroke="#E0F2F1" stroke-width="12" />
        <polyline points="248,224 248,248 264,258" stroke="#FFFFFF" stroke-width="11" />
      </g>
    `,
  },
  {
    file: 'attendance-pending.png',
    bg: '#FFF4DF',
    ring: '#F5D08A',
    inner: `
      <g fill="none" stroke="#92400E" stroke-width="15" stroke-linecap="round" stroke-linejoin="round">
        <!-- Relógio principal -->
        <circle cx="182" cy="198" r="80" fill="#FFFFFF" />
        <polyline points="182,150 182,198 216,216" />
        <!-- Selo de alerta/pendente -->
        <circle cx="250" cy="134" r="38" fill="#D97706" stroke="#FFF4DF" stroke-width="12" />
        <line x1="250" y1="116" x2="250" y2="138" stroke="#FFFFFF" stroke-width="12" />
        <circle cx="250" cy="154" r="6.5" fill="#FFFFFF" stroke="none" />
      </g>
    `,
  },
  {
    file: 'attendance-done.png',
    bg: '#DCFCE7',
    ring: '#86EFAC',
    inner: `
      <g fill="none" stroke="#166534" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">
        <!-- Círculo de verificação -->
        <circle cx="192" cy="192" r="88" fill="#166534" />
        <polyline points="150,194 180,224 236,162" stroke="#FFFFFF" stroke-width="20" />
      </g>
    `,
  },
  {
    file: 'stake-bell.png',
    bg: '#E5EDF4',
    ring: '#B8CEE3',
    inner: `
      <g fill="none" stroke="#004F92" stroke-width="15" stroke-linecap="round" stroke-linejoin="round">
        <!-- Argola superior -->
        <circle cx="192" cy="108" r="14" />
        <!-- Corpo do sino -->
        <path d="M192 122c-38 0-66 28-66 68v34l-20 26h172l-20-26v-34c0-40-28-68-66-68Z" fill="#FFFFFF" />
        <!-- Badalo -->
        <path d="M168 250a24 24 0 0 0 48 0" fill="#004F92" />
      </g>
    `,
  },
  {
    file: 'unit-bell.png',
    bg: '#E0F2F1',
    ring: '#99D5CF',
    inner: `
      <g fill="none" stroke="#0F766E" stroke-width="15" stroke-linecap="round" stroke-linejoin="round">
        <!-- Argola superior -->
        <circle cx="192" cy="108" r="14" />
        <!-- Corpo do sino -->
        <path d="M192 122c-38 0-66 28-66 68v34l-20 26h172l-20-26v-34c0-40-28-68-66-68Z" fill="#FFFFFF" />
        <!-- Badalo -->
        <path d="M168 250a24 24 0 0 0 48 0" fill="#0F766E" />
      </g>
    `,
  },
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const icon of ICONS) {
    const svg = wrapBadgeSvg(icon.bg, icon.ring, icon.inner);
    const outPath = path.join(OUT_DIR, icon.file);
    await sharp(Buffer.from(svg, 'utf8'))
      .resize(TARGET_SIZE, TARGET_SIZE)
      .png()
      .toFile(outPath);
    console.log(`Generated ${path.relative(process.cwd(), outPath)} (${TARGET_SIZE}x${TARGET_SIZE})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
