/* ========== KANTONG UPGRADE V2: BOTTOM TABS, EYE TOGGLE, DAILY INFO, GOALS EDIT ========== */

(function () {
    const HIDE_KEY = "dompetku_sembunyi";
    const TABS = ["beranda", "riwayat", "laporan", "target"];
    let saldoTersembunyi = false;
    try { saldoTersembunyi = localStorage.getItem(HIDE_KEY) === "1"; } catch (e) {}

    function switchTab(nama, skipScroll) {
        if (!TABS.includes(nama)) nama = "beranda";
        document.querySelectorAll(".tab-panel").forEach((panel) => {
            panel.hidden = panel.dataset.tabPanel !== nama;
        });
        document.querySelectorAll("#bottomNav .nav-item").forEach((btn) => {
            const aktif = btn.dataset.tab === nama;
            btn.classList.toggle("aktif", aktif);
            if (aktif) btn.setAttribute("aria-current", "page");
            else btn.removeAttribute("aria-current");
        });
        const fab = $("btnFabCatat");
        if (fab) fab.hidden = nama === "beranda";
        if (!skipScroll) window.scrollTo({ top: 0, behavior: "smooth" });
    }

    document.querySelectorAll("#bottomNav .nav-item").forEach((btn) => {
        btn.addEventListener("click", function () {
            switchTab(btn.dataset.tab);
        });
    });

    function updateRingkasanHarian() {
        const hari = hariIniISO();
        const keluarHari = daftarPengeluaran(transaksi.filter((it) => it.tgl === hari))
            .reduce((sum, it) => sum + it.nominal, 0);
        const elHari = $("hariIniKeluar");
        if (elHari) elHari.textContent = formatRupiah(keluarHari);

        const box = $("batasHarianBox");
        const teksEl = $("batasHarianAman");
        if (!box || !teksEl) return;

        const bulanIni = hari.slice(0, 7);
        const anggaran = anggaranBulanan[bulanIni];
        const kategori = anggaran ? Object.keys(anggaran) : [];
        if (!kategori.length) {
            box.hidden = true;
            return;
        }

        const totalBudget = kategori.reduce((s, nama) => s + anggaran[nama], 0);
        const totalTerpakai = kategori.reduce((s, nama) => s + totalPengeluaranBulan(bulanIni, nama), 0);
        const sisaBudget = totalBudget - totalTerpakai;

        const [tahun, bulan] = bulanIni.split("-").map(Number);
        const jumlahHari = new Date(tahun, bulan, 0).getDate();
        const sisaHari = Math.max(1, jumlahHari - Number(hari.slice(8, 10)) + 1);

        box.hidden = false;
        if (sisaBudget >= 0) {
            box.classList.remove("over");
            teksEl.textContent = "Batas aman: " + formatRupiah(sisaBudget / sisaHari) + " / hari";
        } else {
            box.classList.add("over");
            teksEl.textContent = "Budget lewat " + formatRupiah(Math.abs(sisaBudget));
        }
    }

    function terapkanSembunyiSaldo() {
        const eye = $("btnSembunyiSaldo");
        if (eye) {
            eye.textContent = saldoTersembunyi ? "🙈" : "👁️";
            eye.setAttribute("aria-label", saldoTersembunyi ? "Tampilkan saldo" : "Sembunyikan saldo");
        }
        if (!saldoTersembunyi) return;

        const mask = "Rp ••••••";
        ["totalSaldo", "totalMasuk", "totalKeluar", "hariIniKeluar"].forEach((id) => {
            const el = $(id);
            if (el) el.textContent = mask;
        });
        const elSaldo = $("totalSaldo");
        if (elSaldo) elSaldo.classList.remove("saldo-minus");

        const elBatas = $("batasHarianAman");
        if (elBatas && $("batasHarianBox") && !$("batasHarianBox").hidden) {
            elBatas.textContent = "Batas aman: " + mask;
        }

        const hint = $("saldoAwalHint");
        if (hint && !hint.hidden) hint.textContent = "Total saldo awal disembunyikan.";

        document.querySelectorAll(".wallet-balance").forEach((el) => {
            el.textContent = mask;
            el.classList.remove("minus");
        });
        document.querySelectorAll(".wallet-init").forEach((el) => {
            el.textContent = "Saldo awal: " + mask;
        });
    }

    const btnEye = $("btnSembunyiSaldo");
    if (btnEye) {
        btnEye.addEventListener("click", function () {
            saldoTersembunyi = !saldoTersembunyi;
            try { localStorage.setItem(HIDE_KEY, saldoTersembunyi ? "1" : "0"); } catch (e) {}
            render();
        });
    }

    // Input format Rp untuk kolom terkumpulTarget
    const elTerkumpul = $("terkumpulTarget");
    if (elTerkumpul) {
        elTerkumpul.addEventListener("input", function () { formatInputNominal(this); });
    }

    // Wrap render() agar info harian & sembunyi saldo selalu ikut ter-update
    const origRender = render;
    render = function () {
        origRender();
        updateRingkasanHarian();
        terapkanSembunyiSaldo();
    };

    // Wrap renderDompet() agar tombol "Riwayat" di kartu dompet pindah ke tab Riwayat
    const origRenderDompet = renderDompet;
    renderDompet = function () {
        origRenderDompet();
        document.querySelectorAll("#daftarDompet .wallet-actions button:first-child").forEach((btn) => {
            btn.addEventListener("click", function () { switchTab("riwayat", true); }, true);
        });
    };

    // Wrap mulaiEdit() agar klik edit dari tab Riwayat pindah ke Beranda
    const origMulaiEdit = mulaiEdit;
    mulaiEdit = function (id) {
        switchTab("beranda", true);
        origMulaiEdit(id);
    };

    // Pastikan tombol + Catat membuka tab Beranda dulu sebelum scroll
    const fab = $("btnFabCatat");
    if (fab) {
        fab.addEventListener("click", function () { switchTab("beranda", true); }, true);
    }

    // Wrap Saving Goals edit & reset untuk mendukung koreksi angka terkumpul
    const origResetTarget = resetFormTarget;
    resetFormTarget = function () {
        origResetTarget();
        if (elTerkumpul) elTerkumpul.value = "";
    };

    const origMulaiEditTarget = mulaiEditTarget;
    mulaiEditTarget = function (id) {
        origMulaiEditTarget(id);
        const target = targetTabungan.find((item) => item.id === id);
        if (elTerkumpul && target) {
            elTerkumpul.value = target.terkumpul > 0 ? formatAngka(target.terkumpul) : "0";
        }
    };

    // Tangani submit formTargetTabungan agar ikut menyimpan nominal terkumpul
    const formGoals = $("formTargetTabungan");
    if (formGoals) {
        formGoals.addEventListener("submit", function (event) {
            event.preventDefault();
            event.stopImmediatePropagation();

            const nama = $("namaTarget").value.trim();
            const target = Number($("nominalTarget").value.replace(/\D/g, "")) || 0;
            const terkumpul = elTerkumpul ? (Number(elTerkumpul.value.replace(/\D/g, "")) || 0) : 0;
            const tenggat = $("tenggatTarget").value;

            if (!nama) {
                $("errorTarget").textContent = "Nama target wajib diisi.";
                $("namaTarget").focus();
                return;
            }
            if (!Number.isFinite(target) || target <= 0) {
                $("errorTarget").textContent = "Masukkan nominal target lebih dari Rp 0.";
                $("nominalTarget").focus();
                return;
            }
            if (tenggat && !/^\d{4}-(0[1-9]|1[0-2])$/.test(tenggat)) {
                $("errorTarget").textContent = "Pilih bulan target yang valid.";
                $("tenggatTarget").focus();
                return;
            }

            sembunyikanToast();
            catatUndo();
            const sedangMengedit = sedangEditTarget !== null;
            if (sedangMengedit) {
                const aktual = targetTabungan.find((item) => item.id === sedangEditTarget);
                if (aktual) {
                    aktual.nama = nama;
                    aktual.target = Math.round(target);
                    aktual.terkumpul = Math.round(terkumpul);
                    aktual.tenggat = tenggat;
                }
            } else {
                targetTabungan.unshift({
                    id: idTargetBaru(),
                    nama: nama,
                    target: Math.round(target),
                    terkumpul: Math.round(terkumpul),
                    tenggat: tenggat,
                    dibuat: hariIniISO()
                });
            }

            const berhasil = simpanTargetTabungan();
            resetFormTarget();
            render();
            if (berhasil) {
                tampilToast(sedangMengedit ? "Target tabungan & nominal terkumpul diperbarui." : "Target tabungan berhasil dibuat.", "Urungkan", urungkan, 8000);
            }
        }, true);
    }

    // Jalankan pertama kali
    render();
    switchTab("beranda", true);
})();