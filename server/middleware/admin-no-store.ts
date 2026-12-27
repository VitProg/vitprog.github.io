export default defineEventHandler((event) => {
  if ((event.node.req.url ?? '').startsWith('/api/admin/')) {
    setHeader(event, 'Cache-Control', 'no-store');
  }
});
