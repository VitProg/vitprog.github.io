import { getShortCvPdf } from '../../lib/cv-short-pdf';
import { getCvPdf } from '../../lib/cv-pdf';
import { isLocale, type Locale } from '../../lib/cv';

export default defineEventHandler(async (event) => {
  const file = getRouterParam(event, 'file') ?? '';
  const short = /-short\.pdf$/i.test(file);
  const rawLocale = file.replace(/(?:-short)?\.pdf$/i, '').toLowerCase();
  if (!/^(en|ru|es)(-short)?\.pdf$/i.test(file) || !isLocale(rawLocale)) {
    throw createError({ statusCode: 404 });
  }
  const locale: Locale = rawLocale;
  try {
    const bytes = await (short ? getShortCvPdf(locale) : getCvPdf(locale));
    setHeader(event, 'Content-Type', 'application/pdf');
    setHeader(
      event,
      'Content-Disposition',
      `inline; filename="Viktor_Zhokhov_CV_${locale.toUpperCase()}${short ? '_SHORT_ATS' : ''}.pdf"`,
    );
    setHeader(event, 'Cache-Control', 'no-cache');
    return new Uint8Array(bytes);
  } catch (error) {
    console.error('CV PDF generation failed', error);
    throw createError({ statusCode: 503, statusMessage: 'PDF is currently unavailable.' });
  }
});
