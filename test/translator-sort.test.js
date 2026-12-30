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
import {Translator} from '../ext/js/language/translator.js';

const dictionary = 'dictionary';

/**
 * @param {[term: string, reading: string, definition: import('dictionary-data').TermGlossary][]} rows
 * @returns {Translator}
 */
function createTranslator(rows) {
    const database = {
        /** @type {(terms: string[]) => Promise<import('dictionary-database').TermEntry[]>} */
        findTermsBulk: async (terms) => rows.flatMap(([term, reading, definition], id) => {
            const index = terms.findIndex((text) => text === term || text === reading);
            if (index < 0) { return []; }
            const matchSource = terms[index] === term ? 'term' : 'reading';
            return [{index, matchType: 'exact', matchSource, term, reading, definitionTags: [], termTags: [], rules: [], definitions: [definition], score: 0, dictionary, id, sequence: id}];
        }),
        findTermMetaBulk: async () => [],
        findTagMetaBulk: async () => [],
        getDictionaryInfo: async () => [],
    };
    const translator = new Translator(/** @type {import('../ext/js/dictionary/dictionary-database.js').DictionaryDatabase} */ (/** @type {unknown} */ (database)));
    translator.prepare();
    return translator;
}

/** @type {import('translation').FindTermsOptions} */
const options = {
    matchType: 'exact',
    deinflect: true,
    primaryReading: '',
    mainDictionary: dictionary,
    sortFrequencyDictionary: null,
    sortFrequencyDictionaryOrder: 'descending',
    removeNonJapaneseCharacters: false,
    textReplacements: [null],
    enabledDictionaryMap: new Map([[dictionary, {
        index: 0,
        alias: dictionary,
        allowSecondarySearches: false,
        partsOfSpeechFilter: true,
        useDeinflections: true,
    }]]),
    excludeDictionaryDefinitions: null,
    searchResolution: 'letter',
    language: 'ro',
    useAllFrequencyDictionaries: false,
};

describe('Sort terms', () => {
    // 'față' is found from 'fată' with one inflection, and from 'fata' with none, but removing
    // the diacritics. Neither is better than the exact match.
    test('Exact match first', async () => {
        const translator = createTranslator([
            ['fata', 'față', 'face'],
            ['fata', 'fată', 'girl'],
            ['fata', 'fată', ['față', ['definite singular']]],
        ]);
        const {dictionaryEntries} = await translator.findTerms('group', 'fată', options);
        expect(dictionaryEntries.map(({headwords}) => headwords[0].reading)).toStrictEqual(['fată', 'față']);
    });
});
