/*
 * Copyright (C) 2025-2026  Yomitan Authors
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

import {parseHTML} from '../../lib/linkedom.js';
import {OffscreenProxy} from '../background/offscreen-proxy.js';
import {RequestBuilder} from '../background/request-builder.js';
import {invokeApiMapHandler} from '../core/api-map.js';
import {EventListenerCollection} from '../core/event-listener-collection.js';
import {ExtensionError} from '../core/extension-error.js';
import {parseJson, readResponseJson} from '../core/json.js';
import {log} from '../core/log.js';
import {toError} from '../core/to-error.js';
import {createFuriganaHtml, createFuriganaPlain} from '../data/anki-note-builder.js';
import {getDynamicTemplates} from '../data/anki-template-util.js';
import {mediaFileNameHashOrTimestamp} from '../data/anki-util.js';
import {getLanguageSummaries} from '../language/languages.js';
import {AudioDownloader} from '../media/audio-downloader.js';
import {getFileExtensionFromAudioMediaType, getFileExtensionFromImageMediaType} from '../media/media-util.js';
import {getDictionaryEntryMedia} from '../pages/settings/anki-deck-generator-controller.js';
import {AnkiTemplateRenderer} from '../templates/anki-template-renderer.js';

/**
 * The general options returned by `displayOptions`, used by Yomitan to show lookup results.
 * Only options potentially relevant to clients for display purposes are returned.
 * @type {import('yomitan-api.js').displayGeneralOptionsKey[]}
 */
const DISPLAY_GENERAL_OPTIONS = [
    'language',
    'resultOutputMode',
    'glossaryLayoutMode',
    'compactTags',
    'averageFrequency',
    'frequencyDisplayMode',
    'termDisplayMode',
    'showPitchAccentDownstepNotation',
    'showPitchAccentPositionNotation',
    'showPitchAccentGraph',
    'popupDisplayMode',
    'popupTheme',
    'popupOuterTheme',
    'fontFamily',
    'fontSize',
    'lineHeight',
    'popupScalingFactor',
    'customPopupCss',
    'customPopupOuterCss',
    'popupCurrentIndicatorMode',
    'popupActionBarVisibility',
    'popupActionBarLocation',
];

/** */
export class YomitanApi {
    /**
     * @param {import('api').ApiMap} apiMap
     * @param {OffscreenProxy?} offscreen
     * @param {() => import('yomitan-api.js').apiPort} createPort
     */
    constructor(apiMap, offscreen, createPort) {
        /** @type {?import('yomitan-api.js').apiPort} */
        this._port = null;
        /** @type {() => import('yomitan-api.js').apiPort} */
        this._createPort = createPort;
        /** @type {EventListenerCollection} */
        this._eventListeners = new EventListenerCollection();
        /** @type {number} */
        this._timeout = 5000;
        /** @type {number} */
        this._version = 1;
        /** @type {?number} */
        this._remoteVersion = null;
        /** @type {boolean} */
        this._enabled = false;
        /** @type {?Promise<void>} */
        this._setupPortPromise = null;
        /** @type {import('api').ApiMap} */
        this._apiMap = apiMap;
        /** @type {RequestBuilder} */
        this._requestBuilder = new RequestBuilder();
        /** @type {AudioDownloader} */
        this._audioDownloader = new AudioDownloader(this._requestBuilder);
        /** @type {OffscreenProxy?} */
        this._offscreen = offscreen;
    }

    /**
     * @returns {boolean}
     */
    isEnabled() {
        return this._enabled;
    }

    /**
     * @param {boolean} enabled
     */
    async setEnabled(enabled) {
        this._enabled = !!enabled;
        if (!this._enabled && this._port !== null) {
            this._clearPort();
        }
        if (this._enabled) {
            await this.startApiServer();
        }
    }

    /** */
    disconnect() {
        if (this._port !== null) {
            this._clearPort();
        }
    }

    /**
     * @returns {boolean}
     */
    isConnected() {
        return (this._port !== null);
    }

    /**
     * @returns {number}
     */
    getLocalVersion() {
        return this._version;
    }

    /**
     * @param {string} url
     * @returns {Promise<?number>}
     */
    async getRemoteVersion(url) {
        if (this._port === null) {
            await this.startApiServer();
        }
        await this._updateRemoteVersion(url);
        return this._remoteVersion;
    }

    /**
     * @returns {Promise<boolean>}
     */
    async startApiServer() {
        try {
            await this._setupPortWrapper();
            return true;
        } catch (e) {
            log.error(e);
            return false;
        }
    }

    // Private

    /**
     * @param {unknown} message
     * @param {chrome.runtime.Port} port
     */
    async _onMessage(message, port) {
        if (typeof message !== 'object' || message === null) { return; }

        const {action, params, body, requestId} = /** @type {import('core').SerializableObject} */ (message);
        if (typeof action !== 'string' || typeof params !== 'object' || typeof body !== 'string' || (typeof requestId !== 'undefined' && typeof requestId !== 'string')) {
            port.postMessage({action, params, body, data: 'null', requestId, responseStatusCode: 400});
            return;
        }

        const optionsFull = await this._invoke('optionsGetFull', void 0);

        try {
            /** @type {?object} */
            const parsedBody = body.length > 0 ? parseJson(body) : {};
            if (parsedBody === null) {
                throw new Error('Invalid request body');
            }

            let result = null;
            let statusCode = 200;
            switch (action) {
                case 'yomitanVersion': {
                    const {version} = chrome.runtime.getManifest();
                    result = {version: version};
                    break;
                }
                case 'termEntries': {
                    /** @type {import('yomitan-api.js').termEntriesInput} */
                    // @ts-expect-error - Allow this to error
                    const {term, profileIndex} = parsedBody;
                    const resolvedProfileIndex = this._resolveProfileIndex(profileIndex, optionsFull);
                    if (typeof term === 'string') {
                        const invokeParams = {
                            text: term,
                            details: {},
                            optionsContext: {index: resolvedProfileIndex},
                        };
                        result = {...await this._invoke('termsFind', invokeParams), index: 0};
                    } else if (Array.isArray(term)) {
                        result = await Promise.all(term.map(async (text, index) => {
                            const invokeParams = {
                                text,
                                details: {},
                                optionsContext: {index: resolvedProfileIndex},
                            };
                            return {
                                ...(await this._invoke('termsFind', invokeParams)),
                                index,
                            };
                        }));
                    } else {
                        throw new Error('Invalid input for termEntries, expected "term" to be a string or a string array but got ' + typeof term);
                    }
                    break;
                }
                case 'kanjiEntries': {
                    /** @type {import('yomitan-api.js').kanjiEntriesInput} */
                    // @ts-expect-error - Allow this to error
                    const {character, profileIndex} = parsedBody;
                    const resolvedProfileIndex = this._resolveProfileIndex(profileIndex, optionsFull);
                    const invokeParams = {
                        text: character,
                        details: {},
                        optionsContext: {index: resolvedProfileIndex},
                    };
                    result = await this._invoke(
                        'kanjiFind',
                        invokeParams,
                    );
                    break;
                }
                case 'ankiFields': {
                    /** @type {import('yomitan-api.js').ankiFieldsInput} */
                    // @ts-expect-error - Allow this to error
                    const {text, type, markers, maxEntries, includeMedia, profileIndex} = parsedBody;
                    const resolvedProfileIndex = this._resolveProfileIndex(profileIndex, optionsFull);
                    const includeAudioMedia = includeMedia && markers.includes('audio');

                    const profileOptions = optionsFull.profiles[resolvedProfileIndex].options;

                    const ankiTemplate = await this._getAnkiTemplate(profileOptions);
                    let dictionaryEntries = await this._getDictionaryEntries(text, type, resolvedProfileIndex);
                    if (maxEntries > 0) {
                        dictionaryEntries = dictionaryEntries.slice(0, maxEntries);
                    }

                    // @ts-expect-error - `parseHTML` can return `null` but this input has been validated to not be `null`
                    const domlessDocument = parseHTML('').document;
                    // @ts-expect-error - `parseHTML` can return `null` but this input has been validated to not be `null`
                    const domlessWindow = parseHTML('').window;

                    const dictionaryMedia = includeMedia ? await this._fetchDictionaryMedia(dictionaryEntries) : [];
                    const audioMedia = includeAudioMedia ? await this._fetchAudio(dictionaryEntries, profileOptions) : [];
                    const commonDatas = await this._createCommonDatas(text, dictionaryEntries, dictionaryMedia, audioMedia, profileOptions, domlessDocument);
                    const ankiTemplateRenderer = new AnkiTemplateRenderer(domlessDocument, domlessWindow);
                    await ankiTemplateRenderer.prepare();
                    const templateRenderer = ankiTemplateRenderer.templateRenderer;

                    /** @type {Array<Record<string, string>>} */
                    const ankiFieldsResults = [];
                    for (const commonData of commonDatas) {
                        /** @type {Record<string, string>} */
                        const ankiFieldsResult = {};
                        for (const marker of markers) {
                            const templateResult = templateRenderer.render(ankiTemplate, {marker: marker, commonData: commonData}, 'ankiNote');
                            ankiFieldsResult[marker] = templateResult.result;
                        }
                        ankiFieldsResults.push(ankiFieldsResult);
                    }
                    result = {
                        fields: ankiFieldsResults,
                        dictionaryMedia: dictionaryMedia,
                        audioMedia: audioMedia,
                    };
                    break;
                }
                case 'tokenize': {
                    /** @type {import('yomitan-api.js').tokenizeInput} */
                    // @ts-expect-error - Allow this to error
                    const {text, scanLength, parser, profileIndex} = parsedBody;
                    const resolvedProfileIndex = this._resolveProfileIndex(profileIndex, optionsFull);
                    if (typeof text !== 'string' && !Array.isArray(text)) {
                        throw new Error('Invalid input for tokenize, expected "text" to be a string or a string array but got ' + typeof text);
                    }
                    if (typeof scanLength !== 'number') {
                        throw new Error('Invalid input for tokenize, expected "scanLength" to be a number but got ' + typeof scanLength);
                    }
                    const invokeParams = {
                        text: text,
                        optionsContext: {index: resolvedProfileIndex},
                        scanLength: scanLength,
                        useInternalParser: parser !== 'mecab',
                        useMecabParser: parser === 'mecab',
                        useAllFrequencyDictionaries: true,
                    };
                    result = await this._invoke('parseText', invokeParams);
                    break;
                }
                case 'ankiCardFormats': {
                    /** @type {import('yomitan-api.js').ankiCardFormatsInput} */
                    const {profileIndex} = parsedBody;
                    const resolvedProfileIndex = this._resolveProfileIndex(profileIndex, optionsFull);
                    result = optionsFull.profiles[resolvedProfileIndex].options.anki.cardFormats;
                    break;
                }
                case 'dictionaryInfo': {
                    const {dictionaries} = optionsFull.profiles[optionsFull.profileCurrent].options;
                    const summaries = await this._invoke('getDictionaryInfo', void 0);
                    const summaryMap = new Map(summaries.map((summary) => [summary.title, summary]));
                    /** @type {import('yomitan-api.js').dictionaryInfoResponse} */
                    const dictionaryInfo = [];
                    for (const {name, alias, enabled, definitionsCollapsible} of dictionaries) {
                        const summary = summaryMap.get(name);
                        if (typeof summary === 'undefined') { continue; }
                        summaryMap.delete(name);
                        dictionaryInfo.push({...summary, options: {alias, enabled, definitionsCollapsible}});
                    }
                    // Installed dictionaries the profile doesn't list yet, in import order
                    for (const summary of summaryMap.values()) {
                        dictionaryInfo.push({...summary, options: null});
                    }
                    result = dictionaryInfo;
                    break;
                }
                case 'displayOptions': {
                    const {general, scanning} = optionsFull.profiles[optionsFull.profileCurrent].options;
                    /** @type {import('yomitan-api.js').displayOptionsResponse} */
                    const displayOptions = {
                        general: /** @type {import('yomitan-api.js').displayGeneralOptions} */ (Object.fromEntries(DISPLAY_GENERAL_OPTIONS.map((key) => [key, general[key]]))),
                        scanning: {
                            enableSearchTags: scanning.enableSearchTags,
                        },
                    };
                    result = displayOptions;
                    break;
                }
                case 'dictionaryMedia': {
                    /** @type {import('yomitan-api.js').dictionaryMediaInput} */
                    // @ts-expect-error - Allow this to error
                    const {targets} = parsedBody;
                    if (!Array.isArray(targets)) {
                        throw new Error('Invalid input for dictionaryMedia, expected "targets" to be an array but got ' + typeof targets);
                    }
                    result = await this._invoke('getMedia', {targets: targets.map(({dictionary, path}) => ({dictionary, path}))});
                    break;
                }
                default:
                    statusCode = 400;
            }

            port.postMessage({action, params, body, data: result, requestId, responseStatusCode: statusCode});
        } catch (error) {
            log.error(error);
            port.postMessage({action, params, body, data: JSON.stringify(error), requestId, responseStatusCode: 500});
        }
    }

    /**
     * @param {unknown} profileIndex
     * @param {import('settings').Options} optionsFull
     * @returns {number}
     * @throws {Error}
     */
    _resolveProfileIndex(profileIndex, optionsFull) {
        if (typeof profileIndex === 'undefined') {
            return optionsFull.profileCurrent;
        }
        if (typeof profileIndex !== 'number' || !Number.isInteger(profileIndex) || profileIndex < 0 || profileIndex >= optionsFull.profiles.length) {
            const received = typeof profileIndex === 'number' ? String(profileIndex) : typeof profileIndex;
            throw new Error('Expected "profileIndex" to be a valid profile index but got ' + received);
        }
        return profileIndex;
    }

    /**
     * @param {import('settings').ProfileOptions} options
     * @returns {Promise<string>}
     */
    async _getAnkiTemplate(options) {
        let staticTemplates = options.anki.fieldTemplates;
        if (typeof staticTemplates !== 'string') { staticTemplates = await this._invoke('getDefaultAnkiFieldTemplates', void 0); }
        const dictionaryInfo = await this._invoke('getDictionaryInfo', void 0);
        const dynamicTemplates = getDynamicTemplates(options, dictionaryInfo);
        return staticTemplates + '\n' + dynamicTemplates;
    }

    /**
     * @param {string} text
     * @param {import('settings.js').AnkiCardFormatType} type
     * @param {number} profileIndex
     * @returns {Promise<import('dictionary.js').DictionaryEntry[]>}
     */
    async _getDictionaryEntries(text, type, profileIndex) {
        if (type === 'term') {
            const invokeParams = {
                text: text,
                details: {},
                optionsContext: {index: profileIndex},
            };
            return (await this._invoke('termsFind', invokeParams)).dictionaryEntries;
        } else {
            const invokeParams = {
                text: text,
                details: {},
                optionsContext: {index: profileIndex},
            };
            return await this._invoke('kanjiFind', invokeParams);
        }
    }

    /**
     * @param {import('dictionary.js').DictionaryEntry[]} dictionaryEntries
     * @returns {Promise<import('yomitan-api.js').apiDictionaryMediaDetails[]>}
     */
    async _fetchDictionaryMedia(dictionaryEntries) {
        /** @type {import('yomitan-api.js').apiDictionaryMediaDetails[]} */
        const media = [];
        let mediaCount = 0;
        for (const dictionaryEntry of dictionaryEntries) {
            const dictionaryEntryMedias = getDictionaryEntryMedia(dictionaryEntry);
            const mediaRequestTargets = dictionaryEntryMedias.map((x) => { return {path: x.path, dictionary: x.dictionary}; });
            const mediaFilesData = await this._invoke('getMedia', {
                targets: mediaRequestTargets,
            });
            for (const mediaFileData of mediaFilesData) {
                if (media.some((x) => x.dictionary === mediaFileData.dictionary && x.path === mediaFileData.path)) { continue; }
                const timestamp = Date.now();
                const ankiFilename = await mediaFileNameHashOrTimestamp('yomitan_dictionary_media', mediaFileData.content, getFileExtensionFromImageMediaType(mediaFileData.mediaType) ?? '', mediaCount, timestamp);
                media.push({
                    dictionary: mediaFileData.dictionary,
                    path: mediaFileData.path,
                    mediaType: mediaFileData.mediaType,
                    width: mediaFileData.width,
                    height: mediaFileData.height,
                    content: mediaFileData.content,
                    ankiFilename: ankiFilename,
                });
                mediaCount += 1;
            }
        }
        return media;
    }

    /**
     *
     * @param {import('dictionary.js').DictionaryEntry[]} dictionaryEntries
     * @param {import('settings').ProfileOptions} options
     * @returns {Promise<import('yomitan-api.js').apiAudioMediaDetails[]>}
     */
    async _fetchAudio(dictionaryEntries, options) {
        const audioDatas = [];
        const idleTimeout = (Number.isFinite(options.anki.downloadTimeout) && options.anki.downloadTimeout > 0 ? options.anki.downloadTimeout : null);
        const languageSummary = getLanguageSummaries().find(({iso}) => iso === options.general.language);
        if (!languageSummary) { return []; }
        for (const dictionaryEntry of dictionaryEntries) {
            if (dictionaryEntry.type === 'kanji') { continue; }
            const headword = dictionaryEntry.headwords[0]; // Only one headword is accepted for Anki card creation
            try {
                const audioData = await this._audioDownloader.downloadTermAudio(options.audio.sources, null, headword.term, headword.reading, idleTimeout, languageSummary, options.audio.enableDefaultAudioSources);
                const timestamp = Date.now();
                const mediaType = audioData.contentType ?? '';
                let extension = mediaType !== null ? getFileExtensionFromAudioMediaType(mediaType) : null;
                if (extension === null) { extension = '.mp3'; }
                const ankiFilename = await mediaFileNameHashOrTimestamp('yomitan_audio', audioData.data, extension, null, timestamp);
                audioDatas.push({
                    term: headword.term,
                    reading: headword.reading,
                    mediaType: mediaType,
                    content: audioData.data,
                    ankiFilename: ankiFilename,
                });
            } catch (e) {
                log.log('Yomitan API failed to download audio ' + toError(e).message);
            }
        }
        return audioDatas;
    }

    /**
     * @param {string} text
     * @param {import('dictionary.js').DictionaryEntry[]} dictionaryEntries
     * @param {import('yomitan-api.js').apiDictionaryMediaDetails[]} dictionaryMediaDetails
     * @param {import('yomitan-api.js').apiAudioMediaDetails[]} audioMediaDetails
     * @param {import('settings').ProfileOptions} options
     * @param {Document} domlessDocument
     * @returns {Promise<import('anki-note-builder.js').CommonData[]>}
     */
    async _createCommonDatas(text, dictionaryEntries, dictionaryMediaDetails, audioMediaDetails, options, domlessDocument) {
        /** @type {import('anki-note-builder.js').CommonData[]} */
        const commonDatas = [];
        for (const dictionaryEntry of dictionaryEntries) {
            /** @type {import('anki-templates.js').DictionaryMedia} */
            const dictionaryMedia = {};
            const dictionaryEntryMedias = getDictionaryEntryMedia(dictionaryEntry);
            if (dictionaryMediaDetails.length > 0) {
                for (const dictionaryEntryMedia of dictionaryEntryMedias) {
                    const mediaFile = dictionaryMediaDetails.find((x) => x.dictionary === dictionaryEntryMedia.dictionary && x.path === dictionaryEntryMedia.path);
                    if (!mediaFile) {
                        log.error('Failed to find media for commonDatas generation');
                        continue;
                    }
                    if (!Object.hasOwn(dictionaryMedia, dictionaryEntryMedia.dictionary)) {
                        dictionaryMedia[dictionaryEntryMedia.dictionary] = {};
                    }
                    dictionaryMedia[dictionaryEntryMedia.dictionary][dictionaryEntryMedia.path] = {value: mediaFile.ankiFilename};
                }
            }

            let audioMediaFile = '';
            /** @type {import('api').ParseTextLine[]} */
            let furiganaData = [];
            if (dictionaryEntry.type === 'term') {
                audioMediaFile = audioMediaDetails.find((x) => x.term === dictionaryEntry.headwords[0].term && x.reading === dictionaryEntry.headwords[0].reading)?.ankiFilename ?? '';

                furiganaData = [[{
                    text: dictionaryEntry.headwords[0].term,
                    reading: dictionaryEntry.headwords[0].reading,
                }]];
            }
            const furiganaReadingMode = options.parsing.readingMode === 'hiragana' || options.parsing.readingMode === 'katakana' ? options.parsing.readingMode : null;

            commonDatas.push({
                dictionaryEntry: dictionaryEntry,
                resultOutputMode: options.general.resultOutputMode,
                cardFormat: {
                    type: 'term',
                    name: '',
                    deck: '',
                    model: '',
                    fields: {},
                    icon: 'big-circle',
                },
                glossaryLayoutMode: options.general.glossaryLayoutMode,
                compactTags: options.general.compactTags,
                context: {
                    url: '',
                    documentTitle: '',
                    query: text,
                    fullQuery: text,
                    sentence: {
                        text: '',
                        offset: 0,
                    },
                },
                media: {
                    audio: audioMediaFile.length > 0 ? {value: audioMediaFile} : void 0,
                    textFurigana: [{
                        text: text,
                        readingMode: furiganaReadingMode,
                        detailsHtml: {
                            value: createFuriganaHtml(furiganaData, furiganaReadingMode, null),
                        },
                        detailsPlain: {
                            value: createFuriganaPlain(furiganaData, furiganaReadingMode, null),
                        },
                    }],
                    dictionaryMedia: dictionaryMedia,
                },
                dictionaryStylesMap: await this._getDictionaryStylesMapDomless(options, domlessDocument),
            });
        }
        return commonDatas;
    }

    /**
     * @param {import('settings').ProfileOptions} options
     * @param {Document} domlessDocument
     * @returns {Promise<Map<string, string>>}
     */
    async _getDictionaryStylesMapDomless(options, domlessDocument) {
        const styleMap = new Map();
        for (const dictionary of options.dictionaries) {
            const {name, styles} = dictionary;
            if (typeof styles === 'string') {
                // newlines and returns do not get converted into json well, are not required in css, and cause invalid css if not parsed for by the api consumer, just do the work for them
                const sanitizedCSS = (await this._sanitizeCSSOffscreen(options, styles, domlessDocument)).replaceAll(/(\r|\n)/g, ' ');
                styleMap.set(name, sanitizedCSS);
            }
        }
        return styleMap;
    }

    /**
     * @param {import('settings').ProfileOptions} options
     * @param {string} css
     * @param {Document} domlessDocument
     * @returns {Promise<string>}
     */
    async _sanitizeCSSOffscreen(options, css, domlessDocument) {
        if (css.length === 0) { return ''; }
        try {
            if (!this._offscreen) {
                throw new Error('Offscreen page not available');
            }
            const sanitizedCSS = this._offscreen ? await this._offscreen.sendMessagePromise({action: 'sanitizeCSSOffscreen', params: {css}}) : '';
            if (sanitizedCSS.length === 0 && css.length > 0) {
                throw new Error('CSS parsing failed');
            }
            return sanitizedCSS;
        } catch (e) {
            log.log('Offscreen CSS sanitizer failed: ' + toError(e).message);
        }

        try {
            const style = domlessDocument.createElement('style');
            // eslint-disable-next-line no-unsanitized/property
            style.innerHTML = css;
            domlessDocument.appendChild(style);
            const styleSheet = style.sheet;
            if (!styleSheet) {
                throw new Error('CSS parsing failed');
            }
            return [...styleSheet.cssRules].map((rule) => rule.cssText || '').join('\n');
        } catch (e) {
            log.log('CSSOM CSS sanitizer failed: ' + toError(e).message);
        }

        if (options.general.yomitanApiAllowCssSanitizationBypass) {
            log.log('Failed to sanitize CSS. Sanitization bypass is enabled, passing through CSS without sanitization: ' + css.replaceAll(/(\r|\n)/g, ' '));
            return css;
        }

        log.log('Failed to sanitize CSS: ' + css.replaceAll(/(\r|\n)/g, ' '));
        return '';
    }

    /**
     * @param {string} url
     */
    async _updateRemoteVersion(url) {
        if (!url) {
            throw new Error('Missing Yomitan API URL');
        }
        try {
            const response = await fetch(url + '/serverVersion', {
                method: 'POST',
            });
            /** @type {import('yomitan-api.js').remoteVersionResponse} */
            const {version} = await readResponseJson(response);

            this._remoteVersion = version;
        } catch (e) {
            log.error(e);
            throw new Error('Failed to fetch. Try again in a moment. The nativemessaging component can take a few seconds to start.');
        }
    }

    /**
     * @returns {void}
     */
    _onDisconnect() {
        if (this._port === null) { return; }
        const e = chrome.runtime.lastError;
        const error = new Error(e ? e.message : 'Yomitan Api disconnected');
        log.error(error);
        this._clearPort();
    }

    /**
     * @returns {Promise<void>}
     */
    async _setupPortWrapper() {
        if (!this._enabled) {
            throw new Error('Yomitan Api not enabled');
        }
        if (this._setupPortPromise === null) {
            this._setupPortPromise = this._setupPort();
        }
        try {
            await this._setupPortPromise;
        } catch (e) {
            throw toError(e);
        }
    }

    /**
     * @returns {Promise<void>}
     */
    async _setupPort() {
        const port = this._createPort();
        this._eventListeners.addListener(port.onMessage, this._onMessage.bind(this));
        this._eventListeners.addListener(port.onDisconnect, this._onDisconnect.bind(this));
        this._port = port;
    }

    /**
     * @returns {void}
     */
    _clearPort() {
        if (this._port !== null) {
            this._port.disconnect();
            this._port = null;
        }
        this._eventListeners.removeAllEventListeners();
        this._setupPortPromise = null;
    }

    /**
     * @template {import('api').ApiNames} TAction
     * @template {import('api').ApiParams<TAction>} TParams
     * @param {TAction} action
     * @param {TParams} params
     * @returns {Promise<import('api').ApiReturn<TAction>>}
     */
    _invoke(action, params) {
        return new Promise((resolve, reject) => {
            try {
                invokeApiMapHandler(this._apiMap, action, params, [{}], (response) => {
                    if (response !== null && typeof response === 'object') {
                        const {error} = /** @type {import('core').UnknownObject} */ (response);
                        if (typeof error !== 'undefined') {
                            reject(ExtensionError.deserialize(/** @type {import('core').SerializedError} */(error)));
                        } else {
                            const {result} = /** @type {import('core').UnknownObject} */ (response);
                            resolve(/** @type {import('api').ApiReturn<TAction>} */(result));
                        }
                    } else {
                        const message = response === null ? 'Unexpected null response. You may need to refresh the page.' : `Unexpected response of type ${typeof response}. You may need to refresh the page.`;
                        reject(new Error(`${message} (${JSON.stringify(action)})`));
                    }
                });
            } catch (e) {
                reject(e);
            }
        });
    }
}

export class NativeComponentPort {
    constructor() {
        /** @type {chrome.runtime.Port} */
        const port = chrome.runtime.connectNative('yomitan_api');
        /** @type {chrome.runtime.Port} */
        this._port = port;
        /** @type {((message: unknown, port: chrome.runtime.Port) => void)[]} */
        this._messageListeners = [];
        port.onMessage.addListener((message) => {
            for (const listener of this._messageListeners) {
                // Firefox doesn't call onMessage with the port, so we capture it here
                listener(message, port);
            }
        });
    }

    /**
     * @returns {import('event-listener-collection').ExtensionEvent<(message: unknown, port: chrome.runtime.Port) => void>}
     */
    get onMessage() {
        return {
            /**
             * @param {(message: unknown, port: chrome.runtime.Port) => void} listener
             */
            addListener: (listener) => {
                this._messageListeners.push(listener);
            },
            /**
             * @param {(message: unknown, port: chrome.runtime.Port) => void} listener
             */
            removeListener: (listener) => {
                this._messageListeners = this._messageListeners.filter((registeredListener) => registeredListener !== listener);
            },
        };
    }

    /**
     * @returns {chrome.events.Event<(port: chrome.runtime.Port) => void>}
     */
    get onDisconnect() {
        return this._port.onDisconnect;
    }

    /**
     * @returns {void}
     */
    disconnect() {
        this._messageListeners = [];
        this._port.disconnect();
    }
}

export class ExternalExtensionPort {
    /**
     * @param {() => string[]} externallyConnectableExtensionIdsProvider
     */
    constructor(externallyConnectableExtensionIdsProvider) {
        /** @type {() => string[]} */
        this._externallyConnectableExtensionIdsProvider = externallyConnectableExtensionIdsProvider;
        /** @type {chrome.runtime.Port[]} */
        this._ports = [];
        /** @type {((message: unknown, port: chrome.runtime.Port) => void)[]} */
        this._messageListeners = [];
    }

    /**
     * @param {import('yomitan-api.js').apiExternalConnectionPort} port
     * @param {unknown[]} [pendingMessages]
     */
    handleConnect(port, pendingMessages = []) {
        const externallyConnectableExtensionIds = this._externallyConnectableExtensionIdsProvider();
        this._syncPorts(externallyConnectableExtensionIds);
        if (typeof port.sender?.id === 'undefined' || !externallyConnectableExtensionIds.includes(port.sender.id)) {
            port.disconnect();
            return;
        }
        const chromePort = /** @type {chrome.runtime.Port} */ (port);
        this._ports.push(chromePort);
        chromePort.onDisconnect.addListener((p) => {
            for (let i = 0; i < this._ports.length; i++) {
                if (this._ports[i] === p) {
                    this._ports.splice(i, 1);
                    break;
                }
            }
        });
        // Firefox doesn't call onMessage with the port, so we capture it here
        chromePort.onMessage.addListener(this._onMessage.bind(this, chromePort));
        for (const message of pendingMessages) {
            this._onMessage(chromePort, message);
        }
    }

    /**
     * @param {chrome.runtime.Port} port
     * @param {unknown} message
     */
    _onMessage(port, message) {
        const externallyConnectableExtensionIds = this._externallyConnectableExtensionIdsProvider();
        this._syncPorts(externallyConnectableExtensionIds);
        if (typeof port.sender?.id === 'undefined' || !externallyConnectableExtensionIds.includes(port.sender.id)) {
            port.disconnect();
            return;
        }
        for (const listener of this._messageListeners) {
            listener(message, port);
        }
    }

    /**
     * @param {string[]} externallyConnectableExtensionIds
     */
    _syncPorts(externallyConnectableExtensionIds) {
        for (let i = this._ports.length - 1; i >= 0; i--) {
            const port = this._ports[i];
            if (typeof port.sender?.id === 'undefined' || !externallyConnectableExtensionIds.includes(port.sender.id)) {
                port.disconnect();
                this._ports.splice(i, 1);
            }
        }
    }

    /**
     * @returns {import('event-listener-collection').ExtensionEvent<(message: unknown, port: chrome.runtime.Port) => void>}
     */
    get onMessage() {
        return {
            /**
             * @param {(message: unknown, port: chrome.runtime.Port) => void} listener
             */
            addListener: (listener) => {
                this._messageListeners.push(listener);
            },
            /**
             * @param {(message: unknown, port: chrome.runtime.Port) => void} listener
             */
            removeListener: (listener) => {
                for (let i = 0; i < this._messageListeners.length; i++) {
                    if (this._messageListeners[i] === listener) {
                        this._messageListeners.splice(i, 1);
                        break;
                    }
                }
            },
        };
    }

    /**
     * @returns {import('event-listener-collection').ExtensionEvent<(port: chrome.runtime.Port) => void>}
     */
    get onDisconnect() {
        // Individual ports may disconnect but ExternalExtensionPort models a collection of ports
        // which never fire onDisconnect.
        return {
            addListener: () => {},
            removeListener: () => {},
        };
    }

    /**
     * @returns {void}
     */
    disconnect() {
        for (const port of this._ports) {
            port.disconnect();
        }
        this._messageListeners = [];
        this._ports = [];
    }
}
