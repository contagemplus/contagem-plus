export interface WebpOptimizationOptions {
  maxWidth?: number;
  quality?: number;
}

export interface OgJpegOptions {
  width?: number;
  height?: number;
  quality?: number;
  positionYPercent?: number;
  fit?: 'cover' | 'contain';
}

const ALLOWED_SOURCE_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function loadBitmapImage(
  file: Blob
): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('Não foi possível ler o arquivo de imagem.'));
      el.src = objectUrl;
    });
    return { img, cleanup: () => URL.revokeObjectURL(objectUrl) };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export function validateSourceImageFile(file: File): void {
  if (!file) {
    throw new Error('Nenhum arquivo de imagem selecionado.');
  }
  if (!ALLOWED_SOURCE_IMAGE_TYPES.has(file.type)) {
    throw new Error('Formato não suportado. Escolha uma imagem JPG, PNG ou WebP.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('A imagem original é muito grande (máximo 12 MB).');
  }
}

/**
 * Converte a imagem no cliente para WebP leve (mantendo transparência quando existir),
 * redimensionando para no máximo `maxWidth` px. Faz fallback para JPEG caso o navegador
 * não possua codificador WebP em `<canvas>`.
 */
export async function optimizeImageToWebpBlob(
  file: File,
  options: WebpOptimizationOptions = {}
): Promise<{ blob: Blob; ext: 'webp' | 'jpg'; mimeType: string }> {
  validateSourceImageFile(file);

  const maxWidth = options.maxWidth ?? 1200;
  const quality = options.quality ?? 0.8;

  const { img, cleanup } = await loadBitmapImage(file);
  try {
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: file, ext: 'jpg', mimeType: file.type };
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const webpBlob = await canvasToBlob(canvas, 'image/webp', quality);
    if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size > 0) {
      return { blob: webpBlob, ext: 'webp', mimeType: 'image/webp' };
    }

    // Fallback JPEG para navegadores sem suporte a canvas.toBlob('image/webp')
    const jpgCanvas = document.createElement('canvas');
    jpgCanvas.width = targetWidth;
    jpgCanvas.height = targetHeight;
    const jpgCtx = jpgCanvas.getContext('2d');
    if (jpgCtx) {
      jpgCtx.fillStyle = '#FFFFFF';
      jpgCtx.fillRect(0, 0, targetWidth, targetHeight);
      jpgCtx.drawImage(img, 0, 0, targetWidth, targetHeight);
      const jpgBlob = await canvasToBlob(jpgCanvas, 'image/jpeg', 0.82);
      if (jpgBlob) {
        return { blob: jpgBlob, ext: 'jpg', mimeType: 'image/jpeg' };
      }
    }

    throw new Error('Falha ao compactar a imagem.');
  } finally {
    cleanup();
  }
}

/**
 * Gera uma versão leve em JPEG (1200×630 por padrão) especificamente para tags Open Graph
 * (WhatsApp/Telegram), garantindo compatibilidade mesmo quando a imagem da página é WebP.
 */
export async function createOgJpegBlobFromImage(
  file: File,
  options: OgJpegOptions = {}
): Promise<Blob | null> {
  validateSourceImageFile(file);

  const width = options.width ?? 1200;
  const height = options.height ?? 630;
  const quality = options.quality ?? 0.78;
  const posY = Math.max(0, Math.min(100, options.positionYPercent ?? 50)) / 100;
  const fit = options.fit === 'contain' ? 'contain' : 'cover';

  const { img, cleanup } = await loadBitmapImage(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    if (fit === 'contain') {
      const scale = Math.min(width / img.width, height / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (width - drawW) / 2;
      const dy = (height - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);
    } else {
      const scale = Math.max(width / img.width, height / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (width - drawW) / 2;
      const dy = (height - drawH) * posY;
      ctx.drawImage(img, dx, dy, drawW, drawH);
    }

    return await canvasToBlob(canvas, 'image/jpeg', quality);
  } finally {
    cleanup();
  }
}

/**
 * Seleciona o caminho seguro de `og:image` compatível com WhatsApp (sempre JPEG ou PNG):
 * 1. Usa `headerOgImageUrl` se existir;
 * 2. Senão usa `headerImageUrl` se não for `.webp`;
 * 3. Caso contrário cai no gerador dinâmico `/api/conference-forms/[token]/og` (PNG).
 */
export function selectConferenceOgImagePath(
  token: string,
  form?: {
    headerImageUrl?: string;
    headerOgImageUrl?: string;
  } | null
): string {
  if (form?.headerOgImageUrl && form.headerOgImageUrl.startsWith('/')) {
    return form.headerOgImageUrl;
  }
  if (
    form?.headerImageUrl &&
    form.headerImageUrl.startsWith('/') &&
    !form.headerImageUrl.toLowerCase().endsWith('.webp')
  ) {
    return form.headerImageUrl;
  }
  return `/api/conference-forms/${encodeURIComponent(token)}/og`;
}
