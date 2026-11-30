/**
 * Shrink an image data URL so its longest side is at most `max` px. Logos go into every
 * backup, and phone photos are several MB, so they are stored small.
 */
export function downscaleImage(dataUrl, max = 400) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const hgt = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = hgt;
      canvas.getContext('2d').drawImage(img, 0, 0, w, hgt);
      const isJpeg = /^data:image\/jpe?g/i.test(dataUrl);
      resolve(isJpeg ? canvas.toDataURL('image/jpeg', 0.85) : canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('The image could not be read'));
    img.src = dataUrl;
  });
}
