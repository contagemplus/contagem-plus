import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const svgPath = path.resolve('public/favicon.svg');
const svgContent = fs.readFileSync(svgPath, 'utf8');
const svgBuffer = Buffer.from(svgContent, 'utf8');
const badgeOnly = process.argv.includes('--badge-only');

async function generateMonochromeBadge() {
  const foregroundMatch = svgContent.match(
    /<g\s+transform="([^"]+)">\s*<path\s+d="([^"]+)"[^>]*fill="rgb\(253,253,253\)"[^>]*\/>\s*<\/g>/
  );
  if (!foregroundMatch) {
    throw new Error('Could not find white foreground logo path in public/favicon.svg');
  }

  const [, groupTransform, pathData] = foregroundMatch;
  const monochromeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1254 1254" width="1024" height="1024" style="fill-rule:evenodd;clip-rule:evenodd;stroke-linejoin:round;stroke-miterlimit:2;">
  <g transform="${groupTransform}">
    <path d="${pathData}" fill="#FFFFFF" fill-opacity="1"/>
  </g>
</svg>`;

  const trimmed = await sharp(Buffer.from(monochromeSvg, 'utf8'))
    .png()
    .trim()
    .toBuffer();

  const badgeBuffer = await sharp(trimmed)
    .resize(84, 84, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .extend({
      top: 6,
      bottom: 6,
      left: 6,
      right: 6,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  const outPath = path.resolve('public/icon-badge-96.png');
  fs.writeFileSync(outPath, badgeBuffer);
  console.log('Created public/icon-badge-96.png (96x96 monochrome transparent badge)');
}

async function generate() {
  if (badgeOnly) {
    console.log('Generating monochrome notification badge from public/favicon.svg...');
    await generateMonochromeBadge();
    return;
  }

  console.log('Generating PNGs and ICO from favicon.svg...');
  await generateMonochromeBadge();

  // 1. Generate PNGs
  const sizes = [16, 32, 48, 180, 192, 512];
  const pngBuffers = {};

  for (const size of sizes) {
    pngBuffers[size] = await sharp(svgBuffer)
      .resize(size, size)
      .png()
      .toBuffer();
  }

  // Save Apple Touch Icon
  fs.writeFileSync(path.resolve('public/apple-touch-icon.png'), pngBuffers[180]);
  console.log('Created public/apple-touch-icon.png (180x180)');

  // Save PWA icons
  fs.writeFileSync(path.resolve('public/icon-192.png'), pngBuffers[192]);
  fs.writeFileSync(path.resolve('public/icon-512.png'), pngBuffers[512]);
  console.log('Created public/icon-192.png & public/icon-512.png');

  // Also save in app/ directory for Next.js file-based metadata if needed
  fs.writeFileSync(path.resolve('public/icon-32.png'), pngBuffers[32]);

  // 2. Generate multi-size favicon.ico (16x16, 32x32, 48x48)
  const icoSizes = [16, 32, 48];
  const count = icoSizes.length;
  const headerSize = 6;
  const entrySize = 16;
  let offset = headerSize + count * entrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(count, 4); // number of images

  const entries = [];
  const imageDatas = [];

  for (const size of icoSizes) {
    const imgData = pngBuffers[size];
    imageDatas.push(imgData);

    const entry = Buffer.alloc(entrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // width
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
    entry.writeUInt8(0, 2); // color count
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(imgData.length, 8); // size
    entry.writeUInt32LE(offset, 12); // offset

    entries.push(entry);
    offset += imgData.length;
  }

  const icoBuffer = Buffer.concat([header, ...entries, ...imageDatas]);
  fs.writeFileSync(path.resolve('public/favicon.ico'), icoBuffer);
  fs.writeFileSync(path.resolve('app/favicon.ico'), icoBuffer);
  console.log('Created public/favicon.ico and app/favicon.ico (16, 32, 48px)');

  console.log('All favicon assets successfully generated!');
}

generate().catch(err => {
  console.error(err);
  process.exit(1);
});
