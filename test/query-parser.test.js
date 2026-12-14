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

import {expect, vi} from 'vitest';
import {QueryParser} from '../ext/js/display/query-parser.js';
import {createDomTest} from './fixtures/dom-test.js';

const test = createDomTest('ext/search.html');

/**
 * @param {string} language
 * @returns {Promise<boolean>} The `useMecabParser` value sent to the backend.
 */
async function getUseMecabParser(language) {
    const parseText = vi.fn().mockResolvedValue([]);
    const queryParser = new QueryParser(
        /** @type {import('../ext/js/comm/api.js').API} */ (/** @type {unknown} */ ({parseText})),
        /** @type {import('../ext/js/dom/text-source-generator.js').TextSourceGenerator} */ ({}),
        () => ({optionsContext: {index: 0}, detail: {documentTitle: ''}}),
    );
    queryParser.setOptions({
        selectedParser: null,
        termSpacing: true,
        readingMode: 'hiragana',
        useInternalParser: true,
        useMecabParser: true,
        useAllFrequencyDictionaries: false,
        language,
        scanning: /** @type {import('text-scanner').Options} */ (/** @type {unknown} */ (null)),
    });
    await queryParser.setText('text');
    return parseText.mock.calls[0][4];
}

test('uses MeCab for Japanese', async ({window}) => {
    expect(window.document.querySelector('#query-parser-content')).not.toBeNull();
    expect(await getUseMecabParser('ja')).toBe(true);
});

test('does not use MeCab for non-Japanese languages', async ({window}) => {
    expect(window.document.querySelector('#query-parser-content')).not.toBeNull();
    expect(await getUseMecabParser('es')).toBe(false);
});
