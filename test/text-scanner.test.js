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

import {describe, expect, vi} from 'vitest';
import {TextSourceRange} from '../ext/js/dom/text-source-range.js';
import {TextScanner} from '../ext/js/language/text-scanner.js';
import {createDomTest} from './fixtures/dom-test.js';

const test = createDomTest();

/**
 * @param {import('jsdom').DOMWindow} window
 * @param {boolean} scanOnDoubleClick
 * @returns {TextScanner}
 */
function createScanner(window, scanOnDoubleClick) {
    const scanner = new TextScanner({
        api: /** @type {import('../ext/js/comm/api.js').API} */ ({}),
        node: window.document.body,
        getSearchContext: () => ({optionsContext: {index: 0}, detail: {documentTitle: ''}}),
        textSourceGenerator: /** @type {import('../ext/js/dom/text-source-generator.js').TextSourceGenerator} */ ({}),
        browser: null,
        searchTerms: true,
    });
    scanner.setOptions({inputs: [], scanOnDoubleClick});
    scanner.setEnabled(true);
    scanner.prepare();
    return scanner;
}

test('scans on double-click when enabled', ({window}) => {
    const scanner = createScanner(window, true);
    const searchAt = vi.spyOn(scanner, '_searchAt').mockResolvedValue();

    window.document.body.dispatchEvent(new window.MouseEvent('dblclick', {
        bubbles: true,
        clientX: 11,
        clientY: 22,
    }));

    expect(searchAt).toHaveBeenCalledTimes(1);
    expect(searchAt).toHaveBeenCalledWith(11, 22, expect.objectContaining({
        eventType: 'click',
        input: null,
        detail: {focus: true, restoreSelection: false},
    }));
    scanner.setEnabled(false);
});

test('does not scan on double-click when disabled', ({window}) => {
    const scanner = createScanner(window, false);
    const searchAt = vi.spyOn(scanner, '_searchAt').mockResolvedValue();

    window.document.body.dispatchEvent(new window.MouseEvent('dblclick', {bubbles: true}));

    expect(searchAt).not.toHaveBeenCalled();
    scanner.setEnabled(false);
});

test('does not treat a single click as a double-click', ({window}) => {
    const scanner = createScanner(window, true);
    const searchAt = vi.spyOn(scanner, '_searchAt').mockResolvedValue();

    window.document.body.dispatchEvent(new window.MouseEvent('click', {bubbles: true}));

    expect(searchAt).not.toHaveBeenCalled();
    scanner.setEnabled(false);
});

describe('scan resolution', () => {
    const word = {language: 'en', scanResolution: 'word'};
    const character = {language: 'en', scanResolution: 'character'};

    /**
     * @param {import('jsdom').DOMWindow} window
     * @param {string|undefined} scanResolution
     * @param {(optionsContext: import('settings').OptionsContext) => {language: string, scanResolution: string}} getProfile
     * @returns {{scanner: TextScanner, scan: (offset: number, ctrlKey?: boolean) => Promise<void>, getTextSource: (offset: number) => TextSourceRange, getSearchContext: import('vitest').Mock, optionsGet: import('vitest').Mock, termsFind: import('vitest').Mock}}
     */
    function setupScanner(window, scanResolution, getProfile) {
        const {document} = window;
        document.body.textContent = 'one heartless word';
        const node = /** @type {Text} */ (document.body.firstChild);
        /**
         * @param {number} offset
         * @returns {TextSourceRange}
         */
        const getTextSource = (offset) => {
            const range = document.createRange();
            range.setStart(node, offset);
            range.setEnd(node, offset + 1);
            return TextSourceRange.create(range);
        };
        const getSearchContext = vi.fn(() => ({optionsContext: {depth: 0, url: window.location.href}, detail: {documentTitle: ''}}));
        const optionsGet = vi.fn(async (/** @type {import('settings').OptionsContext} */ optionsContext) => {
            const profile = getProfile(optionsContext);
            return {general: {language: profile.language}, scanning: {scanResolution: profile.scanResolution}};
        });
        const termsFind = vi.fn(async (/** @type {string} */ text) => ({dictionaryEntries: [{}], originalTextLength: text.length}));
        const scanner = new TextScanner({
            api: /** @type {import('../ext/js/comm/api.js').API} */ (/** @type {unknown} */ ({optionsGet, termsFind})),
            node: document.body,
            getSearchContext,
            textSourceGenerator: /** @type {import('../ext/js/dom/text-source-generator.js').TextSourceGenerator} */ (/** @type {unknown} */ ({
                getRangeFromPoint: getTextSource,
                extractSentence: () => ({text: '', offset: 0}),
            })),
            browser: null,
            searchTerms: true,
        });
        scanner.language = 'en';
        scanner.setOptions({inputs: [], scanOnDoubleClick: true, scanLength: 20, scanResolution});
        scanner.setEnabled(true);
        scanner.prepare();
        /**
         * @param {number} offset
         * @param {boolean} ctrlKey
         */
        const scan = async (offset, ctrlKey = false) => {
            const searchAt = vi.spyOn(scanner, '_searchAt');
            document.body.dispatchEvent(new window.MouseEvent('dblclick', {bubbles: true, clientX: offset, ctrlKey}));
            await searchAt.mock.results[0].value;
            searchAt.mockRestore();
        };
        return {scanner, scan, getTextSource, getSearchContext, optionsGet, termsFind};
    }

    test.for([
        {name: 'word to character', base: word, ctrl: character, expected: ['heartless word', 'less word']},
        {name: 'character to word', base: character, ctrl: word, expected: ['less word', 'heartless word']},
        {name: 'word to excluded language', base: word, ctrl: {...word, language: 'ja'}, expected: ['heartless word', 'less word']},
    ])('uses the profile activated by the modifier key: $name', async ({base, ctrl, expected}, {window}) => {
        const {scanner, scan, termsFind} = setupScanner(window, base.scanResolution, ({modifierKeys}) => (modifierKeys?.includes('ctrl') ? ctrl : base));
        await scan(9);
        await scan(9, true);
        expect(termsFind.mock.calls.map(([text]) => text)).toStrictEqual(expected);
        scanner.setEnabled(false);
    });

    test('does not repeat the lookup within the same word', async ({window}) => {
        const {scanner, scan, optionsGet, termsFind} = setupScanner(window, 'word', () => word);
        await scan(9);
        await scan(6);
        await scan(4);
        expect(termsFind).toHaveBeenCalledTimes(1);
        expect(optionsGet).toHaveBeenCalledTimes(1);
        scanner.setEnabled(false);
    });

    test('uses the new scan resolution after the options are updated', async ({window}) => {
        let profile = word;
        const {scanner, scan, termsFind} = setupScanner(window, 'word', () => profile);
        await scan(9);
        profile = character;
        scanner.setOptions({scanResolution: 'character'});
        await scan(9);
        expect(termsFind.mock.calls.map(([text]) => text)).toStrictEqual(['heartless word', 'less word']);
        scanner.setEnabled(false);
    });

    test('uses the profile for the current URL after in-page navigation', async ({window}) => {
        const {scanner, scan, termsFind} = setupScanner(window, 'word', ({url}) => (url?.endsWith('#character') ? character : word));
        await scan(9);
        await scan(15);
        window.location.hash = 'character';
        await scan(9);
        expect(termsFind.mock.calls.map(([text]) => text)).toStrictEqual(['heartless word', 'word', 'less word']);
        scanner.setEnabled(false);
    });

    test('does not repeat the lookup within the same word when a modifier key is first pressed', async ({window}) => {
        const {scanner, scan, optionsGet, termsFind} = setupScanner(window, 'word', () => word);
        await scan(9);
        await scan(6, true);
        await scan(4, true);
        expect(termsFind).toHaveBeenCalledTimes(1);
        expect(optionsGet).toHaveBeenCalledTimes(2);
        scanner.setEnabled(false);
    });

    test.for([
        {name: 'expansion is disallowed', scanResolution: 'word', disallowExpandStartOffset: true},
        {name: 'the scanner has no scan resolution', scanResolution: void 0, disallowExpandStartOffset: false},
    ])('does not expand the start offset when $name', async ({scanResolution, disallowExpandStartOffset}, {window}) => {
        const {scanner, getTextSource, getSearchContext, optionsGet, termsFind} = setupScanner(window, scanResolution, () => word);
        await scanner.search(getTextSource(9), null, false, disallowExpandStartOffset);
        await scanner.search(getTextSource(9), null, false, disallowExpandStartOffset);
        expect(termsFind.mock.calls.map(([text]) => text)).toStrictEqual(['less word']);
        expect(getSearchContext).toHaveBeenCalledTimes(1);
        expect(optionsGet).not.toHaveBeenCalled();
        scanner.setEnabled(false);
    });
});
