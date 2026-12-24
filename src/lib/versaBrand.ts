import wordmark from '@/assets/versa-silver-wordmark.png.asset.json';

/** Draw the official lettering only, centered at the existing brand baseline. */
export async function drawVersaWordmark(ctx: CanvasRenderingContext2D, x: number, baseline: number, height: number) {
  ctx.save();
  try {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = reject;
      image.src = wordmark.url;
    });
    const width = image.width / image.height * height;
    ctx.drawImage(image, x - width / 2, baseline - height, width, height);
  } catch {
    ctx.fillStyle = '#9b9b9b';
    ctx.fillText('VERSA', x, baseline);
  } finally {
    ctx.restore();
  }
}