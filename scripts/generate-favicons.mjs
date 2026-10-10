import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const svgPath = path.resolve('public/favicon.svg');
const svgBuffer = fs.readFileSync(svgPath);

async function generate() {
  console.log('Generating PNGs and ICO from favicon.svg...');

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
