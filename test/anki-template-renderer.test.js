/*
 * Copyright (C) 2023-2026  Yomitan Authors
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

import {describe} from 'vitest';
import {createAnkiTemplateRendererTest} from './fixtures/anki-template-renderer-test.js';

const test = await createAnkiTemplateRendererTest();

describe('AnkiTemplateRenderer', () => {
    /** @type {import('template-renderer').CompositeRenderData} */
    const data = {
        marker: 'test',
        commonData: {
            dictionaryEntry: {
                type: 'kanji',
                character: 'c',
                dictionary: 'dictionary',
                dictionaryIndex: 0,
                dictionaryAlias: 'dictionaryAlias',
                onyomi: [],
                kunyomi: [],
                tags: [],
                stats: {},
                definitions: [],
                frequencies: [],
            },
            resultOutputMode: 'split',
            cardFormat: {
                type: 'term',
                name: 'test',
                deck: 'deck',
                model: 'model',
                fields: {},
                icon: 'big-circle',
            },
            glossaryLayoutMode: 'default',
            compactTags: false,
            context: {
                url: 'http://localhost/',
                documentTitle: 'documentTitle',
                query: 'query',
                fullQuery: 'query.full',
                sentence: {
                    text: 'sentence.query.full',
                    offset: 9,
                },
            },
            media: void 0,
            dictionaryStylesMap: new Map(),
        },
    };
    const testCases = [
        {
            name: 'regexMatch 1',
            template: '{{#regexMatch "test" "gu"}}this is a test of regexMatch{{/regexMatch}}',
            result: 'test',
        },
        {
            name: 'regexMatch 2',
            template: '{{regexMatch "test" "gu" "this is a test of regexMatch"}}',
            result: 'test',
        },
        {
            name: 'regexMatch 3',
            template: '{{#if (regexMatch "test" "gu" "this is a test of regexMatch")}}true{{else}}false{{/if}}',
            result: 'true',
        },
        {
            name: 'regexReplace 1',
            template: '{{#regexReplace "test" "TEST" "gu"}}this is a test of regexReplace{{/regexReplace}}',
            result: 'this is a TEST of regexReplace',
        },
        {
            name: 'regexReplace 2',
            template: '{{regexReplace "test" "TEST" "gu" "this is a test of regexReplace"}}',
            result: 'this is a TEST of regexReplace',
        },
        {
            name: 'regexReplace 3',
            template: '{{#if (regexReplace "test" "" "gu" "test")}}true{{else}}false{{/if}}',
            result: 'false',
        },
    ];
    describe.each(testCases)('$name', ({template, result: expectedResult}) => {
        test('Test', ({expect, ankiTemplateRenderer}) => {
            const {result} = ankiTemplateRenderer.templateRenderer.render(template, data, 'ankiNote');
            expect(result).toEqual(expectedResult);
        });
    });

    test('formatGlossaryPlain separates glossary items with a single line break', ({expect, ankiTemplateRenderer}) => {
        /** @type {import('dictionary').TermDictionaryEntry} */
        const dictionaryEntry = {
            type: 'term',
            isPrimary: true,
            textProcessorRuleChainCandidates: [],
            inflectionRuleChainCandidates: [],
            score: 0,
            frequencyOrder: 0,
            dictionaryIndex: 0,
            dictionaryAlias: 'dictionaryAlias',
            sourceTermExactMatchCount: 1,
            matchPrimaryReading: false,
            maxOriginalTextLength: 1,
            headwords: [],
            definitions: [{
                index: 0,
                headwordIndices: [0],
                dictionary: 'dictionary',
                dictionaryIndex: 0,
                dictionaryAlias: 'dictionaryAlias',
                id: 0,
                score: 0,
                frequencyOrder: 0,
                sequences: [0],
                isPrimary: true,
                tags: [],
                entries: [{
                    type: 'structured-content',
                    content: {
                        tag: 'ul',
                        data: {content: 'glossary'},
                        content: [
                            {tag: 'li', content: 'first'},
                            {tag: 'li', content: 'second'},
                        ],
                    },
                }],
            }],
            pronunciations: [],
            frequencies: [],
        };
        const template = '{{#each definition.glossary}}{{{formatGlossaryPlain ../definition.dictionary .}}}{{/each}}';
        const termData = {...data, commonData: {...data.commonData, dictionaryEntry}};
        const {result} = ankiTemplateRenderer.templateRenderer.render(template, termData, 'ankiNote');
        expect(result).toEqual('first<br>second');
    });
});
