/*
 * Copyright (C) 2024-2026  Yomitan Authors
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

import {ExtensionError} from '../core/extension-error.js';
import {log} from '../core/log.js';
import {DictionaryDatabase} from './dictionary-database.js';

export class DictionaryDatabaseWorkerHandler {
    constructor() {
        /** @type {DictionaryDatabase?} */
        this._dictionaryDatabase = null;
    }

    /**
     *
     */
    async prepare() {
        this._dictionaryDatabase = new DictionaryDatabase();
        const preparePromise = this._prepareDatabase(this._dictionaryDatabase);
        // Listen right away: a message that arrives before there is a listener is lost, and the creator of this worker
        // can send one as soon as it exists. Messages are handled once the database is ready.
        self.addEventListener('message', (/** @type {MessageEvent<import('dictionary-database-worker-handler').MessageToWorker>} */ event) => {
            void preparePromise.then(() => { this._onMessage(event); });
        }, false);
        self.addEventListener('messageerror', (event) => {
            const error = new ExtensionError('DictionaryDatabaseWorkerHandler: Error receiving message from main thread');
            error.data = event;
            log.error(error);
        });
        await preparePromise;
    }
    // Private

    /**
     * @param {DictionaryDatabase} dictionaryDatabase
     */
    async _prepareDatabase(dictionaryDatabase) {
        try {
            await dictionaryDatabase.prepare();
        } catch (e) {
            log.error(e);
        }
    }

    /**
     * @param {MessageEvent<import('dictionary-database-worker-handler').MessageToWorker>} event
     */
    _onMessage(event) {
        const {action} = event.data;
        switch (action) {
            case 'connectToDatabaseWorker':
                void this._dictionaryDatabase?.connectToDatabaseWorker(event.ports[0]);
                break;
            default:
                log.error(`Unknown action: ${action}`);
        }
    }
}
