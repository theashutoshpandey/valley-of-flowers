import { FLORA_SPECIES } from '../world/floraData';
import type { BouquetItem } from '../world/types';

/**
 * Draws a delicate botanical mini-bouquet illustration onto an archival keepsake canvas.
 */
function drawCanvasMiniBouquet(
  ctx: CanvasRenderingContext2D,
  items: BouquetItem[],
  cx: number,
  cy: number,
): void {
  if (items.length === 0) return;
  const slots: [number, number][] = [
    [0, -28],
    [-16, -22],
    [16, -22],
    [-26, -11],
    [26, -11],
    [-9, -15],
    [9, -15],
    [-19, -2],
    [19, -2],
    [0, -8],
    [-31, 0],
    [31, 0],
  ];

  ctx.save();
  ctx.translate(cx, cy);

  // Curved alpine stems
  ctx.strokeStyle = '#537b56';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  items.slice(0, 12).forEach((_, idx) => {
    const [sx, sy] = slots[idx];
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx * 0.45, 16, 0, 38);
    ctx.stroke();
  });

  // Individual blossoms in gathered species colors
  items.slice(0, 12).forEach((item, idx) => {
    const [sx, sy] = slots[idx];
    const hex = FLORA_SPECIES[item.speciesId]?.swatchHex ?? '#f4c430';
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = hex;
    const petals = item.speciesId === 'blue-poppy' ? 4 : 5;
    for (let p = 0; p < petals; p++) {
      ctx.rotate((Math.PI * 2) / petals);
      ctx.beginPath();
      ctx.ellipse(0, -5, 3.8, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f5c842';
    ctx.beginPath();
    ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Cream silk ribbon tie
  ctx.fillStyle = '#d9bf91';
  ctx.beginPath();
  ctx.roundRect(-8, 22, 16, 6, 3);
  ctx.fill();
  ctx.strokeStyle = '#c8aa74';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-3, 27);
  ctx.lineTo(-10, 41);
  ctx.moveTo(3, 27);
  ctx.lineTo(10, 41);
  ctx.stroke();

  ctx.restore();
}

function drawCrownCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#b98f3b';
  ctx.fillStyle = 'rgba(218, 178, 92, 0.28)';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, 7);
  ctx.lineTo(-16, -5);
  ctx.lineTo(-6, 1);
  ctx.lineTo(0, -9);
  ctx.lineTo(6, 1);
  ctx.lineTo(16, -5);
  ctx.lineTo(14, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

async function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = dataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Snapshot load failed'));
  });
  return img;
}

export function triggerPngDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Renders a framed archival Keepsake Postcard PNG combining the live 3D valley vista,
 * royal crown crest, personal keepsake note, and gathered wildflower bouquet illustration.
 */
export async function buildKeepsakePostcardDataUrl(
  sceneDataUrl: string,
  note: string,
  bouquet: BouquetItem[],
  weatherLabel: string,
): Promise<string> {
  const img = await loadImage(sceneDataUrl);

  const pad = 44;
  const footerH = 166;
  const w = Math.min(1600, Math.max(960, img.naturalWidth || 1280));
  const aspect = (img.naturalHeight || 720) / (img.naturalWidth || 1280);
  const imgH = Math.round(w * aspect);
  const canvas = document.createElement('canvas');
  canvas.width = w + pad * 2;
  canvas.height = imgH + pad + footerH;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f7f3ea';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(138, 114, 72, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  ctx.drawImage(img, pad, pad, w, imgH);
  ctx.strokeStyle = 'rgba(28, 43, 35, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, w, imgH);

  const textY = pad + imgH + 56;
  drawCrownCrest(ctx, pad + 18, textY - 12, 1);

  ctx.fillStyle = '#182921';
  ctx.font = '600 36px Georgia, serif';
  ctx.fillText('Valley of Flowers  ·  For You', pad + 44, textY);

  ctx.fillStyle = '#506459';
  ctx.font = 'italic 22px Georgia, serif';
  const cleanNote = note.trim() || 'Every wildflower in this valley blooms for you';
  ctx.fillText(`“${cleanNote}”`, pad, textY + 42);

  const rightEdge = bouquet.length > 0 ? canvas.width - pad - 102 : canvas.width - pad;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#5f7368';
  ctx.font = '500 15px sans-serif';
  ctx.fillText(`Garhwal Himalayas  ·  3,658 m  ·  ${weatherLabel}`, rightEdge, textY - 4);

  const uniqueIds = Array.from(new Set(bouquet.map((b) => b.speciesId)));
  if (uniqueIds.length > 0) {
    const names = uniqueIds
      .map((id) => FLORA_SPECIES[id]?.commonName)
      .filter(Boolean)
      .slice(0, 3)
      .join('  ·  ');
    ctx.fillStyle = '#2b473a';
    ctx.font = '500 15px sans-serif';
    ctx.fillText(`Your Bouquet: ${names}`, rightEdge, textY + 34);
    drawCanvasMiniBouquet(ctx, bouquet, canvas.width - pad - 42, pad + imgH + 78);
  }

  return canvas.toDataURL('image/png');
}

/**
 * Renders a crisp 1080×1920 portrait Phone Wallpaper PNG with the live 3D valley vista,
 * delicate golden hairline frame, editorial caption, keepsake note, and gathered bouquet.
 */
export async function buildPhoneWallpaperDataUrl(
  sceneDataUrl: string,
  note: string,
  bouquet: BouquetItem[],
  weatherLabel: string,
): Promise<string> {
  const img = await loadImage(sceneDataUrl);

  const W = 1080;
  const H = 1920;
  const pad = 42;
  const footerH = 320;
  const photoW = W - pad * 2;
  const photoH = H - pad - footerH;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f7f3ea';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(138, 114, 72, 0.30)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  const srcW = img.naturalWidth || 1280;
  const srcH = img.naturalHeight || 720;
  const targetRatio = photoW / photoH;
  const srcRatio = srcW / srcH;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  if (srcRatio > targetRatio) {
    sw = srcH * targetRatio;
    sx = (srcW - sw) * 0.5;
  } else {
    sh = srcW / targetRatio;
    sy = (srcH - sh) * 0.5;
  }

  ctx.drawImage(img, sx, sy, sw, sh, pad, pad, photoW, photoH);
  ctx.strokeStyle = 'rgba(28, 43, 35, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, photoW, photoH);

  const baseY = pad + photoH + 68;
  drawCrownCrest(ctx, W * 0.5, baseY - 26, 1.25);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#182921';
  ctx.font = '600 44px Georgia, serif';
  ctx.fillText('Valley of Flowers  ·  For You', W * 0.5, baseY + 30);

  ctx.fillStyle = '#506459';
  ctx.font = 'italic 26px Georgia, serif';
  const cleanNote = note.trim() || 'Every wildflower in this valley blooms for you';
  ctx.fillText(`“${cleanNote}”`, W * 0.5, baseY + 82);

  ctx.fillStyle = '#6c7f74';
  ctx.font = '500 18px sans-serif';
  ctx.fillText(`Garhwal Himalayas  ·  3,658 m  ·  ${weatherLabel}`, W * 0.5, baseY + 128);

  if (bouquet.length > 0) {
    drawCanvasMiniBouquet(ctx, bouquet, W * 0.5, baseY + 188);
  }

  return canvas.toDataURL('image/png');
}
