/* ========== KANTONG V4: CLOUD SYNC (SUPABASE) & OFFLINE FALLBACK ========== */

(function () {
    const SUPABASE_URL = "https://cfleqacyyomhnwpgfxtd.supabase.co";
    const SUPABASE_KEY = "PASTE_PUBLISHABLE_KEY_KAMU_DI_SINI";

    const CLOUD_HASH_KEY = "dompetku_cloud_hash";
    const KEYS = {
        dompet: "dompetku_dompet",
        transaksi: "dompetku_transaksi",
        anggaran: "dompetku_anggaran_bulanan",
        goals: "dompetku_target_tabungan",
        katCustom: "dompetku_kategori_custom",
        tagihan: "dompetku_tagihan_rutin",
        utang: "dompetku_utang_piutang"
    };

    let client = null;
    let currentUser = null;
    let timerSync = null;
    let sedangPull = false;

    function kumpulkanPayload() {
        const baca = (k, def) => {
            try { return JSON.parse(localStorage.getItem(k) || JSON.stringify(def)); }
            catch (e) { return def; }
        };
        return {
            versi: 6,
            dompet: typeof dompet !== "undefined" ? dompet : baca(KEYS.dompet, []),
            transaksi: typeof transaksi !== "undefined" ? transaksi : baca(KEYS.transaksi, []),
            anggaranBulanan: typeof anggaranBulanan !== "undefined" ? anggaranBulanan : baca(KEYS.anggaran, {}),
            targetTabungan: typeof targetTabungan !== "undefined" ? targetTabungan : baca(KEYS.goals, []),
            kategoriCustom: baca(KEYS.katCustom, { keluar: [], masuk: [] }),
            tagihanRutin: baca(KEYS.tagihan, []),
            utangPiutang: baca(KEYS.utang, [])
        };
    }

    function hashPayload(p) {
        return JSON.stringify(p);
    }

    function punyaDataLokal() {
        const p = kumpulkanPayload();
        return (p.transaksi && p.transaksi.length > 0)
            || (p.anggaranBulanan && Object.keys(p.anggaranBulanan).length > 0)
            || (p.targetTabungan && p.targetTabungan.length > 0)
            || (p.tagihanRutin && p.tagihanRutin.length > 0)
            || (p.utangPiutang && p.utangPiutang.length > 0)
            || (p.dompet && p.dompet.some((d) => d.saldoAwal > 0));
    }

    function terapkanPayloadCloud(p, hash) {
        sedangPull = true;
        try {
            if (Array.isArray(p.dompet)) localStorage.setItem(KEYS.dompet, JSON.stringify(p.dompet));
            if (Array.isArray(p.transaksi)) localStorage.setItem(KEYS.transaksi, JSON.stringify(p.transaksi));
            if (p.anggaranBulanan) localStorage.setItem(KEYS.anggaran, JSON.stringify(p.anggaranBulanan));
            if (Array.isArray(p.targetTabungan)) localStorage.setItem(KEYS.goals, JSON.stringify(p.targetTabungan));
            if (p.kategoriCustom) localStorage.setItem(KEYS.katCustom, JSON.stringify(p.kategoriCustom));
            if (Array.isArray(p.tagihanRutin)) localStorage.setItem(KEYS.tagihan, JSON.stringify(p.tagihanRutin));
            if (Array.isArray(p.utangPiutang)) localStorage.setItem(KEYS.utang, JSON.stringify(p.utangPiutang));
            localStorage.setItem(CLOUD_HASH_KEY, hash);
        } catch (e) {}
        tampilToast("Data Cloud disinkronkan! Memuat ulang...");
        setTimeout(() => { location.reload(); }, 500);
    }

    function setStatusUI(teks, mode) {
        const pill = $("v4CloudPill");
        const st = $("v4CloudStatus");
        if (pill) {
            pill.textContent = "☁️ " + teks;
            pill.className = "v4-cloud-pill " + (mode || "");
        }
        if (st) {
            st.textContent = teks;
            st.className = "v3-badge " + (mode === "ok" ? "ok" : (mode === "err" ? "due" : "wait"));
        }
    }

    async function kirimKeCloud(user) {
        if (!client || !user || sedangPull) return;
        const payload = kumpulkanPayload();
        const hash = hashPayload(payload);
        if (hash === localStorage.getItem(CLOUD_HASH_KEY)) {
            setStatusUI("Tersinkron ✓", "ok");
            return;
        }
        if (!navigator.onLine) {
            setStatusUI("Offline (tersimpan lokal)", "wait");
            return;
        }
        setStatusUI("Menyimpan ke Cloud...", "wait");
        try {
            const { error } = await client
                .from("kantong_backups")
                .upsert({ user_id: user.id, payload: payload, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
            if (error) throw error;
            localStorage.setItem(CLOUD_HASH_KEY, hash);
            const jam = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
            setStatusUI("Tersinkron ✓ (" + jam + ")", "ok");
        } catch (e) {
            setStatusUI("Gagal sinkron (coba lagi)", "err");
        }
    }

    async function tarikDariCloud(user, paksaTanya) {
        if (!client || !user) return;
        if (!navigator.onLine) {
            setStatusUI("Offline (tersimpan lokal)", "wait");
            return;
        }
        setStatusUI("Memeriksa Cloud...", "wait");
        try {
            const { data, error } = await client
                .from("kantong_backups")
                .select("payload, updated_at")
                .eq("user_id", user.id)
                .maybeSingle();
            if (error) throw error;

            const localHash = hashPayload(kumpulkanPayload());
            const lastSynced = localStorage.getItem(CLOUD_HASH_KEY);

            if (data && data.payload) {
                const cloudHash = hashPayload(data.payload);
                if (cloudHash === localHash) {
                    localStorage.setItem(CLOUD_HASH_KEY, cloudHash);
                    setStatusUI("Tersinkron ✓", "ok");
                    return;
                }
                if (!punyaDataLokal() || (lastSynced && localHash === lastSynced)) {
                    terapkanPayloadCloud(data.payload, cloudHash);
                    return;
                }
                if (paksaTanya) {
                    const jmlTx = Array.isArray(data.payload.transaksi) ? data.payload.transaksi.length : 0;
                    const pakaiCloud = confirm(
                        "Data Cloud ditemukan (" + jmlTx + " transaksi).\n\n"
                        + "• Klik OK untuk memakai data dari Cloud di perangkat ini.\n"
                        + "• Klik Cancel untuk mempertahankan data perangkat ini & mengunggahnya ke Cloud."
                    );
                    if (pakaiCloud) {
                        terapkanPayloadCloud(data.payload, cloudHash);
                    } else {
                        await kirimKeCloud(user);
                    }
                    return;
                }
                if (cloudHash !== lastSynced) {
                    setStatusUI("Ada versi baru di Cloud (klik Sinkron)", "wait");
                }
            } else if (punyaDataLokal()) {
                await kirimKeCloud(user);
            } else {
                localStorage.setItem(CLOUD_HASH_KEY, localHash);
                setStatusUI("Tersinkron ✓", "ok");
            }
        } catch (e) {
            setStatusUI("Koneksi Cloud terganggu", "err");
        }
    }

    function jadwalkanSync() {
        if (!currentUser || !client || sedangPull) return;
        clearTimeout(timerSync);
        timerSync = setTimeout(() => { kirimKeCloud(currentUser); }, 1200);
    }

    function pastikanUI() {
        // Pill status di Header
        const header = document.querySelector("header");
        if (header && !$("v4CloudPill")) {
            const pill = document.createElement("button");
            pill.type = "button";
            pill.id = "v4CloudPill";
            pill.className = "v4-cloud-pill";
            pill.textContent = "☁️ Mode Lokal";
            pill.addEventListener("click", () => {
                const navTarget = document.querySelector('#bottomNav .nav-item[data-tab="target"]');
                if (navTarget) navTarget.click();
                setTimeout(() => {
                    const card = $("v4CloudCard");
                    if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 80);
            });
            header.appendChild(pill);
        }

        // Kartu Cloud Sync di Tab Target
        const panelTarget = document.querySelector('[data-tab-panel="target"]');
        if (!panelTarget || $("v4CloudCard")) return;

        const card = document.createElement("section");
        card.id = "v4CloudCard";
        card.className = "card";
        card.innerHTML = `
            <div class="v4-cloud-head">
                <div>
                    <span class="budget-kicker">CLOUD BACKUP & SYNC</span>
                    <h3>Sinkronisasi Cloud</h3>
                </div>
                <span class="v3-badge wait" id="v4CloudStatus">Mode Lokal</span>
            </div>
            <p class="catatan">Login opsional untuk menyimpan dan menyinkronkan data antara HP & Laptop secara otomatis.</p>

            <div id="v4AuthWrap">
                <form id="v4FormAuth" class="v4-auth-form" novalidate>
                    <div class="form-group">
                        <label for="v4Email">Email</label>
                        <input type="email" id="v4Email" placeholder="nama@email.com" autocomplete="email">
                    </div>
                    <div class="form-group">
                        <label for="v4Pass">Kata sandi (min. 6 karakter)</label>
                        <input type="password" id="v4Pass" placeholder="••••••" autocomplete="current-password">
                    </div>
                    <div class="v4-auth-btns">
                        <button type="submit" class="btn btn-primary" id="v4BtnLogin">Masuk (Login)</button>
                        <button type="button" class="btn btn-sekunder" id="v4BtnDaftar">Daftar Akun Baru</button>
                    </div>
                </form>
                <p class="goals-error" id="v4AuthErr" role="alert"></p>
            </div>

            <div id="v4UserWrap" hidden>
                <p class="v4-user-email">Login sebagai: <strong id="v4UserEmail"></strong></p>
                <div class="v4-auth-btns">
                    <button type="button" class="btn btn-primary btn-sm" id="v4BtnSyncNow">↻ Sinkronkan Sekarang</button>
                    <button type="button" class="btn btn-bahaya btn-sm" id="v4BtnLogout">Keluar</button>
                </div>
            </div>
        `;

        // Taruh di paling atas tab Target agar mudah ditemukan
        panelTarget.insertBefore(card, panelTarget.firstChild);

        $("v4FormAuth").addEventListener("submit", async (e) => {
            e.preventDefault();
            if (!client) { $("v4AuthErr").textContent = "Cloud sedang offline atau key belum diisi."; return; }
            const email = $("v4Email").value.trim();
            const password = $("v4Pass").value;
            const err = $("v4AuthErr");
            if (!email || password.length < 6) {
                err.textContent = "Masukkan email valid & kata sandi minimal 6 karakter.";
                return;
            }
            err.textContent = "";
            $("v4BtnLogin").textContent = "Memproses...";
            const { data, error } = await client.auth.signInWithPassword({ email, password });
            $("v4BtnLogin").textContent = "Masuk (Login)";
            if (error) { err.textContent = error.message; return; }
            if (data && data.user) {
                currentUser = data.user;
                updateAuthUI();
                await tarikDariCloud(currentUser, true);
            }
        });

        $("v4BtnDaftar").addEventListener("click", async () => {
            if (!client) { $("v4AuthErr").textContent = "Cloud sedang offline atau key belum diisi."; return; }
            const email = $("v4Email").value.trim();
            const password = $("v4Pass").value;
            const err = $("v4AuthErr");
            if (!email || password.length < 6) {
                err.textContent = "Masukkan email valid & kata sandi minimal 6 karakter.";
                return;
            }
            err.textContent = "";
            $("v4BtnDaftar").textContent = "Mendaftar...";
            const { data, error } = await client.auth.signUp({
                email, password,
                options: { emailRedirectTo: window.location.href }
            });
            $("v4BtnDaftar").textContent = "Daftar Akun Baru";
            if (error) { err.textContent = error.message; return; }
            if (data && data.session && data.user) {
                currentUser = data.user;
                updateAuthUI();
                tampilToast("Akun dibuat & langsung login!");
                await tarikDariCloud(currentUser, true);
            } else {
                tampilToast("Akun dibuat! Cek email untuk klik link konfirmasi lalu Login.", null, null, 8000);
            }
        });

        $("v4BtnSyncNow").addEventListener("click", async () => {
            if (!currentUser) return;
            await tarikDariCloud(currentUser, true);
            await kirimKeCloud(currentUser);
        });

        $("v4BtnLogout").addEventListener("click", async () => {
            if (!client) return;
            await client.auth.signOut();
            currentUser = null;
            localStorage.removeItem(CLOUD_HASH_KEY);
            updateAuthUI();
            setStatusUI("Mode Lokal", "wait");
            tampilToast("Berhasil keluar. Data tetap tersimpan di perangkat ini.");
        });
    }

    function updateAuthUI() {
        const authWrap = $("v4AuthWrap");
        const userWrap = $("v4UserWrap");
        const emailEl = $("v4UserEmail");
        if (!authWrap || !userWrap) return;
        if (currentUser) {
            authWrap.hidden = true;
            userWrap.hidden = false;
            if (emailEl) emailEl.textContent = currentUser.email || "Pengguna";
        } else {
            authWrap.hidden = false;
            userWrap.hidden = true;
        }
    }

    async function mulaiCloud() {
        pastikanUI();
        const keySiap = SUPABASE_KEY && !SUPABASE_KEY.includes("PASTE_PUBLISHABLE");
        if (!keySiap) {
            setStatusUI("Key belum diisi", "wait");
            return;
        }
        if (!window.supabase || !window.supabase.createClient) {
            setStatusUI("Offline (Mode Lokal)", "wait");
            return;
        }

        client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

        const prevRender = render;
        render = function () {
            prevRender();
            jadwalkanSync();
        };

        try {
            const { data } = await client.auth.getSession();
            currentUser = data && data.session ? data.session.user : null;
            updateAuthUI();
            if (currentUser) {
                await tarikDariCloud(currentUser, false);
            } else {
                setStatusUI("Mode Lokal", "wait");
            }
        } catch (e) {
            setStatusUI("Offline (Mode Lokal)", "wait");
        }

        window.addEventListener("online", () => {
            if (currentUser) kirimKeCloud(currentUser);
        });
    }

    mulaiCloud();
})();