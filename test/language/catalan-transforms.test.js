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

import {catalanTransforms} from '../../ext/js/language/ca/catalan-transforms.js';
import {LanguageTransformer} from '../../ext/js/language/language-transformer.js';
import {testLanguageTransformer} from '../fixtures/language-transformer-test.js';

const tests = [
    {
        category: 'nouns (plural)',
        valid: true,
        tests: [
            {term: 'gat', source: 'gats', rule: 'ns', reasons: ['plural']},
            {term: 'casa', source: 'cases', rule: 'ns', reasons: ['plural']},
            {term: 'vaca', source: 'vaques', rule: 'ns', reasons: ['plural']},
            {term: 'amiga', source: 'amigues', rule: 'ns', reasons: ['plural']},
            {term: 'plaça', source: 'places', rule: 'ns', reasons: ['plural']},
            {term: 'platja', source: 'platges', rule: 'ns', reasons: ['plural']},
            {term: 'braç', source: 'braços', rule: 'ns', reasons: ['plural']},
            {term: 'gos', source: 'gossos', rule: 'ns', reasons: ['plural']},
            {term: 'mà', source: 'mans', rule: 'ns', reasons: ['plural']},
            {term: 'camió', source: 'camions', rule: 'ns', reasons: ['plural']},
        ],
    },
    {
        category: 'adjectives (feminine & plural)',
        valid: true,
        tests: [
            {term: 'alt', source: 'alta', rule: 'adj', reasons: ['feminine']},
            {term: 'bo', source: 'bona', rule: 'adj', reasons: ['feminine']},
            {term: 'blanc', source: 'blanca', rule: 'adj', reasons: ['feminine']},
            {term: 'amic', source: 'amiga', rule: 'adj', reasons: ['feminine']},
            {term: 'nou', source: 'nova', rule: 'adj', reasons: ['feminine']},
            {term: 'francès', source: 'francesa', rule: 'adj', reasons: ['feminine']},
            {term: 'català', source: 'catalana', rule: 'adj', reasons: ['feminine']},
            {term: 'alt', source: 'altes', rule: 'adj', reasons: ['feminine', 'plural']},
        ],
    },
    {
        category: 'present indicative (Central, Valencian, Balearic)',
        valid: true,
        tests: [
            {term: 'cantar', source: 'canto', rule: 'v', reasons: ['present indicative']},
            {term: 'cantar', source: 'cante', rule: 'v', reasons: ['present indicative']},
            {term: 'cantar', source: 'cant', rule: 'v', reasons: ['present indicative']},
            {term: 'pensar', source: 'pens', rule: 'v', reasons: ['present indicative']},
            {term: 'parar', source: 'par', rule: 'v', reasons: ['present indicative']},
            {term: 'cantar', source: 'cantes', rule: 'v', reasons: ['present indicative']},
            {term: 'cantar', source: 'canta', rule: 'v', reasons: ['present indicative']},
            {term: 'cantar', source: 'cantem', rule: 'v', reasons: ['present indicative']},
            {term: 'cantar', source: 'cantam', rule: 'v', reasons: ['present indicative']},
            {term: 'cantar', source: 'canteu', rule: 'v', reasons: ['present indicative']},
            {term: 'cantar', source: 'cantau', rule: 'v', reasons: ['present indicative']},
            {term: 'cantar', source: 'canten', rule: 'v', reasons: ['present indicative']},
            {term: 'tocar', source: 'toques', rule: 'v', reasons: ['present indicative']},
            {term: 'pagar', source: 'paguem', rule: 'v', reasons: ['present indicative']},
            {term: 'saber', source: 'sabem', rule: 'v', reasons: ['present indicative']},
            {term: 'perdre', source: 'perdem', rule: 'v', reasons: ['present indicative']},
            {term: 'dormir', source: 'dormim', rule: 'v', reasons: ['present indicative']},
            {term: 'servir', source: 'serveixo', rule: 'v', reasons: ['present indicative']},
            {term: 'servir', source: 'servisc', rule: 'v', reasons: ['present indicative']},
            {term: 'servir', source: 'servix', rule: 'v', reasons: ['present indicative']},
            {term: 'servir', source: 'servesc', rule: 'v', reasons: ['present indicative']},
        ],
    },
    {
        category: 'imperfect, preterite, future, conditional',
        valid: true,
        tests: [
            {term: 'cantar', source: 'cantava', rule: 'v', reasons: ['imperfect indicative']},
            {term: 'perdre', source: 'perdia', rule: 'v', reasons: ['imperfect indicative']},
            {term: 'cantar', source: 'cantà', rule: 'v', reasons: ['preterite']},
            {term: 'dormir', source: 'dormiren', rule: 'v', reasons: ['preterite']},
            {term: 'cantar', source: 'cantaré', rule: 'v', reasons: ['future']},
            {term: 'dormir', source: 'dormiran', rule: 'v', reasons: ['future']},
            {term: 'cantar', source: 'cantaria', rule: 'v', reasons: ['conditional']},
            {term: 'perdre', source: 'perdrien', rule: 'v', reasons: ['conditional']},
        ],
    },
    {
        category: 'subjunctive (Central, Valencian, Balearic)',
        valid: true,
        tests: [
            {term: 'cantar', source: 'canti', rule: 'v', reasons: ['present subjunctive']},
            {term: 'servir', source: 'serveixi', rule: 'v', reasons: ['present subjunctive']},
            {term: 'servir', source: 'servisca', rule: 'v', reasons: ['present subjunctive']},
            {term: 'servir', source: 'servesqui', rule: 'v', reasons: ['present subjunctive']},
            {term: 'perdre', source: 'perda', rule: 'v', reasons: ['present subjunctive']},
            {term: 'dormir', source: 'dorma', rule: 'v', reasons: ['present subjunctive']},
            {term: 'tocar', source: 'toqui', rule: 'v', reasons: ['present subjunctive']},
            {term: 'pagar', source: 'pagui', rule: 'v', reasons: ['present subjunctive']},
            {term: 'tocar', source: 'toquí', rule: 'v', reasons: ['preterite']},
            {term: 'cantar', source: 'cantés', rule: 'v', reasons: ['imperfect subjunctive']},
            {term: 'cantar', source: 'cantara', rule: 'v', reasons: ['imperfect subjunctive']},
            {term: 'cantar', source: 'cantàs', rule: 'v', reasons: ['imperfect subjunctive']},
            {term: 'cantar', source: 'cantassin', rule: 'v', reasons: ['imperfect subjunctive']},
            {term: 'dormir', source: 'dormís', rule: 'v', reasons: ['imperfect subjunctive']},
            {term: 'dormir', source: 'dormira', rule: 'v', reasons: ['imperfect subjunctive']},
        ],
    },
    {
        category: 'over-generation guards',
        valid: false,
        tests: [
            {term: 'cantaar', source: 'canta', rule: null, reasons: null},
            {term: 'pararar', source: 'par', rule: null, reasons: null},
            {term: 'cantarar', source: 'canto', rule: null, reasons: null},
            {term: 'alt', source: 'altes', rule: 'adj', reasons: ['feminine']},
            {term: 'cantar', source: 'cantades', rule: 'v', reasons: ['past participle']},
        ],
    },
    {
        category: 'gerund, past participle, clitics',
        valid: true,
        tests: [
            {term: 'cantar', source: 'cantant', rule: 'v', reasons: ['gerund']},
            {term: 'perdre', source: 'perdent', rule: 'v', reasons: ['gerund']},
            {term: 'dormir', source: 'dormint', rule: 'v', reasons: ['gerund']},
            {term: 'cantar', source: 'cantada', rule: 'v', reasons: ['past participle']},
            {term: 'perdre', source: 'perduts', rule: 'v', reasons: ['past participle', 'plural']},
            {term: 'dormir', source: 'dormides', rule: 'v', reasons: ['past participle', 'plural']},
            {term: 'home', source: 'l\'home', rule: 'ns', reasons: ['proclitic']},
            {term: 'aigua', source: 'd\'aigua', rule: 'ns', reasons: ['proclitic']},
            {term: 'cantar', source: 'cantar-ho', rule: 'v', reasons: ['enclitic']},
            {term: 'donar', source: 'donar-me', rule: 'v', reasons: ['enclitic']},
        ],
    },
];

const languageTransformer = new LanguageTransformer();
languageTransformer.addDescriptor(catalanTransforms);
testLanguageTransformer(languageTransformer, tests);
