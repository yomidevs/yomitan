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

import {afterAll, describe, expect, test, vi} from 'vitest';
import {ScrollElement} from '../ext/js/dom/scroll-element.js';
import {setupDomTest} from './fixtures/dom-test.js';

const {window, teardown} = await setupDomTest();
const {document} = window;

describe('ScrollElement', () => {
    afterAll(() => teardown(global));

    test('scrolls element node when provided', () => {
        const element = document.createElement('div');
        Object.defineProperty(element, 'clientHeight', {value: 300, configurable: true});
        Object.defineProperty(element, 'scrollHeight', {value: 1200, configurable: true});
        const expectedRect = /** @type {DOMRect} */ ({left: 0, top: 10, right: 400, bottom: 310, width: 400, height: 300, x: 0, y: 10, toJSON: () => ({})});
        vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(expectedRect);

        const scroll = new ScrollElement(element);
        scroll.to(15, 250);
        expect(scroll.x).toBe(15);
        expect(scroll.y).toBe(250);

        scroll.toY(100);
        expect(scroll.x).toBe(15);
        expect(scroll.y).toBe(100);

        scroll.toX(0);
        expect(scroll.x).toBe(0);
        expect(scroll.y).toBe(100);

        expect(scroll.clientHeight).toBe(300);
        expect(scroll.scrollHeight).toBe(1200);
        expect(scroll.getRect()).toBe(expectedRect);
    });

    test('scrolls window when node is null', () => {
        const scrollSpy = vi.spyOn(window, 'scroll').mockImplementation((x, y) => {
            if (typeof x === 'number') {
                Object.defineProperty(window, 'scrollX', {value: x, configurable: true});
            }
            if (typeof y === 'number') {
                Object.defineProperty(window, 'scrollY', {value: y, configurable: true});
            }
        });
        Object.defineProperty(window, 'innerWidth', {value: 390, configurable: true});
        Object.defineProperty(window, 'innerHeight', {value: 844, configurable: true});
        Object.defineProperty(document.documentElement, 'scrollHeight', {value: 2000, configurable: true});

        const origDOMRect = globalThis.DOMRect;
        if (typeof globalThis.DOMRect === 'undefined') {
            globalThis.DOMRect = /** @type {typeof DOMRect} */ (class {
                /**
                 * @param {number} x
                 * @param {number} y
                 * @param {number} width
                 * @param {number} height
                 */
                constructor(x = 0, y = 0, width = 0, height = 0) {
                    /** @type {number} */
                    this.x = x;
                    /** @type {number} */
                    this.y = y;
                    /** @type {number} */
                    this.left = x;
                    /** @type {number} */
                    this.top = y;
                    /** @type {number} */
                    this.width = width;
                    /** @type {number} */
                    this.height = height;
                    /** @type {number} */
                    this.right = x + width;
                    /** @type {number} */
                    this.bottom = y + height;
                }
            });
        }

        try {
            const scroll = new ScrollElement(null);
            scroll.to(10, 400);
            expect(scrollSpy).toHaveBeenCalledWith(10, 400);
            expect(scroll.x).toBe(10);
            expect(scroll.y).toBe(400);

            scroll.toY(0);
            expect(scrollSpy).toHaveBeenCalledWith(10, 0);
            expect(scroll.y).toBe(0);

            expect(scroll.clientHeight).toBe(844);
            expect(scroll.scrollHeight).toBe(2000);

            const rect = scroll.getRect();
            expect(rect.left).toBe(0);
            expect(rect.top).toBe(0);
            expect(rect.width).toBe(390);
            expect(rect.height).toBe(844);
        } finally {
            globalThis.DOMRect = origDOMRect;
            scrollSpy.mockRestore();
        }
    });
});
