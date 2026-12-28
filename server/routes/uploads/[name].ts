import { serveStatic } from 'h3';
import { publicAssetPath, createReadStream, statSync } from '../../lib/asset-files';
export default defineEventHandler((event) => {
  const name = getRouterParam(event, 'name') ?? '';
  const file = publicAssetPath(name);
  if (!file) {
    throw createError({ statusCode: 404 });
  }
  setHeader(event, 'X-Content-Type-Options', 'nosniff');
  setHeader(event, 'Cache-Control', 'public, max-age=86400');
  return serveStatic(event, {
    getMeta: () => {
      const stat = statSync(file);
      return {
        size: stat.size,
        mtime: stat.mtime,
        type: name.endsWith('.png')
          ? 'image/png'
          : name.endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg',
      };
    },
    getContents: () => createReadStream(file),
  });
});
