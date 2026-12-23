/* ========== KANTONG V3.4: KUNCI PIN & POTONG DOMPET DI SAVING GOALS ========== */

(function () {
    const PIN_KEY = "dompetku_pin_v1";

    async function hashPin(pin) {
        const bahan = "kantong_pin_v1:" + pin;
        if (window.crypto && window.crypto.subtle && window.TextEncoder) {
            const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(bahan));
            const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
            return "s:" + hex;
        }
        let h = 2166136261;
        for (let i = 0; i < bahan.length; i++) {
            h ^= bahan.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return "f:" + (h >>> 0).toString(16);
    }

    function bacaPinData() {
        try {
            const raw = JSON.parse(localStorage.getItem(PIN_KEY) || "null");
            return raw && raw.hash && raw.len ? raw : null;
        } catch (e) { return null; }
    }

    function simpanPinData(obj) {
        try {
            if (obj) localStorage.setItem(PIN_KEY, JSON.stringify(obj));
            else localStorage.removeItem(PIN_KEY);
        } catch (e) {}
    }

    /* ---------- 1. Layar Kunci PIN ---------- */

    let pinInput = "";

    function pastikanOverlayPin() {
        if ($("v3PinOverlay")) return $("v3PinOverlay");
        const ov = document.createElement("div");
        ov.id = "v3PinOverlay";
        ov.className = "v3-pin-overlay";
        ov.hidden = true;
        ov.innerHTML = `
            <div class="v3-pin-box" id="v3PinBox">
                <div class="v3-pin-logo">kantong<span class="titik">.</span></div>
                <p class="v3-pin-title">Masukkan PIN untuk membuka</p>
                <div class="v3-pin-dots" id="v3PinDots"></div>
                <p class="v3-pin-err" id="v3PinErr"></p>
                <div class="v3-pin-pad" id="v3PinPad"></div>
                <button type="button" class="link-btn danger v3-pin-forgot" id="v3BtnLupaPin">Lupa PIN? (Reset Semua Data)</button>
            </div>
        `;
        document.body.appendChild(ov);

        const pad = $("v3PinPad");
        ["1","2","3","4","5","6","7","8","9","C","0","⌫"].forEach((k) => {
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = k;
            b.addEventListener("click", () => tekanTombolPin(k));
            pad.appendChild(b);
        });

        $("v3BtnLupaPin").addEventListener("click", () => {
            if (!confirm("Lupa PIN?\n\nUntuk membuka tanpa PIN, semua data lokal di browser ini akan dihapus. Lanjutkan?")) return;
            if (!confirm("Yakin 100%? Tindakan ini tidak bisa dibatalkan.")) return;
            try { localStorage.clear(); } catch (e) {}
            location.reload();
        });

        return ov;
    }

    function renderDotsPin() {
        const data = bacaPinData();
        const dots = $("v3PinDots");
        if (!dots || !data) return;
        dots.innerHTML = "";
        for (let i = 0; i < data.len; i++) {
            const d = document.createElement("i");
            if (i < pinInput.length) d.classList.add("filled");
            dots.appendChild(d);
        }
    }

    async function cekPinMasuk() {
        const data = bacaPinData();
        if (!data || pinInput.length < data.len) return;
        const h = await hashPin(pinInput);
        if (h === data.hash) {
            pinInput = "";
            $("v3PinErr").textContent = "";
            $("v3PinOverlay").hidden = true;
            document.body.style.overflow = "";
        } else {
            pinInput = "";
            renderDotsPin();
            $("v3PinErr").textContent = "PIN salah, coba lagi.";
            const box = $("v3PinBox");
            box.classList.remove("shake");
            void box.offsetWidth;
            box.classList.add("shake");
        }
    }

    function tekanTombolPin(k) {
        const data = bacaPinData();
        if (!data) return;
        $("v3PinErr").textContent = "";
        if (k === "C") {
            pinInput = "";
        } else if (k === "⌫") {
            pinInput = pinInput.slice(0, -1);
        } else if (/^\d$/.test(k) && pinInput.length < data.len) {
            pinInput += k;
        }
        renderDotsPin();
        if (pinInput.length === data.len) cekPinMasuk();
    }

    function kunciAplikasi() {
        if (!bacaPinData()) return;
        pastikanOverlayPin();
        pinInput = "";
        $("v3PinErr").textContent = "";
        renderDotsPin();
        $("v3PinOverlay").hidden = false;
        document.body.style.overflow = "hidden";
    }

    document.addEventListener("keydown", function (e) {
        const ov = $("v3PinOverlay");
        if (!ov || ov.hidden) return;
        if (/^\d$/.test(e.key)) { e.preventDefault(); tekanTombolPin(e.key); }
        else if (e.key === "Backspace") { e.preventDefault(); tekanTombolPin("⌫"); }
        else if (e.key === "Escape") { e.preventDefault(); tekanTombolPin("C"); }
    });

    /* ---------- 2. Kartu Pengaturan PIN di Tab Target ---------- */

    function pastikanKartuPin() {
        if ($("v3PinCard")) return;
        const panelTarget = document.querySelector('[data-tab-panel="target"]');
        if (!panelTarget) return;

        const card = document.createElement("section");
        card.id = "v3PinCard";
        card.className = "card";
        card.innerHTML = `
            <span class="budget-kicker">SECURITY</span>
            <h3>Kunci PIN Aplikasi</h3>
            <p class="catatan">Lindungi catatan keuanganmu dengan PIN 4–6 digit saat aplikasi dibuka di perangkat ini.</p>
            <div id="v3PinSetupWrap">
                <form id="v3FormSetPin" class="v3-pin-form" novalidate>
                    <div class="form-group">
                        <label for="v3PinBaru">PIN Baru (4–6 angka)</label>
                        <input type="password" id="v3PinBaru" inputmode="numeric" maxlength="6" placeholder="••••" autocomplete="new-password">
                    </div>
                    <div class="form-group">
                        <label for="v3PinUlang">Ulangi PIN</label>
                        <input type="password" id="v3PinUlang" inputmode="numeric" maxlength="6" placeholder="••••" autocomplete="new-password">
                    </div>
                    <button type="submit" class="btn btn-primary v3-full-btn">🔒 Aktifkan Kunci PIN</button>
                </form>
            </div>
            <div id="v3PinAktifWrap" hidden>
                <div class="v3-pin-active-bar">
                    <span class="v3-badge ok">Kunci PIN Aktif ✓</span>
                    <button type="button" class="btn btn-sekunder btn-sm v3-lock-now" id="v3BtnKunciNow">Kunci Sekarang</button>
                </div>
                <form id="v3FormOffPin" class="v3-pin-off-form" novalidate>
                    <input type="password" id="v3PinLama" inputmode="numeric" maxlength="6" placeholder="Masukkan PIN untuk mematikan">
                    <button type="submit" class="btn btn-bahaya btn-sm">Matikan PIN</button>
                </form>
            </div>
            <p class="goals-error" id="v3PinCardErr" role="alert"></p>
        `;

        const semuaKartu = panelTarget.querySelectorAll(":scope > .card");
        const kartuBackup = semuaKartu[semuaKartu.length - 1];
        if (kartuBackup) panelTarget.insertBefore(card, kartuBackup);
        else panelTarget.appendChild(card);

        $("v3FormSetPin").addEventListener("submit", async function (e) {
            e.preventDefault();
            const p1 = $("v3PinBaru").value.trim();
            const p2 = $("v3PinUlang").value.trim();
            const err = $("v3PinCardErr");
            if (!/^\d{4,6}$/.test(p1)) { err.textContent = "PIN harus berupa 4 sampai 6 angka."; return; }
            if (p1 !== p2) { err.textContent = "Konfirmasi PIN tidak sama."; return; }
            err.textContent = "";
            const h = await hashPin(p1);
            simpanPinData({ hash: h, len: p1.length });
            $("v3PinBaru").value = "";
            $("v3PinUlang").value = "";
            renderKartuPin();
            tampilToast("Kunci PIN berhasil diaktifkan!");
        });

        $("v3BtnKunciNow").addEventListener("click", kunciAplikasi);

        $("v3FormOffPin").addEventListener("submit", async function (e) {
            e.preventDefault();
            const data = bacaPinData();
            const input = $("v3PinLama").value.trim();
            const err = $("v3PinCardErr");
            if (!data || !input) { err.textContent = "Masukkan PIN saat ini."; return; }
            const h = await hashPin(input);
            if (h !== data.hash) { err.textContent = "PIN salah!"; return; }
            err.textContent = "";
            $("v3PinLama").value = "";
            simpanPinData(null);
            renderKartuPin();
            tampilToast("Kunci PIN dimatikan.");
        });
    }

    function renderKartuPin() {
        const aktif = !!bacaPinData();
        const setup = $("v3PinSetupWrap");
        const on = $("v3PinAktifWrap");
        if (setup) setup.hidden = aktif;
        if (on) on.hidden = !aktif;
    }

    /* ---------- 3. Hubungkan Setoran Saving Goals ke Dompet ---------- */

    function hiasGoalWallets() {
        const urut = targetTabungan.slice().sort((a, b) => {
            const aDone = a.terkumpul >= a.target ? 1 : 0;
            const bDone = b.terkumpul >= b.target ? 1 : 0;
            return aDone - bDone || a.nama.localeCompare(b.nama, "id");
        });

        const forms = document.querySelectorAll("#daftarTargetTabungan .goal-deposit-form");
        forms.forEach((form, idx) => {
            const target = urut[idx];
            if (!target || form.querySelector(".v3-goal-wallet")) return;

            const sel = document.createElement("select");
            sel.className = "v3-goal-wallet";
            sel.setAttribute("aria-label", "Pilih dompet sumber setoran");
            sel.appendChild(new Option("Hanya catat progres (tidak potong dompet)", ""));
            dompet.forEach((d) => sel.appendChild(new Option("Potong dari: " + d.nama, d.id)));
            form.insertBefore(sel, form.firstChild);

            form.addEventListener("submit", function (event) {
                const walletId = sel.value;
                if (!walletId) return; // biarkan logika bawaan app.js berjalan

                event.preventDefault();
                event.stopImmediatePropagation();

                const inp = form.querySelector("input");
                const nominal = Number((inp ? inp.value : "").replace(/\D/g, "")) || 0;
                if (!Number.isFinite(nominal) || nominal <= 0) {
                    tampilToast("Masukkan nominal setoran lebih dari Rp 0.");
                    if (inp) inp.focus();
                    return;
                }
                const aktual = targetTabungan.find((item) => item.id === target.id);
                if (!aktual) return;

                sembunyikanToast();
                catatUndo();
                aktual.terkumpul += Math.round(nominal);

                const validDomId = dompet.some((d) => d.id === walletId) ? walletId : dompet[0].id;
                transaksi.unshift(buatItem({
                    id: idBaru(),
                    keterangan: ("Tabungan: " + aktual.nama).slice(0, 100),
                    nominal: Math.round(nominal),
                    jenis: "keluar",
                    kategori: "Lainnya",
                    tgl: hariIniISO(),
                    dompetId: validDomId
                }));

                simpanTargetTabungan();
                simpanData();
                render();
                tampilToast("Setoran " + formatRupiah(nominal) + " masuk ke " + aktual.nama + " & dipotong dari " + namaDompet(validDomId) + ".", "Urungkan", urungkan, 8000);
            }, true);
        });
    }

    /* ---------- Inisialisasi ---------- */

    pastikanKartuPin();
    renderKartuPin();
    if (bacaPinData()) kunciAplikasi();

    const prevRender = render;
    render = function () {
        prevRender();
        hiasGoalWallets();
        renderKartuPin();
    };

    render();
})();