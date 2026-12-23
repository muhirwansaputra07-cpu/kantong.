/* ========== KANTONG V3.1: DONUT CHART, HEATMAP KALENDER & SALIN RINGKASAN WA ========== */

(function () {
    let hariTerpilih = "";
    let kategoriAktifDonut = "";

    function saldoDisembunyikan() {
        try { return localStorage.getItem("dompetku_sembunyi") === "1"; } catch (e) { return false; }
    }

    function rpTampil(nilai) {
        return saldoDisembunyikan() ? "Rp ••••••" : formatRupiah(nilai);
    }

    function pastikanWadah() {
        let wrap = $("v3AnalyticsWrap");
        if (wrap) return wrap;

        const panelLaporan = document.querySelector('[data-tab-panel="laporan"] > .card');
        if (!panelLaporan) return null;

        wrap = document.createElement("div");
        wrap.id = "v3AnalyticsWrap";
        wrap.className = "v3-analytics-wrap";

        // Tombol Salin Ringkasan WA
        const barAksi = document.createElement("div");
        barAksi.className = "v3-share-bar";
        const btnSalin = document.createElement("button");
        btnSalin.type = "button";
        btnSalin.id = "btnSalinRingkasan";
        btnSalin.className = "btn btn-sekunder btn-sm v3-copy-btn";
        btnSalin.textContent = "📲 Salin Ringkasan Bulan Ini (WA)";
        btnSalin.addEventListener("click", salinRingkasanWA);
        barAksi.appendChild(btnSalin);

        // Blok Donut Chart
        const secDonut = document.createElement("div");
        secDonut.className = "v3-subcard";
        const hDonut = document.createElement("h4");
        hDonut.className = "v3-title";
        hDonut.textContent = "Visual Donut Pengeluaran";
        const subDonut = document.createElement("p");
        subDonut.className = "v3-sub";
        subDonut.textContent = "Arahkan atau ketuk warna kategori untuk melihat detailnya.";
        const donutBody = document.createElement("div");
        donutBody.id = "v3DonutBox";
        donutBody.className = "v3-donut-layout";
        secDonut.append(hDonut, subDonut, donutBody);

        // Blok Kalender Heatmap
        const secHeat = document.createElement("div");
        secHeat.className = "v3-subcard";
        const headHeat = document.createElement("div");
        headHeat.className = "v3-heat-head";
        const hHeat = document.createElement("h4");
        hHeat.className = "v3-title";
        hHeat.textContent = "Kalender Pengeluaran Harian";
        const chipBulan = document.createElement("span");
        chipBulan.id = "v3HeatBulan";
        chipBulan.className = "insight-period-chip";
        headHeat.append(hHeat, chipBulan);

        const heatGrid = document.createElement("div");
        heatGrid.id = "v3HeatmapBox";
        const heatLegend = document.createElement("div");
        heatLegend.className = "v3-heat-legend";
        heatLegend.innerHTML = '<span>Hemat</span><i class="lv0"></i><i class="lv1"></i><i class="lv2"></i><i class="lv3"></i><i class="lv4"></i><span>Boros</span>';
        const heatDetail = document.createElement("div");
        heatDetail.id = "v3HeatDetail";
        heatDetail.className = "v3-heat-detail";
        heatDetail.hidden = true;
        secHeat.append(headHeat, heatGrid, heatLegend, heatDetail);

        wrap.append(barAksi, secDonut, secHeat);

        // Sisipkan tepat setelah insight-panel agar urutan laporan rapi
        const insightPanel = panelLaporan.querySelector(".insight-panel");
        if (insightPanel && insightPanel.nextSibling) {
            panelLaporan.insertBefore(wrap, insightPanel.nextSibling);
        } else {
            panelLaporan.appendChild(wrap);
        }
        return wrap;
    }

    function buatSvgEl(tag, attrs) {
        const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
        Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
        return el;
    }

    function renderDonut() {
        const box = $("v3DonutBox");
        if (!box) return;
        box.innerHTML = "";

        const keluarList = daftarPengeluaran(transaksi.filter((it) => periodeCocok(it)));
        const peta = new Map();
        let total = 0;
        keluarList.forEach((it) => {
            peta.set(it.kategori, (peta.get(it.kategori) || 0) + it.nominal);
            total += it.nominal;
        });

        if (total <= 0) {
            box.appendChild(buatKosong("Belum ada pengeluaran pada periode ini untuk ditampilkan di grafik donat."));
            return;
        }

        const urut = Array.from(peta.entries()).sort((a, b) => b[1] - a[1]);
        if (kategoriAktifDonut && !peta.has(kategoriAktifDonut)) kategoriAktifDonut = "";

        const svgWrap = document.createElement("div");
        svgWrap.className = "v3-donut-wrap";
        const r = 74;
        const keliling = 2 * Math.PI * r;
        const svg = buatSvgEl("svg", { viewBox: "0 0 200 200", class: "v3-donut-svg", role: "img", "aria-label": "Grafik donat pengeluaran" });

        svg.appendChild(buatSvgEl("circle", {
            cx: 100, cy: 100, r: r, fill: "none",
            stroke: "var(--garis-lembut)", "stroke-width": 26
        }));

        const center = document.createElement("div");
        center.className = "v3-donut-center";
        const cLabel = document.createElement("span");
        const cVal = document.createElement("strong");
        const cPct = document.createElement("small");
        center.append(cLabel, cVal, cPct);

        function setCenter(nama) {
            if (!nama || !peta.has(nama)) {
                cLabel.textContent = "Total Keluar";
                cVal.textContent = rpTampil(total);
                cPct.textContent = urut.length + " kategori";
            } else {
                const v = peta.get(nama);
                const pct = (v / total) * 100;
                cLabel.textContent = nama;
                cVal.textContent = rpTampil(v);
                cPct.textContent = (pct < 1 ? "<1" : Math.round(pct)) + "% dari total";
            }
        }

        let offset = 0;
        const legend = document.createElement("div");
        legend.className = "v3-donut-legend";

        urut.forEach(([nama, nilai]) => {
            const panjang = (nilai / total) * keliling;
            const warna = warnaKategori(nama);
            const seg = buatSvgEl("circle", {
                cx: 100, cy: 100, r: r, fill: "none",
                stroke: warna,
                "stroke-width": kategoriAktifDonut === nama ? 31 : 26,
                "stroke-dasharray": panjang.toFixed(2) + " " + keliling.toFixed(2),
                "stroke-dashoffset": (-offset).toFixed(2),
                transform: "rotate(-90 100 100)",
                class: "v3-donut-seg"
            });
            offset += panjang;

            const pilih = () => {
                kategoriAktifDonut = (kategoriAktifDonut === nama) ? "" : nama;
                renderDonut();
            };
            seg.addEventListener("mouseenter", () => setCenter(nama));
            seg.addEventListener("mouseleave", () => setCenter(kategoriAktifDonut));
            seg.addEventListener("click", pilih);
            svg.appendChild(seg);

            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "v3-donut-chip" + (kategoriAktifDonut === nama ? " aktif" : "");
            const dot = document.createElement("i");
            dot.className = "dot";
            dot.style.background = warna;
            const tNama = document.createElement("span");
            tNama.textContent = nama;
            const tPct = document.createElement("em");
            const pct = (nilai / total) * 100;
            tPct.textContent = (pct < 1 ? "<1" : Math.round(pct)) + "%";
            chip.append(dot, tNama, tPct);
            chip.addEventListener("click", pilih);
            legend.appendChild(chip);
        });

        setCenter(kategoriAktifDonut);
        svgWrap.append(svg, center);
        box.append(svgWrap, legend);
    }

    function renderDetailHari(iso) {
        const box = $("v3HeatDetail");
        if (!box) return;
        if (!iso) { box.hidden = true; box.innerHTML = ""; return; }

        const list = transaksi.filter((it) => it.tgl === iso);
        const totalKeluar = daftarPengeluaran(list).reduce((s, it) => s + it.nominal, 0);

        box.hidden = false;
        box.innerHTML = "";

        const head = document.createElement("div");
        head.className = "v3-heat-detail-head";
        const jdl = document.createElement("strong");
        jdl.textContent = formatTanggal(iso);
        const tot = document.createElement("span");
        tot.textContent = "Keluar: " + rpTampil(totalKeluar);
        head.append(jdl, tot);
        box.appendChild(head);

        if (!list.length) {
            const p = document.createElement("p");
            p.className = "v3-sub";
            p.style.margin = "6px 0 0";
            p.textContent = "Tidak ada transaksi pada tanggal ini.";
            box.appendChild(p);
            return;
        }

        const ul = document.createElement("ul");
        ul.className = "v3-heat-list";
        list.forEach((it) => {
            const li = document.createElement("li");
            const kiri = document.createElement("span");
            kiri.textContent = it.keterangan + " (" + (it.jenis === "transfer" ? "Transfer" : it.kategori) + ")";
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
        box.appendChild(ul);
    }

    function renderHeatmap() {
        const box = $("v3HeatmapBox");
        const chip = $("v3HeatBulan");
        if (!box || !chip) return;
        box.innerHTML = "";

        const bulan = periode === "semua" ? hariIniISO().slice(0, 7) : periode;
        chip.textContent = labelBulan(bulan, true);

        const [tahun, bln] = bulan.split("-").map(Number);
        const jmlHari = new Date(tahun, bln, 0).getDate();
        const hariPertama = new Date(tahun, bln - 1, 1).getDay();
        const offset = (hariPertama + 6) % 7;

        const keluarPerTgl = {};
        let maks = 0;
        daftarPengeluaran(transaksi.filter((it) => it.tgl.slice(0, 7) === bulan)).forEach((it) => {
            keluarPerTgl[it.tgl] = (keluarPerTgl[it.tgl] || 0) + it.nominal;
            if (keluarPerTgl[it.tgl] > maks) maks = keluarPerTgl[it.tgl];
        });

        const grid = document.createElement("div");
        grid.className = "v3-heat-grid";

        ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].forEach((h) => {
            const hd = document.createElement("div");
            hd.className = "v3-heat-dow";
            hd.textContent = h;
            grid.appendChild(hd);
        });

        for (let i = 0; i < offset; i++) {
            const kosong = document.createElement("div");
            kosong.className = "v3-heat-empty";
            grid.appendChild(kosong);
        }

        const today = hariIniISO();
        for (let d = 1; d <= jmlHari; d++) {
            const iso = bulan + "-" + dua(d);
            const val = keluarPerTgl[iso] || 0;
            let lv = 0;
            if (val > 0 && maks > 0) {
                const r = val / maks;
                lv = r <= 0.25 ? 1 : (r <= 0.55 ? 2 : (r <= 0.8 ? 3 : 4));
            }
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "v3-heat-day lv" + lv + (iso === today ? " today" : "") + (iso === hariTerpilih ? " selected" : "");
            btn.textContent = String(d);
            btn.title = formatTanggal(iso) + ": " + rpTampil(val);
            btn.addEventListener("click", () => {
                hariTerpilih = (hariTerpilih === iso) ? "" : iso;
                renderHeatmap();
            });
            grid.appendChild(btn);
        }

        box.appendChild(grid);
        if (hariTerpilih && hariTerpilih.slice(0, 7) !== bulan) hariTerpilih = "";
        renderDetailHari(hariTerpilih);
    }

    function salinRingkasanWA() {
        if (saldoDisembunyikan()) {
            if (!confirm("Saldo sedang disembunyikan. Tetap salin nominal asli ke clipboard?")) return;
        }
        const daftar = transaksi.filter((it) => periodeCocok(it));
        const masuk = daftar.filter((it) => it.jenis === "masuk").reduce((s, it) => s + it.nominal, 0);
        const keluarList = daftarPengeluaran(daftar);
        const keluar = keluarList.reduce((s, it) => s + it.nominal, 0);
        const selisih = masuk - keluar;

        const petaKat = new Map();
        const petaHari = new Map();
        keluarList.forEach((it) => {
            petaKat.set(it.kategori, (petaKat.get(it.kategori) || 0) + it.nominal);
            petaHari.set(it.tgl, (petaHari.get(it.tgl) || 0) + it.nominal);
        });
        const top3 = Array.from(petaKat.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3);
        const boros = Array.from(petaHari.entries()).sort((a, b) => b[1] - a[1])[0];

        const baris = [];
        baris.push("📊 *RINGKASAN KANTONG — " + labelPeriode().toUpperCase() + "*");
        baris.push("--------------------------------");
        baris.push("Pemasukan   : " + formatRupiah(masuk));
        baris.push("Pengeluaran : " + formatRupiah(keluar));
        baris.push("Selisih     : " + (selisih >= 0 ? "+" : "") + formatRupiah(selisih));
        if (masuk > 0) baris.push("Rasio Sisa  : " + Math.round((selisih / masuk) * 100) + "%");
        if (top3.length) {
            baris.push("");
            baris.push("Top Pengeluaran:");
            top3.forEach(([nama, v], i) => {
                baris.push((i + 1) + ". " + nama + " — " + formatRupiah(v));
            });
        }
        if (boros) {
            baris.push("");
            baris.push("Hari Terboros: " + formatTanggal(boros[0]) + " (" + formatRupiah(boros[1]) + ")");
        }
        baris.push("--------------------------------");
        baris.push("Dicatat di kantong.");

        const teks = baris.join("\n");
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(teks)
                .then(() => tampilToast("Ringkasan disalin! Siap paste ke WhatsApp."))
                .catch(() => tampilToast("Gagal menyalin otomatis."));
        } else {
            tampilToast("Browser tidak mendukung salin otomatis.");
        }
    }

    function renderV3Analytics() {
        if (!pastikanWadah()) return;
        renderDonut();
        renderHeatmap();
    }

    const prevRender = render;
    render = function () {
        prevRender();
        renderV3Analytics();
    };

    renderV3Analytics();
})();