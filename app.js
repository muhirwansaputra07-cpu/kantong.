const STORAGE_KEY = "dompetku_transaksi";
const WALLETS_KEY = "dompetku_dompet";
const BUDGET_KEY = "dompetku_anggaran_bulanan";
const GOALS_KEY = "dompetku_target_tabungan";
const BACKUP_KEY = "dompetku_backup_terakhir";
const TEMA_KEY = "dompetku_tema";
const BATAS_AWAL = 20;
const HARI_BACKUP_USANG = 30;
const MIN_DATA_PERINGATAN = 3;

const KATEGORI = {
    keluar: ["Makan & Minum", "Transport", "Belanja", "Hiburan", "Tagihan", "Biaya Admin", "Kesehatan", "Pendidikan", "Lainnya"],
    masuk: ["Gaji / Uang Saku", "Bonus / Hadiah", "Lainnya"]
};
const WARNA_KATEGORI = {
    "Makan & Minum": "#f97316",
    "Transport": "#0ea5e9",
    "Belanja": "#a855f7",
    "Hiburan": "#ec4899",
    "Tagihan": "#eab308",
    "Biaya Admin": "#f59e0b",
    "Kesehatan": "#22c55e",
    "Pendidikan": "#6366f1",
    "Lainnya": "#64748b"
};
const WARNA_CADANGAN = ["#14b8a6", "#f43f5e", "#84cc16", "#06b6d4", "#d946ef"];
const LABEL_TIPE_DOMPET = {
    tunai: "Tunai",
    bank: "Bank",
    ewallet: "E-Wallet"
};

const $ = (id) => document.getElementById(id);

function dua(n) {
    return String(n).padStart(2, "0");
}

function keISO(d) {
    return d.getFullYear() + "-" + dua(d.getMonth() + 1) + "-" + dua(d.getDate());
}

function hariIniISO() {
    return keISO(new Date());
}

function tglValid(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function formatTanggal(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function labelBulan(key, panjang) {
    const [y, m] = key.split("-").map(Number);
    const opsi = panjang ? { month: "long", year: "numeric" } : { month: "short" };
    return new Date(y, m - 1, 1).toLocaleDateString("id-ID", opsi);
}

function bulanSebelumnya(key, n) {
    const [y, m] = key.split("-").map(Number);
    const d = new Date(y, m - 1 - n, 1);
    return d.getFullYear() + "-" + dua(d.getMonth() + 1);
}

function formatRupiah(angka) {
    const absAngka = Math.abs(angka);
    const teks = "Rp " + absAngka.toLocaleString("id-ID");
    return angka < 0 ? "-" + teks : teks;
}

function formatAngka(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function dompetDefault() {
    return [
        { id: "tunai", nama: "Tunai", tipe: "tunai", saldoAwal: 0 },
        { id: "bca", nama: "BCA", tipe: "bank", saldoAwal: 0 },
        { id: "gopay", nama: "GoPay", tipe: "ewallet", saldoAwal: 0 },
        { id: "dana", nama: "DANA", tipe: "ewallet", saldoAwal: 0 }
    ];
}

function rapikanTipeDompet(tipe) {
    return tipe === "bank" || tipe === "ewallet" ? tipe : "tunai";
}

function buatIdDompetUnik(nama, dipakai) {
    const dasar = String(nama || "dompet")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 28) || "dompet";
    let kandidat = dasar;
    let n = 2;
    while (dipakai.has(kandidat)) {
        kandidat = dasar + "-" + n;
        n++;
    }
    return kandidat;
}

function rapikanDompet(raw) {
    if (!Array.isArray(raw)) return dompetDefault();
    const dipakai = new Set();
    const hasil = [];
    raw.forEach((item) => {
        if (!item || typeof item !== "object") return;
        const nama = String(item.nama == null ? "" : item.nama).trim().slice(0, 40);
        if (!nama) return;
        const saldoAwalNum = Number(item.saldoAwal || 0);
        const saldoAwal = Number.isFinite(saldoAwalNum) && saldoAwalNum >= 0 ? Math.round(saldoAwalNum) : 0;
        const rawId = typeof item.id === "string" ? item.id.trim().slice(0, 40) : "";
        let id = rawId && !dipakai.has(rawId) ? rawId : buatIdDompetUnik(nama, dipakai);
        dipakai.add(id);
        hasil.push({
            id: id,
            nama: nama,
            tipe: rapikanTipeDompet(item.tipe),
            saldoAwal: saldoAwal
        });
    });
    return hasil.length ? hasil : dompetDefault();
}

let perluSimpanDompetAwal = false;

function muatDompet() {
    let mentah = null;
    try { mentah = localStorage.getItem(WALLETS_KEY); } catch (e) { return dompetDefault(); }
    if (!mentah) {
        perluSimpanDompetAwal = true;
        return dompetDefault();
    }
    try { return rapikanDompet(JSON.parse(mentah)); }
    catch (e) {
        try { localStorage.setItem(WALLETS_KEY + "_rusak", mentah); } catch (e2) {}
        return dompetDefault();
    }
}

function simpanDompet() {
    try { localStorage.setItem(WALLETS_KEY, JSON.stringify(dompet)); return true; }
    catch (e) {
        tampilToast("Gagal menyimpan dompet: penyimpanan browser penuh atau dinonaktifkan.", null, null, 8000);
        return false;
    }
}

function namaDompet(id) {
    const found = dompet.find((d) => d.id === id);
    return found ? found.nama : "Dompet";
}

function buatItem(d) {
    const base = {
        id: d.id,
        keterangan: d.keterangan,
        nominal: d.nominal,
        jenis: d.jenis,
        kategori: d.jenis === "transfer" ? "Transfer" : d.kategori,
        tanggal: formatTanggal(d.tgl),
        tgl: d.tgl,
        dompetId: d.dompetId
    };
    if (d.jenis === "transfer") {
        base.keDompetId = d.keDompetId;
        base.biayaAdmin = Number.isFinite(d.biayaAdmin) && d.biayaAdmin > 0 ? Math.round(d.biayaAdmin) : 0;
    }
    return base;
}

function rapikanItem(raw) {
    if (!raw || typeof raw !== "object") return null;
    const jenis = raw.jenis === "masuk" ? "masuk" : (raw.jenis === "transfer" ? "transfer" : "keluar");
    let keterangan = String(raw.keterangan == null ? "" : raw.keterangan).trim().slice(0, 100);
    const nominal = Number(raw.nominal);
    if (!isFinite(nominal) || nominal <= 0) return null;
    if (!keterangan) {
        if (jenis === "transfer") keterangan = "Transfer";
        else return null;
    }
    let id = Number(raw.id);
    if (!isFinite(id)) id = Date.now();
    let tgl = tglValid(raw.tgl) ? raw.tgl : null;
    if (!tgl) {
        const d = new Date(id);
        tgl = isNaN(d.getTime()) ? hariIniISO() : keISO(d);
    }
    const biayaAdminRaw = Number(raw.biayaAdmin || 0);
    const biayaAdmin = jenis === "transfer" && Number.isFinite(biayaAdminRaw) && biayaAdminRaw > 0
        ? Math.round(biayaAdminRaw)
        : 0;
    return buatItem({
        id: id,
        keterangan: keterangan,
        nominal: Math.round(nominal),
        jenis: jenis,
        kategori: jenis === "transfer" ? "Transfer" : String(raw.kategori || "Lainnya").slice(0, 40),
        tgl: tgl,
        dompetId: typeof raw.dompetId === "string" && raw.dompetId.trim() ? raw.dompetId.trim() : "",
        keDompetId: jenis === "transfer" && typeof raw.keDompetId === "string" && raw.keDompetId.trim() ? raw.keDompetId.trim() : "",
        biayaAdmin: biayaAdmin
    });
}

function rapikanDaftar(arr) {
    const dipakai = new Set();
    const hasil = [];
    arr.forEach((raw) => {
        const item = rapikanItem(raw);
        if (!item) return;
        while (dipakai.has(item.id)) item.id++;
        dipakai.add(item.id);
        hasil.push(item);
    });
    return hasil;
}

function normalisasiReferensiDompet(list) {
    const validIds = new Set(dompet.map((d) => d.id));
    const fallbackId = dompet[0].id;
    const hasil = [];
    list.forEach((item) => {
        const dompetId = validIds.has(item.dompetId) ? item.dompetId : fallbackId;
        if (item.jenis === "transfer") {
            let keId = validIds.has(item.keDompetId) ? item.keDompetId : "";
            if (!keId || keId === dompetId) {
                const lain = dompet.find((d) => d.id !== dompetId);
                if (!lain) return;
                keId = lain.id;
            }
            hasil.push(buatItem({
                id: item.id, keterangan: item.keterangan, nominal: item.nominal,
                jenis: "transfer", kategori: "Transfer", tgl: item.tgl,
                dompetId: dompetId, keDompetId: keId, biayaAdmin: item.biayaAdmin || 0
            }));
        } else {
            hasil.push(buatItem({
                id: item.id, keterangan: item.keterangan, nominal: item.nominal,
                jenis: item.jenis, kategori: item.kategori, tgl: item.tgl, dompetId: dompetId
            }));
        }
    });
    return hasil;
}

let dataRusak = false;

function muatData() {
    let mentah = null;
    try { mentah = localStorage.getItem(STORAGE_KEY); } catch (e) { return []; }
    if (!mentah) return [];
    try {
        const arr = JSON.parse(mentah);
        if (!Array.isArray(arr)) throw new Error("bukan array");
        return rapikanDaftar(arr);
    } catch (e) {
        try { localStorage.setItem(STORAGE_KEY + "_rusak", mentah); } catch (e2) {}
        dataRusak = true;
        return [];
    }
}

function simpanData() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(transaksi)); return true; }
    catch (e) {
        tampilToast("Gagal menyimpan: penyimpanan browser penuh atau dinonaktifkan.", null, null, 8000);
        return false;
    }
}

function idBaru() {
    const dipakai = new Set(transaksi.map((t) => t.id));
    let id = Date.now();
    while (dipakai.has(id)) id++;
    return id;
}

function daftarPengeluaran(list) {
    const hasil = [];
    list.forEach((it) => {
        if (it.jenis === "keluar") hasil.push({ kategori: it.kategori, nominal: it.nominal, tgl: it.tgl });
        else if (it.jenis === "transfer" && (it.biayaAdmin || 0) > 0) hasil.push({ kategori: "Biaya Admin", nominal: it.biayaAdmin, tgl: it.tgl });
    });
    return hasil;
}

function hitungSaldoDompet(walletId) {
    const w = dompet.find((d) => d.id === walletId);
    if (!w) return 0;
    let saldo = w.saldoAwal;
    transaksi.forEach((item) => {
        if (item.jenis === "masuk" && item.dompetId === walletId) saldo += item.nominal;
        else if (item.jenis === "keluar" && item.dompetId === walletId) saldo -= item.nominal;
        else if (item.jenis === "transfer") {
            if (item.dompetId === walletId) saldo -= item.nominal + (item.biayaAdmin || 0);
            if (item.keDompetId === walletId) saldo += item.nominal;
        }
    });
    return saldo;
}

function rapikanAnggaran(raw) {
    const hasil = {};
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return hasil;
    Object.entries(raw).forEach(([bulan, daftar]) => {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bulan) || !daftar || typeof daftar !== "object" || Array.isArray(daftar)) return;
        const bersih = {};
        Object.entries(daftar).forEach(([nama, nilai]) => {
            const kategori = String(nama || "").trim().slice(0, 40);
            const nominal = Number(nilai);
            if (kategori && Number.isFinite(nominal) && nominal > 0) bersih[kategori] = Math.round(nominal);
        });
        if (Object.keys(bersih).length) hasil[bulan] = bersih;
    });
    return hasil;
}

function muatAnggaran() {
    try {
        const mentah = localStorage.getItem(BUDGET_KEY);
        return mentah ? rapikanAnggaran(JSON.parse(mentah)) : {};
    } catch (e) { return {}; }
}

function simpanAnggaran() {
    try { localStorage.setItem(BUDGET_KEY, JSON.stringify(anggaranBulanan)); return true; }
    catch (e) {
        tampilToast("Gagal menyimpan anggaran: penyimpanan browser penuh atau dinonaktifkan.", null, null, 8000);
        return false;
    }
}

function rapikanTargetTabungan(raw) {
    if (!Array.isArray(raw)) return [];
    const dipakai = new Set();
    const hasil = [];
    raw.forEach((item, index) => {
        if (!item || typeof item !== "object") return;
        const nama = String(item.nama || "").trim().slice(0, 60);
        const target = Number(item.target);
        const terkumpul = Number(item.terkumpul || 0);
        if (!nama || !Number.isFinite(target) || target <= 0 || !Number.isFinite(terkumpul) || terkumpul < 0) return;
        let id = Number(item.id);
        if (!Number.isSafeInteger(id) || id <= 0) id = Date.now() + index;
        while (dipakai.has(id)) id++;
        dipakai.add(id);
        const tenggat = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(item.tenggat || "")) ? String(item.tenggat) : "";
        hasil.push({
            id: id, nama: nama, target: Math.round(target),
            terkumpul: Math.round(terkumpul), tenggat: tenggat,
            dibuat: typeof item.dibuat === "string" ? item.dibuat : hariIniISO()
        });
    });
    return hasil;
}

function muatTargetTabungan() {
    try {
        const mentah = localStorage.getItem(GOALS_KEY);
        return mentah ? rapikanTargetTabungan(JSON.parse(mentah)) : [];
    } catch (e) { return []; }
}

function simpanTargetTabungan() {
    try { localStorage.setItem(GOALS_KEY, JSON.stringify(targetTabungan)); return true; }
    catch (e) {
        tampilToast("Gagal menyimpan target tabungan: penyimpanan browser penuh atau dinonaktifkan.", null, null, 8000);
        return false;
    }
}

let dompet = muatDompet();
let transaksi = normalisasiReferensiDompet(muatData());
let anggaranBulanan = muatAnggaran();
let targetTabungan = muatTargetTabungan();
let sedangEditTarget = null;
let sedangEditDompet = null;
let bulanAnggaran = hariIniISO().slice(0, 7);
let filterJenis = "semua";
let filterDompet = "semua";
let periode = hariIniISO().slice(0, 7);
let kataCari = "";
let batasTampil = BATAS_AWAL;
let sedangEdit = null;
let snapshotUndo = null;
let timerToast = null;

function periodeCocok(item) {
    return periode === "semua" || item.tgl.slice(0, 7) === periode;
}

function labelPeriode() {
    return periode === "semua" ? "Semua waktu" : labelBulan(periode, true);
}

function daftarTampil() {
    const q = kataCari.trim().toLowerCase();
    return transaksi
        .filter((it) => {
            if (!periodeCocok(it)) return false;
            if (filterJenis !== "semua" && it.jenis !== filterJenis) return false;
            if (filterDompet !== "semua") {
                const cocokDari = it.dompetId === filterDompet;
                const cocokKe = it.jenis === "transfer" && it.keDompetId === filterDompet;
                if (!cocokDari && !cocokKe) return false;
            }
            if (q) {
                const teks = [
                    it.keterangan, it.kategori, namaDompet(it.dompetId),
                    it.jenis === "transfer" ? namaDompet(it.keDompetId) : "",
                    it.jenis === "transfer" && it.biayaAdmin > 0 ? "biaya admin" : ""
                ].join(" ").toLowerCase();
                if (!teks.includes(q)) return false;
            }
            return true;
        })
        .sort((a, b) => b.tgl.localeCompare(a.tgl) || b.id - a.id);
}

function sembunyikanToast() {
    clearTimeout(timerToast);
    $("toast").hidden = true;
}

function tampilToast(pesan, labelAksi, aksi, durasi) {
    clearTimeout(timerToast);
    $("toastPesan").textContent = pesan;
    const btn = $("toastAksi");
    if (labelAksi && aksi) {
        btn.textContent = labelAksi;
        btn.hidden = false;
        btn.onclick = function () { aksi(); };
    } else {
        btn.hidden = true;
        btn.onclick = null;
    }
    $("toast").hidden = false;
    timerToast = setTimeout(sembunyikanToast, durasi || 4000);
}

function catatUndo() {
    snapshotUndo = JSON.stringify({
        dompet: dompet, transaksi: transaksi,
        anggaranBulanan: anggaranBulanan, targetTabungan: targetTabungan
    });
}

function urungkan() {
    if (!snapshotUndo) return;
    try {
        const snapshot = JSON.parse(snapshotUndo);
        if (Array.isArray(snapshot)) {
            transaksi = normalisasiReferensiDompet(snapshot);
        } else {
            if (Array.isArray(snapshot.dompet)) dompet = rapikanDompet(snapshot.dompet);
            transaksi = normalisasiReferensiDompet(Array.isArray(snapshot.transaksi) ? snapshot.transaksi : transaksi);
            anggaranBulanan = rapikanAnggaran(snapshot.anggaranBulanan || {});
            if (Array.isArray(snapshot.targetTabungan)) targetTabungan = rapikanTargetTabungan(snapshot.targetTabungan);
            simpanDompet();
            simpanAnggaran();
            simpanTargetTabungan();
        }
    } catch (e) { return; }
    snapshotUndo = null;
    if (sedangEdit !== null && !transaksi.some((t) => t.id === sedangEdit)) keluarModeEdit();
    if (sedangEditDompet !== null && !dompet.some((d) => d.id === sedangEditDompet)) resetFormDompet();
    if (filterDompet !== "semua" && !dompet.some((d) => d.id === filterDompet)) filterDompet = "semua";
    simpanData();
    render();
    sembunyikanToast();
}

function buatKosong(teks) {
    const div = document.createElement("div");
    div.className = "kosong";
    div.textContent = teks;
    return div;
}

function renderSelectDompet() {
    const selDari = $("dompet");
    const selKe = $("keDompet");
    const selFilter = $("filterDompet");
    const valDari = selDari.value;
    const valKe = selKe.value;

    selDari.innerHTML = "";
    selKe.innerHTML = "";
    dompet.forEach((d) => {
        selDari.appendChild(new Option(d.nama, d.id));
        selKe.appendChild(new Option(d.nama, d.id));
    });

    selDari.value = dompet.some((d) => d.id === valDari) ? valDari : dompet[0].id;
    if (dompet.some((d) => d.id === valKe)) {
        selKe.value = valKe;
    } else {
        const lain = dompet.find((d) => d.id !== selDari.value);
        selKe.value = lain ? lain.id : dompet[0].id;
    }
    if ($("jenis").value === "transfer") pastikanKeDompetBerbeda();

    selFilter.innerHTML = "";
    selFilter.appendChild(new Option("Semua dompet", "semua"));
    dompet.forEach((d) => selFilter.appendChild(new Option(d.nama, d.id)));
    if (filterDompet !== "semua" && !dompet.some((d) => d.id === filterDompet)) filterDompet = "semua";
    selFilter.value = filterDompet;
}

function pastikanKeDompetBerbeda() {
    const dari = $("dompet").value;
    const ke = $("keDompet").value;
    if (dari === ke && dompet.length > 1) {
        const lain = dompet.find((d) => d.id !== dari);
        if (lain) $("keDompet").value = lain.id;
    }
}

function renderDompet() {
    $("jumlahDompet").textContent = dompet.length + " dompet";
    const wadah = $("daftarDompet");
    wadah.innerHTML = "";

    dompet.forEach((d) => {
        const saldo = hitungSaldoDompet(d.id);
        const card = document.createElement("article");
        card.className = "wallet-item" + (d.id === sedangEditDompet ? " sedang-edit" : "");

        const top = document.createElement("div");
        top.className = "wallet-top";
        const name = document.createElement("div");
        name.className = "wallet-name";
        name.textContent = d.nama;
        const badge = document.createElement("span");
        badge.className = "wallet-badge " + d.tipe;
        badge.textContent = LABEL_TIPE_DOMPET[d.tipe] || "Tunai";
        top.append(name, badge);

        const bal = document.createElement("div");
        bal.className = "wallet-balance" + (saldo < 0 ? " minus" : "");
        bal.textContent = formatRupiah(saldo);
        card.append(top, bal);

        if (d.saldoAwal > 0) {
            const init = document.createElement("div");
            init.className = "wallet-init";
            init.textContent = "Saldo awal: " + formatRupiah(d.saldoAwal);
            card.appendChild(init);
        }

        const actions = document.createElement("div");
        actions.className = "wallet-actions";

        const btnFilter = document.createElement("button");
        btnFilter.type = "button";
        btnFilter.textContent = "Riwayat";
        btnFilter.addEventListener("click", function () {
            filterDompet = d.id;
            batasTampil = BATAS_AWAL;
            renderSelectDompet();
            renderRiwayat();
            $("filterDompet").scrollIntoView({ behavior: "smooth", block: "center" });
        });

        const btnEdit = document.createElement("button");
        btnEdit.type = "button";
        btnEdit.textContent = "Edit";
        btnEdit.addEventListener("click", function () { mulaiEditDompet(d.id); });

        const btnHapus = document.createElement("button");
        btnHapus.type = "button";
        btnHapus.className = "wallet-del";
        btnHapus.textContent = "Hapus";
        btnHapus.addEventListener("click", function () { hapusDompet(d.id); });

        actions.append(btnFilter, btnEdit, btnHapus);
        card.appendChild(actions);
        wadah.appendChild(card);
    });
}

function resetFormDompet() {
    sedangEditDompet = null;
    $("namaDompet").value = "";
    $("tipeDompet").value = "tunai";
    $("saldoAwalDompet").value = "";
    $("errorDompet").textContent = "";
    $("judulFormDompet").textContent = "Tambah dompet baru";
    $("btnSimpanDompet").textContent = "+ Tambah";
    $("btnBatalDompet").hidden = true;
}

function mulaiEditDompet(id) {
    const d = dompet.find((w) => w.id === id);
    if (!d) return;
    sedangEditDompet = id;
    $("namaDompet").value = d.nama;
    $("tipeDompet").value = d.tipe;
    $("saldoAwalDompet").value = d.saldoAwal > 0 ? formatAngka(d.saldoAwal) : "0";
    $("errorDompet").textContent = "";
    $("judulFormDompet").textContent = "Edit dompet";
    $("btnSimpanDompet").textContent = "Simpan";
    $("btnBatalDompet").hidden = false;
    renderDompet();
    $("formDompet").scrollIntoView({ behavior: "smooth", block: "center" });
    $("namaDompet").focus({ preventScroll: true });
}

function hapusDompet(id) {
    const d = dompet.find((w) => w.id === id);
    if (!d) return;
    if (dompet.length <= 1) {
        tampilToast("Minimal harus ada 1 dompet.");
        return;
    }
    const dipakai = transaksi.filter((t) => t.dompetId === id || (t.jenis === "transfer" && t.keDompetId === id)).length;
    if (dipakai > 0) {
        tampilToast("Dompet " + d.nama + " masih dipakai di " + dipakai + " transaksi. Ubah atau hapus transaksinya dulu.", null, null, 7000);
        return;
    }
    if (!confirm("Hapus dompet '" + d.nama + "'?")) return;
    sembunyikanToast();
    catatUndo();
    dompet = dompet.filter((w) => w.id !== id);
    if (sedangEditDompet === id) resetFormDompet();
    if (filterDompet === id) filterDompet = "semua";
    simpanDompet();
    render();
    tampilToast("Dompet " + d.nama + " dihapus.", "Urungkan", urungkan, 8000);
}

function renderPeriode() {
    const set = new Set(transaksi.map((t) => t.tgl.slice(0, 7)));
    set.add(hariIniISO().slice(0, 7));
    if (periode !== "semua") set.add(periode);
    const urut = Array.from(set).sort().reverse();

    const sel = $("periode");
    sel.innerHTML = "";
    sel.appendChild(new Option("Semua waktu", "semua"));
    urut.forEach((k) => sel.appendChild(new Option(labelBulan(k, true), k)));
    sel.value = periode;
}

function renderRingkasan() {
    const totalSaldoAwal = dompet.reduce((s, d) => s + d.saldoAwal, 0);
    let saldoMasuk = 0;
    let saldoKeluar = 0;
    let masuk = 0;
    let keluar = 0;

    transaksi.forEach((item) => {
        const dalam = periodeCocok(item);
        if (item.jenis === "masuk") {
            saldoMasuk += item.nominal;
            if (dalam) masuk += item.nominal;
        } else if (item.jenis === "keluar") {
            saldoKeluar += item.nominal;
            if (dalam) keluar += item.nominal;
        } else if (item.jenis === "transfer" && (item.biayaAdmin || 0) > 0) {
            saldoKeluar += item.biayaAdmin;
            if (dalam) keluar += item.biayaAdmin;
        }
    });

    const saldo = totalSaldoAwal + saldoMasuk - saldoKeluar;
    const elSaldo = $("totalSaldo");
    elSaldo.textContent = formatRupiah(saldo);
    elSaldo.classList.toggle("saldo-minus", saldo < 0);

    $("totalMasuk").textContent = formatRupiah(masuk);
    $("totalKeluar").textContent = formatRupiah(keluar);

    const hint = $("saldoAwalHint");
    hint.hidden = totalSaldoAwal <= 0;
    hint.textContent = totalSaldoAwal > 0
        ? "Total dari " + dompet.length + " dompet (termasuk saldo awal " + formatRupiah(totalSaldoAwal) + ")."
        : "";
}

function renderInsightKeuangan() {
    const daftar = transaksi.filter((it) => periodeCocok(it));
    const pengeluaranList = daftarPengeluaran(daftar);
    const masuk = daftar.filter((it) => it.jenis === "masuk").reduce((sum, it) => sum + it.nominal, 0);
    const keluar = pengeluaranList.reduce((sum, it) => sum + it.nominal, 0);
    const kategori = new Map();
    pengeluaranList.forEach((it) => {
        kategori.set(it.kategori, (kategori.get(it.kategori) || 0) + it.nominal);
    });
    const urutKategori = Array.from(kategori.entries()).sort((a, b) => b[1] - a[1]);
    const teratas = urutKategori[0] || null;

    let pembagiHari = 0;
    let captionHarian = "per hari kalender";
    if (periode === "semua") {
        const hariAktif = new Set(pengeluaranList.filter((it) => it.tgl <= hariIniISO()).map((it) => it.tgl));
        pembagiHari = hariAktif.size;
        captionHarian = "per hari dengan pengeluaran";
    } else {
        const [tahun, bulan] = periode.split("-").map(Number);
        const jumlahHari = new Date(tahun, bulan, 0).getDate();
        const sekarang = hariIniISO();
        const hariBerjalan = periode === sekarang.slice(0, 7) ? Number(sekarang.slice(8, 10)) : jumlahHari;
        pembagiHari = Math.max(1, hariBerjalan);
        captionHarian = periode === sekarang.slice(0, 7) ? "rata-rata hingga hari ini" : "rata-rata per hari kalender";
    }
    const pengeluaranUntukRata = periode === "semua"
        ? pengeluaranList.filter((it) => it.tgl <= hariIniISO()).reduce((sum, it) => sum + it.nominal, 0)
        : pengeluaranList.filter((it) => periode !== hariIniISO().slice(0, 7) || it.tgl <= hariIniISO()).reduce((sum, it) => sum + it.nominal, 0);
    const rataHarian = pembagiHari > 0 ? pengeluaranUntukRata / pembagiHari : 0;

    $("insightPeriod").textContent = labelPeriode();
    $("insightSubtitle").textContent = periode === "semua"
        ? "Ringkasan seluruh transaksi (nominal transfer antar dompet tidak dihitung sebagai arus keluar/masuk)."
        : "Ringkasan berdasarkan transaksi pada " + labelPeriode() + " (nominal transfer dikecualikan).";
    $("insightDailyAvg").textContent = formatRupiah(rataHarian);
    $("insightDailyCaption").textContent = pembagiHari ? captionHarian : "Belum ada pengeluaran";

    const elTop = $("insightTopCategory");
    elTop.textContent = teratas ? teratas[0] : "—";
    $("insightTopCaption").textContent = teratas
        ? formatRupiah(teratas[1]) + " · " + Math.round((teratas[1] / Math.max(keluar, 1)) * 100) + "% dari pengeluaran"
        : "Belum ada data kategori";

    const rasio = masuk > 0 ? ((masuk - keluar) / masuk) * 100 : null;
    const elRasio = $("insightSavingRate");
    elRasio.classList.remove("good", "bad");
    if (rasio === null) {
        elRasio.textContent = "—";
        $("insightSavingCaption").textContent = "Tambahkan pemasukan untuk menghitung rasio";
    } else {
        elRasio.textContent = (rasio > 0 ? "+" : "") + Math.round(rasio) + "%";
        elRasio.classList.add(rasio >= 0 ? "good" : "bad");
        $("insightSavingCaption").textContent = rasio >= 0
            ? formatRupiah(masuk - keluar) + " tersisa dari pemasukan"
            : formatRupiah(Math.abs(masuk - keluar)) + " lebih besar dari pemasukan";
    }

    const elBanding = $("insightComparison");
    elBanding.classList.remove("good", "bad");
    if (periode === "semua") {
        elBanding.textContent = "—";
        $("insightComparisonCaption").textContent = "Pilih satu bulan untuk membandingkan";
    } else {
        const sebelumnya = bulanSebelumnya(periode, 1);
        const keluarLalu = daftarPengeluaran(transaksi.filter((it) => it.tgl.slice(0, 7) === sebelumnya))
            .reduce((sum, it) => sum + it.nominal, 0);
        if (keluarLalu === 0 && keluar === 0) {
            elBanding.textContent = "Stabil";
            $("insightComparisonCaption").textContent = "Tidak ada pengeluaran pada kedua bulan";
        } else if (keluarLalu === 0) {
            elBanding.textContent = "Baru ada";
            elBanding.classList.add("bad");
            $("insightComparisonCaption").textContent = formatRupiah(keluar) + " · bulan lalu belum ada catatan";
        } else {
            const perubahan = ((keluar - keluarLalu) / keluarLalu) * 100;
            const naik = perubahan > 0.5;
            const turun = perubahan < -0.5;
            elBanding.textContent = (naik ? "+" : turun ? "−" : "") + Math.round(Math.abs(perubahan)) + "%";
            if (naik) elBanding.classList.add("bad");
            if (turun) elBanding.classList.add("good");
            $("insightComparisonCaption").textContent = (naik ? "Naik dari " : turun ? "Turun dari " : "Hampir sama dengan ") + formatRupiah(keluarLalu) + " bulan lalu";
        }
    }

    const notes = $("insightNotes");
    notes.innerHTML = "";
    const buatCatatan = (judul, isi) => {
        const item = document.createElement("article");
        item.className = "insight-note";
        const title = document.createElement("strong");
        title.textContent = judul;
        const paragraph = document.createElement("p");
        paragraph.textContent = isi;
        item.append(title, paragraph);
        notes.appendChild(item);
    };
    if (!daftar.length) {
        const kosong = document.createElement("div");
        kosong.className = "insight-empty";
        kosong.textContent = "Belum ada transaksi pada periode ini. Tambahkan pemasukan atau pengeluaran agar KANTONG dapat menyusun insight keuanganmu.";
        notes.appendChild(kosong);
        return;
    }
    if (teratas) {
        const porsi = Math.round((teratas[1] / Math.max(keluar, 1)) * 100);
        buatCatatan("Pengeluaran terbesar", teratas[0] + " menjadi kategori dengan pengeluaran tertinggi, yaitu " + formatRupiah(teratas[1]) + " atau sekitar " + porsi + "% dari total pengeluaran.");
    } else {
        buatCatatan("Belum ada pengeluaran", "Belum ada pengeluaran (selain nominal transfer) pada periode ini.");
    }
    if (periode !== "semua") {
        const prevKey = bulanSebelumnya(periode, 1);
        const prevOut = daftarPengeluaran(transaksi.filter((it) => it.tgl.slice(0, 7) === prevKey))
            .reduce((sum, it) => sum + it.nominal, 0);
        if (prevOut > 0) {
            const change = ((keluar - prevOut) / prevOut) * 100;
            const desc = Math.abs(change) < 0.5
                ? "Total pengeluaran relatif sama dibanding bulan sebelumnya."
                : "Pengeluaran " + (change > 0 ? "meningkat " : "menurun ") + Math.round(Math.abs(change)) + "% dibanding bulan sebelumnya.";
            buatCatatan("Perbandingan bulanan", desc);
        } else {
            buatCatatan("Perbandingan bulanan", "Belum ada catatan pengeluaran pada bulan sebelumnya, jadi tren naik atau turun belum dapat dihitung.");
        }
    } else {
        buatCatatan("Rentang analisis", "Insight ini menggabungkan seluruh transaksi yang tersimpan. Pilih bulan tertentu untuk melihat perbandingan dengan bulan sebelumnya.");
    }
    if (rasio === null) {
        buatCatatan("Arus kas", "Tambahkan transaksi pemasukan agar KANTONG dapat menghitung berapa bagian pemasukan yang masih tersisa.");
    } else if (rasio >= 20) {
        buatCatatan("Arus kas positif", "Sisa pemasukan mencapai " + Math.round(rasio) + "%. Pertahankan pencatatan agar pola keuangan tetap terpantau.");
    } else if (rasio >= 0) {
        buatCatatan("Arus kas", "Masih ada sisa pemasukan sekitar " + Math.round(rasio) + "%. Periksa kategori terbesar untuk menemukan ruang penghematan.");
    } else {
        buatCatatan("Perlu diperhatikan", "Pengeluaran lebih besar daripada pemasukan pada periode ini. Tinjau transaksi dan anggaran kategori.");
    }
}

function renderLaporan() {
    $("labelKategori").textContent = labelPeriode();
    const box = $("laporanKategori");
    box.innerHTML = "";

    const total = new Map();
    let jumlah = 0;
    daftarPengeluaran(transaksi.filter((it) => periodeCocok(it))).forEach((it) => {
        total.set(it.kategori, (total.get(it.kategori) || 0) + it.nominal);
        jumlah += it.nominal;
    });

    if (!jumlah) {
        box.appendChild(buatKosong("Belum ada pengeluaran pada periode ini."));
    } else {
        Array.from(total.entries())
            .sort((a, b) => b[1] - a[1])
            .forEach(([nama, nilai]) => {
                const persen = (nilai / jumlah) * 100;
                const warna = warnaKategori(nama);
                const row = document.createElement("div");
                row.className = "kat-row";
                const atas = document.createElement("div");
                atas.className = "kat-top";
                const kiri = document.createElement("span");
                kiri.className = "kat-nama";
                const dot = document.createElement("i");
                dot.className = "dot";
                dot.style.background = warna;
                const teks = document.createElement("span");
                teks.className = "kat-teks";
                teks.textContent = nama;
                kiri.append(dot, teks);
                const kanan = document.createElement("span");
                kanan.className = "kat-nilai";
                kanan.textContent = `${formatRupiah(nilai)} · ${persen < 1 ? "<1" : Math.round(persen)}%`;
                atas.append(kiri, kanan);
                const bar = document.createElement("div");
                bar.className = "bar";
                const isi = document.createElement("div");
                isi.className = "bar-isi";
                isi.style.width = persen.toFixed(1) + "%";
                isi.style.background = warna;
                bar.appendChild(isi);
                row.append(atas, bar);
                box.appendChild(row);
            });
    }

    const tren = $("laporanTren");
    tren.innerHTML = "";
    const sekarang = hariIniISO().slice(0, 7);
    const bulan = [];
    for (let i = 5; i >= 0; i--) bulan.push({ key: bulanSebelumnya(sekarang, i), masuk: 0, keluar: 0 });
    const peta = new Map(bulan.map((b) => [b.key, b]));
    transaksi.forEach((it) => {
        const b = peta.get(it.tgl.slice(0, 7));
        if (!b) return;
        if (it.jenis === "masuk") b.masuk += it.nominal;
        else if (it.jenis === "keluar") b.keluar += it.nominal;
        else if (it.jenis === "transfer" && (it.biayaAdmin || 0) > 0) b.keluar += it.biayaAdmin;
    });

    let maks = 0;
    bulan.forEach((b) => { maks = Math.max(maks, b.masuk, b.keluar); });
    $("legendTren").hidden = !maks;
    if (!maks) {
        tren.appendChild(buatKosong("Belum ada transaksi dalam 6 bulan terakhir."));
        return;
    }

    const grid = document.createElement("div");
    grid.className = "trend";
    bulan.forEach((b) => {
        const kolom = document.createElement("button");
        kolom.type = "button";
        kolom.className = "trend-col" + (b.key === periode ? " aktif" : "");
        const ket = `${labelBulan(b.key, true)}: pemasukan ${formatRupiah(b.masuk)}, pengeluaran ${formatRupiah(b.keluar)}`;
        kolom.title = ket;
        kolom.setAttribute("aria-label", ket);
        const area = document.createElement("div");
        area.className = "trend-bars";
        [["masuk", b.masuk], ["keluar", b.keluar]].forEach(([jenis, nilai]) => {
            const batang = document.createElement("div");
            batang.className = "tb " + jenis;
            batang.style.height = nilai ? Math.max((nilai / maks) * 100, 3) + "%" : "0";
            area.appendChild(batang);
        });
        const lb = document.createElement("div");
        lb.className = "trend-bulan";
        lb.textContent = labelBulan(b.key, false);
        const th = document.createElement("div");
        th.className = "trend-tahun";
        th.textContent = b.key.slice(0, 4);
        kolom.append(area, lb, th);
        kolom.addEventListener("click", function () {
            periode = b.key;
            bulanAnggaran = b.key;
            batasTampil = BATAS_AWAL;
            render();
        });
        grid.appendChild(kolom);
    });
    tren.appendChild(grid);
}

function renderRiwayat() {
    const ul = $("listTransaksi");
    ul.innerHTML = "";
    const semua = daftarTampil();
    const tampil = semua.slice(0, batasTampil);

    $("infoDaftar").textContent = semua.length ? `Menampilkan ${tampil.length} dari ${semua.length} transaksi` : "";
    const lebih = semua.length - tampil.length;
    $("btnLebih").hidden = lebih <= 0;
    if (lebih > 0) $("btnLebih").textContent = `Tampilkan lebih banyak (${lebih} lagi)`;

    $("btnExport").textContent = semua.length > 0
        ? `Export Excel / CSV (${semua.length} transaksi · sesuai filter)`
        : "Export Excel / CSV (0 transaksi)";

    if (tampil.length === 0) {
        const li = document.createElement("li");
        li.className = "kosong";
        li.textContent = transaksi.length === 0
            ? "Belum ada transaksi. Tambahkan transaksi pertamamu di atas."
            : "Tidak ada transaksi yang cocok dengan periode atau filter ini.";
        ul.appendChild(li);
        return;
    }

    tampil.forEach((item) => {
        const li = document.createElement("li");
        li.className = "item" + (item.id === sedangEdit ? " sedang-edit" : "");
        const info = document.createElement("div");
        info.className = "item-info";
        const judul = document.createElement("div");
        judul.className = "item-judul";
        judul.textContent = item.keterangan;
        const meta = document.createElement("div");
        meta.className = "item-meta";
        if (item.jenis === "transfer") {
            const adminInfo = item.biayaAdmin > 0 ? ` • Admin ${formatRupiah(item.biayaAdmin)}` : "";
            meta.textContent = `Transfer • ${namaDompet(item.dompetId)} → ${namaDompet(item.keDompetId)}${adminInfo} • ${formatTanggal(item.tgl)}`;
        } else {
            meta.textContent = `${item.kategori} • ${namaDompet(item.dompetId)} • ${formatTanggal(item.tgl)}`;
        }
        info.appendChild(judul);
        info.appendChild(meta);

        const kanan = document.createElement("div");
        kanan.className = "item-kanan";
        const nom = document.createElement("span");
        if (item.jenis === "transfer") {
            nom.className = "nominal-transfer";
            nom.textContent = `⇄ ${formatRupiah(item.nominal)}`;
        } else {
            nom.className = item.jenis === "masuk" ? "nominal-masuk" : "nominal-keluar";
            nom.textContent = `${item.jenis === "masuk" ? "+" : "-"}${formatRupiah(item.nominal)}`;
        }

        const btnEdit = document.createElement("button");
        btnEdit.type = "button";
        btnEdit.className = "btn-ikon btn-edit-item";
        btnEdit.textContent = "✎";
        btnEdit.title = "Edit transaksi";
        btnEdit.setAttribute("aria-label", "Edit transaksi " + item.keterangan);
        btnEdit.onclick = function () { mulaiEdit(item.id); };

        const btnHapus = document.createElement("button");
        btnHapus.type = "button";
        btnHapus.className = "btn-ikon btn-hapus-item";
        btnHapus.textContent = "×";
        btnHapus.title = "Hapus transaksi";
        btnHapus.setAttribute("aria-label", "Hapus transaksi " + item.keterangan);
        btnHapus.onclick = function () { hapusTransaksi(item.id); };

        kanan.append(nom, btnEdit, btnHapus);
        li.append(info, kanan);
        ul.appendChild(li);
    });
}

function bacaBackupTerakhir() {
    try {
        const v = Number(localStorage.getItem(BACKUP_KEY));
        return v > 0 ? v : null;
    } catch (e) { return null; }
}

function renderBackupInfo() {
    const t = bacaBackupTerakhir();
    $("infoBackup").textContent = t
        ? "Backup terakhir: " + new Date(t).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })
        : "Belum pernah membuat backup.";
    const usang = !t || Date.now() - t > HARI_BACKUP_USANG * 86400000;
    const punyaData = transaksi.length >= MIN_DATA_PERINGATAN
        || Object.keys(anggaranBulanan).length > 0
        || targetTabungan.length > 0
        || dompet.some((d) => d.saldoAwal > 0);
    $("bannerBackup").hidden = !(punyaData && usang);
}

function totalPengeluaranBulan(bulan, kategori) {
    return daftarPengeluaran(transaksi.filter((item) => item.tgl.slice(0, 7) === bulan))
        .reduce((total, item) => (!kategori || item.kategori === kategori) ? total + item.nominal : total, 0);
}

function kategoriAnggaranTersedia() {
    const kategoriTransaksi = daftarPengeluaran(transaksi).map((item) => item.kategori);
    const kategoriTersimpan = Object.keys(anggaranBulanan[bulanAnggaran] || {});
    return Array.from(new Set(KATEGORI.keluar.concat(kategoriTransaksi, kategoriTersimpan)))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, "id"));
}

function renderBudget() {
    const periodeEl = $("bulanAnggaran");
    if (periodeEl.value !== bulanAnggaran) periodeEl.value = bulanAnggaran;
    const prevKey = bulanSebelumnya(bulanAnggaran, 1);
    $("btnSalinAnggaran").textContent = "Salin dari " + labelBulan(prevKey, false) + " " + prevKey.slice(0, 4);

    const anggaran = anggaranBulanan[bulanAnggaran] || {};
    const kategori = Object.keys(anggaran).sort((a, b) => a.localeCompare(b, "id"));
    const totalBudget = kategori.reduce((total, nama) => total + anggaran[nama], 0);
    const totalTerpakai = kategori.reduce((total, nama) => total + totalPengeluaranBulan(bulanAnggaran, nama), 0);
    const sisa = totalBudget - totalTerpakai;
    const persen = totalBudget > 0 ? (totalTerpakai / totalBudget) * 100 : 0;
    const adaKategoriTerlampaui = kategori.some((nama) => totalPengeluaranBulan(bulanAnggaran, nama) >= anggaran[nama]);
    const adaKategoriHampirPenuh = kategori.some((nama) => anggaran[nama] > 0 && (totalPengeluaranBulan(bulanAnggaran, nama) / anggaran[nama]) * 100 >= 80);
    const kelasStatus = persen >= 100 || adaKategoriTerlampaui ? "danger" : (persen >= 80 || adaKategoriHampirPenuh ? "warning" : "");

    $("budgetTotal").textContent = formatRupiah(totalBudget);
    $("budgetTerpakai").textContent = formatRupiah(totalTerpakai);
    $("budgetSisa").textContent = sisa >= 0 ? formatRupiah(sisa) : "-" + formatRupiah(Math.abs(sisa));
    $("budgetPersen").textContent = Math.round(persen) + "% terpakai";
    $("budgetStatus").textContent = !totalBudget ? "Belum ada anggaran"
        : (adaKategoriTerlampaui || persen >= 100 ? "Ada anggaran kategori terlampaui"
        : (adaKategoriHampirPenuh || persen >= 80 ? "Perhatikan batas kategori" : "Kamu masih on track"));
    $("budgetSummaryNote").textContent = !totalBudget ? "Mulai dengan menentukan batas pengeluaran untuk kategori pilihanmu."
        : (adaKategoriTerlampaui || persen >= 100 ? "Setidaknya satu kategori sudah melewati batas. Periksa indikator merah pada daftar anggaran."
        : (adaKategoriHampirPenuh || persen >= 80 ? "Pengeluaran pada beberapa kategori mulai mendekati batas. Pertimbangkan untuk mengurangi belanja yang tidak mendesak."
        : "Pantau terus pengeluaranmu. Sisa anggaran masih " + formatRupiah(sisa) + "."));

    const progress = $("budgetProgress");
    progress.style.width = Math.min(Math.max(persen, 0), 100) + "%";
    progress.className = "budget-track-fill" + (kelasStatus ? " " + kelasStatus : "");
    $("budgetProgressRole").setAttribute("aria-valuenow", String(Math.min(Math.round(persen), 100)));

    const totalTanpaAnggaran = daftarPengeluaran(transaksi.filter((item) => item.tgl.slice(0, 7) === bulanAnggaran))
        .reduce((total, item) => Object.prototype.hasOwnProperty.call(anggaran, item.kategori) ? total : total + item.nominal, 0);
    const unassigned = $("budgetUnassigned");
    unassigned.hidden = totalTanpaAnggaran <= 0;
    unassigned.textContent = totalTanpaAnggaran > 0
        ? "Pengeluaran kategori yang belum diberi anggaran: " + formatRupiah(totalTanpaAnggaran) + ". Tambahkan batas kategori tersebut agar ikut terpantau."
        : "";

    const select = $("kategoriAnggaran");
    const selected = select.value;
    select.innerHTML = "";
    kategoriAnggaranTersedia().forEach((nama) => select.appendChild(new Option(nama, nama)));
    if (selected && kategoriAnggaranTersedia().includes(selected)) select.value = selected;

    $("jumlahKategoriAnggaran").textContent = kategori.length + " kategori";
    const daftar = $("daftarAnggaran");
    daftar.innerHTML = "";
    if (!kategori.length) {
        daftar.appendChild(buatKosong("Belum ada anggaran untuk bulan ini. Pilih kategori di atas atau klik tombol Salin dari bulan lalu."));
        return;
    }

    kategori.forEach((nama) => {
        const batas = anggaran[nama];
        const terpakai = totalPengeluaranBulan(bulanAnggaran, nama);
        const rasio = batas > 0 ? (terpakai / batas) * 100 : 0;
        const status = rasio >= 100 ? "danger" : (rasio >= 80 ? "warning" : "");
        const sisaKategori = batas - terpakai;

        const item = document.createElement("div");
        item.className = "budget-item";
        const top = document.createElement("div");
        top.className = "budget-item-top";
        const name = document.createElement("div");
        name.className = "budget-item-name";
        const dot = document.createElement("i");
        dot.className = "dot";
        dot.style.background = warnaKategori(nama);
        const nameText = document.createElement("span");
        nameText.textContent = nama;
        name.append(dot, nameText);

        const amount = document.createElement("div");
        amount.className = "budget-item-amount";
        const amountStrong = document.createElement("strong");
        amountStrong.textContent = formatRupiah(terpakai) + " / " + formatRupiah(batas);
        const amountSub = document.createElement("span");
        amountSub.textContent = "Terpakai " + Math.round(rasio) + "%";
        amount.append(amountStrong, amountSub);
        top.append(name, amount);

        const track = document.createElement("div");
        track.className = "budget-item-track";
        const fill = document.createElement("div");
        fill.style.width = Math.min(Math.max(rasio, 0), 100) + "%";
        if (status) fill.classList.add(status);
        track.appendChild(fill);

        const bottom = document.createElement("div");
        bottom.className = "budget-item-bottom";
        const state = document.createElement("span");
        state.className = "budget-item-status" + (status ? " " + status : "");
        state.textContent = rasio >= 100 ? "Melewati batas " + formatRupiah(Math.abs(sisaKategori))
            : (rasio >= 80 ? "Sisa " + formatRupiah(sisaKategori) + " · hampir penuh" : "Sisa " + formatRupiah(sisaKategori));

        const actions = document.createElement("div");
        actions.className = "budget-item-actions";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.textContent = "Edit";
        edit.addEventListener("click", function () {
            select.value = nama;
            $("nominalAnggaran").value = formatAngka(batas);
            $("errorAnggaran").textContent = "";
            $("nominalAnggaran").focus();
        });
        const hapus = document.createElement("button");
        hapus.type = "button";
        hapus.textContent = "Hapus";
        hapus.addEventListener("click", function () {
            if (!confirm("Hapus anggaran kategori " + nama + " untuk " + labelBulan(bulanAnggaran, true) + "?")) return;
            sembunyikanToast();
            catatUndo();
            delete anggaranBulanan[bulanAnggaran][nama];
            if (!Object.keys(anggaranBulanan[bulanAnggaran]).length) delete anggaranBulanan[bulanAnggaran];
            simpanAnggaran();
            renderBudget();
            tampilToast("Anggaran " + nama + " dihapus.", "Urungkan", urungkan, 7000);
        });
        actions.append(edit, hapus);
        bottom.append(state, actions);
        item.append(top, track, bottom);
        daftar.appendChild(item);
    });
}

function idTargetBaru() {
    const dipakai = new Set(targetTabungan.map((item) => item.id));
    let id = Date.now();
    while (dipakai.has(id)) id++;
    return id;
}

function resetFormTarget() {
    sedangEditTarget = null;
    $("namaTarget").value = "";
    $("nominalTarget").value = "";
    $("tenggatTarget").value = "";
    $("errorTarget").textContent = "";
    $("judulFormTarget").textContent = "Buat target tabungan baru";
    $("btnSimpanTarget").textContent = "+ Buat Target";
    $("btnBatalTarget").hidden = true;
}

function mulaiEditTarget(id) {
    const target = targetTabungan.find((item) => item.id === id);
    if (!target) return;
    sedangEditTarget = id;
    $("namaTarget").value = target.nama;
    $("nominalTarget").value = formatAngka(target.target);
    $("tenggatTarget").value = target.tenggat || "";
    $("errorTarget").textContent = "";
    $("judulFormTarget").textContent = "Edit target tabungan";
    $("btnSimpanTarget").textContent = "Simpan Perubahan";
    $("btnBatalTarget").hidden = false;
    $("goalsCard").scrollIntoView({ behavior: "smooth", block: "start" });
    $("namaTarget").focus({ preventScroll: true });
}

function renderTargetTabungan() {
    const totalTarget = targetTabungan.reduce((sum, item) => sum + item.target, 0);
    const totalTerkumpul = targetTabungan.reduce((sum, item) => sum + item.terkumpul, 0);
    const tercapai = targetTabungan.filter((item) => item.terkumpul >= item.target).length;
    const persen = totalTarget > 0 ? totalTerkumpul / totalTarget * 100 : 0;
    $("goalsTotalTarget").textContent = formatRupiah(totalTarget);
    $("goalsTotalSaved").textContent = formatRupiah(totalTerkumpul);
    $("goalsCompleted").textContent = tercapai + " / " + targetTabungan.length + " target";
    $("goalsOverallPercent").textContent = Math.round(persen) + "%";
    $("goalsOverallFill").style.width = Math.min(Math.max(persen, 0), 100) + "%";
    $("goalsOverallTrack").setAttribute("aria-valuenow", String(Math.min(Math.round(persen), 100)));
    $("jumlahTargetTabungan").textContent = targetTabungan.length + " target";

    const daftar = $("daftarTargetTabungan");
    daftar.innerHTML = "";
    if (!targetTabungan.length) {
        const kosong = document.createElement("div");
        kosong.className = "goal-empty";
        kosong.textContent = "Belum ada target tabungan. Mulai dari hal yang ingin kamu capai — laptop baru, dana liburan, atau dana darurat.";
        daftar.appendChild(kosong);
        return;
    }

    targetTabungan.slice().sort((a, b) => {
        const aDone = a.terkumpul >= a.target ? 1 : 0;
        const bDone = b.terkumpul >= b.target ? 1 : 0;
        return aDone - bDone || a.nama.localeCompare(b.nama, "id");
    }).forEach((target) => {
        const item = document.createElement("article");
        item.className = "goal-item";
        const top = document.createElement("div");
        top.className = "goal-item-top";
        const namaWrap = document.createElement("div");
        namaWrap.className = "goal-item-name";
        const nama = document.createElement("strong");
        nama.textContent = target.nama;
        const tenggat = document.createElement("span");
        tenggat.textContent = target.tenggat ? "Target waktu: " + labelBulan(target.tenggat, true) : "Tanpa tenggat waktu";
        namaWrap.append(nama, tenggat);
        const status = document.createElement("span");
        const selesai = target.terkumpul >= target.target;
        status.className = "goal-status" + (selesai ? " done" : "");
        status.textContent = selesai ? "Tercapai! ✨" : "On track";
        top.append(namaWrap, status);

        const rasio = target.target > 0 ? target.terkumpul / target.target * 100 : 0;
        const progressLine = document.createElement("div");
        progressLine.className = "goal-progress-line";
        const progressLabel = document.createElement("span");
        progressLabel.textContent = "Progres terkumpul";
        const progressPercent = document.createElement("span");
        progressPercent.textContent = Math.round(rasio) + "%";
        progressLine.append(progressLabel, progressPercent);

        const track = document.createElement("div");
        track.className = "goal-progress-track";
        track.setAttribute("role", "progressbar");
        track.setAttribute("aria-valuemin", "0");
        track.setAttribute("aria-valuemax", "100");
        track.setAttribute("aria-valuenow", String(Math.min(Math.round(rasio), 100)));
        const fill = document.createElement("div");
        fill.className = "goal-progress-fill";
        fill.style.width = Math.min(Math.max(rasio, 0), 100) + "%";
        track.appendChild(fill);

        const amounts = document.createElement("div");
        amounts.className = "goal-amounts";
        const savedWrap = document.createElement("div");
        const savedLabel = document.createElement("span");
        savedLabel.textContent = "Sudah terkumpul";
        const saved = document.createElement("strong");
        saved.textContent = formatRupiah(target.terkumpul);
        savedWrap.append(savedLabel, saved);
        const remainingWrap = document.createElement("div");
        remainingWrap.className = "goal-remaining";
        const remainingLabel = document.createElement("span");
        remainingLabel.textContent = selesai ? "Status target" : "Kurang lagi";
        const remaining = document.createElement("strong");
        remaining.textContent = selesai ? "Target tercapai" : formatRupiah(target.target - target.terkumpul);
        remainingWrap.append(remainingLabel, remaining);
        amounts.append(savedWrap, remainingWrap);

        const depositForm = document.createElement("form");
        depositForm.className = "goal-deposit-form";
        depositForm.noValidate = true;
        const depositInput = document.createElement("input");
        depositInput.type = "text";
        depositInput.inputMode = "numeric";
        depositInput.autocomplete = "off";
        depositInput.maxLength = 17;
        depositInput.placeholder = "Nominal setoran (Rp)";
        depositInput.addEventListener("input", function () { formatInputNominal(this); });
        const depositButton = document.createElement("button");
        depositButton.type = "submit";
        depositButton.textContent = "+ Tambah";
        depositForm.append(depositInput, depositButton);
        depositForm.addEventListener("submit", function (event) {
            event.preventDefault();
            const nominal = Number(depositInput.value.replace(/\D/g, ""));
            if (!Number.isFinite(nominal) || nominal <= 0) {
                tampilToast("Masukkan nominal setoran lebih dari Rp 0.");
                depositInput.focus();
                return;
            }
            const aktual = targetTabungan.find((item) => item.id === target.id);
            if (!aktual) return;
            sembunyikanToast();
            catatUndo();
            aktual.terkumpul += Math.round(nominal);
            const berhasil = simpanTargetTabungan();
            renderTargetTabungan();
            renderBackupInfo();
            if (berhasil) tampilToast("Setoran " + formatRupiah(nominal) + " ditambahkan ke " + target.nama + ".", "Urungkan", urungkan, 8000);
        });

        const actions = document.createElement("div");
        actions.className = "goal-actions";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.textContent = "Edit target";
        edit.addEventListener("click", function () { mulaiEditTarget(target.id); });
        const hapus = document.createElement("button");
        hapus.type = "button";
        hapus.textContent = "Hapus";
        hapus.addEventListener("click", function () {
            if (!confirm("Hapus target tabungan '" + target.nama + "' beserta progres setoran yang tercatat?")) return;
            sembunyikanToast();
            catatUndo();
            targetTabungan = targetTabungan.filter((item) => item.id !== target.id);
            if (sedangEditTarget === target.id) resetFormTarget();
            const berhasil = simpanTargetTabungan();
            renderTargetTabungan();
            renderBackupInfo();
            if (berhasil) tampilToast("Target tabungan dihapus.", "Urungkan", urungkan, 8000);
        });
        actions.append(edit, hapus);
        item.append(top, progressLine, track, amounts, depositForm, actions);
        daftar.appendChild(item);
    });
}

function render() {
    renderSelectDompet();
    renderDompet();
    renderPeriode();
    renderRingkasan();
    renderRiwayat();
    renderInsightKeuangan();
    renderLaporan();
    renderBudget();
    renderTargetTabungan();
    renderBackupInfo();
}

function warnaKategori(nama) {
    if (Object.prototype.hasOwnProperty.call(WARNA_KATEGORI, nama)) return WARNA_KATEGORI[nama];
    let h = 0;
    for (let i = 0; i < nama.length; i++) h = (h * 31 + nama.charCodeAt(i)) >>> 0;
    return WARNA_CADANGAN[h % WARNA_CADANGAN.length];
}

function isiKategori(jenis, pilih) {
    const sel = $("kategori");
    const daftar = KATEGORI[jenis].slice();
    if (pilih && !daftar.includes(pilih)) daftar.push(pilih);
    sel.innerHTML = "";
    daftar.forEach((k) => sel.appendChild(new Option(k, k)));
    sel.value = pilih && daftar.includes(pilih) ? pilih : daftar[0];
}

function ubahTampilanJenisForm(jenis, kategoriPilih) {
    const isTransfer = jenis === "transfer";
    $("grupKategori").hidden = isTransfer;
    $("grupKeDompet").hidden = !isTransfer;
    $("grupBiayaAdmin").hidden = !isTransfer;
    $("transferHint").hidden = !isTransfer;
    $("labelDompet").textContent = isTransfer ? "Dari dompet" : "Dompet / Akun";
    if (isTransfer) {
        $("labelKeterangan").innerHTML = 'Catatan <span class="sub">(opsional)</span>';
        $("keterangan").placeholder = "Contoh: Top up GoPay, tarik tunai...";
        if (!sedangEdit) $("btnSimpan").textContent = "⇄ Simpan Transfer";
        pastikanKeDompetBerbeda();
    } else {
        $("labelKeterangan").textContent = "Keterangan";
        $("keterangan").placeholder = "Contoh: Makan siang, Uang saku...";
        if (!sedangEdit) $("btnSimpan").textContent = "+ Simpan Transaksi";
        isiKategori(jenis, kategoriPilih);
    }
}

function ambilAngkaInput(id) {
    const d = $(id).value.replace(/\D/g, "");
    return d ? Number(d) : 0;
}

function formatInputNominal(el) {
    const pos = el.selectionStart == null ? el.value.length : el.selectionStart;
    const digitSebelum = el.value.slice(0, pos).replace(/\D/g, "").length;
    const digit = el.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 13);
    const hasil = digit.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    el.value = hasil;

    let i = 0;
    let n = 0;
    while (i < hasil.length && n < digitSebelum) {
        if (hasil[i] !== ".") n++;
        i++;
    }
    try { el.setSelectionRange(i, i); } catch (e) {}
}

function kosongkanIsian() {
    $("keterangan").value = "";
    $("nominal").value = "";
    $("biayaAdmin").value = "";
    $("tanggal").value = hariIniISO();
}

function keluarModeEdit() {
    sedangEdit = null;
    kosongkanIsian();
    $("jenis").value = "keluar";
    $("judulForm").textContent = "Tambah Transaksi";
    $("btnBatalEdit").hidden = true;
    $("formAksi").classList.remove("edit");
    $("errorMsg").textContent = "";
    ubahTampilanJenisForm("keluar");
}

function mulaiEdit(id) {
    const it = transaksi.find((t) => t.id === id);
    if (!it) return;
    sedangEdit = id;
    renderSelectDompet();
    $("keterangan").value = it.keterangan;
    $("nominal").value = formatAngka(it.nominal);
    $("tanggal").value = it.tgl;
    $("dompet").value = dompet.some((d) => d.id === it.dompetId) ? it.dompetId : dompet[0].id;
    $("jenis").value = it.jenis;
    ubahTampilanJenisForm(it.jenis, it.kategori);
    if (it.jenis === "transfer") {
        $("keDompet").value = dompet.some((d) => d.id === it.keDompetId) ? it.keDompetId : dompet[0].id;
        pastikanKeDompetBerbeda();
        $("biayaAdmin").value = it.biayaAdmin > 0 ? formatAngka(it.biayaAdmin) : "";
    } else {
        $("biayaAdmin").value = "";
    }
    $("judulForm").textContent = it.jenis === "transfer" ? "Edit Transfer" : "Edit Transaksi";
    $("btnSimpan").textContent = "Simpan Perubahan";
    $("btnBatalEdit").hidden = false;
    $("formAksi").classList.add("edit");
    $("errorMsg").textContent = "";
    renderRiwayat();
    $("kartuForm").scrollIntoView({ behavior: "smooth", block: "start" });
    $("keterangan").focus({ preventScroll: true });
}

function setFilterJenis(v) {
    filterJenis = v;
    document.querySelectorAll(".filter-btn").forEach((b) => {
        const aktif = b.dataset.filter === v;
        b.classList.toggle("aktif", aktif);
        b.setAttribute("aria-pressed", String(aktif));
    });
}

function hapusTransaksi(id) {
    catatUndo();
    transaksi = transaksi.filter((item) => item.id !== id);
    if (sedangEdit === id) keluarModeEdit();
    simpanData();
    render();
    tampilToast("Transaksi dihapus.", "Urungkan", urungkan, 7000);
}

$("btnFabCatat").addEventListener("click", function () {
    $("kartuForm").scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(function () { $("nominal").focus({ preventScroll: true }); }, 250);
});

document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    let dibatalkan = false;
    if (sedangEdit !== null) { keluarModeEdit(); renderRiwayat(); dibatalkan = true; }
    if (sedangEditDompet !== null) { resetFormDompet(); renderDompet(); dibatalkan = true; }
    if (sedangEditTarget !== null) { resetFormTarget(); dibatalkan = true; }
    if (dibatalkan) tampilToast("Mode edit dibatalkan.");
});

$("saldoAwalDompet").addEventListener("input", function () { formatInputNominal(this); });

$("btnBatalDompet").addEventListener("click", function () {
    resetFormDompet();
    renderDompet();
});

$("formDompet").addEventListener("submit", function (event) {
    event.preventDefault();
    const nama = $("namaDompet").value.trim().slice(0, 40);
    const tipe = rapikanTipeDompet($("tipeDompet").value);
    const saldoAwal = ambilAngkaInput("saldoAwalDompet");
    if (!nama) {
        $("errorDompet").textContent = "Nama dompet wajib diisi.";
        $("namaDompet").focus();
        return;
    }
    const bentrok = dompet.some((d) => d.id !== sedangEditDompet && d.nama.toLowerCase() === nama.toLowerCase());
    if (bentrok) {
        $("errorDompet").textContent = "Nama dompet sudah ada.";
        $("namaDompet").focus();
        return;
    }

    sembunyikanToast();
    catatUndo();
    const sedangMengedit = sedangEditDompet !== null;
    if (sedangMengedit) {
        const target = dompet.find((d) => d.id === sedangEditDompet);
        if (target) {
            target.nama = nama;
            target.tipe = tipe;
            target.saldoAwal = Math.round(saldoAwal);
        }
    } else {
        const dipakai = new Set(dompet.map((d) => d.id));
        dompet.push({ id: buatIdDompetUnik(nama, dipakai), nama: nama, tipe: tipe, saldoAwal: Math.round(saldoAwal) });
    }
    const berhasil = simpanDompet();
    resetFormDompet();
    render();
    if (berhasil) tampilToast(sedangMengedit ? "Dompet diperbarui." : "Dompet " + nama + " ditambahkan.", "Urungkan", urungkan, 8000);
});

$("bulanAnggaran").addEventListener("change", function () {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(this.value)) return;
    bulanAnggaran = this.value;
    periode = this.value;
    batasTampil = BATAS_AWAL;
    $("nominalAnggaran").value = "";
    $("errorAnggaran").textContent = "";
    render();
});

$("btnSalinAnggaran").addEventListener("click", function () {
    const prevKey = bulanSebelumnya(bulanAnggaran, 1);
    const sumber = anggaranBulanan[prevKey];
    if (!sumber || !Object.keys(sumber).length) {
        tampilToast("Belum ada anggaran di " + labelBulan(prevKey, true) + " untuk disalin.");
        return;
    }
    const target = anggaranBulanan[bulanAnggaran] ? Object.assign({}, anggaranBulanan[bulanAnggaran]) : {};
    let disalin = 0;
    let dilewati = 0;
    Object.entries(sumber).forEach(([kat, val]) => {
        if (Object.prototype.hasOwnProperty.call(target, kat)) dilewati++;
        else { target[kat] = val; disalin++; }
    });
    if (disalin === 0) {
        tampilToast("Semua kategori dari " + labelBulan(prevKey, true) + " sudah ada di bulan ini.");
        return;
    }
    sembunyikanToast();
    catatUndo();
    anggaranBulanan[bulanAnggaran] = target;
    const berhasil = simpanAnggaran();
    renderBudget();
    if (berhasil) {
        const info = disalin + " kategori disalin dari " + labelBulan(prevKey, true) + (dilewati ? " (" + dilewati + " sudah ada)." : ".");
        tampilToast(info, "Urungkan", urungkan, 8000);
    }
});

$("nominalAnggaran").addEventListener("input", function () { formatInputNominal(this); });

$("formAnggaran").addEventListener("submit", function (event) {
    event.preventDefault();
    const kategori = $("kategoriAnggaran").value;
    const nominal = $("nominalAnggaran").value.replace(/\D/g, "");
    const nilai = nominal ? Number(nominal) : 0;
    if (!kategori) { $("errorAnggaran").textContent = "Pilih kategori pengeluaran terlebih dahulu."; return; }
    if (!Number.isFinite(nilai) || nilai <= 0) {
        $("errorAnggaran").textContent = "Masukkan batas anggaran lebih dari Rp 0.";
        $("nominalAnggaran").focus();
        return;
    }
    sembunyikanToast();
    catatUndo();
    if (!anggaranBulanan[bulanAnggaran]) anggaranBulanan[bulanAnggaran] = {};
    const sudahAda = Object.prototype.hasOwnProperty.call(anggaranBulanan[bulanAnggaran], kategori);
    anggaranBulanan[bulanAnggaran][kategori] = nilai;
    const berhasil = simpanAnggaran();
    $("nominalAnggaran").value = "";
    $("errorAnggaran").textContent = "";
    renderBudget();
    if (berhasil) tampilToast(sudahAda ? "Anggaran " + kategori + " diperbarui." : "Anggaran " + kategori + " berhasil ditambahkan.", "Urungkan", urungkan, 7000);
});

$("nominalTarget").addEventListener("input", function () { formatInputNominal(this); });
$("btnBatalTarget").addEventListener("click", resetFormTarget);

$("formTargetTabungan").addEventListener("submit", function (event) {
    event.preventDefault();
    const nama = $("namaTarget").value.trim();
    const nominal = $("nominalTarget").value.replace(/\D/g, "");
    const target = nominal ? Number(nominal) : 0;
    const tenggat = $("tenggatTarget").value;
    if (!nama) { $("errorTarget").textContent = "Nama target wajib diisi."; $("namaTarget").focus(); return; }
    if (!Number.isFinite(target) || target <= 0) { $("errorTarget").textContent = "Masukkan nominal target lebih dari Rp 0."; $("nominalTarget").focus(); return; }
    if (tenggat && !/^\d{4}-(0[1-9]|1[0-2])$/.test(tenggat)) { $("errorTarget").textContent = "Pilih bulan target yang valid."; $("tenggatTarget").focus(); return; }

    sembunyikanToast();
    catatUndo();
    const sedangMengedit = sedangEditTarget !== null;
    if (sedangMengedit) {
        const aktual = targetTabungan.find((item) => item.id === sedangEditTarget);
        if (aktual) { aktual.nama = nama; aktual.target = Math.round(target); aktual.tenggat = tenggat; }
    } else {
        targetTabungan.unshift({ id: idTargetBaru(), nama: nama, target: Math.round(target), terkumpul: 0, tenggat: tenggat, dibuat: hariIniISO() });
    }
    const berhasil = simpanTargetTabungan();
    resetFormTarget();
    renderTargetTabungan();
    renderBackupInfo();
    if (berhasil) tampilToast(sedangMengedit ? "Target tabungan diperbarui." : "Target tabungan berhasil dibuat.", "Urungkan", urungkan, 8000);
});

$("jenis").addEventListener("change", function () {
    const j = this.value === "masuk" ? "masuk" : (this.value === "transfer" ? "transfer" : "keluar");
    const sekarang = $("kategori").value;
    ubahTampilanJenisForm(j, j !== "transfer" && KATEGORI[j].includes(sekarang) ? sekarang : undefined);
    $("errorMsg").textContent = "";
});

$("dompet").addEventListener("change", function () {
    if ($("jenis").value === "transfer") pastikanKeDompetBerbeda();
});

$("nominal").addEventListener("input", function () { formatInputNominal(this); });
$("biayaAdmin").addEventListener("input", function () { formatInputNominal(this); });

$("btnBatalEdit").addEventListener("click", function () {
    keluarModeEdit();
    renderRiwayat();
});

$("formTransaksi").addEventListener("submit", function (event) {
    event.preventDefault();
    const elKet = $("keterangan");
    const elNom = $("nominal");
    const elTgl = $("tanggal");
    const elError = $("errorMsg");

    const jenis = $("jenis").value === "masuk" ? "masuk" : ($("jenis").value === "transfer" ? "transfer" : "keluar");
    let keterangan = elKet.value.trim();
    const nominal = ambilAngkaInput("nominal");
    const biayaAdmin = jenis === "transfer" ? ambilAngkaInput("biayaAdmin") : 0;
    const dompetId = $("dompet").value;
    const keDompetId = $("keDompet").value;
    const kategori = jenis === "transfer" ? "Transfer" : $("kategori").value;
    const tgl = elTgl.value;

    if (jenis === "transfer") {
        if (dompet.length < 2) { elError.textContent = "Tambahkan minimal 2 dompet untuk melakukan transfer."; return; }
        if (!dompet.some((d) => d.id === dompetId) || !dompet.some((d) => d.id === keDompetId)) { elError.textContent = "Pilih dompet asal dan tujuan yang valid."; return; }
        if (dompetId === keDompetId) { elError.textContent = "Dompet asal dan tujuan harus berbeda."; $("keDompet").focus(); return; }
        if (!keterangan) keterangan = "Transfer " + namaDompet(dompetId) + " → " + namaDompet(keDompetId);
    } else if (!keterangan) {
        elError.textContent = "Keterangan wajib diisi.";
        elKet.focus();
        return;
    }

    if (!nominal || nominal <= 0) { elError.textContent = "Masukkan nominal angka lebih dari 0."; elNom.focus(); return; }
    if (!tglValid(tgl)) { elError.textContent = "Pilih tanggal yang valid."; elTgl.focus(); return; }

    elError.textContent = "";
    sembunyikanToast();
    snapshotUndo = null;

    const sedangMengedit = sedangEdit !== null;
    const dataBaru = buatItem({
        id: sedangMengedit ? sedangEdit : idBaru(),
        keterangan: keterangan, nominal: nominal, jenis: jenis, kategori: kategori, tgl: tgl,
        dompetId: dompetId,
        keDompetId: jenis === "transfer" ? keDompetId : undefined,
        biayaAdmin: jenis === "transfer" ? biayaAdmin : 0
    });

    let pesan;
    if (sedangMengedit) {
        const idx = transaksi.findIndex((t) => t.id === sedangEdit);
        if (idx >= 0) transaksi[idx] = dataBaru;
        pesan = "Perubahan disimpan.";
    } else {
        transaksi.unshift(dataBaru);
        pesan = jenis === "transfer" ? "Transfer disimpan." : "Transaksi disimpan.";
    }

    if (periode !== "semua" && periode !== tgl.slice(0, 7)) {
        periode = tgl.slice(0, 7);
        bulanAnggaran = periode;
        pesan += " Periode dialihkan ke " + labelBulan(periode, true) + ".";
    }
    setFilterJenis("semua");
    filterDompet = "semua";
    kataCari = "";
    $("cari").value = "";
    batasTampil = BATAS_AWAL;

    if (sedangMengedit) keluarModeEdit();
    else kosongkanIsian();

    const berhasil = simpanData();
    render();

    let durasi = 4000;
    if (berhasil && (jenis === "keluar" || jenis === "transfer")) {
        const saldoAsal = hitungSaldoDompet(dompetId);
        if (saldoAsal < 0) {
            pesan += " Catatan: saldo " + namaDompet(dompetId) + " minus (" + formatRupiah(saldoAsal) + ").";
            durasi = 6500;
        }
    }
    if (berhasil) tampilToast(pesan, null, null, durasi);
    if (!sedangMengedit) elNom.focus();
});

document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", function () {
        setFilterJenis(btn.dataset.filter);
        batasTampil = BATAS_AWAL;
        renderRiwayat();
    });
});

$("filterDompet").addEventListener("change", function () {
    filterDompet = this.value;
    batasTampil = BATAS_AWAL;
    renderRiwayat();
});

$("cari").addEventListener("input", function () {
    kataCari = this.value;
    batasTampil = BATAS_AWAL;
    renderRiwayat();
});

$("btnLebih").addEventListener("click", function () {
    batasTampil += BATAS_AWAL;
    renderRiwayat();
});

$("periode").addEventListener("change", function () {
    periode = this.value;
    if (periode !== "semua") bulanAnggaran = periode;
    batasTampil = BATAS_AWAL;
    render();
});

function unduhFile(isi, nama, tipe) {
    const blob = new Blob([isi], { type: tipe });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = nama;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
}

function amankanCSV(val) {
    let s = String(val);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
}

$("btnExport").addEventListener("click", function () {
    const daftar = daftarTampil();
    if (daftar.length === 0) { tampilToast("Belum ada transaksi untuk diekspor."); return; }
    const baris = [["Tanggal", "Keterangan", "Kategori", "Jenis", "Dompet", "Ke Dompet", "Nominal", "Biaya Admin"]];
    daftar.forEach((item) => {
        const labelJenis = item.jenis === "masuk" ? "Pemasukan" : (item.jenis === "transfer" ? "Transfer" : "Pengeluaran");
        baris.push([
            amankanCSV(item.tgl), amankanCSV(item.keterangan), amankanCSV(item.kategori),
            amankanCSV(labelJenis), amankanCSV(namaDompet(item.dompetId)),
            amankanCSV(item.jenis === "transfer" ? namaDompet(item.keDompetId) : ""),
            item.nominal, item.jenis === "transfer" ? (item.biayaAdmin || 0) : 0
        ]);
    });
    const csv = "\uFEFF" + baris.map((b) => b.join(",")).join("\n");
    unduhFile(csv, "catatan-keuangan-" + periode + ".csv", "text/csv;charset=utf-8;");
});

function buatBackup() {
    const adaAnggaran = Object.keys(anggaranBulanan).length > 0;
    const adaTarget = targetTabungan.length > 0;
    const adaSaldoAwal = dompet.some((d) => d.saldoAwal > 0);
    if (transaksi.length === 0 && !adaAnggaran && !adaTarget && !adaSaldoAwal) {
        tampilToast("Belum ada data untuk dicadangkan.");
        return;
    }
    const isi = JSON.stringify({
        app: "kantong", versi: 5, diekspor: new Date().toISOString(),
        dompet: dompet, transaksi: transaksi,
        anggaranBulanan: anggaranBulanan, targetTabungan: targetTabungan
    }, null, 2);
    unduhFile(isi, "kantong-backup-" + hariIniISO() + ".json", "application/json");
    try { localStorage.setItem(BACKUP_KEY, String(Date.now())); } catch (e) {}
    renderBackupInfo();
    tampilToast("Backup diunduh. Simpan file-nya di tempat yang aman.", null, null, 5000);
}

$("btnBackup").addEventListener("click", buatBackup);
$("btnBannerBackup").addEventListener("click", buatBackup);
$("btnRestore").addEventListener("click", function () { $("inputRestore").click(); });

function pulihkanDariTeks(teks) {
    let data;
    try { data = JSON.parse(teks); }
    catch (e) { tampilToast("File tidak valid: bukan file backup (JSON).", null, null, 6000); return; }
    const formatLama = Array.isArray(data);
    const punyaDaftarDompet = !formatLama && data && Array.isArray(data.dompet);
    const punyaDaftarTransaksi = formatLama || (data && Array.isArray(data.transaksi));
    const daftar = formatLama ? data : (punyaDaftarTransaksi ? data.transaksi : []);
    const dompetMasuk = punyaDaftarDompet ? rapikanDompet(data.dompet) : [];
    const anggaranMasuk = !formatLama && data && data.anggaranBulanan ? rapikanAnggaran(data.anggaranBulanan) : {};
    const targetMasuk = !formatLama && data && Array.isArray(data.targetTabungan) ? rapikanTargetTabungan(data.targetTabungan) : [];
    const punyaDaftarTarget = !formatLama && data && Array.isArray(data.targetTabungan);
    if (!punyaDaftarDompet && !punyaDaftarTransaksi && !Object.keys(anggaranMasuk).length && !punyaDaftarTarget) {
        tampilToast("File ini bukan backup kantong yang dikenali.", null, null, 6000);
        return;
    }

    const dompetById = new Map(dompet.map((d) => [d.id, d]));
    let jumlahDompetBerubah = 0;
    dompetMasuk.forEach((d) => {
        const lama = dompetById.get(d.id);
        if (!lama || JSON.stringify(lama) !== JSON.stringify(d)) { jumlahDompetBerubah++; dompetById.set(d.id, d); }
    });

    const baru = rapikanDaftar(daftar);
    const ada = new Set(transaksi.map((t) => t.id));
    const tambahan = baru.filter((t) => !ada.has(t.id));
    const dilewati = baru.length - tambahan.length;

    let jumlahAnggaranBerubah = 0;
    Object.entries(anggaranMasuk).forEach(([bulan, rincian]) => {
        Object.entries(rincian).forEach(([nama, nilai]) => {
            if (!anggaranBulanan[bulan] || anggaranBulanan[bulan][nama] !== nilai) jumlahAnggaranBerubah++;
        });
    });

    const targetById = new Map(targetTabungan.map((item) => [item.id, item]));
    let jumlahTargetBerubah = 0;
    targetMasuk.forEach((item) => {
        const lama = targetById.get(item.id);
        if (!lama || JSON.stringify(lama) !== JSON.stringify(item)) { jumlahTargetBerubah++; targetById.set(item.id, item); }
    });

    if (tambahan.length === 0 && jumlahDompetBerubah === 0 && jumlahAnggaranBerubah === 0 && jumlahTargetBerubah === 0) {
        tampilToast("Semua data dalam file backup sudah ada.", null, null, 6000);
        return;
    }

    sembunyikanToast();
    catatUndo();
    if (punyaDaftarDompet) dompet = Array.from(dompetById.values());
    Object.entries(anggaranMasuk).forEach(([bulan, rincian]) => {
        if (!anggaranBulanan[bulan]) anggaranBulanan[bulan] = {};
        Object.entries(rincian).forEach(([nama, nilai]) => { anggaranBulanan[bulan][nama] = nilai; });
    });
    transaksi = normalisasiReferensiDompet(tambahan.concat(transaksi));
    targetTabungan = Array.from(targetById.values());
    simpanDompet();
    simpanData();
    simpanAnggaran();
    simpanTargetTabungan();
    if (tambahan.length) periode = "semua";
    render();

    const bagianPesan = [];
    if (jumlahDompetBerubah) bagianPesan.push(jumlahDompetBerubah + " dompet dipulihkan");
    if (tambahan.length) bagianPesan.push(tambahan.length + " transaksi dipulihkan" + (dilewati ? " (" + dilewati + " sudah ada)" : ""));
    if (jumlahAnggaranBerubah) bagianPesan.push(jumlahAnggaranBerubah + " anggaran dipulihkan");
    if (jumlahTargetBerubah) bagianPesan.push(jumlahTargetBerubah + " target dipulihkan");
    tampilToast(bagianPesan.join(". ") + ".", "Urungkan", urungkan, 10000);
}

$("inputRestore").addEventListener("change", function () {
    const input = this;
    const file = input.files && input.files[0];
    if (!file) return;
    file.text()
        .then(pulihkanDariTeks)
        .catch(function () { tampilToast("File tidak bisa dibaca.", null, null, 6000); })
        .then(function () { input.value = ""; });
});

$("btnReset").addEventListener("click", function () {
    const jumlahAnggaran = Object.values(anggaranBulanan).reduce((total, rincian) => total + Object.keys(rincian).length, 0);
    const jumlahTarget = targetTabungan.length;
    const adaSaldoAwal = dompet.some((d) => d.saldoAwal > 0);
    if (transaksi.length === 0 && jumlahAnggaran === 0 && jumlahTarget === 0 && !adaSaldoAwal) {
        tampilToast("Belum ada data untuk dihapus.");
        return;
    }
    const pesan = "Hapus semua " + transaksi.length + " transaksi, " + jumlahAnggaran + " anggaran kategori, " + jumlahTarget + " target tabungan, dan reset dompet ke default? Sebaiknya buat backup dulu.";
    if (confirm(pesan)) {
        catatUndo();
        dompet = dompetDefault();
        transaksi = [];
        anggaranBulanan = {};
        targetTabungan = [];
        filterDompet = "semua";
        resetFormDompet();
        resetFormTarget();
        keluarModeEdit();
        simpanDompet();
        simpanData();
        simpanAnggaran();
        simpanTargetTabungan();
        render();
        tampilToast("Semua data dihapus & dompet direset ke default.", "Urungkan", urungkan, 10000);
    }
});

function terapkanTema(t) {
    document.documentElement.setAttribute("data-tema", t);
    $("btnTema").textContent = t === "gelap" ? "☀️" : "🌙";
}

$("btnTema").addEventListener("click", function () {
    const t = document.documentElement.getAttribute("data-tema") === "gelap" ? "terang" : "gelap";
    terapkanTema(t);
    try { localStorage.setItem(TEMA_KEY, t); } catch (e) {}
});

terapkanTema(document.documentElement.getAttribute("data-tema") === "gelap" ? "gelap" : "terang");
$("bulanAnggaran").value = bulanAnggaran;
$("tanggal").value = hariIniISO();
renderSelectDompet();
ubahTampilanJenisForm("keluar");
if (perluSimpanDompetAwal) simpanDompet();
if (transaksi.length) simpanData();
render();
if (dataRusak) {
    tampilToast("Data lama tidak terbaca. Salinannya diamankan di penyimpanan browser.", null, null, 10000);
}