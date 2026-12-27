export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path === '/admin/login') {
    return;
  }
  try {
    await useRequestFetch()<{ email: string }>('/api/admin/auth/session');
  } catch {
    return navigateTo(`/admin/login?next=${encodeURIComponent(to.fullPath)}`);
  }
});
