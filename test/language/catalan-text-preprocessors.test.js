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
import {catalanAccentVariants, normalizeElaGeminada} from '../../ext/js/language/ca/catalan-text-preprocessors.js';

describe('Catalan text preprocessors', () => {
    describe('normalizeElaGeminada', () => {
        test.each([
            ['col.legi', ['col.legi', 'col·legi']],
            ['col•legi', ['col•legi', 'col·legi']],
            ['col-legi', ['col-legi', 'col·legi']],
            ['coŀlegi', ['coŀlegi', 'col·legi']],
            ['COL.LEGI', ['COL.LEGI', 'COL·LEGI']],
            ['col·legi', ['col·legi']],
        ])('%s → %j', (input, expected) => {
            expect(normalizeElaGeminada.process(input)).toStrictEqual(expected);
        });
    });

    describe('catalanAccentVariants', () => {
        test.each([
            ['café', ['café', 'cafè']],
            ['cafè', ['cafè', 'café']],
            ['francés', ['francés', 'francès']],
            ['Època', ['Època', 'Época']],
            ['casa', ['casa']],
        ])('%s → %j', (input, expected) => {
            expect(catalanAccentVariants.process(input)).toStrictEqual(expected);
        });
    });
});
