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

import {expect, vi} from 'vitest';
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
