import type { APIRoute } from 'astro';
import { isLocale } from '@/lib/cv';
import { getCvPdf } from '@/lib/cv-pdf';

export const GET: APIRoute = async ({ params }) => {
  if (!isLocale(params.locale)) return new Response(null, { status: 404 });

  try {
    const bytes = await getCvPdf(params.locale);
    return new Response(new Uint8Array(bytes), { headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="Viktor_Zhokhov_CV_${params.locale.toUpperCase()}.pdf"`,
      'Cache-Control': 'no-cache',
    } });
  } catch (error) {
    console.error('CV PDF generation failed', error);
    return new Response('PDF is currently unavailable.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
};
