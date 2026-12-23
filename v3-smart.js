/* ========== KANTONG V3.2: KALKULATOR NOMINAL, AUTO-GOALS, KATEGORI CUSTOM ========== */

(function () {
    const CUSTOM_KAT_KEY = "dompetku_kategori_custom";

    function saldoDisembunyikan() {
        try { return localStorage.getItem("dompetku_sembunyi") === "1"; } catch (e) { return false; }
    }

    function rpTampil(nilai) {
        return saldoDisembunyikan() ? "Rp ••••••" : formatRupiah(nilai);
    }

    function hitungEkspresi(teks) {
        const bersih = String(teks || "")
            .replace(/\./g, "")
            .replace(/,/g, "")
            .replace(/[xX×]/g, "*")
            .replace(/÷/g, "/")
            .replace(/\s+/g, "");
        if (!bersih || !/^[0-9+\-*/]+$/.test(bersih)) return null;

        const token = bersih.match(/\d+|[+\-*/]/g);
        if (!token || token.length < 3) return null;
        if (/^[+\-*/]$/.test(token[0]) || /^[+\-*/]$/.test(token[token.length - 1])) return null;

        const pass1 = [Number(token[0])];
        for (let i = 1; i < token.length; i += 2) {
            const op = token[i];
            const b = Number(token[i + 1]);
            if (!Number.isFinite(b)) return null;
            if (op === "*") pass1[pass1.length - 1] *= b;
            else if (op === "/") {
                if (b === 0) return null;
                pass1[pass1.length - 1] /= b;
            } else pass1.push(op, b);
        }

        let hasil = pass1[0];
        for (let i = 1; i < pass1.length; i += 2) {
            const op = pass1[i];
            const b = pass1[i + 1];
            if (op === "+") hasil += b;
            else if (op === "-") hasil -= b;
        }
        if (!Number.isFinite(hasil) || hasil <= 0) return null;
        return Math.round(hasil);
    }

    function pasangKalkulator(inputId) {
        const el = $(inputId);
        if (!el) return;

        const preview = document.createElement("div");
        preview.className = "v3-calc-preview";
        preview.hidden = true;
        el.insertAdjacentElement("afterend", preview);

        el.placeholder = inputId === "nominal" ? "25.000 atau 15000+8000" : "0 (bisa 2500+1000)";

        function adaOperator() {
            return /[+\-*/xX×÷]/.test(el.value);
        }

        function updatePreview() {
            if (!adaOperator()) { preview.hidden = true; return; }
            const val = hitungEkspresi(el.value);
            preview.hidden = false;
            if (val !== null) {
                preview.textContent = "= " + formatRupiah(val) + " (klik sini atau Simpan)";
                preview.classList.remove("invalid");
            } else {
                preview.textContent = "Lanjutkan hitungan...";
                preview.classList.add("invalid");
            }
        }

        function terapkanHasil() {
            if (!adaOperator()) { preview.hidden = true; return; }
            const val = hitungEkspresi(el.value);
            if (val !== null) {
                el.value = formatAngka(val);
                preview.hidden = true;
            }
        }

        preview.addEventListener("click", terapkanHasil);

        el.addEventListener("input", function (event) {
            if (adaOperator()) {
                event.stopImmediatePropagation();
                el.value = el.value.replace(/[^0-9+\-*/xX×÷.,\s]/g, "");
                updatePreview();
            } else {
                preview.hidden = true;
            }
        }, true);

        el.addEventListener("blur", function () {
            setTimeout(() => {
                if (document.activeElement !== el) terapkanHasil();
            }, 120);
        });

        el.addEventListener("keydown", function (event) {
            if (event.key === "=") {
                event.preventDefault();
                terapkanHasil();
            }
        });
    }

    pasangKalkulator("nominal");
    pasangKalkulator("biayaAdmin");

    const formTx = $("formTransaksi");
    if (formTx) {
        formTx.addEventListener("submit", function () {
            ["nominal", "biayaAdmin"].forEach((id) => {
                const el = $(id);
                if (!el) return;
                if (/[+\-*/xX×÷]/.test(el.value)) {
                    const val = hitungEkspresi(el.value);
                    if (val !== null) el.value = formatAngka(val);
                }
            });
        }, true);
    }

    function hiasSavingGoals() {
        const cards = document.querySelectorAll("#daftarTargetTabungan .goal-item");
        if (!cards.length) return;

        const urut = targetTabungan.slice().sort((a, b) => {
            const aDone = a.terkumpul >= a.target ? 1 : 0;
            const bDone = b.terkumpul >= b.target ? 1 : 0;
            return aDone - bDone || a.nama.localeCompare(b.nama, "id");
        });

        const hariIni = new Date();
        hariIni.setHours(0, 0, 0, 0);

        cards.forEach((card, idx) => {
            const old = card.querySelector(".v3-goal-plan");
            if (old) old.remove();

            const target = urut[idx];
            if (!target || !target.tenggat || target.terkumpul >= target.target) return;

            const [y, m] = target.tenggat.split("-").map(Number);
            const batasAkhir = new Date(y, m, 0);
            batasAkhir.setHours(23, 59, 59, 999);

            const sisaHari = Math.ceil((batasAkhir.getTime() - hariIni.getTime()) / 86400000);
            const sisaUang = target.target - target.terkumpul;

            const info = document.createElement("div");
            info.className = "v3-goal-plan";
            if (sisaHari <= 0) {
                info.classList.add("lewat");
                info.textContent = "Tenggat tercapai/lewat • kurang " + rpTampil(sisaUang);
            } else {
                const perHari = Math.ceil(sisaUang / sisaHari);
                const perBulan = Math.ceil(sisaUang / Math.max(1, sisaHari / 30));
                info.textContent = "Target: " + rpTampil(perHari) + "/hari (± " + rpTampil(perBulan) + "/bln) • " + sisaHari + " hari lagi";
            }

            const amounts = card.querySelector(".goal-amounts");
            if (amounts && amounts.nextSibling) card.insertBefore(info, amounts.nextSibling);
            else card.appendChild(info);
        });
    }

    const defaultKeluar = KATEGORI.keluar.slice();
    const defaultMasuk = KATEGORI.masuk.slice();

    function muatKategoriCustom() {
        try {
            const raw = JSON.parse(localStorage.getItem(CUSTOM_KAT_KEY) || "{}");
            const bersih = (arr) => Array.isArray(arr) ? arr.filter((x) => x && typeof x.nama === "string" && x.nama.trim()) : [];
            return { keluar: bersih(raw.keluar), masuk: bersih(raw.masuk) };
        } catch (e) {
            return { keluar: [], masuk: [] };
        }
    }

    let katCustom = muatKategoriCustom();

    function simpanKategoriCustom() {
        try { localStorage.setItem(CUSTOM_KAT_KEY, JSON.stringify(katCustom)); } catch (e) {}
    }

    function sinkronKategoriGlobal() {
        KATEGORI.keluar = defaultKeluar.slice();
        KATEGORI.masuk = defaultMasuk.slice();
        ["keluar", "masuk"].forEach((j) => {
            katCustom[j].forEach((item) => {
                if (!KATEGORI[j].includes(item.nama)) KATEGORI[j].push(item.nama);
                if (item.warna) WARNA_KATEGORI[item.nama] = item.warna;
            });
        });
        const jAktif = $("jenis").value;
        if (jAktif === "masuk" || jAktif === "keluar") {
            isiKategori(jAktif, $("kategori").value);
        }
    }

    function pastikanKartuKategori() {
        if ($("v3KategoriCard")) return;
        const panelTarget = document.querySelector('[data-tab-panel="target"]');
        if (!panelTarget) return;

        const card = document.createElement("section");
        card.id = "v3KategoriCard";
        card.className = "card";
        card.innerHTML = `
            <span class="budget-kicker">CUSTOMIZE</span>
            <h3>Kategori Custom</h3>
            <p class="catatan">Tambahkan kategori buatanmu sendiri dengan emoji & warna. Otomatis muncul di form, budget, dan grafik!</p>
            <form id="v3FormKat" class="v3-kat-form" novalidate>
                <div class="form-group">
                    <label for="v3KatJenis">Jenis</label>
                    <select id="v3KatJenis">
                        <option value="keluar">Pengeluaran</option>
                        <option value="masuk">Pemasukan</option>
                    </select>
                </div>
                <div class="form-group">
                    <label for="v3KatEmoji">Emoji</label>
                    <input type="text" id="v3KatEmoji" maxlength="4" placeholder="☕">
                </div>
                <div class="form-group">
                    <label for="v3KatNama">Nama kategori</label>
                    <input type="text" id="v3KatNama" maxlength="28" placeholder="Contoh: Ngopi">
                </div>
                <div class="form-group">
                    <label for="v3KatWarna">Warna</label>
                    <input type="color" id="v3KatWarna" value="#8b5cf6" class="v3-color-input">
                </div>
                <button type="submit" class="btn btn-primary v3-kat-btn">+ Tambah</button>
            </form>
            <p class="goals-error" id="v3KatError" role="alert"></p>
            <div class="v3-kat-list" id="v3KatList"></div>
        `;

        const semuaKartu = panelTarget.querySelectorAll(":scope > .card");
        const kartuBackup = semuaKartu[semuaKartu.length - 1];
        if (kartuBackup) panelTarget.insertBefore(card, kartuBackup);
        else panelTarget.appendChild(card);

        $("v3FormKat").addEventListener("submit", function (event) {
            event.preventDefault();
            const jenis = $("v3KatJenis").value === "masuk" ? "masuk" : "keluar";
            const emoji = $("v3KatEmoji").value.trim();
            const namaPolos = $("v3KatNama").value.trim();
            const warna = $("v3KatWarna").value || "#8b5cf6";
            const err = $("v3KatError");

            if (!namaPolos) { err.textContent = "Nama kategori wajib diisi."; $("v3KatNama").focus(); return; }
            const namaFinal = (emoji ? (emoji + " ") : "") + namaPolos;
            if (KATEGORI[jenis].some((k) => k.toLowerCase() === namaFinal.toLowerCase())) {
                err.textContent = "Kategori ini sudah ada.";
                return;
            }
            err.textContent = "";
            katCustom[jenis].push({ nama: namaFinal, warna: warna });
            simpanKategoriCustom();
            sinkronKategoriGlobal();
            $("v3KatEmoji").value = "";
            $("v3KatNama").value = "";
            render();
            tampilToast("Kategori " + namaFinal + " ditambahkan!");
        });
    }

    function renderDaftarKategoriCustom() {
        const box = $("v3KatList");
        if (!box) return;
        box.innerHTML = "";
        const gabungan = [
            ...katCustom.keluar.map((x, i) => ({ jenis: "keluar", idx: i, item: x })),
            ...katCustom.masuk.map((x, i) => ({ jenis: "masuk", idx: i, item: x }))
        ];
        if (!gabungan.length) {
            box.appendChild(buatKosong("Belum ada kategori custom."));
            return;
        }
        gabungan.forEach(({ jenis, idx, item }) => {
            const chip = document.createElement("div");
            chip.className = "v3-kat-chip";
            const dot = document.createElement("i");
            dot.className = "dot";
            dot.style.background = item.warna || "#8b5cf6";
            const txt = document.createElement("span");
            txt.textContent = item.nama + " (" + (jenis === "masuk" ? "Masuk" : "Keluar") + ")";
            const del = document.createElement("button");
            del.type = "button";
            del.textContent = "×";
            del.title = "Hapus kategori";
            del.addEventListener("click", () => {
                if (!confirm("Hapus kategori custom '" + item.nama + "'? Transaksi lama tetap aman.")) return;
                katCustom[jenis].splice(idx, 1);
                simpanKategoriCustom();
                sinkronKategoriGlobal();
                render();
                tampilToast("Kategori dihapus.");
            });
            chip.append(dot, txt, del);
            box.appendChild(chip);
        });
    }

    pastikanKartuKategori();
    sinkronKategoriGlobal();

    const prevRender = render;
    render = function () {
        prevRender();
        hiasSavingGoals();
        renderDaftarKategoriCustom();
    };

    render();
})();