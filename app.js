import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'SUPABASE_URL';
const supabaseKey = 'SUPABASE_KEY';
const supabase = createClient(supabaseUrl, supabaseKey);

document.addEventListener('DOMContentLoaded', () => {
    const scrollTopBtn = document.getElementById('scrollTopBtn');
    const themeToggle = document.getElementById('themeToggle');
    const logo = document.getElementById('mainLogo');
    const ctaMenu = document.getElementById('ctaMenu');
    const gallery = document.querySelector('.gallery-container');
    const categoryContainer = document.getElementById('categoryContainer');
    const productList = document.getElementById('productList');
    const body = document.body;

    const urlParams = new URLSearchParams(window.location.search);
    const isMenuMode = urlParams.get('p') === 'menu';

    let allProducts = [];
    let siteSettingsData = null;
    let activeAnnouncements = [];
    let activeCampaigns = [];
    let dataReady = false;
    let secondaryLoaded = false;

    const calcPrice = (price, camp) => {
        if (!camp) return price;
        return camp.discount_type === 'percentage'
            ? price * (1 - (camp.discount_value / 100))
            : Math.max(0, price - camp.discount_value);
    };

    const escapeHtml = (text) => String(text ?? '').replace(/</g, '&lt;');

    function renderCategories(categories = []) {
        categoryContainer.innerHTML = categories.map(cat => `
            <div class="cat-btn glass" data-slug="${cat.slug}" data-id="${cat.id}">
                ${cat.image_url ? `<img src="${cat.image_url}" class="cat-img" alt="${cat.name}" loading="lazy" width="80" height="80" decoding="async">` : ''}
                <span>${cat.name}</span>
            </div>
        `).join('');
    }

    function applySiteSettings() {
        if (!siteSettingsData) return;

        const { yemeksepeti_link, trendyol_link, address, phone, working_hours, email, motto } = siteSettingsData;

        const ysLink = document.querySelector('a[href*="yemeksepeti.com"]');
        if (ysLink && yemeksepeti_link) ysLink.href = yemeksepeti_link;

        const tyLink = document.querySelector('a[href*="trendyolgo.com"]');
        if (tyLink && trendyol_link) tyLink.href = trendyol_link;

        const contactSection = document.querySelector('.contact-section');
        if (contactSection) {
            contactSection.innerHTML = `
                <h3>İletişim</h3>
                <p>📍 ${escapeHtml(address)}</p>
                <p>📞 ${escapeHtml(phone)}</p>
                <p>⏰ ${escapeHtml(working_hours)}</p>
                <p>✉️ <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></p>
            `;
        }

        const mottoSection = document.getElementById('site-motto-section');
        const mottoText = document.getElementById('site-motto-text');
        if (mottoSection && mottoText && motto?.trim()) {
            mottoText.innerHTML = escapeHtml(motto).replace(/\n/g, '<br>');
            mottoSection.style.display = 'block';
        }
    }

    function handlePopups() {
        if (!siteSettingsData) return;

        const now = Date.now();
        const oneMonth = 30 * 24 * 60 * 60 * 1000;
        const lastOnbTime = localStorage.getItem('ipf_onb_time');

        const needsOnboarding = !lastOnbTime || (now - parseInt(lastOnbTime, 10)) > oneMonth;
        const seenAnns = JSON.parse(localStorage.getItem('ipf_seen_anns') || '[]');
        const hasNewAnnouncements = activeAnnouncements.some(a => !seenAnns.includes(a.id));

        if (needsOnboarding && (siteSettingsData.onboarding_title || siteSettingsData.onboarding_text)) {
            showModalUI('onboarding');
        } else if (hasNewAnnouncements) {
            showModalUI('announcements');
        }
    }

    function showModalUI(type) {
        const overlay = document.getElementById('onboarding');
        const card = overlay.querySelector('.onboarding-card');

        if (type === 'onboarding') {
            card.innerHTML = `
                <h2 class="text-2xl font-black mb-3">${escapeHtml(siteSettingsData.onboarding_title) || 'Hoş Geldiniz! 🍕'}</h2>
                <p class="text-gray-300 mb-4 text-sm sm:text-base leading-relaxed">${escapeHtml(siteSettingsData.onboarding_text)}</p>
                <button class="btn-close mt-6 w-full bg-[#a30000] text-white p-3 rounded-xl font-bold" id="btnModalClose">Devam Et ➔</button>
            `;
            overlay.style.display = 'flex';

            document.getElementById('btnModalClose').onclick = () => {
                overlay.style.display = 'none';
                localStorage.setItem('ipf_onb_time', Date.now().toString());

                const seenAnns = JSON.parse(localStorage.getItem('ipf_seen_anns') || '[]');
                if (activeAnnouncements.some(a => !seenAnns.includes(a.id))) {
                    setTimeout(() => showModalUI('announcements'), 350);
                }
            };
        } else if (type === 'announcements') {
            const announcementsHtml = activeAnnouncements.map(ann => `
                <div class="mb-4 pb-4 border-b border-white/10 last:border-0 last:mb-0 last:pb-0">
                    <h3 class="text-lg font-bold text-white">${escapeHtml(ann.title)}</h3>
                    <p class="text-sm text-gray-400 mt-1">${escapeHtml(ann.message)}</p>
                </div>
            `).join('');

            card.innerHTML = `
                <h2 class="text-xl sm:text-2xl font-black mb-4 text-orange-500 border-b border-white/10 pb-2">📢 Duyuru</h2>
                <div class="max-h-[50vh] overflow-y-auto no-scrollbar">${announcementsHtml}</div>
                <button class="btn-close mt-6 w-full bg-gray-700 hover:bg-gray-600 text-white p-3 rounded-xl font-bold transition" id="btnModalClose">Anladım, Kapat</button>
            `;
            overlay.style.display = 'flex';

            document.getElementById('btnModalClose').onclick = () => {
                overlay.style.display = 'none';
                localStorage.setItem('ipf_seen_anns', JSON.stringify(activeAnnouncements.map(a => a.id)));
            };
        }
    }

    function goToPage(pageId) {
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        document.getElementById(pageId).classList.add('active');
        window.scrollTo(0, 0);

        if (pageId === 'menuPage') {
            checkScroll();
            if (secondaryLoaded) handlePopups();
            document.title = 'Menü - Istanbul Pizza Factory';
        } else {
            scrollTopBtn.classList.remove('visible');
            document.title = 'Istanbul Pizza Factory - Anasayfa';
        }
    }

    if (isMenuMode) {
        goToPage('menuPage');
        window.history.replaceState({}, document.title, window.location.pathname);
    }

    const savedTheme = localStorage.getItem('pizzaFactoryTheme') || 'dark';
    body.setAttribute('data-theme', savedTheme);
    themeToggle.innerText = savedTheme === 'dark' ? '🌙' : '☀️';

    themeToggle.addEventListener('click', () => {
        const newTheme = body.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        body.setAttribute('data-theme', newTheme);
        themeToggle.innerText = newTheme === 'dark' ? '🌙' : '☀️';
        localStorage.setItem('pizzaFactoryTheme', newTheme);
    });

    ctaMenu.addEventListener('click', () => goToPage('menuPage'));

    logo.addEventListener('click', () => {
        if (isMenuMode) return window.location.reload();

        logo.classList.remove('animate');
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                logo.classList.add('animate');
            });
        });

        goToPage('homePage');
    });

    let isScrolling = false;

    function checkScroll() {
        if (document.getElementById('menuPage').classList.contains('active')) {
            scrollTopBtn.classList.toggle('visible', window.scrollY > 300);
        }
    }

    window.addEventListener('scroll', () => {
        if (!isScrolling) {
            window.requestAnimationFrame(() => {
                checkScroll();
                isScrolling = false;
            });
            isScrolling = true;
        }
    }, { passive: true });

    scrollTopBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

    const lightbox = document.createElement('div');
    lightbox.className = 'lightbox-overlay';
    lightbox.innerHTML = `<span class="lightbox-close">&times;</span><img class="lightbox-img" src="" alt="Büyütülmüş Görsel">`;
    document.body.appendChild(lightbox);

    const lightboxImg = lightbox.querySelector('.lightbox-img');
    const closeLightbox = () => {
        lightbox.classList.remove('active');
        gallery.style.animationPlayState = '';
    };

    lightbox.querySelector('.lightbox-close').addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', (e) => { if (e.target !== lightboxImg) closeLightbox(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && lightbox.classList.contains('active')) closeLightbox(); });

    productList.style.display = 'none';
    categoryContainer.classList.add('landing-mode');

    if (isMenuMode) {
        ['.map-section', '.gallery-wrapper', '#site-motto-section'].forEach(sel => document.querySelector(sel)?.remove());
    }

    function renderProducts(categoryId) {
        const filteredProducts = allProducts.filter(p => p.category_id === categoryId);

        const bundleCampaigns = activeCampaigns.filter(c => c.type === 'bundle' && c.target_categories?.includes(categoryId));
        const campaignProducts = [];
        const normalProducts = [];

        filteredProducts.forEach(product => {
            const prodCamp = activeCampaigns.find(c =>
                c.type === 'discount' && (c.target_categories?.includes(categoryId) || c.target_products?.includes(product.id))
            );

            product.activeCampaign = prodCamp || null;
            prodCamp ? campaignProducts.push(product) : normalProducts.push(product);
        });

        if (!campaignProducts.length && !normalProducts.length && !bundleCampaigns.length) {
            return productList.innerHTML = '<p style="text-align:center;">Bu kategoride henüz ürün bulunmuyor.</p>';
        }

        productList.innerHTML = '';

        const allCardElements = [];

        bundleCampaigns.forEach(bundle => {
            allCardElements.push(`
                <div class="product-card glass relative bundle-card" style="border: 2px solid var(--accent-red);">
                    <div class="campaign-badge" style="background-color: var(--accent-red);">${bundle.badge_text || '🔥 KOMBİNE MENÜ'}</div>
                    <div class="product-main">
                        <div class="product-info" style="width: 100%;">
                            <h4 style="color: var(--accent-red); font-size: 1.1rem; padding-right: 20px;">${bundle.title}</h4>
                            ${bundle.description ? `<p style="font-size: 0.85rem; color: var(--sub-text); margin-top: 4px;">${bundle.description}</p>` : ''}
                            <div class="price-wrapper" style="margin-top: 10px;">
                                <p class="current-price" style="font-size: 1.25rem;">${bundle.bundle_price} ₺</p>
                            </div>
                        </div>
                    </div>
                </div>
            `);
        });

        const pushProductsToHtml = (products) => {
            products.forEach(product => {
                const camp = product.activeCampaign;
                const pricingHtml = product.pricing?.length > 1 ? product.pricing.map((p, i) => {
                    const newPrice = calcPrice(p.price, camp);
                    return `<button class="size-btn ${i === 0 ? 'active' : ''}" data-old-price="${p.price}" data-new-price="${newPrice.toFixed(2)}" data-has-camp="${!!camp}">${p.size}</button>`;
                }).join('') : '';

                const defaultOld = product.pricing?.[0]?.price || 0;
                const defaultNew = calcPrice(defaultOld, camp);

                const priceDisplayHtml = camp
                    ? `<div class="price-container"><span class="old-price">${defaultOld} ₺</span><span class="new-price">${defaultNew.toFixed(2)} ₺</span></div>`
                    : `<p class="current-price">${defaultOld} ₺</p>`;

                const badgeHtml = camp ? `<div class="campaign-badge">${camp.badge_text || `🏷️ ${camp.discount_type === 'percentage' ? '%'+camp.discount_value : camp.discount_value+'₺'} İNDİRİM`}</div>` : '';
                const notesHtml = product.notes?.trim() ? `<div class="detail-item"><span class="detail-label">Notlar</span>${product.notes}</div>` : '';

                allCardElements.push(`
                    <div class="product-card glass relative">
                        ${badgeHtml}
                        <div class="product-main">
                            <img src="${product.image_url}" class="product-img" alt="${product.name}" loading="lazy" width="80" height="80" decoding="async">
                            <div class="product-info">
                                <h4 class="pr-6">${product.name}</h4>
                                <div class="price-wrapper">${priceDisplayHtml}</div>
                                <div class="size-selector">${pricingHtml}</div>
                            </div>
                        </div>
                        <div class="product-details">
                            <div class="detail-item"><span class="detail-label">İçindekiler</span>${product.ingredients}</div>
                            ${notesHtml}
                        </div>
                    </div>
                `);
            });
        };

        pushProductsToHtml(campaignProducts);
        pushProductsToHtml(normalProducts);

        let currentIndex = 0;
        const chunkSize = 8;

        function renderChunk() {
            const chunk = allCardElements.slice(currentIndex, currentIndex + chunkSize);
            if (chunk.length === 0) return;

            productList.insertAdjacentHTML('beforeend', chunk.join(''));
            currentIndex += chunkSize;

            if (currentIndex < allCardElements.length) {
                window.requestAnimationFrame(renderChunk);
            }
        }

        window.requestAnimationFrame(renderChunk);
    }

    categoryContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('.cat-btn');
        if (!btn) return;

        categoryContainer.classList.remove('landing-mode');
        productList.style.display = '';

        document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderProducts(btn.getAttribute('data-id'));
    });

    productList.addEventListener('click', (e) => {
        if (e.target.classList.contains('size-btn')) {
            const card = e.target.closest('.product-card');
            card.querySelectorAll('.size-btn').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');

            const { oldPrice, newPrice, hasCamp } = e.target.dataset;
            card.querySelector('.price-wrapper').innerHTML = hasCamp === 'true'
                ? `<div class="price-container"><span class="old-price">${oldPrice} ₺</span><span class="new-price">${newPrice} ₺</span></div>`
                : `<p class="current-price">${newPrice} ₺</p>`;
            return e.stopPropagation();
        }

        const clickedCard = e.target.closest('.product-card');
        if (clickedCard) {
            const isOpen = clickedCard.classList.contains('open');
            document.querySelectorAll('.product-card').forEach(c => c.classList.remove('open'));
            if (!isOpen) clickedCard.classList.add('open');
        }
    });

    async function loadInitialData() {
        const staticDataEl = document.getElementById('__INITIAL_DATA__');

        if (staticDataEl?.textContent?.trim()) {
            try {
                const initialData = JSON.parse(staticDataEl.textContent);

                allProducts = initialData.products || [];
                activeCampaigns = initialData.campaigns || [];
                activeAnnouncements = initialData.announcements || [];
                siteSettingsData = initialData.settings || null;

                renderCategories(initialData.categories || []);
                applySiteSettings();
                dataReady = true;
                secondaryLoaded = true;

                return;
            } catch (err) {
                console.error('Embedded data parse edilemedi:', err);
            }
        }

        const [
            { data: catsData, error: catsErr },
            { data: prodsData, error: prodsErr }
        ] = await Promise.all([
            supabase.from('categories').select('id,name,slug,image_url,idx').order('idx', { ascending: true }),
            supabase.from('products').select('id,name,slug,category_id,image_url,ingredients,notes,pricing,is_active,idx').eq('is_active', true).order('idx', { ascending: true })
        ]);

        if (catsErr) console.error('Kategoriler çekilemedi:', catsErr);
        if (prodsErr) console.error('Ürünler çekilemedi:', prodsErr);

        allProducts = prodsData || [];
        renderCategories(catsData || []);

        dataReady = true;
    }

    async function loadSecondaryData() {
        if (secondaryLoaded) return;
        secondaryLoaded = true;

        const [
            { data: settingsData },
            { data: annData },
            { data: campsData }
        ] = await Promise.all([
            supabase.from('site_settings').select('id,phone,address,email,working_hours,yemeksepeti_link,trendyol_link,onboarding_title,onboarding_text,motto,last_pricing_date').single(),
            supabase.from('announcements').select('id,title,message,is_active,created_at 3').eq('is_active', true).order('created_at', { ascending: false }),
            supabase.from('campaigns').select('id,title,description,type,discount_type,discount_value,bundle_price,target_categories,is_time_bound,start_date,end_date,is_active,created_at,target_products,badge_text').eq('is_active', true)
        ]);

        siteSettingsData = settingsData || siteSettingsData;
        activeAnnouncements = annData || activeAnnouncements;
        activeCampaigns = campsData || activeCampaigns;

        applySiteSettings();

        if (document.getElementById('menuPage').classList.contains('active')) {
            handlePopups();

            const activeCatBtn = document.querySelector('.cat-btn.active');
            if (activeCatBtn) {
                renderProducts(activeCatBtn.getAttribute('data-id'));
            }
        }
    }

    loadInitialData().then(() => {
        if (isMenuMode) {
            handlePopups();
        }

        const loadLater = () => loadSecondaryData();

        if ('requestIdleCallback' in window) {
            requestIdleCallback(loadLater, { timeout: 2000 });
        } else {
            setTimeout(loadLater, 800);
        }
    });

    const mapIframe = document.querySelector('.map-section iframe');
    if (mapIframe) {
        const mapObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const iframe = entry.target;
                    iframe.src = iframe.dataset.src;
                    observer.unobserve(iframe);
                }
            });
        }, {
            rootMargin: '200px 0px',
            threshold: 0.01
        });

        mapObserver.observe(mapIframe);
    }
});