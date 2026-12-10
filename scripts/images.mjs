// Downloads listing photos and makes resized WebP copies. A failed photo keeps its original URL.
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
const WIDTHS = [400, 800, 1600];

export async function optimizeImages(urls, root, dist) {
  const cache = path.join(root, ".image-cache"), out = path.join(dist, "img"), map = new Map();
  await fs.mkdir(cache, { recursive: true });
  await fs.mkdir(out, { recursive: true });
  const queue = [...new Set(urls)];
  const worker = async () => {
    for (let url; (url = queue.pop()); ) {
      const id = crypto.createHash("sha1").update(url).digest("hex").slice(0, 12);
      try {
        let source;
        const files = WIDTHS.map((w) => `${id}-${w}.webp`);
        for (const [i, file] of files.entries()) {
          const cached = path.join(cache, file);
          if (!(await fs.stat(cached).catch(() => null))) {
            if (!source) {
              const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              source = Buffer.from(await res.arrayBuffer());
            }
            await sharp(source).rotate().resize({ width: WIDTHS[i], withoutEnlargement: true }).webp({ quality: 74 }).toFile(cached);
          }
          await fs.copyFile(cached, path.join(out, file));
        }
        map.set(url, id);
      } catch (error) {
        console.warn(`Kept original photo (${error.message}): ${url}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  console.log(`Optimised ${map.size} photo(s).`);
  return map;
}
