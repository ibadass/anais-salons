import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export const isPdf = file => file?.type === 'application/pdf' || (!file?.type && /\.pdf$/i.test(file?.name || ''));

// Dessine une page d’un PDF ou une image dans un canvas ; renvoie aussi le nombre de pages.
export async function renderPlanPage(file, pageNumber = 1, { maxSize = 1600 } = {}) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  let pages = 1;
  if (isPdf(file)) {
    const pdfjs = await import('pdfjs-dist/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
      const pdf = await task.promise;
      pages = pdf.numPages;
      if (pageNumber > pdf.numPages) throw new Error(`Ce PDF contient ${pdf.numPages} page(s). Choisis une page existante.`);
      const page = await pdf.getPage(pageNumber), original = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3, maxSize / Math.max(original.width, original.height)) });
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      await page.render({ canvasContext: ctx, viewport }).promise;
      page.cleanup();
    } finally { await task.destroy(); }
  } else {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (image.naturalWidth * image.naturalHeight > 40000000) throw new Error('Image trop grande : utilise une image de 40 mégapixels maximum.');
      const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    } finally { URL.revokeObjectURL(url); }
  }
  return { canvas, pages };
}
