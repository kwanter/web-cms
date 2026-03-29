import { getNavigation } from "@/lib/cms-client";
import { mapChromeViewModel } from "@/lib/cms-mappers";

export default async function PrivacyPolicyPage() {
  const navigation = await getNavigation();

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold">Kebijakan Privasi</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Terakhir diperbarui: 29 Maret 2026
      </p>

      <div className="prose mt-8 max-w-none">
        <section>
          <h2>1. Informasi yang Kami Kumpulkan</h2>
          <p>
            Website Pengadilan Negeri Tanah Grogot mengumpulkan data pengunjung
            secara otomatis untuk keperluan statistik layanan. Data yang
            dikumpulkan meliputi:
          </p>
          <ul>
            <li>
              <strong>Alamat IP</strong> — digunakan untuk menghitung pengunjung
              unik (disimpan dalam bentuk hash).
            </li>
            <li>
              <strong>Halaman yang dikunjungi</strong> — path URL yang diakses.
            </li>
            <li>
              <strong>Waktu kunjungan</strong> — tanggal dan waktu akses.
            </li>
            <li>
              <strong>User Agent</strong> — informasi browser dan perangkat.
            </li>
            <li>
              <strong>Referrer</strong> — asal tautan jika pengunjung datang
              dari situs lain.
            </li>
          </ul>
          <p>
            Data ini dikumpulkan melalui endpoint API kami dan disimpan di
            server kami untuk keperluan analisis statistik pengunjung.
          </p>
        </section>

        <section>
          <h2>2. Penggunaan Data</h2>
          <p>Data pengunjung digunakan untuk:</p>
          <ul>
            <li>
              Menampilkan statistik pengunjung (total, harian, mingguan,
              bulanan) di halaman website.
            </li>
            <li>
              Meningkatkan kualitas layanan dan pengalaman pengguna website.
            </li>
            <li>
              Analisis internal untuk keperluan pelaporan kinerja pengadilan.
            </li>
          </ul>
        </section>

        <section>
          <h2>3. Penyimpanan dan Retensi Data</h2>
          <p>
            Data peristiwa kunjungan (<em>visitor events</em>) disimpan selama
            maksimal 90 hari. Setelah periode tersebut, data akan dihapus
            secara otomatis. Data statistik yang telah diagregasi (jumlah
            pengunjung harian, mingguan, bulanan, dan total) disimpan untuk
            keperluan pelaporan jangka panjang.
          </p>
        </section>

        <section>
          <h2>4. Cookies</h2>
          <p>
            Website ini tidak menggunakan cookies untuk pelacakan pengunjung.
            Cookies hanya digunakan untuk keperluan teknis sesi admin pada
            panel administrasi.
          </p>
        </section>

        <section>
          <h2>5. Berbagi Data kepada Pihak Ketiga</h2>
          <p>
            Kami tidak membagikan, menjual, atau menyewakan data pengunjung
            kepada pihak ketiga. Data hanya digunakan untuk keperluan internal
            Pengadilan Negeri Tanah Grogot.
          </p>
        </section>

        <section>
          <h2>6. Keamanan Data</h2>
          <p>
            Kami menerapkan langkah-langkah keamanan yang wajar untuk
            melindungi data pengunjung, termasuk:
          </p>
          <ul>
            <li>Koneksi HTTPS untuk semua komunikasi.</li>
            <li>
              Alamat IP disimpan dalam bentuk hash (bukan plaintext).
            </li>
            <li>
              Pembatasan laju permintaan (<em>rate limiting</em>) pada endpoint
              API untuk mencegah penyalahgunaan.
            </li>
            <li>
              Audit log untuk semua aktivitas administrasi.
            </li>
          </ul>
        </section>

        <section>
          <h2>7. Hak Pengunjung</h2>
          <p>
            Pengunjung berhak untuk meminta informasi tentang data yang kami
            kumpulkan. Untuk pertanyaan terkait privasi, silakan hubungi kami
            melalui halaman{' '}
            <a href="/hubungi-kami">Hubungi Kami</a>.
          </p>
        </section>

        <section>
          <h2>8. Perubahan Kebijakan</h2>
          <p>
            Kebijakan privasi ini dapat diperbarui dari waktu ke waktu.
            Perubahan akan dipublikasikan di halaman ini dengan tanggal
            pembaruan terbaru.
          </p>
        </section>

        <section>
          <h2>9. Kontak</h2>
          <p>
            Pengadilan Negeri Tanah Grogot
            <br />
            Jl. Sudirman, Tanah Grogot, Kalimantan Timur
            <br />
            Email: pn-tanahgrogot@mahkamahagung.go.id
          </p>
        </section>
      </div>
    </div>
  );
}
