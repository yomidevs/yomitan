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

import fs from 'node:fs';
import path from 'node:path';
import {afterAll, beforeEach, describe, expect, test, vi} from 'vitest';
import {EventDispatcher} from '../ext/js/core/event-dispatcher.js';
import {HtmlTemplateCollection} from '../ext/js/dom/html-template-collection.js';
import {querySelectorNotNull} from '../ext/js/dom/query-selector.js';
import {TranslationTextReplacementsController} from '../ext/js/pages/settings/translation-text-replacements-controller.js';
import {setupDomTest} from './fixtures/dom-test.js';

const {window, teardown} = await setupDomTest('ext/settings.html');
const {document} = window;

const modalsHtml = fs.readFileSync(path.join(process.cwd(), 'ext/templates-modals.html'), 'utf8');
const settingsTemplatesHtml = fs.readFileSync(path.join(process.cwd(), 'ext/templates-settings.html'), 'utf8');

const domParser = new window.DOMParser();
const modalsDocument = domParser.parseFromString(modalsHtml, 'text/html');
const settingsTemplatesDocument = domParser.parseFromString(settingsTemplatesHtml, 'text/html');

const modalTemplates = new HtmlTemplateCollection();
modalTemplates.load(modalsDocument);
document.body.appendChild(modalTemplates.instantiateFragment('settings-modals'));

const settingsTemplates = new HtmlTemplateCollection();
settingsTemplates.load(settingsTemplatesDocument);

/**
 * Creates a minimal mock SettingsController backed by an in-memory options object.
 * @param {import('settings').TranslationTextReplacementGroup[][]} groups
 * @returns {{
 *   on: EventDispatcher<import('settings-controller').Events>['on'],
 *   trigger: EventDispatcher<import('settings-controller').Events>['trigger'],
 *   getOptions: () => Promise<{translation: {textReplacements: {searchOriginal: boolean, groups: import('settings').TranslationTextReplacementGroup[][]}}}>,
 *   getOptionsContext: () => {depth: number, url: string},
 *   instantiateTemplate: (name: string) => Element,
 *   modifyProfileSettings: import('vitest').Mock,
 *   options: {translation: {textReplacements: {searchOriginal: boolean, groups: import('settings').TranslationTextReplacementGroup[][]}}},
 * }}
 */
function createMockSettingsController(groups) {
    const dispatcher = new EventDispatcher();
    const options = {
        translation: {
            textReplacements: {
                searchOriginal: true,
                groups,
            },
        },
    };
    const modifyProfileSettings = vi.fn(async (/** @type {import('settings-modifications').Modification[]} */ modifications) => {
        for (const mod of modifications) {
            if (mod.action !== 'splice') { continue; }
            if (mod.path === 'translation.textReplacements.groups') {
                const items = /** @type {import('settings').TranslationTextReplacementGroup[][]} */ (mod.items);
                options.translation.textReplacements.groups.splice(mod.start, mod.deleteCount, ...items);
            } else {
                const match = /^translation\.textReplacements\.groups\[(\d+)\]$/.exec(mod.path);
                if (match !== null) {
                    const groupIndex = Number.parseInt(match[1], 10);
                    const items = /** @type {import('settings').TranslationTextReplacementGroup[]} */ (mod.items);
                    options.translation.textReplacements.groups[groupIndex].splice(mod.start, mod.deleteCount, ...items);
                }
            }
        }
    });

    return {
        on: dispatcher.on.bind(dispatcher),
        trigger: dispatcher.trigger.bind(dispatcher),
        getOptions: async () => options,
        getOptionsContext: () => ({depth: 0, url: ''}),
        /**
         * @param {string} name
         * @returns {Element}
         */
        instantiateTemplate: (name) => settingsTemplates.instantiate(name),
        modifyProfileSettings,
        options,
    };
}

describe('TranslationTextReplacementsController', () => {
    beforeEach(() => {
        querySelectorNotNull(document, '#translation-text-replacement-list').replaceChildren();
    });

    afterAll(() => {
        teardown(global);
    });

    test('renders all text replacement groups with matching setting paths', async () => {
        const settingsController = createMockSettingsController([
            [
                {pattern: 'ゐ', ignoreCase: false, replacement: 'い'},
                {pattern: 'ゑ', ignoreCase: false, replacement: 'え'},
            ],
            [
                {pattern: 'あう', ignoreCase: false, replacement: 'おう'},
            ],
        ]);

        const controller = new TranslationTextReplacementsController(/** @type {import('../ext/js/pages/settings/settings-controller.js').SettingsController} */ (/** @type {unknown} */ (settingsController)));
        await controller.prepare();

        const groupNodes = document.querySelectorAll('.translation-text-replacement-group');
        expect(groupNodes).toHaveLength(2);
        expect(querySelectorNotNull(groupNodes[0], '.translation-text-replacement-group-title').textContent).toBe('Group 1');
        expect(querySelectorNotNull(groupNodes[1], '.translation-text-replacement-group-title').textContent).toBe('Group 2');

        const patternInputs = [...document.querySelectorAll('.translation-text-replacement-pattern')];
        expect(patternInputs.map((el) => /** @type {HTMLElement} */ (el).dataset.setting)).toEqual([
            'translation.textReplacements.groups[0][0].pattern',
            'translation.textReplacements.groups[0][1].pattern',
            'translation.textReplacements.groups[1][0].pattern',
        ]);
    });

    test('adds and deletes entries within the targeted group', async () => {
        const settingsController = createMockSettingsController([
            [{pattern: 'ゐ', ignoreCase: false, replacement: 'い'}],
            [{pattern: 'あう', ignoreCase: false, replacement: 'おう'}],
        ]);

        const controller = new TranslationTextReplacementsController(/** @type {import('../ext/js/pages/settings/settings-controller.js').SettingsController} */ (/** @type {unknown} */ (settingsController)));
        await controller.prepare();

        await controller.addEntry(1);
        expect(settingsController.options.translation.textReplacements.groups[1]).toHaveLength(2);
        expect(settingsController.modifyProfileSettings).toHaveBeenLastCalledWith([
            {
                action: 'splice',
                path: 'translation.textReplacements.groups[1]',
                start: 1,
                deleteCount: 0,
                items: [{pattern: '', ignoreCase: false, replacement: ''}],
            },
        ]);

        const deletedEntry = await controller.deleteEntry(1, 0);
        expect(deletedEntry).toBe(true);
        expect(settingsController.options.translation.textReplacements.groups[1]).toHaveLength(1);

        // Deleting the last entry in a group removes the group itself
        const deletedGroup = await controller.deleteEntry(1, 0);
        expect(deletedGroup).toBe(true);
        expect(settingsController.options.translation.textReplacements.groups).toHaveLength(1);
        expect(document.querySelectorAll('.translation-text-replacement-group')).toHaveLength(1);
    });
});
