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
import {Translator} from '../../ext/js/language/translator.js';

/**
 * @param {number} id
 * @param {string} dictionary
 * @param {string} term
 * @param {number} sequence
 * @param {string} [reading]
 * @returns {import('dictionary-database').TermEntry}
 */
function createEntry(id, dictionary, term, sequence, reading = term) {
    return {
        index: 0,
        matchType: 'exact',
        matchSource: 'term',
        term,
        reading,
        definitionTags: [],
        termTags: [],
        rules: [],
        definitions: [`${dictionary}:${term}`],
        score: 1,
        dictionary,
        id,
        sequence,
    };
}

/**
 * @param {import('dictionary-database').TermEntry[]} initialEntries
 * @param {import('dictionary-database').TermEntry[]} allEntries
 * @returns {{database: import('../../ext/js/dictionary/dictionary-database.js').DictionaryDatabase, sequenceQueries: import('translator').SequenceQuery[]}}
 */
function createStubDatabase(initialEntries, allEntries) {
    /** @type {import('translator').SequenceQuery[]} */
    const sequenceQueries = [];
    const database = /** @type {import('../../ext/js/dictionary/dictionary-database.js').DictionaryDatabase} */ (/** @type {unknown} */ ({
        /**
         * @param {string[]} termList
         * @returns {Promise<import('dictionary-database').TermEntry[]>}
         */
        async findTermsBulk(termList) {
            /** @type {import('dictionary-database').TermEntry[]} */
            const result = [];
            if (termList.length === 0) { return result; }
            for (const entry of initialEntries) {
                const index = termList.indexOf(entry.term);
                if (index < 0) { continue; }
                result.push({...entry, index});
            }
            if (result.length === 0) {
                for (const entry of initialEntries) {
                    result.push({...entry, index: 0});
                }
            }
            return result;
        },
        /**
         * @param {import('translator').SequenceQuery[]} items
         * @returns {Promise<import('dictionary-database').TermEntry[]>}
         */
        async findTermsBySequenceBulk(items) {
            /** @type {import('dictionary-database').TermEntry[]} */
            const result = [];
            for (const [index, item] of items.entries()) {
                sequenceQueries.push(item);
                for (const entry of allEntries) {
                    if (entry.dictionary !== item.dictionary || entry.sequence !== item.query) { continue; }
                    result.push({...entry, index});
                }
            }
            return result;
        },
        /**
         * @param {import('dictionary-database').TermExactRequest[]} termList
         * @param {Map<string, unknown>} dictionaryMap
         * @returns {Promise<import('dictionary-database').TermEntry[]>}
         */
        async findTermsExactBulk(termList, dictionaryMap) {
            /** @type {import('dictionary-database').TermEntry[]} */
            const result = [];
            for (const [index, item] of termList.entries()) {
                for (const entry of allEntries) {
                    if (!dictionaryMap.has(entry.dictionary)) { continue; }
                    if (entry.term !== item.term || entry.reading !== item.reading) { continue; }
                    result.push({...entry, index});
                }
            }
            return result;
        },
        /**
         * @returns {Promise<import('dictionary-database').TermMeta[]>}
         */
        async findTermMetaBulk() {
            return [];
        },
        /**
         * @returns {Promise<import('dictionary-importer').Summary[]>}
         */
        async getDictionaryInfo() {
            const names = new Set(allEntries.map((entry) => entry.dictionary));
            return [...names].map((title) => /** @type {import('dictionary-importer').Summary} */ (/** @type {unknown} */ ({title, frequencyMode: 'rank'})));
        },
    }));
    return {database, sequenceQueries};
}

/**
 * @param {string[]} primaryDictionaries
 * @param {string} mainDictionary
 * @param {Array<{name: string, allowPrimarySearches?: boolean, allowSecondarySearches?: boolean}>} dictionaries
 * @returns {import('translation').FindTermsOptions}
 */
function createOptions(primaryDictionaries, mainDictionary, dictionaries) {
    /** @type {import('translation').TermEnabledDictionaryMap} */
    const enabledDictionaryMap = new Map();
    for (const [index, {name, allowPrimarySearches = false, allowSecondarySearches = false}] of dictionaries.entries()) {
        enabledDictionaryMap.set(name, {
            index,
            alias: name,
            allowPrimarySearches,
            allowSecondarySearches,
            partsOfSpeechFilter: true,
            useDeinflections: true,
        });
    }
    return {
        matchType: 'exact',
        deinflect: false,
        primaryReading: '',
        mainDictionary,
        primaryDictionaries,
        sortFrequencyDictionary: null,
        sortFrequencyDictionaryOrder: 'descending',
        removeNonJapaneseCharacters: false,
        textReplacements: [null],
        enabledDictionaryMap,
        excludeDictionaryDefinitions: null,
        searchResolution: 'word',
        language: 'en',
        useAllFrequencyDictionaries: false,
    };
}

/**
 * @param {import('../../ext/js/dictionary/dictionary-database.js').DictionaryDatabase} database
 * @returns {Translator}
 */
function createTranslator(database) {
    const translator = new Translator(database);
    translator.prepare();
    return translator;
}

/**
 * @param {import('../../ext/js/dictionary/dictionary-database.js').DictionaryDatabase} database
 * @param {import('translation').FindTermsOptions} options
 * @returns {Promise<import('dictionary').TermDictionaryEntry[]>}
 */
async function findMerged(database, options) {
    const translator = createTranslator(database);
    const {dictionaryEntries} = await translator.findTerms('merge', 'query', options);
    return dictionaryEntries;
}

/**
 * @param {import('dictionary').TermDictionaryEntry} entry
 * @returns {string[]}
 */
function getDefinitionDictionaries(entry) {
    return entry.definitions.map((definition) => definition.dictionary);
}

/**
 * @param {import('dictionary').TermDictionaryEntry} entry
 * @returns {string[]}
 */
function getHeadwordTerms(entry) {
    return entry.headwords.map((headword) => headword.term);
}

describe('Translator primary dictionary grouping', () => {
    test('groups sequences independently per primary dictionary', async () => {
        const initial = [
            createEntry(1, 'A', 'alpha', 1),
            createEntry(3, 'B', 'beta', 2),
        ];
        const all = [
            ...initial,
            createEntry(2, 'A', 'gamma', 1),
            createEntry(4, 'B', 'delta', 2),
        ];
        const {database} = createStubDatabase(initial, all);
        const options = createOptions(['A', 'B'], 'A', [
            {name: 'A', allowPrimarySearches: true},
            {name: 'B', allowPrimarySearches: true},
        ]);

        const entries = await findMerged(database, options);

        expect(entries).toHaveLength(2);
        const termSets = entries.map((entry) => getHeadwordTerms(entry).sort());
        expect(termSets).toContainEqual(['alpha', 'gamma']);
        expect(termSets).toContainEqual(['beta', 'delta']);
    });

    test('coalesces groups from different primary dictionaries on shared headword', async () => {
        const initial = [
            createEntry(1, 'A', 'alpha', 1),
            createEntry(3, 'B', 'beta', 2),
        ];
        const all = [
            ...initial,
            createEntry(2, 'A', 'shared', 1),
            createEntry(4, 'B', 'shared', 2),
        ];
        const {database} = createStubDatabase(initial, all);
        const options = createOptions(['A', 'B'], 'A', [
            {name: 'A', allowPrimarySearches: true},
            {name: 'B', allowPrimarySearches: true},
        ]);

        const entries = await findMerged(database, options);

        expect(entries).toHaveLength(1);
        expect(getHeadwordTerms(entries[0]).sort()).toStrictEqual(['alpha', 'beta', 'shared']);
        expect(getDefinitionDictionaries(entries[0]).sort()).toStrictEqual(['A', 'A', 'B', 'B']);
    });

    test('secondary dictionaries add exact definitions only', async () => {
        const initial = [createEntry(1, 'A', 'alpha', 1)];
        const all = [
            ...initial,
            createEntry(2, 'A', 'related', 1),
            createEntry(3, 'C', 'related', 5),
            createEntry(4, 'C', 'unrelated', 5),
        ];
        const {database, sequenceQueries} = createStubDatabase(initial, all);
        const options = createOptions(['A'], 'A', [
            {name: 'A', allowPrimarySearches: true},
            {name: 'C', allowSecondarySearches: true},
        ]);

        const entries = await findMerged(database, options);

        expect(entries).toHaveLength(1);
        expect(getHeadwordTerms(entries[0]).sort()).toStrictEqual(['alpha', 'related']);
        expect(getDefinitionDictionaries(entries[0]).sort()).toStrictEqual(['A', 'A', 'C']);
        expect(sequenceQueries.some((item) => item.dictionary === 'C')).toBe(false);
    });

    test('never expands sequence zero or negative sequences', async () => {
        const initial = [
            createEntry(1, 'A', 'zero', 0),
            createEntry(2, 'A', 'negative', -1),
        ];
        const all = [
            ...initial,
            createEntry(3, 'A', 'zero-extra', 0),
        ];
        const {database, sequenceQueries} = createStubDatabase(initial, all);
        const options = createOptions(['A'], 'A', [
            {name: 'A', allowPrimarySearches: true},
        ]);

        const entries = await findMerged(database, options);

        expect(sequenceQueries).toHaveLength(0);
        const terms = entries.flatMap((entry) => getHeadwordTerms(entry)).sort();
        expect(terms).toStrictEqual(['negative', 'zero']);
    });

    test('falls back to mainDictionary when no primary is selected', async () => {
        const initial = [createEntry(1, 'A', 'alpha', 1)];
        const all = [
            ...initial,
            createEntry(2, 'A', 'related', 1),
        ];
        const {database} = createStubDatabase(initial, all);
        const options = createOptions([], 'A', [
            {name: 'A'},
        ]);

        const entries = await findMerged(database, options);

        expect(entries).toHaveLength(1);
        expect(getHeadwordTerms(entries[0]).sort()).toStrictEqual(['alpha', 'related']);
    });

    test('degrades to headword grouping when no primary and mainDictionary is empty', async () => {
        const initial = [
            createEntry(1, 'A', 'word', 1),
            createEntry(2, 'B', 'word', 1),
            createEntry(3, 'A', 'other', 1),
        ];
        const all = [
            ...initial,
            createEntry(4, 'A', 'extra', 1),
        ];
        const {database, sequenceQueries} = createStubDatabase(initial, all);
        const options = createOptions([], '', [
            {name: 'A'},
            {name: 'B'},
        ]);

        const entries = await findMerged(database, options);

        expect(sequenceQueries).toHaveLength(0);
        expect(entries).toHaveLength(2);
        const grouped = entries.find((entry) => entry.headwords[0].term === 'word');
        expect(grouped).toBeDefined();
        expect(getDefinitionDictionaries(/** @type {import('dictionary').TermDictionaryEntry} */ (grouped)).sort()).toStrictEqual(['A', 'B']);
        const terms = entries.flatMap((entry) => getHeadwordTerms(entry)).sort();
        expect(terms).toStrictEqual(['other', 'word']);
    });

    test('caps transitive closure rounds', async () => {
        const dictionaries = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6'];
        const initial = [createEntry(1, 'D1', 'k0', 1)];
        /** @type {import('dictionary-database').TermEntry[]} */
        const all = [...initial];
        let nextId = 2;
        for (let i = 1; i < dictionaries.length; ++i) {
            const dictionary = dictionaries[i];
            const bridgeTerm = `k${i - 1}`;
            const nextTerm = `k${i}`;
            all.push(
                createEntry(nextId++, dictionary, bridgeTerm, 1),
                createEntry(nextId++, dictionary, nextTerm, 1),
            );
        }
        // D1 contributes its next term when its sequence is expanded.
        all.push(createEntry(nextId++, 'D1', 'k1', 1));
        const {database} = createStubDatabase(initial, all);
        const options = createOptions([...dictionaries], 'D1', [
            {name: 'D1', allowPrimarySearches: true, allowSecondarySearches: true},
            {name: 'D2', allowPrimarySearches: true, allowSecondarySearches: true},
            {name: 'D3', allowPrimarySearches: true, allowSecondarySearches: true},
            {name: 'D4', allowPrimarySearches: true, allowSecondarySearches: true},
            {name: 'D5', allowPrimarySearches: true, allowSecondarySearches: true},
            {name: 'D6', allowPrimarySearches: true, allowSecondarySearches: true},
        ]);

        const entries = await findMerged(database, options);

        const terms = entries.flatMap((entry) => getHeadwordTerms(entry));
        expect(terms).toContain('k4');
        expect(terms).not.toContain('k5');
    });
});
