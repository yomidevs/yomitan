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

import {readFileSync} from 'fs';
import {fileURLToPath} from 'node:url';
import path from 'path';
import {describe, vi} from 'vitest';
import {parseJson} from '../dev/json.js';
import {createTranslatorTest} from './fixtures/translator-test.js';
import {createTestAnkiNoteData} from './utilities/anki.js';
import {setupStubs} from './utilities/database.js';
import {createFindTermsOptions} from './utilities/translator.js';

setupStubs();

const dirname = path.dirname(fileURLToPath(import.meta.url));
const dictionaryName = 'Test Dictionary 2';
const test = await createTranslatorTest(void 0, path.join(dirname, 'data/dictionaries/valid-dictionary1'), dictionaryName);

describe('Anki note data creator', () => {
    /** @type {import('test/translator').TranslatorTestInputs} */
    const {optionsPresets} = parseJson(readFileSync(path.join(dirname, 'data/translator-test-inputs.json'), {encoding: 'utf8'}));

    test('scopes the dictionary styles once for repeated lookups', async ({window, translator, styles, expect}) => {
        void window;
        const replaceSync = vi.fn();
        vi.stubGlobal('CSSStyleSheet', class {
            /** @type {CSSRule[]} */
            cssRules = [];
            replaceSync = replaceSync;
        });
        try {
            const options = createFindTermsOptions(dictionaryName, optionsPresets, 'default');
            const {dictionaryEntries} = await translator.findTerms('group', '打つ', options);
            expect(dictionaryEntries.length).toBeGreaterThan(0);

            for (const dictionaryEntry of dictionaryEntries) {
                void JSON.stringify(createTestAnkiNoteData(dictionaryEntry, 'group', styles).definition);
            }
            const firstCallCount = replaceSync.mock.calls.length;
            expect(firstCallCount).toBeGreaterThan(0);

            for (let i = 0; i < 3; ++i) {
                for (const dictionaryEntry of dictionaryEntries) {
                    void JSON.stringify(createTestAnkiNoteData(dictionaryEntry, 'group', styles).definition);
                }
            }
            expect(replaceSync).toHaveBeenCalledTimes(firstCallCount);
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
