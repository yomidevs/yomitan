/*
 * Copyright (C) 2026  Yomitan Authors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import {describe, expect, test} from 'vitest';
import {LanguageTransformer} from '../../ext/js/language/language-transformer.js';
import {indonesianTransforms} from '../../ext/js/language/id/indonesian-transforms.js';
import {testLanguageTransformer} from '../fixtures/language-transformer-test.js';


const tests = [
    {
        category: 'meN- prefixes',
        valid: true,
        tests: [
            // me- : mandatory before l, m, n, r, w, y
            {term: 'lihat', source: 'melihat', rule: null, reasons: ['me-']},
            {term: 'rasa', source: 'merasa', rule: null, reasons: ['me-']},
            // mem- : strips before b, f, and restores root-initial p
            {term: 'baca', source: 'membaca', rule: null, reasons: ['mem-']},
            {term: 'pukul', source: 'memukul', rule: null, reasons: ['mem-']},
            {term: 'pilih', source: 'memilih', rule: null, reasons: ['mem-']},
            // men- : strips before c, d, j, and restores root-initial t
            {term: 'dengar', source: 'mendengar', rule: null, reasons: ['men-']},
            {term: 'tulis', source: 'menulis', rule: null, reasons: ['men-']},
            // meng- : the before vowels, g, h, and restores root-initial k
            {term: 'ambil', source: 'mengambil', rule: null, reasons: ['meng-']},
            {term: 'gambar', source: 'menggambar', rule: null, reasons: ['meng-']},
            {term: 'hitung', source: 'menghitung', rule: null, reasons: ['meng-']},
            {term: 'kirim', source: 'mengirim', rule: null, reasons: ['meng-']},
            // meny- : restores a dropped s
            {term: 'suka', source: 'menyukai', rule: null, reasons: ['-i', 'meny-']},
        ],
    },
    {
        category: 'other prefixes',
        valid: true,
        tests: [
            {term: 'bantu', source: 'membantu', rule: null, reasons: ['mem-']},
            {term: 'maju', source: 'memaju', rule: null, reasons: ['me-']},
            {term: 'maju', source: 'bermaju', rule: null, reasons: ['ber-']},
            {term: 'ajar', source: 'belajar', rule: null, reasons: ['bel-']},
            {term: 'duduk', source: 'duduki', rule: null, reasons: ['-i']},
            {term: 'buka', source: 'dibuka', rule: null, reasons: ['di-']},
            {term: 'mana', source: 'kemana', rule: null, reasons: ['ke-']},
            {term: 'hari', source: 'sehari', rule: null, reasons: ['se-']},
            {term: 'dahulu', source: 'terdahulu', rule: null, reasons: ['ter-']},
            {term: 'main', source: 'permainan', rule: null, reasons: ['per-', '-an']},
            {term: 'baca', source: 'pembaca', rule: null, reasons: ['pem-']},
            {term: 'pukul', source: 'pemukul', rule: null, reasons: ['pem-']},
            {term: 'duduk', source: 'penduduk', rule: null, reasons: ['pen-']},
            {term: 'tulis', source: 'penulisan', rule: null, reasons: ['pen-', '-an']},
            {term: 'air', source: 'pengairan', rule: null, reasons: ['peng-', '-an']},
            {term: 'kunci', source: 'pengunci', rule: null, reasons: ['peng-']},
            {term: 'sabar', source: 'penyabar', rule: null, reasons: ['peny-']},
            {term: 'coba', source: 'percobaan', rule: null, reasons: ['per-', '-an']},
        ],
    },
    {
        category: 'suffixes',
        valid: true,
        tests: [
            {term: 'pindah', source: 'pindahkan', rule: null, reasons: ['-kan']},
            {term: 'makan', source: 'makanan', rule: null, reasons: ['-an']},
            {term: 'duduk', source: 'duduki', rule: null, reasons: ['-i']},
            {term: 'rumah', source: 'rumahnya', rule: null, reasons: ['-nya']},
            {term: 'bapak', source: 'bapakku', rule: null, reasons: ['-ku']},
            {term: 'buku', source: 'bukumu', rule: null, reasons: ['-mu']},
            {term: 'jangan', source: 'janganlah', rule: null, reasons: ['-lah']},
            {term: 'ada', source: 'adakah', rule: null, reasons: ['-kah']},
            {term: 'ada', source: 'adapun', rule: null, reasons: ['-pun']},
            {term: 'agama', source: 'agamawan', rule: null, reasons: ['-wan']},
            {term: 'aksara', source: 'aksarawati', rule: null, reasons: ['-wati']},
        ],
    },
    {
        category: 'attached forms',
        valid: true,
        tests: [
            {term: 'masuk', source: 'memasukkan', rule: null, reasons: ['-kan', 'me-']},
            {term: 'turut', source: 'menuruti', rule: null, reasons: ['-i', 'men-']},
            {term: 'tahu', source: 'mengetahui', rule: null, reasons: ['-i', 'ke-', 'meng-']},
        ],
    },
    {
        category: 'sandwich circumfixes',
        valid: true,
        tests: [
            {term: 'jadi', source: 'kejadian', rule: null, reasons: ['ke-', '-an']},
            {term: 'mungkin', source: 'kemungkinan', rule: null, reasons: ['ke-', '-an']},
            {term: 'tulis', source: 'menuliskan', rule: null, reasons: ['-kan', 'men-']},
            {term: 'tulis', source: 'penulisan', rule: null, reasons: ['pen-', '-an']},
            {term: 'tahu', source: 'ketidaktahuan', rule: null, reasons: ['-an', 'tidak-', 'ke-']},
        ],
    },
    {
        category: 'reduplication',
        valid: true,
        tests: [
            {term: 'rumah', source: 'rumah-rumah', rule: null, reasons: ['reduplication']},
            {term: 'rumah', source: 'rumah-rumahnya', rule: null, reasons: ['reduplication', '-nya']},
            {term: 'main', source: 'bermain-main', rule: null, reasons: ['reduplication', 'ber-']},
            {term: 'main', source: 'bermainmain', rule: null, reasons: ['reduplication', 'ber-']},
            {term: 'besar', source: 'sebesar-besarnya', rule: null, reasons: ['reduplication', 'se-', '-nya']},
            {term: 'malu', source: 'malu-malu', rule: null, reasons: ['reduplication']},
        ],
    },
    {
        category: 'sound changes',
        valid: true,
        tests: [
            {term: 'renang', source: 'berenang', rule: null, reasons: ['be-']},
            {term: 'kerja', source: 'bekerja', rule: null, reasons: ['be-']},
            {term: 'kerja', source: 'pekerjaan', rule: null, reasons: ['pe-', '-an']},
            {term: 'rasa', source: 'terasa', rule: null, reasons: ['te-']},
            {term: 'rendah', source: 'terendah', rule: null, reasons: ['te-']},
            {term: 'percaya', source: 'tepercaya', rule: null, reasons: ['te-']},
            {term: 'cermin', source: 'tecermin', rule: null, reasons: ['te-']},
            {term: 'anjur', source: 'telanjur', rule: null, reasons: ['tel-']},
            {term: 'kukuh', source: 'bersikukuh', rule: null, reasons: ['bersi-']},
            {term: 'cat', source: 'mengecat', rule: null, reasons: ['menge-']},
            {term: 'bor', source: 'pengeboran', rule: null, reasons: ['penge-', '-an']},
            {term: 'traktir', source: 'mentraktir', rule: null, reasons: ['men-']},
            {term: 'proses', source: 'memproses', rule: null, reasons: ['mem-']},
            {term: 'kritik', source: 'mengkritik', rule: null, reasons: ['meng-']},
            {term: 'pelajar', source: 'mempelajari', rule: null, reasons: ['-i', 'mem-']},
            {term: 'prakarsa', source: 'pemrakarsa', rule: null, reasons: ['pem-']},
        ],
    },
    {
        category: 'ku- and kau- agents',
        valid: true,
        tests: [
            {term: 'baca', source: 'kubaca', rule: null, reasons: ['ku-']},
            {term: 'baca', source: 'kaubaca', rule: null, reasons: ['kau-']},
            {term: 'serah', source: 'kuserahkan', rule: null, reasons: ['-kan', 'ku-']},
        ],
    },
    {
        category: 'hyphenated affixes',
        valid: true,
        tests: [
            {term: 'Indonesia', source: 'se-Indonesia', rule: null, reasons: ['se-']},
            {term: 'PHK', source: 'di-PHK', rule: null, reasons: ['di-']},
            {term: 'KTP', source: 'KTP-nya', rule: null, reasons: ['-nya']},
            {term: '1990', source: '1990-an', rule: null, reasons: ['-an']},
            {term: 'rahmat', source: 'rahmat-nya', rule: null, reasons: ['-nya']},
        ],
    },
    {
        category: 'negation and saling in nominalizations',
        valid: true,
        tests: [
            {term: 'adil', source: 'ketakadilan', rule: null, reasons: ['ke-', '-an', 'tak-']},
            {term: 'paham', source: 'kesalingpahaman', rule: null, reasons: ['saling-', 'ke-', '-an']},
        ],
    },
    {
        category: 'reduplication with affixes',
        valid: true,
        tests: [
            {term: 'tari', source: 'menari-nari', rule: null, reasons: ['men-', 'nasal reduplication']},
            {term: 'pukul', source: 'memukul-mukul', rule: null, reasons: ['mem-', 'nasal reduplication']},
            {term: 'kejar', source: 'mengejar-ngejar', rule: null, reasons: ['meng-', 'nasal reduplication']},
            {term: 'takut', source: 'menakut-nakuti', rule: null, reasons: ['men-', 'nasal reduplication', '-i']},
            {term: 'merah', source: 'kemerah-merahan', rule: null, reasons: ['reduplication', 'ke-', '-an']},
            {term: 'buku', source: 'buku2', rule: null, reasons: ['reduplication']},
            {term: 'tolong', source: 'tolong-menolong', rule: null, reasons: ['reciprocal reduplication']},
            {term: 'balas', source: 'balas-membalas', rule: null, reasons: ['reciprocal reduplication']},
            {term: 'kirim', source: 'kirim-mengirim', rule: null, reasons: ['reciprocal reduplication']},
            {term: 'adik', source: 'adik-beradik', rule: null, reasons: ['reciprocal reduplication']},
            {term: 'daun', source: 'dedaunan', rule: null, reasons: ['-an', 'partial reduplication']},
            {term: 'pohon', source: 'pepohonan', rule: null, reasons: ['-an', 'partial reduplication']},
        ],
    },
    {
        category: 'implausible stems',
        valid: false,
        tests: [
            {term: 'ulis', source: 'menulis', rule: null, reasons: null},
            {term: 'emukul', source: 'memukul', rule: null, reasons: null},
            {term: 'anda', source: 'belanda', rule: null, reasons: null},
            {term: 'lajar', source: 'belajar', rule: null, reasons: null},
            {term: 'h', source: 'bersih', rule: null, reasons: null},
        ],
    },
    {
        category: 'invalid',
        valid: false,
        tests: [
            // Kata ulang berubah bunyi (changed-sound repetition) has no general rule.
            {term: 'balik', source: 'bolak-balik', rule: null, reasons: null},
        ],
    },
];

const languageTransformer = new LanguageTransformer();
languageTransformer.addDescriptor(indonesianTransforms);
testLanguageTransformer(languageTransformer, tests);

describe('repetitive text', () => {
    // Without a limit, the number of ways to split these grows exponentially with their length.
    test.each([
        `${'me'.repeat(14)}i`,
        `${'me'.repeat(500)}i`,
        'memememe-'.repeat(20),
        'an'.repeat(500),
        `${'ke'.repeat(5)}a${'an'.repeat(5)}`,
    ])('transforms of %.30s stay bounded', (text) => {
        expect(languageTransformer.transform(text).length).toBeLessThan(10000);
    });
});
