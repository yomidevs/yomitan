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

import {describe, expect, test, vi} from 'vitest';
import {Backend} from '../ext/js/background/backend.js';

/**
 * @param {number[][]} duplicateNoteIds
 * @param {number[]} [deletedNoteIds]
 * @returns {{anki: {findNoteIds: import('vitest').Mock, notesInfo: import('vitest').Mock, cardsInfo: import('vitest').Mock}, notes: import('anki').Note[], run: (fetchAdditionalInfo: boolean) => Promise<import('anki').NoteInfoWrapper[]>}}
 */
function createContext(duplicateNoteIds, deletedNoteIds = []) {
    const anki = {
        findNoteIds: vi.fn(async () => duplicateNoteIds),
        notesInfo: vi.fn(async (/** @type {number[]} */ ids) => ids.filter((noteId) => !deletedNoteIds.includes(noteId)).map((noteId) => ({noteId, cards: [noteId * 10], cardsInfo: []}))),
        cardsInfo: vi.fn(async (/** @type {number[]} */ ids) => ids.map((cardId) => ({cardId, noteId: cardId / 10}))),
    };
    const notes = /** @type {import('anki').Note[]} */ (/** @type {unknown} */ (duplicateNoteIds.map((_, i) => ({
        fields: {Front: `front${i}`},
        deckName: 'deck',
        modelName: 'model',
    }))));
    const context = {
        _anki: anki,
        partitionAddibleNotes: async () => notes.map((note) => ({note, isDuplicate: true})),
        // eslint-disable-next-line no-underscore-dangle, @typescript-eslint/unbound-method
        _notesCardsInfo: Backend.prototype._notesCardsInfo,
    };
    return {
        anki,
        notes,
        // eslint-disable-next-line no-underscore-dangle
        run: async (fetchAdditionalInfo) => await Backend.prototype._onApiGetAnkiNoteInfo.call(context, {notes, fetchAdditionalInfo}, /** @type {*} */ ({})),
    };
}

describe('Backend._onApiGetAnkiNoteInfo', () => {
    test('requests notesInfo and cardsInfo once for several duplicates', async () => {
        const {anki, run} = createContext([[1, 2], [3], [2, 4]]);
        const results = await run(true);
        expect(anki.notesInfo).toHaveBeenCalledTimes(1);
        expect(anki.cardsInfo).toHaveBeenCalledTimes(1);
        expect(results.map(({noteIds}) => noteIds)).toStrictEqual([[1, 2], [3], [2, 4]]);
        expect(results.map(({noteInfos}) => (noteInfos ?? []).map((info) => info?.noteId))).toStrictEqual([[1, 2], [3], [2, 4]]);
        expect(results[2].noteInfos?.[0]?.cardsInfo).toStrictEqual([{cardId: 20, noteId: 2}]);
    });

    test('requests notesInfo and cardsInfo once for one duplicate', async () => {
        const {anki, run} = createContext([[7]]);
        const results = await run(true);
        expect(anki.notesInfo).toHaveBeenCalledTimes(1);
        expect(anki.cardsInfo).toHaveBeenCalledTimes(1);
        expect(results[0].noteInfos).toStrictEqual([{noteId: 7, cards: [70], cardsInfo: [{cardId: 70, noteId: 7}]}]);
    });

    test('does not request note details without duplicates or when not asked', async () => {
        const none = createContext([]);
        expect(await none.run(true)).toStrictEqual([]);
        const unasked = createContext([[1]]);
        const results = await unasked.run(false);
        expect(results[0].noteInfos).toStrictEqual([]);
        expect(none.anki.notesInfo).not.toHaveBeenCalled();
        expect(unasked.anki.notesInfo).not.toHaveBeenCalled();
    });

    test('keeps an empty duplicate result as the invalid note id', async () => {
        const {anki, run} = createContext([[], [5]]);
        const results = await run(true);
        expect(anki.notesInfo).toHaveBeenCalledTimes(1);
        expect(results[0].noteIds).toStrictEqual([-1]);
        expect(results[0].noteInfos).toStrictEqual([]);
        expect((results[1].noteInfos ?? []).map((info) => info?.noteId)).toStrictEqual([5]);
    });

    test('keeps note info on the right duplicate when a note was deleted before notesInfo', async () => {
        const {anki, run} = createContext([[9], [3]], [9]);
        const results = await run(true);
        expect(anki.notesInfo).toHaveBeenCalledTimes(1);
        expect(results[0].noteIds).toStrictEqual([9]);
        expect(results[0].noteInfos).toStrictEqual([]);
        expect(results[1].noteInfos).toStrictEqual([{noteId: 3, cards: [30], cardsInfo: [{cardId: 30, noteId: 3}]}]);
    });
});
