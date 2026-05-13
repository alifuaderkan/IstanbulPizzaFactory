import fs from 'fs/promises';
import prettier from 'prettier';

const DIST_HTML = 'dist/index.html';
const SITE_URL = 'https://www.istanbulpizzafactory.com';

async function fetchJson(url, key) {
    const res = await fetch(url, {
        headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
        },
    });

    if (!res.ok) {
        throw new Error(`HTTP ${res.status} -> ${url}`);
    }

    return res.json();
}

function replaceSection(html, sectionName, replacement) {
    const start = `<!-- ${sectionName}_START -->`;
    const end = `<!-- ${sectionName}_END -->`;

    const regex = new RegExp(`${start}[\\s\\S]*?${end}`, 'g');
    return html.replace(regex, replacement.trim());
}

async function main() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
        throw new Error('SUPABASE env eksik.');
    }

    const [seoData, galleryData] = await Promise.all([
        fetchJson(`${supabaseUrl}/rest/v1/seo_settings?select=*&limit=1`, supabaseKey),
        fetchJson(`${supabaseUrl}/rest/v1/gallery_images?select=*&order=idx.asc`, supabaseKey),
    ]);

    let html = await fs.readFile(DIST_HTML, 'utf8');

    const [
        cats,
        prods,
        settings,
        anns,
        camps
    ] = await Promise.all([
        fetchJson(`${supabaseUrl}/rest/v1/categories?select=*&order=idx.asc`, supabaseKey),
        fetchJson(`${supabaseUrl}/rest/v1/products?select=*&is_active=eq.true&order=idx.asc`, supabaseKey),
        fetchJson(`${supabaseUrl}/rest/v1/site_settings?select=*&limit=1`, supabaseKey),
        fetchJson(`${supabaseUrl}/rest/v1/announcements?select=*&is_active=eq.true&order=created_at.desc`, supabaseKey),
        fetchJson(`${supabaseUrl}/rest/v1/campaigns?select=*&is_active=eq.true`, supabaseKey),
    ]);

    const initialData = {
        categories: cats,
        products: prods,
        settings: settings?.[0] ?? null,
        announcements: anns ?? [],
        campaigns: camps ?? [],
    };

    const dataScript = `
<script id="__INITIAL_DATA__" type="application/json">
${JSON.stringify(initialData)}
</script>
`;

    html = html.replace('</head>', `${dataScript}\n</head>`);

    if (seoData?.length) {
        const payload = seoData[0];

        const seoBlock = `
<link rel="canonical" href="${SITE_URL}/">
<meta name="description" content="${payload.description ?? ''}">
<meta name="keywords" content="${payload.keywords ?? ''}">
<meta property="og:url" content="${SITE_URL}/">
<meta property="og:title" content="${payload.og_title ?? ''}">
<meta property="og:description" content="${payload.og_description || payload.description || ''}">
<meta property="og:image" content="${payload.og_image ?? ''}">
<meta name="twitter:card" content="summary_large_image">

<script type="application/ld+json">
${JSON.stringify(payload.schema ?? {}, null, 2)}
</script>
`.trim();

        html = replaceSection(html, 'SEO', seoBlock);
    }

    if (galleryData?.length) {
        await fs.mkdir('dist/gallery', { recursive: true });

        const slides = [];

        for (let i = 0; i < galleryData.length; i++) {
            const img = galleryData[i];
            if (!img?.image_url) continue;

            const fileName = `gallery-${i}.webp`;
            const localPath = `/gallery/${fileName}`;

            const response = await fetch(img.image_url);
            if (!response.ok) continue;

            const buffer = Buffer.from(await response.arrayBuffer());
            await fs.writeFile(`dist/gallery/${fileName}`, buffer);

            slides.push(`
<img
    src="${localPath}"
    class="gallery-item"
    alt="Galeri Görseli"
    width="700"
    height="800"
    ${i < 2 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" decoding="async"'}
/>
`.trim());
        }

        const galleryBlock = `
<div class="gallery-track">
${slides.join('\n')}
</div>
`.trim();

        html = replaceSection(html, 'GALLERY', galleryBlock);
    }

    html = html.replace(/<!--\s?(SEO|GALLERY)_(START|END)\s?-->/g, '');

    const cssLinkRegex = /<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/i;
    const match = html.match(cssLinkRegex);

    let minifiedCss = '';

    if (match) {
        const cssUrl = match[1];

        if (!cssUrl.startsWith('http')) {
            const cssFilePath = 'dist/' + cssUrl.replace(/^\//, '');
            try {
                minifiedCss = await fs.readFile(cssFilePath, 'utf8');
                html = html.replace(match[0], '');
            } catch (err) {
                console.error(`CSS dosyası okunamadı: ${cssFilePath}`, err);
            }
        }
    }

    html = html.replace(/\n{3,}/g, '\n\n').trim();

    html = await prettier.format(html, {
        parser: 'html',
        printWidth: 100,
        tabWidth: 4,
        useTabs: false,
        htmlWhitespaceSensitivity: 'ignore',
    });

    if (minifiedCss) {
        html = html.replace('</head>', `\n<style>${minifiedCss}</style>\n</head>`);
    }

    await fs.writeFile(DIST_HTML, html);
    console.log('✅ dist/index.html prettified.');
}

main().catch((err) => {
    console.error('❌ build.js hatası:', err);
    process.exit(1);
});