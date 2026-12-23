/* ========== KANTONG V3.3: TAGIHAN RUTIN, UTANG/PIUTANG, AUDIT FIXES ========== */

(function () {
    const BILLS_KEY = "dompetku_tagihan_rutin";
    const DEBTS_KEY = "dompetku_utang_piutang";
    const CUSTOM_KAT_KEY = "dompetku_kategori_custom";

    let filterKatRiwayat = "semua";

    function saldoDisembunyikan() {
        try { return localStorage.getItem("dompetku_sembunyi") === "1"; } catch (e) { return false; }
    }

    function rpTampil(nilai) {
        return saldoDisembunyikan() ? "Rp ••••••" : formatRupiah(nilai);
    }

    function muatList(key) {
        try {
            const d = JSON.parse(localStorage.getItem(key) || "[]");
            return Array.isArray(d) ? d : [];
        } catch (e) { return []; }
    }

    function simpanList(key, arr) {
        try { localStorage.setItem(key, JSON.stringify(arr)); return true; }
        catch (e) { tampilToast("Penyimpanan penuh atau tidak tersedia."); return false; }
    }

    let tagihanRutin = muatList(BILLS_KEY);
    let utangPiutang = muatList(DEBTS_KEY);

    function sinkronCustomKatKeGlobal() {
        try {
            const raw = JSON.parse(localStorage.getItem(CUSTOM_KAT_KEY) || "{}");
            ["keluar", "masuk"].forEach((j) => {
                (Array.isArray(raw[j]) ? raw[j] : []).forEach((it) => {
                    if (it && typeof it.nama === "string" && it.nama.trim()) {
                        if (!KATEGORI[j].includes(it.nama)) KATEGORI[j].push(it.nama);
                        if (it.warna) WARNA_KATEGORI[it.nama] = it.warna;
                    }
                });
            });
        } catch (e) {}
    }

    /* ---------- 1. Wrap Undo supaya Tagihan, Utang, & Kategori ikut kembali ---------- */

    const origCatatUndo = catatUndo;
    catatUndo = function () {
        origCatatUndo();
        try {
            const obj = JSON.parse(snapshotUndo);
            obj.v3Extra = {
                katCustom: localStorage.getItem(CUSTOM_KAT_KEY),
                tagihan: JSON.stringify(tagihanRutin),
                utang: JSON.stringify(utangPiutang)
            };
            snapshotUndo = JSON.stringify(obj);
        } catch (e) {}
    };

    const origUrungkan = urungkan;
    urungkan = function () {
        let extra = null;
        try {
            const obj = JSON.parse(snapshotUndo);
            if (obj && obj.v3Extra) extra = obj.v3Extra;
        } catch (e) {}
        origUrungkan();
        if (extra) {
            try {
                if (extra.katCustom != null) localStorage.setItem(CUSTOM_KAT_KEY, extra.katCustom);
                else localStorage.removeItem(CUSTOM_KAT_KEY);
                tagihanRutin = extra.tagihan ? JSON.parse(extra.tagihan) : [];
                utangPiutang = extra.utang ? JSON.parse(extra.utang) : [];
                simpanList(BILLS_KEY, tagihanRutin);
                simpanList(DEBTS_KEY, utangPiutang);
                sinkronCustomKatKeGlobal();
            } catch (e) {}
            render();
        }
    };

    /* ---------- 2. Undo saat Tambah & Edit Transaksi ---------- */

    const formTx = $("formTransaksi");
    let txSebelumSubmit = "";
    let undoSebelumSubmit = null;

    if (formTx) {
        formTx.addEventListener("submit", function () {
            txSebelumSubmit = JSON.stringify(transaksi);
            catatUndo();
            undoSebelumSubmit = snapshotUndo;
        }, true);

        formTx.addEventListener("submit", function () {
            if (JSON.stringify(transaksi) !== txSebelumSubmit && undoSebelumSubmit) {
                snapshotUndo = undoSebelumSubmit;
                const pesan = $("toastPesan").textContent || "Transaksi disimpan.";
                tampilToast(pesan, "Urungkan", urungkan, 7000);
            }
            undoSebelumSubmit = null;
        });
    }

    /* ---------- 3. Filter Kategori di Tab Riwayat ---------- */

    function pastikanFilterKategori() {
        const tools = document.querySelector(".riwayat-tools");
        if (!tools || $("v3FilterKategori")) return;
        const sel = document.createElement("select");
        sel.id = "v3FilterKategori";
        sel.setAttribute("aria-label", "Filter berdasarkan kategori");
        sel.addEventListener("change", () => {
            filterKatRiwayat = sel.value;
            batasTampil = BATAS_AWAL;
            renderRiwayat();
        });
        tools.appendChild(sel);
    }

    function isiSelectFilterKategori() {
        const sel = $("v3FilterKategori");
        if (!sel) return;
        const unik = new Set([
            ...KATEGORI.keluar,
            ...KATEGORI.masuk,
            "Transfer",
            "Biaya Admin",
            ...transaksi.map((t) => t.kategori).filter(Boolean)
        ]);
        const urut = Array.from(unik).sort((a, b) => a.localeCompare(b, "id"));
        const prev = filterKatRiwayat;
        sel.innerHTML = "";
        sel.appendChild(new Option("Semua kategori", "semua"));
        urut.forEach((k) => sel.appendChild(new Option(k, k)));
        filterKatRiwayat = urut.includes(prev) ? prev : "semua";
        sel.value = filterKatRiwayat;
    }

    const origDaftarTampil = daftarTampil;
    daftarTampil = function () {
        const list = origDaftarTampil();
        if (filterKatRiwayat === "semua") return list;
        return list.filter((it) => {
            if (it.kategori === filterKatRiwayat) return true;
            if (filterKatRiwayat === "Biaya Admin" && it.jenis === "transfer" && (it.biayaAdmin || 0) > 0) return true;
            return false;
        });
    };

    /* ---------- 4. UI Tagihan Rutin & Utang/Piutang di Tab Target ---------- */

    function pastikanKartuV33() {
        const panelTarget = document.querySelector('[data-tab-panel="target"]');
        if (!panelTarget || $("v3BillsCard")) return;

        const semuaKartu = panelTarget.querySelectorAll(":scope > .card");
        const kartuBackup = semuaKartu[semuaKartu.length - 1];

        // Kartu Tagihan Rutin
        const billCard = document.createElement("section");
        billCard.id = "v3BillsCard";
        billCard.className = "card";
        billCard.innerHTML = `
            <span class="budget-kicker">RECURRING BILLS</span>
            <h3>Tagihan & Transaksi Rutin</h3>
            <p class="catatan">Catat kos, WiFi, kuota, atau langganan bulanan sekali saja. Tinggal 1 klik untuk mencatat tiap bulan!</p>
            <form id="v3FormBill" class="v3-bill-form" novalidate>
                <div class="form-group">
                    <label for="v3BillNama">Nama tagihan / rutin</label>
                    <input type="text" id="v3BillNama" maxlength="50" placeholder="Contoh: Kos, WiFi, Gaji">
                </div>
                <div class="form-group">
                    <label for="v3BillNominal">Nominal (Rp)</label>
                    <input type="text" id="v3BillNominal" inputmode="numeric" placeholder="500.000">
                </div>
                <div class="form-group">
                    <label for="v3BillJenis">Jenis</label>
                    <select id="v3BillJenis">
                        <option value="keluar">Pengeluaran</option>
                        <option value="masuk">Pemasukan</option>
                    </select>
                </div>
                <div class="form-group">
                    <label for="v3BillKat">Kategori</label>
                    <select id="v3BillKat"></select>
                </div>
                <div class="form-group">
                    <label for="v3BillDompet">Dompet</label>
                    <select id="v3BillDompet"></select>
                </div>
                <div class="form-group">
                    <label for="v3BillTgl">Tgl tiap bulan</label>
                    <input type="number" id="v3BillTgl" min="1" max="31" value="1">
                </div>
                <button type="submit" class="btn btn-primary v3-full-btn">+ Simpan Jadwal Rutin</button>
            </form>
            <p class="goals-error" id="v3BillError" role="alert"></p>
            <div class="v3-list" id="v3BillList"></div>
        `;

        // Kartu Utang & Piutang
        const debtCard = document.createElement("section");
        debtCard.id = "v3DebtsCard";
        debtCard.className = "card";
        debtCard.innerHTML = `
            <span class="budget-kicker">TEMAN & PINJAMAN</span>
            <h3>Utang & Piutang</h3>
            <p class="catatan">Pisahkan uang pribadi dari uang yang dipinjam teman (Piutang) atau pinjamanmu ke orang lain (Utang).</p>
            <div class="v3-debt-stats">
                <div class="budget-stat">
                    <span>Piutang Aktif (Hak Kamu)</span>
                    <strong class="nominal-masuk" id="v3TotalPiutang">Rp 0</strong>
                </div>
                <div class="budget-stat">
                    <span>Utang Aktif (Kewajiban)</span>
                    <strong class="nominal-keluar" id="v3TotalUtang">Rp 0</strong>
                </div>
            </div>
            <form id="v3FormDebt" class="v3-debt-form" novalidate>
                <div class="form-group">
                    <label for="v3DebtTipe">Jenis</label>
                    <select id="v3DebtTipe">
                        <option value="piutang">Piutang (Teman pinjam)</option>
                        <option value="utang">Utang (Saya pinjam)</option>
                    </select>
                </div>
                <div class="form-group">
                    <label for="v3DebtOrang">Nama orang</label>
                    <input type="text" id="v3DebtOrang" maxlength="40" placeholder="Contoh: Budi">
                </div>
                <div class="form-group">
                    <label for="v3DebtNominal">Nominal (Rp)</label>
                    <input type="text" id="v3DebtNominal" inputmode="numeric" placeholder="50.000">
                </div>
                <div class="form-group">
                    <label for="v3DebtDompet">Dompet terkait</label>
                    <select id="v3DebtDompet"></select>
                </div>
                <div class="form-group v3-span-2">
                    <label for="v3DebtCat">Catatan (opsional)</label>
                    <input type="text" id="v3DebtCat" maxlength="70" placeholder="Contoh: Talangin makan siang">
                </div>
                <label class="v3-check-row v3-span-2">
                    <input type="checkbox" id="v3DebtCatatDompet" checked>
                    <span>Sekaligus catat keluar/masuk ke saldo dompet sekarang</span>
                </label>
                <button type="submit" class="btn btn-primary v3-full-btn">+ Catat Utang / Piutang</button>
            </form>
            <p class="goals-error" id="v3DebtError" role="alert"></p>
            <div class="v3-list" id="v3DebtList"></div>
        `;

        if (kartuBackup) {
            panelTarget.insertBefore(billCard, kartuBackup);
            panelTarget.insertBefore(debtCard, kartuBackup);
        } else {
            panelTarget.append(billCard, debtCard);
        }

        // Banner Pengingat Tagihan di tab Beranda
        const beranda = document.querySelector('[data-tab-panel="beranda"]');
        const gridBeranda = beranda && beranda.querySelector(".dashboard-grid");
        if (beranda && gridBeranda && !$("v3BillReminder")) {
            const rem = document.createElement("div");
            rem.id = "v3BillReminder";
            rem.className = "v3-reminder";
            rem.hidden = true;
            const txt = document.createElement("span");
            txt.id = "v3BillReminderText";
            const btnGo = document.createElement("button");
            btnGo.type = "button";
            btnGo.className = "banner-btn v3-rem-btn";
            btnGo.textContent = "Cek Tagihan";
            btnGo.addEventListener("click", () => {
                const navTarget = document.querySelector('#bottomNav .nav-item[data-tab="target"]');
                if (navTarget) navTarget.click();
                setTimeout(() => { $("v3BillsCard").scrollIntoView({ behavior: "smooth", block: "start" }); }, 80);
            });
            rem.append(txt, btnGo);
            beranda.insertBefore(rem, gridBeranda);
        }

        // Format nominal inputs
        ["v3BillNominal", "v3DebtNominal"].forEach((id) => {
            $(id).addEventListener("input", function () { formatInputNominal(this); });
        });

        $("v3BillJenis").addEventListener("change", isiSelectFormV33);

        $("v3FormBill").addEventListener("submit", function (e) {
            e.preventDefault();
            const nama = $("v3BillNama").value.trim().slice(0, 50);
            const nominal = ambilAngkaInput("v3BillNominal");
            const jenis = $("v3BillJenis").value === "masuk" ? "masuk" : "keluar";
            const kategori = $("v3BillKat").value;
            const dompetId = $("v3BillDompet").value;
            const tgl = Math.min(31, Math.max(1, Math.round(Number($("v3BillTgl").value) || 1)));
            const err = $("v3BillError");

            if (!nama) { err.textContent = "Nama tagihan wajib diisi."; $("v3BillNama").focus(); return; }
            if (!nominal || nominal <= 0) { err.textContent = "Masukkan nominal lebih dari Rp 0."; $("v3BillNominal").focus(); return; }
            err.textContent = "";

            catatUndo();
            tagihanRutin.unshift({
                id: Date.now(),
                nama, jenis, nominal, kategori, dompetId,
                tanggalJatuhTempo: tgl,
                terakhirCatat: ""
            });
            simpanList(BILLS_KEY, tagihanRutin);
            $("v3BillNama").value = "";
            $("v3BillNominal").value = "";
            render();
            tampilToast("Jadwal rutin '" + nama + "' disimpan!", "Urungkan", urungkan, 7000);
        });

        $("v3FormDebt").addEventListener("submit", function (e) {
            e.preventDefault();
            const tipe = $("v3DebtTipe").value === "utang" ? "utang" : "piutang";
            const orang = $("v3DebtOrang").value.trim().slice(0, 40);
            const nominal = ambilAngkaInput("v3DebtNominal");
            const dompetId = $("v3DebtDompet").value;
            const catatan = $("v3DebtCat").value.trim().slice(0, 70);
            const catatDompet = $("v3DebtCatatDompet").checked;
            const err = $("v3DebtError");

            if (!orang) { err.textContent = "Nama orang wajib diisi."; $("v3DebtOrang").focus(); return; }
            if (!nominal || nominal <= 0) { err.textContent = "Masukkan nominal lebih dari Rp 0."; $("v3DebtNominal").focus(); return; }
            err.textContent = "";

            catatUndo();
            const tgl = hariIniISO();
            if (catatDompet) {
                const jenisTx = tipe === "piutang" ? "keluar" : "masuk";
                const ket = (tipe === "piutang" ? "Piutang: " : "Utang: ") + orang + (catatan ? " (" + catatan + ")" : "");
                transaksi.unshift(buatItem({
                    id: idBaru(), keterangan: ket.slice(0, 100),
                    nominal, jenis: jenisTx, kategori: "Lainnya", tgl, dompetId
                }));
                simpanData();
            }

            utangPiutang.unshift({
                id: Date.now() + 1,
                tipe, orang, nominal, catatan, dompetId, tgl,
                lunas: false, tglLunas: ""
            });
            simpanList(DEBTS_KEY, utangPiutang);
            $("v3DebtOrang").value = "";
            $("v3DebtNominal").value = "";
            $("v3DebtCat").value = "";
            render();
            tampilToast((tipe === "piutang" ? "Piutang " : "Utang ") + orang + " dicatat!", "Urungkan", urungkan, 7000);
        });
    }

    function isiSelectFormV33() {
        const billJenis = $("v3BillJenis");
        const billKat = $("v3BillKat");
        const billDom = $("v3BillDompet");
        const debtDom = $("v3DebtDompet");
        if (!billJenis || !billKat || !billDom || !debtDom) return;

        const j = billJenis.value === "masuk" ? "masuk" : "keluar";
        const prevKat = billKat.value;
        billKat.innerHTML = "";
        KATEGORI[j].forEach((k) => billKat.appendChild(new Option(k, k)));
        if (KATEGORI[j].includes(prevKat)) billKat.value = prevKat;

        [billDom, debtDom].forEach((sel) => {
            const prev = sel.value;
            sel.innerHTML = "";
            dompet.forEach((d) => sel.appendChild(new Option(d.nama, d.id)));
            sel.value = dompet.some((d) => d.id === prev) ? prev : dompet[0].id;
        });
    }

    function renderTagihanRutin() {
        const box = $("v3BillList");
        const rem = $("v3BillReminder");
        const remTxt = $("v3BillReminderText");
        if (!box) return;
        box.innerHTML = "";

        const hari = hariIniISO();
        const bulanIni = hari.slice(0, 7);
        const tglSekarang = Number(hari.slice(8, 10));

        let jumlahMendekat = 0;
        const urut = tagihanRutin.slice().sort((a, b) => {
            const aSudah = a.terakhirCatat === bulanIni ? 1 : 0;
            const bSudah = b.terakhirCatat === bulanIni ? 1 : 0;
            return aSudah - bSudah || a.tanggalJatuhTempo - b.tanggalJatuhTempo;
        });

        urut.forEach((item) => {
            const sudah = item.terakhirCatat === bulanIni;
            if (!sudah && tglSekarang >= item.tanggalJatuhTempo - 3) jumlahMendekat++;
        });

        if (rem && remTxt) {
            rem.hidden = jumlahMendekat === 0;
            if (jumlahMendekat > 0) {
                remTxt.textContent = "🔔 Ada " + jumlahMendekat + " tagihan rutin bulan ini yang mendekati / melewati jatuh tempo.";
            }
        }

        if (!urut.length) {
            box.appendChild(buatKosong("Belum ada jadwal tagihan rutin."));
            return;
        }

        urut.forEach((item) => {
            const sudah = item.terakhirCatat === bulanIni;
            const jatuhTempo = !sudah && tglSekarang >= item.tanggalJatuhTempo;

            const row = document.createElement("div");
            row.className = "v3-row";
            const info = document.createElement("div");
            info.className = "v3-row-info";
            const title = document.createElement("strong");
            title.textContent = item.nama + " — " + rpTampil(item.nominal);
            const meta = document.createElement("span");
            meta.textContent = (item.jenis === "masuk" ? "Masuk" : "Keluar") + " • " + item.kategori + " • " + namaDompet(item.dompetId) + " • Tgl " + item.tanggalJatuhTempo;
            const badge = document.createElement("em");
            badge.className = "v3-badge " + (sudah ? "ok" : (jatuhTempo ? "due" : "wait"));
            badge.textContent = sudah ? "Sudah dicatat bulan ini ✓" : (jatuhTempo ? "Jatuh tempo!" : "Menunggu tgl " + item.tanggalJatuhTempo);
            info.append(title, meta, badge);

            const btns = document.createElement("div");
            btns.className = "v3-row-btns";
            if (!sudah) {
                const bCatat = document.createElement("button");
                bCatat.type = "button";
                bCatat.className = "v3-btn-ok";
                bCatat.textContent = "Catat Bulan Ini";
                bCatat.addEventListener("click", () => {
                    catatUndo();
                    const targetDom = dompet.some((d) => d.id === item.dompetId) ? item.dompetId : dompet[0].id;
                    transaksi.unshift(buatItem({
                        id: idBaru(),
                        keterangan: item.nama,
                        nominal: item.nominal,
                        jenis: item.jenis,
                        kategori: item.kategori,
                        tgl: hariIniISO(),
                        dompetId: targetDom
                    }));
                    item.terakhirCatat = bulanIni;
                    simpanData();
                    simpanList(BILLS_KEY, tagihanRutin);
                    render();
                    tampilToast("'" + item.nama + "' dicatat untuk bulan ini!", "Urungkan", urungkan, 8000);
                });
                btns.appendChild(bCatat);
            }
            const bDel = document.createElement("button");
            bDel.type = "button";
            bDel.className = "v3-btn-del";
            bDel.textContent = "Hapus";
            bDel.addEventListener("click", () => {
                if (!confirm("Hapus jadwal rutin '" + item.nama + "'?")) return;
                catatUndo();
                tagihanRutin = tagihanRutin.filter((x) => x.id !== item.id);
                simpanList(BILLS_KEY, tagihanRutin);
                render();
                tampilToast("Jadwal rutin dihapus.", "Urungkan", urungkan, 7000);
            });
            btns.appendChild(bDel);
            row.append(info, btns);
            box.appendChild(row);
        });
    }

    function renderUtangPiutang() {
        const box = $("v3DebtList");
        if (!box) return;
        box.innerHTML = "";

        const aktifPiutang = utangPiutang.filter((x) => !x.lunas && x.tipe === "piutang").reduce((s, x) => s + x.nominal, 0);
        const aktifUtang = utangPiutang.filter((x) => !x.lunas && x.tipe === "utang").reduce((s, x) => s + x.nominal, 0);
        $("v3TotalPiutang").textContent = rpTampil(aktifPiutang);
        $("v3TotalUtang").textContent = rpTampil(aktifUtang);

        if (!utangPiutang.length) {
            box.appendChild(buatKosong("Belum ada catatan utang atau piutang."));
            return;
        }

        const urut = utangPiutang.slice().sort((a, b) => (a.lunas ? 1 : 0) - (b.lunas ? 1 : 0) || b.id - a.id);
        urut.forEach((item) => {
            const row = document.createElement("div");
            row.className = "v3-row" + (item.lunas ? " is-done" : "");
            const info = document.createElement("div");
            info.className = "v3-row-info";
            const title = document.createElement("strong");
            title.textContent = (item.tipe === "piutang" ? "Piutang: " : "Utang: ") + item.orang + " — " + rpTampil(item.nominal);
            const meta = document.createElement("span");
            const domNama = namaDompet(item.dompetId);
            meta.textContent = formatTanggal(item.tgl) + " • " + domNama + (item.catatan ? " • " + item.catatan : "");
            const badge = document.createElement("em");
            badge.className = "v3-badge " + (item.lunas ? "ok" : (item.tipe === "piutang" ? "wait" : "due"));
            badge.textContent = item.lunas ? ("Lunas (" + formatTanggal(item.tglLunas || item.tgl) + ") ✓") : "Belum Lunas";
            info.append(title, meta, badge);

            const btns = document.createElement("div");
            btns.className = "v3-row-btns";
            if (!item.lunas) {
                const bLunas = document.createElement("button");
                bLunas.type = "button";
                bLunas.className = "v3-btn-ok";
                bLunas.textContent = "Tandai Lunas";
                bLunas.addEventListener("click", () => {
                    const domId = dompet.some((d) => d.id === item.dompetId) ? item.dompetId : dompet[0].id;
                    const catat = confirm("Tandai lunas?\n\nKlik OK untuk sekaligus mencatat pelunasan ke dompet " + namaDompet(domId) + ".\n(Klik Cancel jika tidak mau mengubah saldo dompet — atau pakai hapus.)");
                    if (!catat) return;
                    catatUndo();
                    item.lunas = true;
                    item.tglLunas = hariIniISO();
                    const jenisTx = item.tipe === "piutang" ? "masuk" : "keluar";
                    const ket = (item.tipe === "piutang" ? "Pelunasan piutang: " : "Bayar utang: ") + item.orang;
                    transaksi.unshift(buatItem({
                        id: idBaru(), keterangan: ket.slice(0, 100),
                        nominal: item.nominal, jenis: jenisTx, kategori: "Lainnya",
                        tgl: hariIniISO(), dompetId: domId
                    }));
                    simpanData();
                    simpanList(DEBTS_KEY, utangPiutang);
                    render();
                    tampilToast("Ditandai lunas & dicatat ke " + namaDompet(domId) + "!", "Urungkan", urungkan, 8000);
                });
                btns.appendChild(bLunas);
            }
            const bDel = document.createElement("button");
            bDel.type = "button";
            bDel.className = "v3-btn-del";
            bDel.textContent = "Hapus";
            bDel.addEventListener("click", () => {
                if (!confirm("Hapus catatan " + item.orang + "?")) return;
                catatUndo();
                utangPiutang = utangPiutang.filter((x) => x.id !== item.id);
                simpanList(DEBTS_KEY, utangPiutang);
                render();
                tampilToast("Catatan dihapus.", "Urungkan", urungkan, 7000);
            });
            btns.appendChild(bDel);
            row.append(info, btns);
            box.appendChild(row);
        });
    }

    /* ---------- 5. Perbaikan Detail di v3-analytics & Backup/Restore Lengkap v6 ---------- */

    function polesAnalyticsDanHeatmap() {
        const btnSalin = $("btnSalinRingkasan");
        if (btnSalin) btnSalin.textContent = "📲 Salin Ringkasan (" + labelPeriode() + ")";

        const detail = $("v3HeatDetail");
        if (detail && !detail.hidden) {
            const ul = detail.querySelector(".v3-heat-list");
            const activeDay = document.querySelector("#v3HeatmapBox .v3-heat-day.selected");
            if (ul && activeDay) {
                const bulan = periode === "semua" ? hariIniISO().slice(0, 7) : periode;
                const iso = bulan + "-" + dua(Number(activeDay.textContent));
                const list = transaksi.filter((it) => it.tgl === iso).sort((a, b) => b.id - a.id);
                ul.innerHTML = "";
                list.forEach((it) => {
                    const li = document.createElement("li");
                    const kiri = document.createElement("span");
                    const dom = it.jenis === "transfer" ? (namaDompet(it.dompetId) + " → " + namaDompet(it.keDompetId)) : namaDompet(it.dompetId);
                    kiri.textContent = it.keterangan + " • " + (it.jenis === "transfer" ? "Transfer" : it.kategori) + " • " + dom;
                    const kanan = document.createElement("strong");
                    if (it.jenis === "transfer") {
                        kanan.className = "nominal-transfer";
                        kanan.textContent = "⇄ " + rpTampil(it.nominal);
                    } else {
                        kanan.className = it.jenis === "masuk" ? "nominal-masuk" : "nominal-keluar";
                        kanan.textContent = (it.jenis === "masuk" ? "+" : "-") + rpTampil(it.nominal);
                    }
                    li.append(kiri, kanan);
                    ul.appendChild(li);
                });
            }
        }
    }

    // Intercept Backup v6 (ikut menyertakan kategoriCustom, tagihanRutin, utangPiutang)
    function buatBackupV6(event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        let katCust = { keluar: [], masuk: [] };
        try { katCust = JSON.parse(localStorage.getItem(CUSTOM_KAT_KEY) || "{}"); } catch (e) {}

        const adaData = transaksi.length > 0
            || Object.keys(anggaranBulanan).length > 0
            || targetTabungan.length > 0
            || dompet.some((d) => d.saldoAwal > 0)
            || tagihanRutin.length > 0
            || utangPiutang.length > 0
            || (katCust.keluar && katCust.keluar.length > 0)
            || (katCust.masuk && katCust.masuk.length > 0);

        if (!adaData) {
            tampilToast("Belum ada data untuk dicadangkan.");
            return;
        }
        const isi = JSON.stringify({
            app: "kantong",
            versi: 6,
            diekspor: new Date().toISOString(),
            dompet, transaksi, anggaranBulanan, targetTabungan,
            kategoriCustom: katCust,
            tagihanRutin,
            utangPiutang
        }, null, 2);
        unduhFile(isi, "kantong-backup-" + hariIniISO() + ".json", "application/json");
        try { localStorage.setItem(BACKUP_KEY, String(Date.now())); } catch (e) {}
        renderBackupInfo();
        tampilToast("Backup lengkap (v6) berhasil diunduh!", null, null, 5000);
    }

    [$("btnBackup"), $("btnBannerBackup")].forEach((b) => {
        if (b) b.addEventListener("click", buatBackupV6, true);
    });

    const inputRestore = $("inputRestore");
    if (inputRestore) {
        inputRestore.addEventListener("change", function (event) {
            const file = this.files && this.files[0];
            if (!file) return;
            event.stopImmediatePropagation();
            const self = this;
            file.text().then((teks) => {
                let data = null;
                try { data = JSON.parse(teks); } catch (e) { pulihkanDariTeks(teks); return; }
                const hasV6 = data && !Array.isArray(data) && (data.kategoriCustom || Array.isArray(data.tagihanRutin) || Array.isArray(data.utangPiutang));
                pulihkanDariTeks(teks);
                if (hasV6) {
                    if (data.kategoriCustom) {
                        localStorage.setItem(CUSTOM_KAT_KEY, JSON.stringify(data.kategoriCustom));
                        sinkronCustomKatKeGlobal();
                    }
                    if (Array.isArray(data.tagihanRutin)) {
                        const ids = new Set(tagihanRutin.map((x) => x.id));
                        data.tagihanRutin.forEach((b) => { if (b && b.nama && !ids.has(b.id)) tagihanRutin.push(b); });
                        simpanList(BILLS_KEY, tagihanRutin);
                    }
                    if (Array.isArray(data.utangPiutang)) {
                        const ids = new Set(utangPiutang.map((x) => x.id));
                        data.utangPiutang.forEach((u) => { if (u && u.orang && !ids.has(u.id)) utangPiutang.push(u); });
                        simpanList(DEBTS_KEY, utangPiutang);
                    }
                    render();
                }
            }).catch(() => tampilToast("File tidak bisa dibaca.", null, null, 6000))
              .finally(() => { self.value = ""; });
        }, true);
    }

    const btnReset = $("btnReset");
    if (btnReset) {
        btnReset.addEventListener("click", function (event) {
            if (!tagihanRutin.length && !utangPiutang.length) return;
            event.stopImmediatePropagation();
            if (!confirm("Hapus SEMUA data transaksi, anggaran, target, tagihan rutin, utang/piutang, dan reset dompet ke default?")) return;
            catatUndo();
            dompet = dompetDefault();
            transaksi = [];
            anggaranBulanan = {};
            targetTabungan = [];
            tagihanRutin = [];
            utangPiutang = [];
            filterDompet = "semua";
            filterKatRiwayat = "semua";
            resetFormDompet();
            resetFormTarget();
            keluarModeEdit();
            simpanDompet(); simpanData(); simpanAnggaran(); simpanTargetTabungan();
            simpanList(BILLS_KEY, tagihanRutin);
            simpanList(DEBTS_KEY, utangPiutang);
            render();
            tampilToast("Semua data dihapus & direset.", "Urungkan", urungkan, 10000);
        }, true);
    }

    /* ---------- Inisialisasi & Hook Render ---------- */

    pastikanFilterKategori();
    pastikanKartuV33();
    sinkronCustomKatKeGlobal();

    const prevRender = render;
    render = function () {
        isiSelectFilterKategori();
        isiSelectFormV33();
        prevRender();
        renderTagihanRutin();
        renderUtangPiutang();
        polesAnalyticsDanHeatmap();
    };

    render();
})();