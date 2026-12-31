/*
 * Copyright (C) 2025-2026  Yomitan Authors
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
import {convertGraveToAcute, latinToGreek} from '../../ext/js/language/grc/ancient-greek-processors.js';


describe('convertGraveToAcute', () => {
    test.each([
        ['ἀγρὸς', 'ἀγρός'],
        ['Κυριακὴ', 'Κυριακή'],
        ['καὶ', 'καί'],
        ['ἢ', 'ἤ'],
        ['ᾂ'.normalize('NFD'), 'ᾄ'],
        ['καὶ τὴν', 'καί τήν'],
    ])('keeps %s and adds %s', (input, expected) => {
        expect(convertGraveToAcute.process(input)).toStrictEqual([input, expected]);
    });

    test.each(['ἀγρός', 'λυκος', 'τῆς', 'à'])('leaves %s unchanged', (input) => {
        expect(convertGraveToAcute.process(input)).toStrictEqual([input]);
    });
});

const testCases = [
    ['Zeus', 'Ζευς'],
];

describe('diacritics normalization', () => {
    test.each(testCases)('%s converts to %s', (input, expected) => {
        expect(latinToGreek(input)).toStrictEqual(expected);
    });
});
