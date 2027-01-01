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
import {createDomTest} from './fixtures/dom-test.js';

vi.stubGlobal('chrome', {runtime: {getURL: (/** @type {string} */ path) => path}});

const {ProfileController} = await import('../ext/js/pages/settings/profile-controller.js');

const test = createDomTest('ext/templates-modals.html');

/**
 * Creates a controller whose cached profiles were loaded before `maxResults` was changed to 64.
 * @param {import('jsdom').DOMWindow} window
 * @returns {{controller: import('../ext/js/pages/settings/profile-controller.js').ProfileController, modifyGlobalSettings: import('vitest').Mock}}
 */
function createStaleController({document}) {
    for (const template of document.querySelectorAll('template')) { document.body.append(template.content); }
    for (const [tagName, id] of [['select', 'profile-active-select'], ['div', 'popup-menus']]) {
        const node = document.createElement(tagName);
        node.id = id;
        document.body.append(node);
    }

    const createProfiles = (/** @type {number} */ maxResults) => ['A', 'B'].map((name, i) => ({
        id: name,
        name,
        conditionGroups: [],
        options: {general: {maxResults: i === 0 ? maxResults : 8}},
    }));

    const modifyGlobalSettings = vi.fn();
    const settingsController = {
        profileIndex: 0,
        getOptionsFull: async () => ({profiles: createProfiles(64), profileCurrent: 0}),
        modifyGlobalSettings,
        refresh: async () => {},
    };
    // @ts-expect-error - Only the members that are used are provided
    const controller = new ProfileController(settingsController, {});
    // @ts-expect-error - Partial options
    // eslint-disable-next-line no-underscore-dangle
    controller._profiles = createProfiles(32);
    return {controller, modifyGlobalSettings};
}

describe('ProfileController', () => {
    test('duplicateProfile uses the current settings', async ({window}) => {
        const {controller, modifyGlobalSettings} = createStaleController(window);
        await controller.duplicateProfile(0);
        expect(modifyGlobalSettings).toHaveBeenCalledWith([expect.objectContaining({
            action: 'splice',
            start: 2,
            items: [expect.objectContaining({name: 'A (Copy)', options: {general: {maxResults: 64}}})],
        })]);
    });

    test('copyProfile uses the current settings', async ({window}) => {
        const {controller, modifyGlobalSettings} = createStaleController(window);
        await controller.copyProfile(0, 1);
        expect(modifyGlobalSettings).toHaveBeenCalledWith([{
            action: 'set',
            path: 'profiles[1].options',
            value: {general: {maxResults: 64}},
        }]);
    });

    test('copyProfile keeps its destination when the profiles are reordered', async ({window}) => {
        const {controller, modifyGlobalSettings} = createStaleController(window);
        const promise = controller.copyProfile(0, 1);
        // eslint-disable-next-line no-underscore-dangle
        controller._profiles.reverse();
        await promise;
        expect(modifyGlobalSettings).toHaveBeenCalledWith([expect.objectContaining({path: 'profiles[0].options'})]);
    });
});
