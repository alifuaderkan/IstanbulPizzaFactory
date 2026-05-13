// Vite üzerinden Supabase'i modern yöntemle çağırıyoruz
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

const supabaseUrl = 'SUPABASE_URL';
const supabaseKey = 'SUPABASE_KEY';

// Artık supabase.createClient değil, direkt createClient kullanıyoruz
const supabase = createClient(supabaseUrl, supabaseKey);

// --- 24 SAATLİK OTOMATİK CACHE SIFIRLAMA ---
const checkAndClearCache = () => {
    const now = new Date().getTime();
    const lastCacheTime = localStorage.getItem('ipf_last_cache_clear');
    const twentyFourHours = 24 * 60 * 60 * 1000;

    // Eğer daha önce hiç zaman tutulmamışsa veya 24 saat geçmişse
    if (!lastCacheTime || (now - parseInt(lastCacheTime)) > twentyFourHours) {
        localStorage.clear();
        sessionStorage.clear();
        
        // Yeni zamanı kaydet (bunu silme ki sonsuz döngüye girmesin)
        localStorage.setItem('ipf_last_cache_clear', now.toString());
    }
};

// Sayfa yüklenir yüklenmez çalıştır
checkAndClearCache();

let currentFactorId = null;

// Daha güvenli Cache buster
const redirectWithBust = (path) => {
    // Başındaki slash (/) işaretini kaldırarak her dizinde çalışmasını sağlıyoruz
    const cleanPath = path.startsWith('/') ? path.substring(1) : path;
    const url = cleanPath + "?v=" + new Date().getTime();
    window.location.replace(url);
};
const showMessage = (text) => {
    const msg = document.getElementById('message');
    msg.innerText = text;
    msg.classList.remove('hidden');
};

const hideMessage = () => document.getElementById('message').classList.add('hidden');

// Yükleme ekranını kaldırıp formu göster
const revealUI = () => {
    document.getElementById('loading-screen').classList.add('hidden');
    const mainCard = document.getElementById('main-card');
    mainCard.classList.remove('hidden');
    // Kısa bir gecikme ile opacity'yi 1 yaparak fade-in efekti veriyoruz
    setTimeout(() => mainCard.classList.remove('opacity-0'), 50);
};

// --- TELEGRAM STİL OTP LOGIC (KAPSÜLLENMİŞ KUSURSUZ & DİNAMİK VERSİYON) ---
function setupOtpGroup(containerId, buttonId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    const inputs = container.querySelectorAll('.otp-input');
    const targetBtn = document.getElementById(buttonId);
    const otpLength = inputs.length; // Kutu sayısına göre dinamik uzunluk

    inputs.forEach((input, index) => {
        input.addEventListener('focus', (e) => e.target.select());

        input.addEventListener('paste', (e) => {
            e.preventDefault();
            const pastedData = (e.clipboardData || window.clipboardData).getData('text');
            const chars = pastedData.replace(/[^0-9]/g, '').split('').slice(0, otpLength);
            if (chars.length > 0) {
                inputs.forEach((inp, i) => inp.value = chars[i] || '');
                if (chars.length === otpLength) {
                    inputs[otpLength - 1].focus();
                    if(targetBtn) targetBtn.click();
                } else {
                    inputs[chars.length].focus();
                }
            }
        });

        input.addEventListener('input', (e) => {
            // MOBİL İÇİN KESİN SİLME ÇÖZÜMÜ (Gboard & iOS)
            if (e.inputType === 'deleteContentBackward' && input.value === '') {
                if (index > 0) {
                    inputs[index - 1].focus();
                    inputs[index - 1].value = '';
                }
                return;
            }

            let val = e.target.value.replace(/[^0-9]/g, '');
            if (val.length > 1) { // SMS Autofill yakalayıcı
                const chars = val.split('').slice(0, otpLength);
                inputs.forEach((inp, i) => inp.value = chars[i] || '');
                if (chars.length === otpLength) {
                    inputs[otpLength - 1].focus();
                    if(targetBtn) targetBtn.click();
                } else {
                    inputs[chars.length].focus();
                }
                return;
            }
            
            e.target.value = val;
            if (val !== '') {
                if (index < otpLength - 1) inputs[index + 1].focus();
                else if (targetBtn) targetBtn.click();
            }
        });

        // MASAÜSTÜ İÇİN SİLME (Backspace)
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

// a.js'de sadece bir tane OTP alanımız var, onu başlatıyoruz:
setupOtpGroup('otp-container', 'mfaBtn');

// Değeri okumak için container içindeki inputları buluyoruz
const getOtpValue = () => Array.from(document.querySelectorAll('#otp-container .otp-input')).map(input => input.value).join('');

window.addEventListener('DOMContentLoaded', async () => {
    try {
        const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
        if (sessionErr) throw sessionErr;

        if (session) {
            const { data: aal, error: aalErr } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
            if (aalErr) throw aalErr;

            if (aal && (aal.currentLevel === 'aal2' || (aal.currentLevel === 'aal1' && aal.nextLevel === 'aal1'))) {
                return redirectWithBust('/panel-dashboard.html');
            } else if (aal && aal.currentLevel === 'aal1' && aal.nextLevel === 'aal2') {
                const { data: factors, error: factorsErr } = await supabase.auth.mfa.listFactors();
                if (factorsErr) throw factorsErr;

                const verifiedTotp = factors?.totp?.find(f => f.status === 'verified');
                if (verifiedTotp) {
                    currentFactorId = verifiedTotp.id;
                    document.getElementById('login-form').classList.add('hidden');
                    document.getElementById('mfa-form').classList.remove('hidden');
                    revealUI();
                    return;
                } else {
                    // MFA kurulumu için dashboard'a yönlendir
                    return redirectWithBust('/panel-dashboard.html');
                }
            }
        }
    } catch (err) {
        console.error("Session Check Error:", err);
    }
    revealUI(); // Oturum yoksa veya hata varsa login formunu göster
});

document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const btn = document.getElementById('loginBtn');

    btn.disabled = true; btn.innerText = "BEKLENİYOR..."; hideMessage();

    try {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });

        if (error) throw error;

        const { data: factors, error: factorsErr } = await supabase.auth.mfa.listFactors();

        if (factorsErr) throw factorsErr;

        const verifiedTotp = factors?.totp?.find(f => f.status === 'verified');

        if (verifiedTotp) {
            currentFactorId = verifiedTotp.id;
            document.getElementById('login-form').classList.add('hidden');
            document.getElementById('mfa-form').classList.remove('hidden');
            document.querySelectorAll('#otp-container .otp-input')[0].focus();
        } else {
            redirectWithBust("panel-dashboard.html");
        }
    } catch (err) {
        showMessage(err.message || "Giriş işlemi başarısız.");
        btn.disabled = false; btn.innerText = "GİRİŞ YAP";
    }
});
document.getElementById('mfa-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = getOtpValue();
    const btn = document.getElementById('mfaBtn');

    if(code.length !== 6) return;
    btn.disabled = true; btn.innerText = "DOĞRULANIYOR..."; hideMessage();

    try {
        const { data: challenge, error: challengeErr } = await supabase.auth.mfa.challenge({ factorId: currentFactorId });
        if (challengeErr) throw challengeErr;

        const { error } = await supabase.auth.mfa.verify({ factorId: currentFactorId, challengeId: challenge.id, code });
        if (error) throw new Error("Kod hatalı veya süresi dolmuş!");

        redirectWithBust("/panel-dashboard.html");
    } catch (err) {
        showMessage(err.message || "Doğrulama başarısız!");
        btn.disabled = false; btn.innerText = "DOĞRULA";
        // Buradaki temizleme ve focus kısmını da 6'lı sisteme göre güncelle:
        const otpInputs = document.querySelectorAll('#otp-container .otp-input');
        otpInputs.forEach(i => i.value = '');
        otpInputs[0].focus();
    }
});

// ==========================================
// 🛡️ ULTRA GÜVENLİ ŞİFRE SIFIRLAMA MOTORU
// ==========================================

let resetEmail = "";
let resetFactorId = null;

// OTP Kutu Gruplarını Başlat
setupOtpGroup('forgot-email-otp-container', 'forgotBtn2');
setupOtpGroup('forgot-totp-container', 'forgotBtn3');

const getSpecificOtpValue = (containerId) => {
    return Array.from(document.querySelectorAll(`#${containerId} .otp-input`)).map(input => input.value).join('');
};

// Arayüz geçişleri (Girişe Dönüş ve İptal)
document.getElementById('showForgotBtn').addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('login-form').classList.add('hidden');
    document.getElementById('forgot-flow-container').classList.remove('hidden');
    hideMessage();
});

document.getElementById('backToLoginBtn').addEventListener('click', async () => {
    // Güvenlik: Eğer yarım kalmış bir oturum açıldıysa temizle
    await supabase.auth.signOut();
    redirectWithBust("admin.html");
});

// ADIM 1: E-postaya OTP Gönder
document.getElementById('forgot-step-1').addEventListener('submit', async (e) => {
    e.preventDefault();
    resetEmail = document.getElementById('forgot-email').value.trim();
    const btn = document.getElementById('forgotBtn1');
    
    btn.disabled = true; btn.innerText = "GÖNDERİLİYOR..."; hideMessage();

    try {
        const { error } = await supabase.auth.signInWithOtp({ email: resetEmail });
        if (error) throw error;
        
        document.getElementById('forgot-step-1').classList.add('hidden');
        document.getElementById('forgot-step-2').classList.remove('hidden');
        document.querySelectorAll('#forgot-email-otp-container .otp-input')[0].focus();
    } catch (err) {
        showMessage(err.message || "E-posta gönderilemedi.");
    } finally {
        btn.disabled = false; btn.innerText = "KOD GÖNDER";
    }
});

// ADIM 2: E-posta OTP Doğrula (AAL1)
document.getElementById('forgot-step-2').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = getSpecificOtpValue('forgot-email-otp-container');
    
    // BURADAKİ DEĞER 8 OLARAK GÜNCELLENDİ
    if (code.length !== 8) return; 

    const btn = document.getElementById('forgotBtn2');
    btn.disabled = true; btn.innerText = "DOĞRULANIYOR..."; hideMessage();

    try {
        const { data, error } = await supabase.auth.verifyOtp({ email: resetEmail, token: code, type: 'email' });
        if (error) throw new Error("E-posta kodu hatalı veya süresi dolmuş.");

        // MFA faktörlerini çek
        const { data: factors, error: factorsErr } = await supabase.auth.mfa.listFactors();
        if (factorsErr) throw factorsErr;

        const verifiedTotp = factors?.totp?.find(f => f.status === 'verified');
        if (!verifiedTotp) throw new Error("Bu hesaba bağlı aktif bir MFA bulunamadı.");

        resetFactorId = verifiedTotp.id;
        
        document.getElementById('forgot-step-2').classList.add('hidden');
        document.getElementById('forgot-step-3').classList.remove('hidden');
        document.querySelectorAll('#forgot-totp-container .otp-input')[0].focus();

    } catch (err) {
        showMessage(err.message);
        btn.disabled = false; btn.innerText = "E-POSTAYI DOĞRULA";
        document.querySelectorAll('#forgot-email-otp-container .otp-input').forEach(i => i.value = '');
        document.querySelectorAll('#forgot-email-otp-container .otp-input')[0].focus();
    }
});

// ADIM 3: MFA TOTP Doğrula (AAL2)
document.getElementById('forgot-step-3').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = getSpecificOtpValue('forgot-totp-container');
    if (code.length !== 6) return;

    const btn = document.getElementById('forgotBtn3');
    btn.disabled = true; btn.innerText = "DOĞRULANIYOR..."; hideMessage();

    try {
        const { data: challenge, error: challengeErr } = await supabase.auth.mfa.challenge({ factorId: resetFactorId });
        if (challengeErr) throw challengeErr;

        const { error } = await supabase.auth.mfa.verify({ factorId: resetFactorId, challengeId: challenge.id, code });
        if (error) throw new Error("Authenticator kodu hatalı.");

        // AAL2 yetkisi alındı, şifre değiştirme ekranını aç
        document.getElementById('forgot-step-3').classList.add('hidden');
        document.getElementById('forgot-step-4').classList.remove('hidden');

    } catch (err) {
        showMessage(err.message);
        btn.disabled = false; btn.innerText = "MFA DOĞRULA";
        document.querySelectorAll('#forgot-totp-container .otp-input').forEach(i => i.value = '');
        document.querySelectorAll('#forgot-totp-container .otp-input')[0].focus();
    }
});

// ADIM 4: Yeni Şifreyi Kaydet
document.getElementById('forgot-step-4').addEventListener('submit', async (e) => {
    e.preventDefault();
    const newPass = document.getElementById('forgot-new-pass').value;
    const confirmPass = document.getElementById('forgot-confirm-pass').value;
    
    if (newPass !== confirmPass) return showMessage("Şifreler birbiriyle eşleşmiyor!");
    if (newPass.length < 6) return showMessage("Şifre en az 6 karakter olmalıdır!");

    const btn = document.getElementById('forgotBtn4');
    btn.disabled = true; btn.innerText = "GÜNCELLENİYOR..."; hideMessage();

    try {
        // Kullanıcı şu an AAL2 olarak sistemde olduğu için bu komut zehir gibi çalışır!
        const { error } = await supabase.auth.updateUser({ password: newPass });
        if (error) throw error;

        // Oturumu kapatmıyoruz! Kullanıcı zaten doğrulandı, direkt panele alıyoruz.
        alert("Şifreniz başarıyla güncellendi! Panele yönlendiriliyorsunuz.");
        redirectWithBust("panel-dashboard.html");

    } catch (err) {
        showMessage(err.message || "Şifre güncellenirken bir hata oluştu.");
        btn.disabled = false; btn.innerText = "ŞİFREYİ GÜNCELLE";
    }
});