import { describe, expect, it } from "vitest";
import { parseSmartReadResponse } from "./smartread-parser";

describe("parseSmartReadResponse", () => {
  it("parses complete 3-part Asisten Baca Pintar response", () => {
    const sample = `### 1. Inti Utama
Dokumen ini membahas transformasi tata kelola demokrasi modern di era digital. Penguatan partisipasi publik dan transparansi data menjadi kunci utama stabilitas institusi.

### 2. Poin Kunci
- Partisipasi warga meningkat sebesar **34%** melalui kanal musyawarah digital.
- Terdapat 3 pilar utama akuntabilitas: keterbukaan anggaran, audit independen, dan pelaporan real-time.
- Tantangan terbesar adalah disinformasi algoritmik selama masa pemilu.

### 3. Penjelasan Singkat Istilah
- **Tata Kelola Kolaboratif**: Cara pemerintah dan masyarakat bekerja bersama untuk mengambil keputusan publik secara transparan.
- **Disinformasi Algoritmik**: Penyebaran informasi keliru yang dipercepat oleh sistem rekomendasi media sosial.`;

    const parsed = parseSmartReadResponse(sample);
    expect(parsed.kind).toBe("structured_3part");
    if (parsed.kind === "structured_3part") {
      expect(parsed.isComplete).toBe(true);
      expect(parsed.intiUtama).toContain("transformasi tata kelola demokrasi modern");
      expect(parsed.poinKunci).toHaveLength(3);
      expect(parsed.poinKunci[0]).toContain("34%");
      expect(parsed.istilah).toEqual([
        {
          term: "Tata Kelola Kolaboratif",
          definition:
            "Cara pemerintah dan masyarakat bekerja bersama untuk mengambil keputusan publik secara transparan.",
        },
        {
          term: "Disinformasi Algoritmik",
          definition:
            "Penyebaran informasi keliru yang dipercepat oleh sistem rekomendasi media sosial.",
        },
      ]);
    }
  });

  it("detects standard anti-hallucination guardrail message", () => {
    const sample =
      "Maaf, informasi mengenai hal tersebut tidak tersedia di dalam dokumen yang diunggah. Silakan ajukan pertanyaan lain yang berkaitan dengan isi dokumen.";
    const parsed = parseSmartReadResponse(sample);
    expect(parsed.kind).toBe("not_found");
  });

  it("handles partial streaming output before all 3 sections arrive", () => {
    const partial = `### 1. Inti Utama
Ringkasan awal sedang diketik.

### 2. Poin Kunci
- Poin pertama sudah muncul`;
    const parsed = parseSmartReadResponse(partial);
    expect(parsed.kind).toBe("structured_3part");
    if (parsed.kind === "structured_3part") {
      expect(parsed.isComplete).toBe(false);
      expect(parsed.poinKunci).toEqual(["Poin pertama sudah muncul"]);
      expect(parsed.istilah).toEqual([]);
    }
  });

  it("handles specific follow-up answers as followup_freeform", () => {
    const analogi =
      "Bayangkan Tata Kelola Kolaboratif seperti rapat RT di mana seluruh warga ikut melihat catatan kas dan memberi masukan sebelum keputusan disahkan.";
    const parsed = parseSmartReadResponse(analogi);
    expect(parsed.kind).toBe("followup_freeform");
    if (parsed.kind === "followup_freeform") {
      expect(parsed.body).toBe(analogi);
    }
  });
});
