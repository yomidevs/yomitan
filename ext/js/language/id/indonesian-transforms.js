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

// Indonesian (Bahasa Indonesia) morphology is almost entirely affixation and reduplication.
//
// Rules carry no part-of-speech conditions, so that deinflection works with any dictionary regardless
// of how its entries are tagged. Because conditions therefore cannot limit how rules chain, the rules
// are constrained by the shape of the word instead:
// - Prefix allomorphs only apply before the letters they can occur with (e.g. mem- before b, f, p, v).
// - What remains after stripping an affix must still look like a word (see STEM).
// - Text made of long runs of affix-like syllables is left alone (see MAX_AFFIX_RUN).

const VOWELS = 'aiueo';
const CONSONANTS = 'bcdfghjklmnpqrstvwxyz';
const ANY_LETTER = 'a-zA-Z';

/** Lookahead for a plausible stem: at least two characters, with a vowel among them. */
const STEM = `(?=..)(?=.*[${VOWELS}${VOWELS.toUpperCase()}])`;

/**
 * Longest run of consecutive affix-like syllables that is still analyzed. Real words stay below this,
 * while repetitive text such as "mememememe" would otherwise be split in exponentially many ways.
 */
const MAX_AFFIX_RUN = 5;
const AFFIX_RUN_START = `(?:-?(?:tidak|me(?:ng?|ny|m)?|pe(?:ng?|ny|[mrl])?|be[rl]?|te[rl]?|di|ke|se|kau|ku)){${MAX_AFFIX_RUN + 1}}`;
const AFFIX_RUN_END = `(?:-?(?:kan|an|i|nya|ku|mu|lah|kah|pun|wan|wati)){${MAX_AFFIX_RUN + 1}}`;

/**
 * @param {string} prefix
 * @param {string} restored Root-initial letter that was dropped when the prefix was attached.
 * @param {string} following Regular expression for what has to come after the prefix.
 * @returns {import('language-transformer').Rule}
 */
function prefixRule(prefix, restored, following) {
    const regex = new RegExp(`^(?!${AFFIX_RUN_START})${prefix}(?=${following})${STEM}`);
    return {
        type: 'prefix',
        isInflected: regex,
        deinflect: (text) => text.replace(regex, restored),
        conditionsIn: [],
        conditionsOut: [],
    };
}

/**
 * Prefixes are joined with a hyphen before capital letters and abbreviations (e.g. se-Indonesia, di-PHK).
 * @param {string} prefix
 * @returns {import('language-transformer').Rule}
 */
function hyphenatedPrefixRule(prefix) {
    const regex = new RegExp(`^${prefix}-(?=[${ANY_LETTER}]{2})`);
    return {
        type: 'prefix',
        isInflected: regex,
        deinflect: (text) => text.replace(regex, ''),
        conditionsIn: [],
        conditionsOut: [],
    };
}

/**
 * @param {string} suffix
 * @returns {import('language-transformer').Rule}
 */
function suffixRule(suffix) {
    const regex = new RegExp(`^(?!.*${AFFIX_RUN_END}$)(.+[${ANY_LETTER}2])${suffix}$`);
    return patternRule(regex, '$1');
}

/**
 * Suffixes are joined with a hyphen after abbreviations and numbers (e.g. KTP-nya, 1990-an).
 * @param {string} suffix
 * @returns {import('language-transformer').Rule}
 */
function hyphenatedSuffixRule(suffix) {
    return patternRule(new RegExp(`^(.*[${ANY_LETTER}0-9]{2})-${suffix}$`), '$1');
}

/**
 * @param {RegExp} regex
 * @param {string} replacement
 * @returns {import('language-transformer').Rule}
 */
function patternRule(regex, replacement) {
    return {
        type: 'other',
        isInflected: regex,
        deinflect: (text) => text.replace(regex, replacement),
        conditionsIn: [],
        conditionsOut: [],
    };
}

const anyLetter = `[${ANY_LETTER}]`;
const vowel = `[${VOWELS}]`;
/** One-syllable roots take menge- and penge- (e.g. mengecat, pengeboran). */
const oneSyllable = `[${CONSONANTS}]+${vowel}[${CONSONANTS}]+(?:(?:kan|an|i)?(?:nya|ku|mu)?(?:lah|kah|pun)?)$`;
/** ber- and ter- lose their r before r, and before a first syllable that ends in -er (e.g. berenang, bekerja, tepercaya). */
const droppedR = `r|[${CONSONANTS}]er`;

/** @type {import('language-transformer').LanguageTransformDescriptor} */
export const indonesianTransforms = {
    language: 'id',
    conditions: {},
    transforms: {
        'me-': {
            name: 'me-',
            description: 'active verb prefix meN- before l/m/n/r/w/y',
            rules: [
                prefixRule('me', '', '[lmnrwy]'),
                hyphenatedPrefixRule('me'),
            ],
        },
        'mem-': {
            name: 'mem-',
            description: 'active verb prefix meN- before b/f/p/v, with p-restoration',
            rules: [
                prefixRule('mem', '', '[bfpv]'),
                prefixRule('mem', 'p', `${vowel}|r`),
                hyphenatedPrefixRule('mem'),
            ],
        },
        'men-': {
            name: 'men-',
            description: 'active verb prefix meN- before c/d/j/s/t/z, with t-restoration',
            rules: [
                prefixRule('men', '', '[cdjstz]'),
                prefixRule('men', 't', `${vowel}|r`),
                hyphenatedPrefixRule('men'),
            ],
        },
        'meng-': {
            name: 'meng-',
            description: 'active verb prefix meN- before vowels/g/h/k/q, with k-restoration',
            rules: [
                prefixRule('meng', '', `${vowel}|[ghkq]`),
                prefixRule('meng', 'k', vowel),
                hyphenatedPrefixRule('meng'),
            ],
        },
        'meny-': {
            name: 'meny-',
            description: 'active verb prefix meN- before s, with s-restoration',
            rules: [
                prefixRule('meny', 's', vowel),
            ],
        },
        'menge-': {
            name: 'menge-',
            description: 'active verb prefix meN- before one-syllable roots',
            rules: [
                prefixRule('menge', '', oneSyllable),
                hyphenatedPrefixRule('menge'),
            ],
        },
        'ber-': {
            name: 'ber-',
            description: 'stative/reciprocal/possessive verb prefix ber-',
            rules: [
                prefixRule('ber', '', '[^r\\W]'),
                hyphenatedPrefixRule('ber'),
            ],
        },
        'be-': {
            name: 'be-',
            description: 'allomorph of ber- before r and -er- (e.g. berenang, bekerja)',
            rules: [
                prefixRule('be', '', droppedR),
            ],
        },
        'bersi-': {
            name: 'bersi-',
            description: 'reciprocal/intensive verb prefix bersi- (e.g. bersitegang)',
            rules: [
                prefixRule('bersi', '', `[${CONSONANTS}]`),
            ],
        },
        'bel-': {
            name: 'bel-',
            description: 'allomorph of ber- (e.g. belajar)',
            rules: [
                prefixRule('bel', '', 'ajar|unjur'),
            ],
        },
        'pel-': {
            name: 'pel-',
            description: 'allomorph of per- (e.g. pelajar)',
            rules: [
                prefixRule('pel', '', 'ajar|bagai'),
            ],
        },
        'ter-': {
            name: 'ter-',
            description: 'accidental/resultative/superlative prefix ter-',
            rules: [
                prefixRule('ter', '', '[^r\\W]'),
                hyphenatedPrefixRule('ter'),
            ],
        },
        'te-': {
            name: 'te-',
            description: 'allomorph of ter- before r and -er- (e.g. terasa, tepercaya)',
            rules: [
                prefixRule('te', '', droppedR),
            ],
        },
        'tel-': {
            name: 'tel-',
            description: 'allomorph of ter- (e.g. telanjur)',
            rules: [
                prefixRule('tel', '', 'anjur|antar'),
            ],
        },
        'di-': {
            name: 'di-',
            description: 'passive verb prefix di-',
            rules: [
                prefixRule('di', '', anyLetter),
                hyphenatedPrefixRule('di'),
            ],
        },
        'ku-': {
            name: 'ku-',
            description: 'first person agent prefix ku- (e.g. kubaca)',
            rules: [
                prefixRule('ku', '', `${anyLetter}{3}`),
            ],
        },
        'kau-': {
            name: 'kau-',
            description: 'second person agent prefix kau- (e.g. kaubaca)',
            rules: [
                prefixRule('kau', '', `${anyLetter}{3}`),
            ],
        },
        'ke-': {
            name: 'ke-',
            description: 'ordinal/collective prefix ke-, and first half of ke-...-an',
            rules: [
                prefixRule('ke', '', anyLetter),
                hyphenatedPrefixRule('ke'),
            ],
        },
        'pe-': {
            name: 'pe-',
            description: 'agent noun prefix pe-',
            rules: [
                prefixRule('pe', '', anyLetter),
            ],
        },
        'pem-': {
            name: 'pem-',
            description: 'agent noun prefix peN- before b/f/p/v, with p-restoration',
            rules: [
                prefixRule('pem', '', '[bfpv]'),
                prefixRule('pem', 'p', `${vowel}|[lr]`),
                hyphenatedPrefixRule('pem'),
            ],
        },
        'pen-': {
            name: 'pen-',
            description: 'agent noun prefix peN- before c/d/j/s/t/z, with t-restoration',
            rules: [
                prefixRule('pen', '', '[cdjstz]'),
                prefixRule('pen', 't', `${vowel}|r`),
                hyphenatedPrefixRule('pen'),
            ],
        },
        'peng-': {
            name: 'peng-',
            description: 'agent noun prefix peN- before vowels/g/h/k/q, with k-restoration',
            rules: [
                prefixRule('peng', '', `${vowel}|[ghklqr]`),
                prefixRule('peng', 'k', vowel),
                hyphenatedPrefixRule('peng'),
            ],
        },
        'peny-': {
            name: 'peny-',
            description: 'agent noun prefix peN- before s, with s-restoration',
            rules: [
                prefixRule('peny', 's', vowel),
            ],
        },
        'penge-': {
            name: 'penge-',
            description: 'agent noun prefix peN- before one-syllable roots',
            rules: [
                prefixRule('penge', '', oneSyllable),
                hyphenatedPrefixRule('penge'),
            ],
        },
        'per-': {
            name: 'per-',
            description: 'causative/nominal prefix per-',
            rules: [
                prefixRule('per', '', '[^r\\W]'),
                hyphenatedPrefixRule('per'),
            ],
        },
        'se-': {
            name: 'se-',
            description: 'one/same/entire prefix se-',
            rules: [
                prefixRule('se', '', anyLetter),
                hyphenatedPrefixRule('se'),
            ],
        },
        'tidak-': {
            name: 'tidak-',
            description: 'negation tidak inside ke-...-an (e.g. ketidaktahuan)',
            rules: [
                prefixRule('tidak', '', anyLetter),
            ],
        },
        'tak-': {
            name: 'tak-',
            description: 'negation tak inside ke-...-an (e.g. ketakadilan)',
            rules: [
                patternRule(/^ketak(?=.{3,}an$)/, 'ke'),
            ],
        },
        'saling-': {
            name: 'saling-',
            description: 'reciprocal saling inside ke-...-an (e.g. kesalingpahaman)',
            rules: [
                prefixRule('saling', '', `${anyLetter}{3}`),
            ],
        },
        '-kan': {
            name: '-kan',
            description: 'causative/benefactive verb suffix -kan',
            rules: [
                suffixRule('kan'),
                hyphenatedSuffixRule('kan'),
            ],
        },
        '-an': {
            name: '-an',
            description: 'noun suffix -an',
            rules: [
                suffixRule('an'),
                hyphenatedSuffixRule('an'),
            ],
        },
        '-i': {
            name: '-i',
            description: 'locative/repetitive verb suffix -i',
            rules: [
                suffixRule('i'),
            ],
        },
        '-nya': {
            name: '-nya',
            description: 'third person/definite suffix -nya',
            rules: [
                suffixRule('nya'),
                hyphenatedSuffixRule('nya'),
            ],
        },
        '-ku': {
            name: '-ku',
            description: 'first person possessive suffix -ku',
            rules: [
                suffixRule('ku'),
                hyphenatedSuffixRule('ku'),
            ],
        },
        '-mu': {
            name: '-mu',
            description: 'second person possessive suffix -mu',
            rules: [
                suffixRule('mu'),
                hyphenatedSuffixRule('mu'),
            ],
        },
        '-lah': {
            name: '-lah',
            description: 'emphatic particle -lah',
            rules: [
                suffixRule('lah'),
                hyphenatedSuffixRule('lah'),
            ],
        },
        '-kah': {
            name: '-kah',
            description: 'interrogative particle -kah',
            rules: [
                suffixRule('kah'),
                hyphenatedSuffixRule('kah'),
            ],
        },
        '-pun': {
            name: '-pun',
            description: 'also/even particle -pun',
            rules: [
                suffixRule('pun'),
                hyphenatedSuffixRule('pun'),
            ],
        },
        '-wan': {
            name: '-wan',
            description: 'person noun suffix -wan',
            rules: [
                suffixRule('wan'),
            ],
        },
        '-wati': {
            name: '-wati',
            description: 'female person noun suffix -wati',
            rules: [
                suffixRule('wati'),
            ],
        },
        'reduplication': {
            name: 'reduplication',
            description: 'repeated word (e.g. buku-buku)',
            rules: [
                // buku-buku
                patternRule(/^(.{2,})-\1$/, '$1'),
                // Without a hyphen, e.g. bukubuku
                patternRule(/^(.{4,})\1$/, '$1'),
                // Informal shorthand, e.g. buku2
                patternRule(/^([a-zA-Z]{3,})2$/, '$1'),
            ],
        },
        'nasal reduplication': {
            name: 'nasal reduplication',
            description: 'repeated stem that keeps the sound change of meN-/peN- (e.g. menari-nari)',
            rules: [
                patternRule(/^([mp]e([mn].+))-\2$/, '$1'),
            ],
        },
        'reciprocal reduplication': {
            name: 'reciprocal reduplication',
            description: 'repeated word with a prefix on the second half (e.g. tolong-menolong)',
            rules: [
                patternRule(/^([kpst]?(.{2,}))-(?:me(?:m|ng?|ny)?|ber?)\2(?:kan|an|i)?$/, '$1'),
            ],
        },
        'partial reduplication': {
            name: 'partial reduplication',
            description: 'repeated first consonant with -an (e.g. dedaunan)',
            rules: [
                patternRule(/^([bcdghjklprstw])e(?=\1[aiueo].+an$)/, ''),
            ],
        },
    },
};
