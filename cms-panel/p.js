import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

const supabaseUrl = 'SUPABASE_URL';
const supabaseKey = 'SUPABASE_KEY';
const supabase = createClient(supabaseUrl, supabaseKey);

let newFactorId = null;

// Sık Kullanılan DOM Elementleri (Önbellek)
const modalOverlay = document.getElementById('modal-overlay');
const categoryModal = document.getElementById('category-modal');
const productModal = document.getElementById('product-modal');
const smartPricingModal = document.getElementById('smart-pricing-modal');
const campaignModal = document.getElementById('campaign-modal');

// Ortak Yükleme Yardımcısı (Optimizasyon)
const uploadToSupabase = async (fileName, fileData) => {
    const { data, error } = await supabase.storage.from('images').upload(fileName, fileData, { upsert: true });
    if (error) throw error;
    return supabase.storage.from('images').getPublicUrl(fileName).data.publicUrl;
};

const redirectWithBust = (path) => {
    const cleanPath = path.startsWith('/') ? path.substring(1) : path;
    window.location.replace(cleanPath + "?v=" + new Date().getTime());
};

const escapeHTML = (str) => {
    if (!str) return '';
    return str.toString().replace(/[&<>'"]/g,
        tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag])
    );
};

const revealUI = () => {
    const loadingScreen = document.getElementById('loading-screen');
    const appContent = document.getElementById('app-content');
    loadingScreen.style.opacity = '0';
    setTimeout(() => {
        loadingScreen.classList.add('hidden');
        appContent.classList.remove('hidden');
        setTimeout(() => appContent.classList.remove('opacity-0'), 50);
    }, 300);
};

// --- DİNAMİK TELEGRAM STİL OTP LOGIC (MOBİL KUSURSUZ v3) ---
function setupOtpGroup(containerId, buttonId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    const inputs = container.querySelectorAll('.otp-input');
    const targetBtn = document.getElementById(buttonId);

    inputs.forEach((input, index) => {
        input.addEventListener('focus', (e) => e.target.select());

        input.addEventListener('paste', (e) => {
            e.preventDefault();
            const pastedData = (e.clipboardData || window.clipboardData).getData('text');
            const chars = pastedData.replace(/[^0-9]/g, '').split('').slice(0, 6);
            if (chars.length > 0) {
                inputs.forEach((inp, i) => inp.value = chars[i] || '');
                if (chars.length === 6) {
                    inputs[5].focus();
                    if(targetBtn) targetBtn.click();
                } else {
                    inputs[chars.length].focus();
                }
            }
        });

        input.addEventListener('input', (e) => {
            if (e.inputType === 'deleteContentBackward' && input.value === '') {
                if (index > 0) {
                    inputs[index - 1].focus();
                    inputs[index - 1].value = '';
                }
                return;
            }

            let val = e.target.value.replace(/[^0-9]/g, '');
            if (val.length > 1) { 
                const chars = val.split('').slice(0, 6);
                inputs.forEach((inp, i) => inp.value = chars[i] || '');
                if (chars.length === 6) {
                    inputs[5].focus();
                    if(targetBtn) targetBtn.click();
                } else {
                    inputs[chars.length].focus();
                }
                return;
            }
            
            e.target.value = val;
            if (val !== '') {
                if (index < 5) inputs[index + 1].focus();
                else if (targetBtn) targetBtn.click();
            }
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Backspace' || e.keyCode === 8) {
                if (input.value === '' && index > 0) {
                    e.preventDefault(); 
                    inputs[index - 1].focus();
                    inputs[index - 1].value = '';
                }
            }
        });
    });
}

setupOtpGroup('mfa-setup-form', 'verifySetupBtn');

document.getElementById('logoutBtn').addEventListener('click', async () => {
    try { await supabase.auth.signOut(); } catch(e) { console.error(e); }
    localStorage.clear();
    sessionStorage.clear();
    redirectWithBust('admin.html');
});

window.addEventListener('DOMContentLoaded', async () => {
    try {
        const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
        if (sessionErr || !session) return redirectWithBust('admin.html');

        const { data: factors, error: factorsErr } = await supabase.auth.mfa.listFactors();
        if (factorsErr) throw factorsErr;

        const verifiedDevice = factors?.totp?.find(f => f.status === 'verified');
        const { data: aal, error: aalErr } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aalErr) throw aalErr;

        if (verifiedDevice && aal?.currentLevel === 'aal2') {
            document.getElementById('menu-card').classList.remove('hidden');
            revealUI();
            fetchCategories();
        } else if (!verifiedDevice) {
            document.getElementById('mfa-setup-section').classList.remove('hidden');
            revealUI();

            const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
            if (error) throw error;

            if (data) {
                newFactorId = data.id;
                const qrContainer = document.getElementById('qr-container');
                qrContainer.innerHTML = data.totp.qr_code;
            
                const svg = qrContainer.querySelector('svg');
                if (svg) {
                    svg.setAttribute('width', '100%');
                    svg.setAttribute('height', '100%');
                    svg.style.width = '100%';
                    svg.style.height = '100%';
                    svg.style.display = 'block';
                    if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 256 256`); 
                }
                document.getElementById('manual-key').innerText = data.totp.secret;
            }
        } else {
            return redirectWithBust('admin.html');
        }
    } catch (error) {
        console.error("Dashboard Init Error:", error);
        redirectWithBust('admin.html');
    }
});

// --- SEKME GEÇİŞ OPTİMİZASYONU ---
const tabContents = ['menu-card', 'marketing-card', 'gallery-card', 'settings-card', 'account-card'];
const sidebarItems = document.querySelectorAll('.sidebar-item');

const switchTab = (targetId) => {
    sidebarItems.forEach(i => {
        const isActive = i.getAttribute('data-target') === targetId;
        i.classList.toggle('active', isActive);
        i.classList.toggle('text-gray-500', !isActive);
    });

    tabContents.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', id !== targetId);
    });
};

sidebarItems.forEach(item => {
    item.addEventListener('click', () => switchTab(item.getAttribute('data-target')));
});

document.getElementById('openSettingsBtn').addEventListener('click', () => switchTab('account-card'));

// Kopyalama Animasyonu
document.getElementById('copy-box').addEventListener('click', async () => {
    const code = document.getElementById('manual-key').innerText;
    if (code && code !== 'YÜKLENİYOR...') {
        try {
            await navigator.clipboard.writeText(code);
            const icon = document.getElementById('copy-icon');
            icon.innerText = '✅';
            setTimeout(() => { icon.innerText = '📋'; }, 2000);
        } catch (err) {}
    }
});

// --- KATEGORİ VE ÜRÜNLER (DRAG & DROP) MOTORU ---
let categoriesSortable = null;
let productsSortable = null;

async function fetchCategories() {
    const listDiv = document.getElementById('categories-list');
    try {
        const { data, error } = await supabase.from('categories').select('*').order('idx', { ascending: true });
        
        if (error) throw error;
        if (!data?.length) {
            listDiv.innerHTML = '<p class="text-gray-400 text-sm text-center py-4">Henüz kategori eklenmemiş.</p>';
            return;
        }

        listDiv.innerHTML = data.map(c => `
            <div class="glass p-3 sm:p-4 rounded-xl flex items-center justify-between gap-4 cursor-grab category-item transition border border-white/5 hover:border-white/20" data-id="${c.id}">
                <div class="flex items-center gap-3">
                    <span class="text-xl sm:text-2xl drag-handle cursor-grab hover:scale-110 transition text-gray-500">☰</span>
                    <div class="w-10 h-10 sm:w-12 sm:h-12 bg-gray-800 rounded-lg overflow-hidden flex items-center justify-center shrink-0">
                        ${c.image_url ? `<img src="${c.image_url}" class="w-full h-full object-cover">` : '🍕'}
                    </div>
                    <h3 class="font-bold text-white text-base sm:text-lg">${escapeHTML(c.name)}</h3>
                </div>
                <div class="flex items-center gap-2">
                    <button onclick="openCategoryProducts('${c.id}', '${escapeHTML(c.name)}')" class="bg-blue-600 hover:bg-blue-500 text-white px-2 py-1 sm:px-3 sm:py-2 rounded-lg text-[10px] sm:text-xs font-bold transition shadow-lg whitespace-nowrap">ÜRÜNLER ➔</button>
                    <button onclick="openCategoryModal('edit', '${c.id}')" class="bg-gray-700 hover:bg-gray-600 p-1.5 sm:p-2 rounded-lg transition text-xs sm:text-sm">✏️</button>
                    <button onclick="deleteCategory('${c.id}', '${c.image_url || ''}')" class="bg-red-900/40 hover:bg-red-600 p-1.5 sm:p-2 rounded-lg transition text-xs sm:text-sm">🗑️</button>
                </div>
            </div>
        `).join('');

        if (categoriesSortable) categoriesSortable.destroy();
        categoriesSortable = Sortable.create(listDiv, {
            handle: '.drag-handle',
            animation: 150,
            onEnd: async () => {
                const items = [...listDiv.querySelectorAll('.category-item')];
                const updatePromises = items.map((item, i) => supabase.from('categories').update({ idx: i }).eq('id', item.getAttribute('data-id')));
                await Promise.all(updatePromises);
            }
        });

    } catch (error) {
        console.error(error);
        listDiv.innerHTML = '<p class="text-red-500 text-center text-sm py-4 font-bold">Kategoriler yüklenemedi.</p>';
    }
}

window.openCategoryProducts = async (categoryId, categoryName) => {
    window.currentSelectedCategoryId = categoryId;
    document.getElementById('categories-view').classList.add('hidden');
    document.getElementById('products-view').classList.remove('hidden');
    document.getElementById('current-category-name').innerText = categoryName;
    
    const listDiv = document.getElementById('products-list');
    listDiv.innerHTML = '<div class="glass p-8 text-center"><p class="text-gray-400 animate-pulse text-sm">Ürünler yükleniyor...</p></div>';

    try {
        const { data, error } = await supabase.from('products').select('*').eq('category_id', categoryId).order('idx', { ascending: true });
            
        if (error) throw error;
        if (!data?.length) {
            listDiv.innerHTML = '<div class="glass p-6 text-center"><p class="text-gray-400 text-sm">Bu kategoride henüz ürün yok.</p></div>';
            return;
        }

        listDiv.innerHTML = data.map(p => {
            const price = (Array.isArray(p.pricing) && p.pricing.length > 0) ? p.pricing[0].price : 0;
            const img = p.image_url ? escapeHTML(p.image_url) : 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=100&q=80';
            
            return `
            <div class="glass p-3 sm:p-4 rounded-xl flex items-center justify-between gap-3 cursor-grab product-item hover:bg-white/5 transition" data-id="${p.id}">
                <div class="flex items-center gap-3 overflow-hidden">
                    <span class="text-xl drag-handle cursor-grab hover:scale-110 transition text-gray-500">☰</span>
                    <img src="${img}" class="w-12 h-12 rounded-lg object-cover border border-white/10 shrink-0">
                    <div class="min-w-0">
                        <h4 class="font-bold text-sm sm:text-base leading-tight truncate text-white">${escapeHTML(p.name)}</h4>
                        <p class="mt-1 text-[#a30000] font-black text-sm">${price} TL</p>
                    </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <span class="text-[10px] sm:text-xs font-bold ${p.is_active ? 'text-green-500' : 'text-red-500'}">${p.is_active ? 'Aktif' : 'Pasif'}</span>
                    <button onclick="openProductModal('edit', '${p.id}')" class="bg-gray-700 hover:bg-gray-600 p-1.5 sm:p-2 rounded-lg transition text-xs sm:text-sm">✏️</button>                
                    <button onclick="deleteProduct('${p.id}', '${p.image_url || ''}')" class="bg-red-900/40 hover:bg-red-600 p-1.5 sm:p-2 rounded-lg transition text-xs sm:text-sm">🗑️</button>
                </div>
            </div>`;
        }).join('');

        if (productsSortable) productsSortable.destroy();
        productsSortable = Sortable.create(listDiv, { handle: '.drag-handle', animation: 150 });

    } catch (error) {
        listDiv.innerHTML = '<p class="text-red-500 p-4 font-bold text-sm text-center">Veriler çekilemedi.</p>';
    }
};

document.getElementById('backToCategoriesBtn').addEventListener('click', () => {
    document.getElementById('products-view').classList.add('hidden');
    document.getElementById('categories-view').classList.remove('hidden');
    fetchCategories(); 
});

// Resim İşleme 
async function processAndCropImage(file, fileName) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);
        
        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');

            const minDimension = Math.min(img.width, img.height);
            const startX = (img.width - minDimension) / 2;
            const startY = (img.height - minDimension) / 2;
            const finalSize = Math.min(200, minDimension);

            canvas.width = finalSize;
            canvas.height = finalSize;
            ctx.drawImage(img, startX, startY, minDimension, minDimension, 0, 0, finalSize, finalSize);

            canvas.toBlob((blob) => {
                if(blob) resolve(new File([blob], fileName, { type: 'image/webp' }));
                else reject(new Error('Canvas dönüştürme hatası'));
            }, 'image/webp', 0.8);
        };
        img.onerror = (err) => { URL.revokeObjectURL(objectUrl); reject(err); };
        img.src = objectUrl;
    });
}

async function processGalleryImage(file, fileName) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);
        
        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            const canvas = document.createElement('canvas');
            let width = img.width, height = img.height;

            if (width > 800 || height > 800) {
                if (width > height) { height = Math.round((height * 800) / width); width = 800; } 
                else { width = Math.round((width * 800) / height); height = 800; }
            }

            canvas.width = width; canvas.height = height;
            canvas.getContext('2d').drawImage(img, 0, 0, width, height);
            
            canvas.toBlob((blob) => {
                if(blob) resolve(new File([blob], fileName, { type: 'image/webp' }));
                else reject(new Error('Canvas hatası'));
            }, 'image/webp', 0.85);
        };
        img.onerror = (err) => { URL.revokeObjectURL(objectUrl); reject(err); };
        img.src = objectUrl;
    });
}

// Ayarları Çekme
async function fetchSettings() {
    const { data } = await supabase.from('site_settings').select('*').single();
    if (data) {
        ['phone', 'email', 'address'].forEach(key => {
            const el = document.getElementById(`set-${key}`);
            if (el) el.value = data[key] || '';
        });
        if(document.getElementById('set-ys')) document.getElementById('set-ys').value = data.yemeksepeti_link || '';
        if(document.getElementById('set-ty')) document.getElementById('set-ty').value = data.trendyol_link || '';
        
        if(document.getElementById('set-onb-title')) document.getElementById('set-onb-title').value = data.onboarding_title || '';
        if(document.getElementById('set-onb-text')) document.getElementById('set-onb-text').value = data.onboarding_text || '';
        if(document.getElementById('set-motto')) document.getElementById('set-motto').value = data.motto || '';
    }
}

// İletişim Kayıt
document.getElementById('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('saveSettingsBtn');
    btn.disabled = true; btn.innerText = "KAYDEDİLİYOR...";

    const updates = {
        phone: document.getElementById('set-phone').value,
        email: document.getElementById('set-email').value,
        address: document.getElementById('set-address').value,
        yemeksepeti_link: document.getElementById('set-ys').value,
        trendyol_link: document.getElementById('set-ty').value
    };

    const { error } = await supabase.from('site_settings').update(updates).eq('id', 1);
    if (error) alert("Hata: " + error.message);
    else alert("Ayarlar başarıyla güncellendi!");
    
    btn.disabled = false; btn.innerText = "AYARLARI KAYDET";
});

// Vitrin Kayıt
const marketingTextsForm = document.getElementById('marketing-texts-form');
if (marketingTextsForm) {
    marketingTextsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('saveMarketingTextsBtn');
        btn.disabled = true; btn.innerText = "KAYDEDİLİYOR...";

        const updates = {
            onboarding_title: document.getElementById('set-onb-title').value,
            onboarding_text: document.getElementById('set-onb-text').value,
            motto: document.getElementById('set-motto').value
        };

        const { error } = await supabase.from('site_settings').update(updates).eq('id', 1);
        if (error) alert("Hata: " + error.message);
        else alert("Vitrin metinleri başarıyla güncellendi!");
        
        btn.disabled = false; btn.innerText = "VİTRİN METİNLERİNİ KAYDET";
    });
}

// --- DUYURU (ONBOARDING) ---
let currentAnnouncements = []; 

async function fetchAnnouncements() {
    const listDiv = document.getElementById('announcements-list');
    const { data } = await supabase.from('announcements').select('*').order('created_at', { ascending: false });
    
    if (data) {
        currentAnnouncements = data;
        listDiv.innerHTML = data.map(ann => `
            <div class="bg-white/5 p-4 rounded-xl border border-white/10 flex justify-between items-center">
                <div class="flex-1">
                    <h4 class="font-bold text-white text-sm">${escapeHTML(ann.title)}</h4>
                    <p class="text-xs text-gray-400 mt-1">${escapeHTML(ann.message)}</p>
                </div>
                <div class="flex items-center gap-2 shrink-0 ml-2">
                    <button onclick="toggleAnn(${ann.id}, ${ann.is_active})" class="text-[10px] font-bold px-2 py-1 rounded ${ann.is_active ? 'bg-green-500/20 text-green-500' : 'bg-gray-500/20 text-gray-500'}">
                        ${ann.is_active ? 'AKTİF' : 'PASİF'}
                    </button>
                    <button onclick="editAnn(${ann.id})" class="bg-blue-900/40 hover:bg-blue-600 p-2 rounded-lg transition text-xs">✏️</button>
                    <button onclick="deleteAnn(${ann.id})" class="bg-red-900/40 hover:bg-red-600 p-2 rounded-lg transition text-xs">🗑️</button>
                </div>
            </div>
        `).join('');
    }
}

window.toggleAnn = async (id, currentStatus) => {
    await supabase.from('announcements').update({ is_active: !currentStatus }).eq('id', id);
    fetchAnnouncements();
};

window.deleteAnn = async (id) => {
    if(confirm("Bu duyuruyu silmek istediğine emin misin?")) {
        await supabase.from('announcements').delete().eq('id', id);
        fetchAnnouncements();
    }
};

window.editAnn = (id) => {
    const ann = currentAnnouncements.find(a => a.id === id);
    if (!ann) return;

    document.getElementById('ann-id').value = ann.id;
    document.getElementById('ann-title').value = ann.title;
    document.getElementById('ann-msg').value = ann.message;
    document.getElementById('ann-form-title').innerText = "Duyuruyu Düzenle";
    document.getElementById('ann-submit-btn').innerText = "Güncelle";
    document.getElementById('cancel-ann-btn').classList.remove('hidden');
    document.getElementById('add-announcement-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
};

document.getElementById('add-announcement-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('ann-id').value;
    const title = document.getElementById('ann-title').value;
    const message = document.getElementById('ann-msg').value;
    
    const btn = document.getElementById('ann-submit-btn');
    btn.disabled = true; btn.innerText = "KAYDEDİLİYOR...";

    if (id) await supabase.from('announcements').update({ title, message }).eq('id', id);
    else await supabase.from('announcements').insert([{ title, message }]);
    
    resetAnnForm();
    fetchAnnouncements();
});

document.getElementById('cancel-ann-btn').addEventListener('click', () => resetAnnForm());

function resetAnnForm() {
    const form = document.getElementById('add-announcement-form');
    form.reset();
    document.getElementById('ann-id').value = '';
    document.getElementById('ann-form-title').innerText = "Yeni Duyuru Ekle";
    const btn = document.getElementById('ann-submit-btn');
    btn.innerText = "Listeye Ekle";
    btn.disabled = false;
    document.getElementById('cancel-ann-btn').classList.add('hidden');
}

fetchSettings();
fetchGallery();
fetchAnnouncements();

// --- GALERİ MOTORU ---
const galleryGrid = document.getElementById('gallery-grid');
const galleryUpload = document.getElementById('gallery-upload');
let gallerySortable = null;

async function fetchGallery() {
    const { data, error } = await supabase.from('gallery_images').select('*').order('idx', { ascending: true }); 
    if (error) return console.error(error);

    const saveBtn = document.getElementById('saveGalleryOrderBtn');

    if (!data.length) {
        galleryGrid.innerHTML = '<p class="text-gray-400 text-sm col-span-full text-center py-4">Galeri şu an boş.</p>';
        saveBtn.classList.add('hidden'); 
        return;
    }

    saveBtn.classList.remove('hidden'); 

    galleryGrid.innerHTML = data.map(img => `
        <div class="relative group rounded-xl overflow-hidden border border-white/10 aspect-video gallery-item cursor-grab" data-id="${img.id}">
            <img src="${escapeHTML(img.image_url)}" class="w-full h-full object-cover">
            <div class="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex flex-col items-center justify-center gap-3">
                <span class="text-white text-3xl opacity-50">☰</span>
                <button onclick="deleteGalleryImage(${img.id}, '${escapeHTML(img.image_url)}')" class="bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded-lg font-bold text-xs shadow-lg relative z-10">SİL</button>
            </div>
        </div>
    `).join('');

    if (gallerySortable) gallerySortable.destroy();
    gallerySortable = Sortable.create(galleryGrid, { animation: 150, filter: 'button', preventOnFilter: false });
}

window.deleteGalleryImage = async (id, url) => {
    if(!confirm("Bu resmi silmek istediğine emin misin?")) return;
    const fileName = url.split('/').pop();
    await supabase.from('gallery_images').delete().eq('id', id);
    await supabase.storage.from('images').remove([fileName]);
    fetchGallery();
};

galleryUpload.addEventListener('change', async (e) => {
    const files = e.target.files;
    if (!files.length) return;

    for (let i = 0; i < files.length; i++) {
        const fileName = `${Date.now()}_${i}.webp`;
        const webpFile = await processGalleryImage(files[i], fileName);
        
        try {
            const publicUrl = await uploadToSupabase(fileName, webpFile);
            const currentCount = document.querySelectorAll('.gallery-item').length;
            await supabase.from('gallery_images').insert([{ image_url: publicUrl, idx: currentCount + i }]);
        } catch (err) { console.error("Yükleme hatası:", err); }
    }
    
    galleryUpload.value = '';
    fetchGallery();
});

document.getElementById('saveGalleryOrderBtn').addEventListener('click', async () => {
    const items = [...galleryGrid.querySelectorAll('.gallery-item')];
    if (!items.length || !confirm("Galeri sıralamasını kaydetmek istediğine emin misin?")) return;

    const btn = document.getElementById('saveGalleryOrderBtn');
    const originalText = btn.innerText;
    btn.disabled = true; btn.innerText = "KAYDEDİLİYOR...";

    try {
        const updatePromises = items.map((item, i) => supabase.from('gallery_images').update({ idx: i }).eq('id', item.getAttribute('data-id')));
        await Promise.all(updatePromises);
        alert("Galeri sıralaması başarıyla kaydedildi!");
        fetchGallery(); 
    } catch (err) {
        alert("Sıralama kaydedilirken hata oluştu!");
    } finally {
        btn.disabled = false; btn.innerText = originalText;
    }
});

// ==========================================
// KATEGORİ VE ÜRÜN CRUD & JSONB MOTORU
// ==========================================
window.currentSelectedCategoryId = null; 

// --- MODALLARI KAPATMA VE ARAYÜZ SIFIRLAMA ---
window.closeModal = () => {
    [modalOverlay, categoryModal, productModal, smartPricingModal, campaignModal].forEach(el => {
        if (el) el.classList.add('hidden');
    });
    
    ['category-form', 'product-form', 'smart-pricing-form', 'campaign-form'].forEach(id => {
        const form = document.getElementById(id);
        if (form) form.reset();
    });
    
    document.getElementById('pricing-container').innerHTML = '';
    
    // Yeni nesil resim butonlarının etiketlerini sıfırla
    const catLabel = document.getElementById('cat-image-label');
    if(catLabel) catLabel.innerText = '🖼️ Kategori Görseli Seç (Opsiyonel)';
    
    const prodLabel = document.getElementById('prod-image-label');
    if(prodLabel) prodLabel.innerText = '🖼️ Ürün Görseli Seç';
};

// ... JSONB fiyatlandırma yardımcı fonksiyonları (addPricingRow vs.) aynı kalıyor ...

window.addPricingRow = (size = '', price = '') => {
    const container = document.getElementById('pricing-container');
    const row = document.createElement('div');
    row.className = 'flex gap-2 items-center pricing-row';
    row.innerHTML = `
        <input type="text" placeholder="Boyut (Örn: Büyük)" value="${escapeHTML(size)}" class="w-1/2 bg-black/50 border border-white/10 p-2 rounded-lg text-white text-sm size-input" required>
        <input type="number" step="0.01" placeholder="Fiyat (TL)" value="${escapeHTML(price.toString())}" class="w-1/3 bg-black/50 border border-white/10 p-2 rounded-lg text-white text-sm price-input" required>
        <button type="button" class="bg-red-600 hover:bg-red-500 text-white p-2 rounded-lg text-sm" onclick="this.parentElement.remove()">🗑️</button>
    `;
    container.appendChild(row);
};

const getPricingData = () => {
    return Array.from(document.querySelectorAll('.pricing-row')).reduce((acc, row) => {
        const size = row.querySelector('.size-input').value.trim();
        const price = parseFloat(row.querySelector('.price-input').value);
        if (size && !isNaN(price)) acc.push({ size, price });
        return acc;
    }, []);
};

async function uploadCroppedImage(file) {
    const fileName = `menu_${Date.now()}_${Math.floor(Math.random() * 1000)}.webp`;
    const webpFile = await processAndCropImage(file, fileName); 
    return await uploadToSupabase(fileName, webpFile);
}

document.getElementById('addCategoryBtn').addEventListener('click', () => openCategoryModal('add'));

window.openCategoryModal = async (mode, id = null) => {
    document.getElementById('category-form').reset();
    document.getElementById('cat-id').value = '';
    document.getElementById('cat-modal-title').innerText = mode === 'add' ? 'Yeni Kategori Ekle' : 'Kategoriyi Düzenle';
    
    if (mode === 'edit' && id) {
        const { data } = await supabase.from('categories').select('*').eq('id', id).single();
        if (data) {
            document.getElementById('cat-id').value = data.id;
            document.getElementById('cat-name').value = data.name;
            document.getElementById('cat-slug').value = data.slug;
        }
    }
    
    modalOverlay.classList.remove('hidden');
    categoryModal.classList.remove('hidden');
};

// --- KATEGORİ KAYDETME VE RESİM DEĞİŞTİRME TEMİZLİĞİ ---
document.getElementById('category-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('cat-save-btn');
    btn.disabled = true; btn.innerText = "KAYDEDİLİYOR...";

    try {
        const id = document.getElementById('cat-id').value;
        const payload = { 
            name: document.getElementById('cat-name').value, 
            slug: document.getElementById('cat-slug').value 
        };
        const fileInput = document.getElementById('cat-image');
        
        if (fileInput.files.length > 0) {
            // Eğer yeni bir resim yüklendiyse, Storage'ı temizlemek için önce eski veriyi çekiyoruz
            if (id) {
                const { data: oldData } = await supabase.from('categories').select('image_url').eq('id', id).single();
                if (oldData && oldData.image_url) {
                    const oldFileName = oldData.image_url.split('/').pop();
                    await supabase.storage.from('images').remove([oldFileName]);
                }
            }
            payload.image_url = await uploadCroppedImage(fileInput.files[0]);
        }

        // Veritabanına Yazma İşlemi (Hata kontrolü eklendi)
        if (id) {
            const { error } = await supabase.from('categories').update(payload).eq('id', id);
            if (error) throw error;
        } else {
            payload.idx = document.querySelectorAll('.category-item').length; 
            const { error } = await supabase.from('categories').insert([payload]);
            if (error) throw error;
        }

        closeModal();
        fetchCategories();
    } catch (err) { 
        console.error("Kategori Kayıt Hatası:", err);
        alert("Kategori kaydedilirken hata oluştu! Girdiğiniz 'Kod Adı'nın benzersiz olduğundan emin olun."); 
    } 
    finally { btn.disabled = false; btn.innerText = "KAYDET"; }
});

document.getElementById('addProductBtn').addEventListener('click', () => openProductModal('add'));

window.openProductModal = async (mode, id = null) => {
    document.getElementById('product-form').reset();
    document.getElementById('prod-id').value = '';
    document.getElementById('pricing-container').innerHTML = '';
    document.getElementById('prod-modal-title').innerText = mode === 'add' ? 'Yeni Ürün Ekle' : 'Ürünü Düzenle';
    
    if (mode === 'edit' && id) {
        const { data } = await supabase.from('products').select('*').eq('id', id).single();
        if (data) {
            document.getElementById('prod-id').value = data.id;
            document.getElementById('prod-name').value = data.name;
            document.getElementById('prod-ingredients').value = data.ingredients || '';
            document.getElementById('prod-notes').value = data.notes || '';
            document.getElementById('prod-active').checked = data.is_active;
            
            if (Array.isArray(data.pricing)) data.pricing.forEach(p => addPricingRow(p.size, p.price));
        }
    } else { addPricingRow('', ''); }
    
    modalOverlay.classList.remove('hidden');
    productModal.classList.remove('hidden');
};

// --- ÜRÜN KAYDETME VE RESİM DEĞİŞTİRME TEMİZLİĞİ ---
document.getElementById('product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!window.currentSelectedCategoryId) return alert("Hata: Kategori seçili değil!");

    const pricing = getPricingData();
    if (!pricing.length) return alert("Lütfen en az bir boyut ve fiyat giriniz!");

    const btn = document.getElementById('prod-save-btn');
    btn.disabled = true; btn.innerText = "KAYDEDİLİYOR...";

    try {
        const id = document.getElementById('prod-id').value;
        const payload = {
            category_id: window.currentSelectedCategoryId,
            name: document.getElementById('prod-name').value,
            pricing: pricing, 
            ingredients: document.getElementById('prod-ingredients').value,
            notes: document.getElementById('prod-notes').value,
            is_active: document.getElementById('prod-active').checked
        };
        
        const fileInput = document.getElementById('prod-image');
        if (fileInput.files.length > 0) {
            // Yeni resim varsa eskiyi Storage'dan uçur
            if (id) {
                const { data: oldData } = await supabase.from('products').select('image_url').eq('id', id).single();
                if (oldData && oldData.image_url) {
                    const oldFileName = oldData.image_url.split('/').pop();
                    await supabase.storage.from('images').remove([oldFileName]);
                }
            }
            payload.image_url = await uploadCroppedImage(fileInput.files[0]);
        }

        // Veritabanına Yazma İşlemi (Hata kontrolü eklendi)
        if (id) {
            const { error } = await supabase.from('products').update(payload).eq('id', id);
            if (error) throw error;
        } else { 
            payload.idx = 999; 
            const { error } = await supabase.from('products').insert([payload]); 
            if (error) throw error;
        }

        closeModal();
        window.openCategoryProducts(window.currentSelectedCategoryId, document.getElementById('current-category-name').innerText);
    } catch (err) { 
        console.error("Ürün Kayıt Hatası:", err);
        alert("Ürün kaydedilirken hata oluştu!"); 
    } 
    finally { btn.disabled = false; btn.innerText = "KAYDET"; }
});

// --- HARD DELETE (SİLME) VE DEPOLAMA TEMİZLİĞİ FONKSİYONLARI ---
window.deleteCategory = async (id, imageUrl) => {
    if(!confirm("DİKKAT: Bu kategoriyi ve içindeki tüm ürünleri kalıcı olarak silmek istediğinize emin misiniz?")) return;
    
    // 1. Kategorinin kendi resmini sil
    if (imageUrl) {
        const fileName = imageUrl.split('/').pop();
        await supabase.storage.from('images').remove([fileName]);
    }
    
    // 2. Kategoriye ait ürünleri bul ve onların da resimlerini sil
    const { data: prods } = await supabase.from('products').select('image_url').eq('category_id', id);
    if (prods && prods.length > 0) {
        const filesToRemove = prods.map(p => p.image_url ? p.image_url.split('/').pop() : null).filter(Boolean);
        if (filesToRemove.length > 0) {
            await supabase.storage.from('images').remove(filesToRemove);
        }
    }
    
    // 3. Tablodan kategoriyi sil (ON DELETE CASCADE varsa ürünleri otomatik siler, yoksa hata verebilir)
    await supabase.from('categories').delete().eq('id', id);
    
    fetchCategories();
    document.getElementById('products-view').classList.add('hidden');
    document.getElementById('categories-view').classList.remove('hidden');
};

window.deleteProduct = async (id, imageUrl) => {
    if(!confirm("Bu ürünü kalıcı olarak silmek istediğinize emin misiniz?")) return;
    
    // Resmi depolamadan sil
    if (imageUrl) {
        const fileName = imageUrl.split('/').pop();
        await supabase.storage.from('images').remove([fileName]);
    }
    
    // Veritabanından ürünü sil
    await supabase.from('products').delete().eq('id', id);
    window.openCategoryProducts(window.currentSelectedCategoryId, document.getElementById('current-category-name').innerText);
};

document.getElementById('saveProductOrderBtn').addEventListener('click', async () => {
    const items = [...document.getElementById('products-list').querySelectorAll('.product-item')];
    if (!items.length || !confirm("Ürün sıralamasını kaydetmek istediğine emin misin?")) return;

    const btn = document.getElementById('saveProductOrderBtn');
    const originalText = btn.innerText;
    btn.disabled = true; btn.innerText = "KAYDEDİLİYOR...";

    try {
        const updatePromises = items.map((item, i) => supabase.from('products').update({ idx: i }).eq('id', item.getAttribute('data-id')));
        await Promise.all(updatePromises);
        alert("Sıralama başarıyla kaydedildi!");
        window.openCategoryProducts(window.currentSelectedCategoryId, document.getElementById('current-category-name').innerText);
    } catch (err) { alert("Hata oluştu!"); } 
    finally { btn.disabled = false; btn.innerText = originalText; }
});

// ==========================================
// AKILLI FİYATLANDIRMA (SMART PRICING)
// ==========================================
document.getElementById('smartPricingBtn').addEventListener('click', () => {
    modalOverlay.classList.remove('hidden');
    smartPricingModal.classList.remove('hidden');
});

document.getElementById('smart-pricing-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!confirm("⚠️ Tüm fiyatlar oran dahilinde değiştirilecek. Emin misin?")) return;

    const btn = document.getElementById('sp-save-btn');
    btn.disabled = true; btn.innerText = "HESAPLANIYOR...";

    try {
        const rate = parseFloat(document.getElementById('sp-rate').value);
        const { data: settings } = await supabase.from('site_settings').select('last_pricing_date').single();

        let daysDiff = 1;
        const today = new Date();
        
        if (settings?.last_pricing_date) {
            const lastDate = new Date(settings.last_pricing_date);
            daysDiff = Math.max(1, Math.floor((today.getTime() - lastDate.getTime()) / (1000 * 3600 * 24)));
        }

        const multiplier = 1 + ((rate * daysDiff) / 100); 
        const { data: products } = await supabase.from('products').select('*');

        const updatePromises = products.map((p) => {
            if (!Array.isArray(p.pricing)) return Promise.resolve();

            const newPricing = p.pricing.map(item => {
                let oldPrice = parseFloat(item.price);
                if (isNaN(oldPrice)) return item;
                let newPrice = oldPrice * multiplier;
                newPrice = newPrice > 50 ? Math.ceil(newPrice / 5) * 5 : Math.ceil(newPrice);
                return { ...item, price: newPrice };
            });

            return supabase.from('products').update({ pricing: newPricing }).eq('id', p.id);
        });
        
        await Promise.all(updatePromises);
        await supabase.from('site_settings').update({ last_pricing_date: today.toISOString() }).eq('id', 1);

        alert("✅ Başarılı! Fiyatlar yuvarlanarak güncellendi.");
        closeModal();
        if (window.currentSelectedCategoryId) window.openCategoryProducts(window.currentSelectedCategoryId, document.getElementById('current-category-name').innerText);
    } catch (error) { alert("Bir hata oluştu!"); } 
    finally { btn.disabled = false; btn.innerText = "FİYATLARI GÜNCELLE"; }
});

// ==========================================
// KAMPANYALAR (CAMPAIGNS) MOTORU
// ==========================================
const campTypeSelect = document.getElementById('camp-type');
const campDiscountTypeContainer = document.getElementById('discount-type-container');
const campValueLabel = document.getElementById('camp-value-label');
const campIsTimeBound = document.getElementById('camp-is-time-bound');
const campDatesContainer = document.getElementById('camp-dates-container');

if(campTypeSelect) {
    campTypeSelect.addEventListener('change', (e) => {
        const isBundle = e.target.value === 'bundle';
        campDiscountTypeContainer.classList.toggle('hidden', isBundle);
        campValueLabel.innerText = isBundle ? "Kombine Menü Sabit Fiyatı (₺)" : "İndirim Değeri";
    });
}

if (campIsTimeBound) {
    campIsTimeBound.addEventListener('change', (e) => {
        campDatesContainer.classList.toggle('hidden', !e.target.checked);
        if (e.target.checked) {
            const now = new Date();
            now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
            const todayISO = now.toISOString();
            
            const startInput = document.getElementById('camp-start');
            const endInput = document.getElementById('camp-end');
            if (!startInput.value) startInput.value = todayISO.slice(0, 16);
            if (!endInput.value) endInput.value = todayISO.split('T')[0] + 'T23:59';
        }
    });
}

const campEndInput = document.getElementById('camp-end');
if (campEndInput) {
    campEndInput.addEventListener('input', (e) => {
        const val = e.target.value;
        if (!val) { delete e.target.dataset.lastDate; return; }

        const datePart = val.split('T')[0];
        if (datePart !== e.target.dataset.lastDate) {
            e.target.value = datePart + 'T23:59';
            e.target.dataset.lastDate = datePart;
        }
    });
}

async function loadCampaignTargets() {
    const container = document.getElementById('camp-targets-container');
    if (!container) return;

    const [catRes, prodRes] = await Promise.all([
        supabase.from('categories').select('id, name').order('idx', { ascending: true }),
        supabase.from('products').select('id, name, category_id').eq('is_active', true).order('name', { ascending: true })
    ]);

    if (catRes.data && prodRes.data) {
        container.innerHTML = catRes.data.map(cat => {
            const catProducts = prodRes.data.filter(p => p.category_id === cat.id);
            if (!catProducts.length) return ''; 

            const productsHtml = catProducts.map(p => `
                <label class="flex items-center gap-2 text-[11px] sm:text-xs text-gray-300 cursor-pointer p-2 hover:bg-white/5 rounded ml-6 border-b border-white/5 last:border-0">
                    <input type="checkbox" value="${p.id}" class="camp-prod-checkbox rounded bg-black/50 border-white/20 accent-orange-500 shrink-0">
                    <span class="truncate">${escapeHTML(p.name)}</span>
                </label>
            `).join('');

            return `
                <div class="category-group border border-white/5 rounded-lg overflow-hidden mb-2 bg-black/20 transition-all">
                    <div class="flex items-center justify-between p-3 hover:bg-white/5 transition">
                        <label class="flex items-center gap-3 text-sm text-white cursor-pointer font-bold flex-1">
                            <input type="checkbox" value="${cat.id}" class="camp-cat-checkbox rounded bg-black/50 border-white/20 accent-orange-500">
                            ${escapeHTML(cat.name)}
                        </label>
                        <button type="button" class="text-gray-400 hover:text-white px-3 py-1 font-mono text-xs toggle-cat-btn">▼</button>
                    </div>
                    <div class="products-wrapper hidden bg-black/40 border-t border-white/5">
                        ${productsHtml}
                    </div>
                </div>
            `;
        }).join('');

        container.querySelectorAll('.category-group').forEach(group => {
            const catCheckbox = group.querySelector('.camp-cat-checkbox');
            const prodCheckboxes = group.querySelectorAll('.camp-prod-checkbox');
            const toggleBtn = group.querySelector('.toggle-cat-btn');
            
            toggleBtn.addEventListener('click', (e) => {
                e.preventDefault();
                const wrapper = group.querySelector('.products-wrapper');
                wrapper.classList.toggle('hidden');
                toggleBtn.innerText = wrapper.classList.contains('hidden') ? '▼' : '▲';
            });

            catCheckbox.addEventListener('change', (e) => prodCheckboxes.forEach(cb => cb.checked = e.target.checked));
            prodCheckboxes.forEach(cb => cb.addEventListener('change', () => {
                const checkedCount = group.querySelectorAll('.camp-prod-checkbox:checked').length;
                catCheckbox.checked = checkedCount === prodCheckboxes.length;
                catCheckbox.indeterminate = checkedCount > 0 && checkedCount < prodCheckboxes.length;
            }));
        });
    }
}

async function fetchCampaigns() {
    const listDiv = document.getElementById('campaigns-list');
    const { data } = await supabase.from('campaigns').select('*').order('created_at', { ascending: false });
    
    if (!data?.length) {
        listDiv.innerHTML = '<p class="text-gray-400 text-sm text-center py-4">Henüz aktif kampanya yok.</p>';
        return;
    }

    listDiv.innerHTML = data.map(c => {
        const typeStr = c.type === 'bundle' ? 'Kombine Menü' : (c.discount_type === 'percentage' ? '% İndirim' : 'Net İndirim');
        const valStr = c.type === 'bundle' ? `${c.bundle_price} ₺` : (c.discount_type === 'percentage' ? `%${c.discount_value}` : `${c.discount_value} ₺`);
        const timeStr = c.is_time_bound ? `⏳ ${new Date(c.end_date).toLocaleDateString('tr-TR')} bitiş` : '♾️ İptal Edilene Kadar';

        return `
            <div class="bg-white/5 p-4 rounded-xl border ${c.is_active ? 'border-orange-500/50' : 'border-white/10'} flex justify-between items-center transition">
                <div class="flex-1">
                    <div class="flex items-center gap-2 mb-1">
                        <h4 class="font-bold text-white text-sm sm:text-base">${escapeHTML(c.title)}</h4>
                        <span class="text-[10px] bg-black/50 px-2 py-0.5 rounded border border-white/10 text-gray-300">${typeStr}</span>
                    </div>
                    <p class="text-xs text-orange-400 font-bold">${valStr} <span class="text-gray-500 ml-2 font-normal">${timeStr}</span></p>
                </div>
                <div class="flex items-center gap-2 shrink-0 ml-2">
                    <button onclick="toggleCampaign(${c.id}, ${c.is_active})" class="text-[10px] font-bold px-2 py-1 rounded ${c.is_active ? 'bg-green-500/20 text-green-500' : 'bg-gray-500/20 text-gray-500'}">
                        ${c.is_active ? 'AKTİF' : 'PASİF'}
                    </button>
                    <button onclick="editCampaign(${c.id})" class="bg-blue-900/40 hover:bg-blue-600 p-2 rounded-lg transition text-xs">✏️</button>
                    <button onclick="deleteCampaign(${c.id})" class="bg-red-900/40 hover:bg-red-600 p-2 rounded-lg transition text-xs">🗑️</button>
                </div>
            </div>
        `;
    }).join('');
}

window.toggleCampaign = async (id, currentStatus) => {
    await supabase.from('campaigns').update({ is_active: !currentStatus }).eq('id', id);
    fetchCampaigns();
};

window.deleteCampaign = async (id) => {
    if(confirm("Emin misiniz?")) {
        await supabase.from('campaigns').delete().eq('id', id);
        fetchCampaigns();
    }
};

window.editCampaign = async (id) => {
    await loadCampaignTargets(); 

    const { data } = await supabase.from('campaigns').select('*').eq('id', id).single();
    if (!data) return alert("Veri alınamadı!");

    document.getElementById('camp-id').value = data.id;
    document.getElementById('camp-title').value = data.title || '';
    document.getElementById('camp-desc').value = data.description || '';
    document.getElementById('camp-type').value = data.type;
    document.getElementById('camp-badge-text').value = data.badge_text || '';

    const isBundle = data.type === 'bundle';
    campDiscountTypeContainer.classList.toggle('hidden', isBundle);
    campValueLabel.innerText = isBundle ? "Kombine Menü Sabit Fiyatı (₺)" : "İndirim Değeri";
    document.getElementById('camp-value').value = isBundle ? data.bundle_price : data.discount_value || '';
    if(!isBundle) document.getElementById('camp-discount-type').value = data.discount_type || 'percentage';

    document.getElementById('camp-is-time-bound').checked = data.is_time_bound;
    campDatesContainer.classList.toggle('hidden', !data.is_time_bound);
    
    if (data.is_time_bound) {
        const formatForDateTimeLocal = (dateStr) => {
            if(!dateStr) return '';
            const d = new Date(dateStr);
            d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
            return d.toISOString().slice(0, 16);
        };
        document.getElementById('camp-start').value = formatForDateTimeLocal(data.start_date);
        document.getElementById('camp-end').value = formatForDateTimeLocal(data.end_date);
    } else {
        document.getElementById('camp-start').value = '';
        document.getElementById('camp-end').value = '';
    }

    document.getElementById('camp-active').checked = data.is_active;

    document.querySelectorAll('.category-group').forEach(group => {
        const catCb = group.querySelector('.camp-cat-checkbox');
        const prodCbs = group.querySelectorAll('.camp-prod-checkbox');

        if ((data.target_categories || []).includes(catCb.value)) {
            catCb.checked = true;
            prodCbs.forEach(cb => cb.checked = true);
        } else {
            let checkedCount = 0;
            prodCbs.forEach(cb => {
                if ((data.target_products || []).includes(cb.value)) { cb.checked = true; checkedCount++; }
            });
            catCb.checked = checkedCount === prodCbs.length && prodCbs.length > 0;
            catCb.indeterminate = checkedCount > 0 && checkedCount < prodCbs.length;
        }
    });

    document.getElementById('camp-modal-title').innerText = 'Kampanyayı Düzenle';
    modalOverlay.classList.remove('hidden');
    campaignModal.classList.remove('hidden');
};

document.getElementById('addCampaignBtn').addEventListener('click', async () => {
    await loadCampaignTargets(); 
    document.getElementById('campaign-form').reset();
    document.getElementById('camp-id').value = '';
    document.getElementById('camp-modal-title').innerText = 'Yeni Kampanya Ekle';
    
    campDiscountTypeContainer.classList.remove('hidden'); 
    campDatesContainer.classList.add('hidden');
    
    modalOverlay.classList.remove('hidden');
    campaignModal.classList.remove('hidden');
});

document.getElementById('campaign-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('camp-save-btn');
    btn.disabled = true; btn.innerText = "KAYDEDİLİYOR...";

    try {
        const id = document.getElementById('camp-id').value;
        const type = document.getElementById('camp-type').value;
        const value = parseFloat(document.getElementById('camp-value').value);
        
        const payload = {
            title: document.getElementById('camp-title').value,
            description: document.getElementById('camp-desc').value,
            badge_text: document.getElementById('camp-badge-text').value || null,
            type: type,
            target_categories: [],
            target_products: [],
            is_time_bound: document.getElementById('camp-is-time-bound').checked,
            is_active: document.getElementById('camp-active').checked,
            start_date: document.getElementById('camp-is-time-bound').checked ? document.getElementById('camp-start').value || null : null,
            end_date: document.getElementById('camp-is-time-bound').checked ? document.getElementById('camp-end').value || null : null,
            bundle_price: type === 'bundle' ? value : null,
            discount_type: type === 'bundle' ? null : document.getElementById('camp-discount-type').value,
            discount_value: type === 'bundle' ? null : value
        };

        document.querySelectorAll('.category-group').forEach(group => {
            const catCb = group.querySelector('.camp-cat-checkbox');
            if (catCb.checked && !catCb.indeterminate) {
                payload.target_categories.push(catCb.value);
            } else {
                group.querySelectorAll('.camp-prod-checkbox:checked').forEach(cb => payload.target_products.push(cb.value));
            }
        });

        if(!payload.target_categories.length) payload.target_categories = null;
        if(!payload.target_products.length) payload.target_products = null;

        if (id) await supabase.from('campaigns').update(payload).eq('id', id);
        else await supabase.from('campaigns').insert([payload]);

        closeModal(); fetchCampaigns();
    } catch (err) { alert("Hata oluştu!"); } 
    finally { btn.disabled = false; btn.innerText = "KAYDET"; }
});

setTimeout(() => { if(document.getElementById('campaigns-list')) fetchCampaigns(); }, 500);

document.getElementById('updateAccountBtn').addEventListener('click', async () => {
    const oldPass = document.getElementById('old-password').value;
    const newPass = document.getElementById('new-password').value;
    const confirmPass = document.getElementById('confirm-password').value;

    if (!oldPass || !newPass || !confirmPass) return alert('Tüm şifre alanlarını doldurunuz.');
    if (newPass !== confirmPass) return alert('Yeni şifreler uyuşmuyor.');
    if (newPass.length < 6) return alert('Şifre en az 6 karakter olmalıdır.');

    const btn = document.getElementById('updateAccountBtn');
    btn.disabled = true; btn.innerText = 'KONTROL EDİLİYOR...';

    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error("Kullanıcı oturumu bulunamadı.");

        const { error: signInErr } = await supabase.auth.signInWithPassword({ email: user.email, password: oldPass });
        if (signInErr) throw new Error("Mevcut şifreyi yanlış girdiniz.");

        btn.innerText = 'GÜNCELLENİYOR...';
        const { error: updateErr } = await supabase.auth.updateUser({ password: newPass });
        if (updateErr) throw updateErr;

        alert('Şifre güncellendi. Sistemden çıkış yapılıyor.');
        await supabase.auth.signOut();
        localStorage.clear(); sessionStorage.clear();
        redirectWithBust('admin.html');
    } catch (err) { alert(err.message); } 
    finally {
        btn.disabled = false; btn.innerText = 'ŞİFREYİ GÜNCELLE';
        ['old-password', 'new-password', 'confirm-password'].forEach(id => document.getElementById(id).value = '');
    }
});

document.getElementById('set-favicon').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const label = document.getElementById('favicon-label');
    const originalText = label.innerHTML;
    label.innerHTML = "⏳ YÜKLENİYOR...";

    try {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);
        await new Promise((resolve, reject) => {
            img.onload = () => { URL.revokeObjectURL(objectUrl); resolve(); };
            img.onerror = reject; img.src = objectUrl;
        });

        const canvas = document.createElement('canvas');
        canvas.width = 192; canvas.height = 192;
        canvas.getContext('2d').drawImage(img, 0, 0, 192, 192);

        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        const icoFile = new File([blob], 'favicon.ico', { type: 'image/x-icon' });

        const { error } = await supabase.storage.from('images').upload('favicon.ico', icoFile, { upsert: true, cacheControl: '1' });
        if (error) throw error;
        alert("Favicon başarıyla güncellendi!");
    } catch (err) { alert("Hata oluştu."); } 
    finally { label.innerHTML = originalText; e.target.value = ''; }
});

// ==========================================
// MÜKEMMEL SEO & LLM & SCHEMA MOTORU
// ==========================================
let keywordsArray = [];
let sitePhoneForSchema = "";

const tagsWrapper = document.getElementById('tags-wrapper');
const keywordInput = document.getElementById('seo-keywords-input');
const keywordsContainer = document.getElementById('keywords-container');

keywordsContainer.addEventListener('click', () => keywordInput.focus());

function renderKeywords() {
    tagsWrapper.innerHTML = keywordsArray.map((kw, index) => `
        <span class="bg-blue-600/30 text-blue-200 border border-blue-500/50 px-2 py-1 rounded-md text-xs font-bold flex items-center gap-1">
            ${escapeHTML(kw)} <button type="button" onclick="removeKeyword(${index})" class="hover:text-white ml-1">×</button>
        </span>
    `).join('');
}

window.removeKeyword = (index) => { keywordsArray.splice(index, 1); renderKeywords(); };

keywordInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        const val = keywordInput.value.trim().replace(/,/g, '');
        if (val && !keywordsArray.includes(val)) { keywordsArray.push(val); renderKeywords(); }
        keywordInput.value = '';
    } else if (e.key === 'Backspace' && !keywordInput.value && keywordsArray.length) {
        keywordsArray.pop(); renderKeywords();
    }
});

async function processSeoImage(file, fileName, targetWidth, targetHeight) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);

        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            const canvas = document.createElement('canvas');
            canvas.width = targetWidth; canvas.height = targetHeight;

            const imgRatio = img.width / img.height, targetRatio = targetWidth / targetHeight;
            let srcX = 0, srcY = 0, srcW = img.width, srcH = img.height;

            if (imgRatio > targetRatio) { srcW = img.height * targetRatio; srcX = (img.width - srcW) / 2; } 
            else { srcH = img.width / targetRatio; srcY = (img.height - srcH) / 2; }

            canvas.getContext('2d').drawImage(img, srcX, srcY, srcW, srcH, 0, 0, targetWidth, targetHeight);
            canvas.toBlob((blob) => {
                if(blob) resolve(new File([blob], fileName, { type: 'image/webp' }));
                else reject(new Error('Hata'));
            }, 'image/webp', 0.85);
        };
        img.onerror = reject; img.src = objectUrl;
    });
}

async function uploadSeoImageDirect(file, prefix, width, height) {
    const fileName = `${prefix}_${Date.now()}.webp`;
    const webpFile = await processSeoImage(file, fileName, width, height);
    return await uploadToSupabase(fileName, webpFile);
}

const waTitle = document.getElementById('wa-preview-title');
const waDesc = document.getElementById('wa-preview-desc');
const waImg = document.getElementById('wa-preview-img');
async function fetchSeoSettings() {
    const { data: set } = await supabase.from('site_settings').select('phone').single();
    if (set?.phone) {
        let p = set.phone.replace(/\D/g, '');
        if (p.startsWith('0')) p = '9' + p;
        if (!p.startsWith('90')) p = '90' + p;
        sitePhoneForSchema = '+' + p;
    }

    const { data } = await supabase.from('seo_settings').select('*').limit(1).single();
    if (data) {
        document.getElementById('seo-desc').value = data.description || '';
        document.getElementById('seo-og-title').value = data.og_title || '';
        document.getElementById('seo-og-desc').value = data.og_description || '';
        document.getElementById('seo-og-image-url').value = data.og_image || '';
        document.getElementById('seo-llms').value = data.llms_content || '';

        if (waTitle) waTitle.innerText = data.og_title || 'Paylaşım Başlığı';
        if (waDesc) waDesc.innerText = data.og_description || 'Açıklama';
        if (waImg && data.og_image) waImg.src = data.og_image;
        
        if (data.keywords) { keywordsArray = data.keywords.split(',').map(k => k.trim()).filter(Boolean); renderKeywords(); }

        if (data.schema) {
            document.getElementById('schema-price').value = data.schema.priceRange || '₺₺';
            document.getElementById('schema-image-url').value = data.schema.image || '';
            
            hoursContainer.innerHTML = ''; 
            const rules = data.schema.openingHoursSpecification;
            if (Array.isArray(rules) && rules.length) {
                rules.forEach(rule => {
                    const days = rule.dayOfWeek;
                    if (days?.length) addHourRow(days[0], days[days.length - 1], rule.opens, rule.closes);
                });
            } else { addHourRow(); }
        } else { addHourRow(); }
    }
}

function generateReadableHours(rules) {
    if(!rules?.length) return "Belirtilmedi";
    const trDays = { "Monday":"Pzt", "Tuesday":"Sal", "Wednesday":"Çar", "Thursday":"Per", "Friday":"Cum", "Saturday":"Cmt", "Sunday":"Paz" };
    return rules.map(r => {
        const days = r.dayOfWeek;
        if(!days?.length) return "";
        let dayStr = days.length === 1 ? trDays[days[0]] : `${trDays[days[0]]}-${trDays[days[days.length-1]]}`;
        return `${dayStr} ${r.opens}-${r.closes}`;
    }).filter(Boolean).join(' | ');
}

document.getElementById('seo-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('saveSeoBtn');
    btn.disabled = true; btn.innerText = "İŞLENİYOR & KAYDEDİLİYOR...";

    try {
        const ogInput = document.getElementById('seo-og-image-file');
        let finalOgImageUrl = document.getElementById('seo-og-image-url').value;
        if (ogInput.files.length) finalOgImageUrl = document.getElementById('seo-og-image-url').value = await uploadSeoImageDirect(ogInput.files[0], 'og', 1200, 630);

        const schemaInput = document.getElementById('schema-image-file');
        let finalSchemaImageUrl = document.getElementById('schema-image-url').value;
        if (schemaInput.files.length) finalSchemaImageUrl = document.getElementById('schema-image-url').value = await uploadSeoImageDirect(schemaInput.files[0], 'schema', 800, 800);

        const schemaRules = getHoursForSchema();
        
        const schemaData = {
            "@context": "https://schema.org",
            "@type": "Restaurant",
            "name": "Istanbul Pizza Factory",
            "image": finalSchemaImageUrl || finalOgImageUrl,
            "address": { "@type": "PostalAddress", "streetAddress": "Yamanevler, Alemdağ Cd No:171", "addressLocality": "Ümraniye", "addressRegion": "İstanbul", "postalCode": "34768", "addressCountry": "TR" },
            "geo": { "@type": "GeoCoordinates", "latitude": 41.0237, "longitude": 29.1115 },
            "telephone": sitePhoneForSchema,
            "servesCuisine": "Pizza",
            "priceRange": document.getElementById('schema-price').value,
            "openingHoursSpecification": schemaRules 
        };

        await supabase.from('seo_settings').upsert({ 
            id: 1, description: document.getElementById('seo-desc').value, keywords: keywordsArray.join(', '), 
            og_title: document.getElementById('seo-og-title').value, og_image: finalOgImageUrl, 
            og_description: document.getElementById('seo-og-desc').value, schema: schemaData, llms_content: document.getElementById('seo-llms').value 
        });
        
        await supabase.from('site_settings').update({ working_hours: generateReadableHours(schemaRules) }).eq('id', 1);
        
        alert("SEO ayarları kaydedildi!");
        ogInput.value = ''; schemaInput.value = '';
    } catch (err) { alert("Hata oluştu."); } 
    finally { btn.disabled = false; btn.innerText = "SEO AYARLARINI KAYDET VE YAYINLA"; }
});

const hoursContainer = document.getElementById('hours-container');
const daysMap = [
    { val: "Monday", label: "Pzt" }, { val: "Tuesday", label: "Sal" }, { val: "Wednesday", label: "Çar" }, 
    { val: "Thursday", label: "Per" }, { val: "Friday", label: "Cum" }, { val: "Saturday", label: "Cmt" }, { val: "Sunday", label: "Paz" }
];

window.addHourRow = (startDay = 'Monday', endDay = 'Friday', openTime = '11:30', closeTime = '23:00') => {
    const row = document.createElement('div');
    row.className = 'hour-rule-row flex flex-wrap sm:flex-nowrap gap-2 items-center bg-black/50 p-2 rounded-lg border border-white/10';
    const dayOptions = daysMap.map(d => `<option value="${d.val}">${d.label}</option>`).join('');

    row.innerHTML = `
        <div class="flex items-center gap-1 flex-1 min-w-[140px]">
            <select class="start-day bg-transparent border-b border-white/20 text-white text-xs p-1 outline-none w-full">${dayOptions}</select>
            <span class="text-gray-500 text-xs">-</span>
            <select class="end-day bg-transparent border-b border-white/20 text-white text-xs p-1 outline-none w-full">${dayOptions}</select>
        </div>
        <div class="flex items-center gap-1 shrink-0">
            <input type="time" class="open-time bg-transparent border-b border-white/20 text-white text-xs p-1 outline-none" value="${openTime}">
            <span class="text-gray-500 text-xs">-</span>
            <input type="time" class="close-time bg-transparent border-b border-white/20 text-white text-xs p-1 outline-none" value="${closeTime}">
        </div>
        <button type="button" class="text-red-500 hover:text-red-400 text-xs px-2 shrink-0 ml-auto" onclick="this.parentElement.remove()">🗑️</button>
    `;
    row.querySelector('.start-day').value = startDay; row.querySelector('.end-day').value = endDay;
    hoursContainer.appendChild(row);
};

function getHoursForSchema() {
    return Array.from(document.querySelectorAll('.hour-rule-row')).map(row => {
        const sDay = row.querySelector('.start-day').value, eDay = row.querySelector('.end-day').value;
        const startIndex = daysMap.findIndex(d => d.val === sDay), endIndex = daysMap.findIndex(d => d.val === eDay);
        
        const activeDays = [];
        if (startIndex <= endIndex) for (let i = startIndex; i <= endIndex; i++) activeDays.push(daysMap[i].val);
        else activeDays.push(sDay); 

        return { "@type": "OpeningHoursSpecification", "dayOfWeek": activeDays, "opens": row.querySelector('.open-time').value, "closes": row.querySelector('.close-time').value };
    });
}

fetchSeoSettings();

document.getElementById('llm-file-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => { document.getElementById('seo-llms').value = event.target.result; alert("Okundu!"); };
    reader.readAsText(file); e.target.value = ''; 
});

document.getElementById('llm-auto-btn').addEventListener('click', async () => {
    const btn = document.getElementById('llm-auto-btn');
    const originalText = btn.innerText;
    btn.innerText = "⏳ VERİLER ÇEKİLİYOR..."; btn.disabled = true;

    try {
        const [setRes, catRes, prodRes] = await Promise.all([
            supabase.from('site_settings').select('*').single(),
            supabase.from('categories').select('*').order('idx', { ascending: true }),
            supabase.from('products').select('*').eq('is_active', true).order('idx', { ascending: true })
        ]);

        let menuText = "";
        (catRes.data || []).forEach(cat => {
            const catProds = (prodRes.data || []).filter(p => p.category_id === cat.id);
            if(catProds.length) {
                menuText += `\n[ ${cat.name.toUpperCase()} ]\n`;
                catProds.forEach(p => {
                    const priceString = Array.isArray(p.pricing) ? p.pricing.map(pr => `${pr.size ? pr.size+': ' : ''}${pr.price}₺`).join(' | ') : "Belirtilmedi";
                    menuText += `- ${p.name} (${priceString})\n${p.ingredients ? `  İçindekiler: ${p.ingredients}\n` : ''}`;
                });
            }
        });

        document.getElementById('seo-llms').value = `Sen "Istanbul Pizza Factory" asistanısın...\nAdres: ${setRes.data?.address || 'Yok'}\nTelefon: ${setRes.data?.phone || 'Yok'}\n--- MENÜ ---${menuText}`;
        alert("✨ Şablon oluşturuldu.");
    } catch (error) { alert("Hata."); } 
    finally { btn.innerText = originalText; btn.disabled = false; }
});

if (document.getElementById('seo-og-title')) {
    document.getElementById('seo-og-title').addEventListener('input', (e) => { if(waTitle) waTitle.innerText = e.target.value || 'Paylaşım'; });
    document.getElementById('seo-og-desc').addEventListener('input', (e) => { if(waDesc) waDesc.innerText = e.target.value || 'Açıklama'; });
    document.getElementById('seo-og-image-file').addEventListener('change', (e) => {
        if(e.target.files?.[0]) {
            const reader = new FileReader();
            reader.onload = (event) => { if(waImg) waImg.src = event.target.result; };
            reader.readAsDataURL(e.target.files[0]);
        }
    });
}