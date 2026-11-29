/**
 * Free translations a church can add in one click (1.19.24, approved mock-up docs/design/bible-page.html):
 * public domain, from eBible.org as USFM. The desktop app downloads them (eBible.org allows no
 * downloads from the page itself), only from this list and only from eBible.org, then reads them
 * here and checks every book is there before keeping them. Each was read in full on 29 Nov 2026
 * (66 books; verse counts below).
 */
export interface FreeBible {
  /** eBible.org's id: https://ebible.org/Scriptures/<id>_usfm.zip */
  ebible: string;
  /** The id it is kept under, and its short name on the screens */
  id: string;
  abbreviation: string;
  name: string;
  /** One line about it */
  about: string;
  megabytes: number;
  verses: number;
}

export const FREE_BIBLES: FreeBible[] = [
  { ebible: 'engbsb', id: 'bsb', abbreviation: 'BSB', name: 'Berean Standard Bible', about: 'A modern English translation, 2023.', megabytes: 3, verses: 31086 },
  { ebible: 'engylt', id: 'ylt', abbreviation: 'YLT', name: 'Young’s Literal Translation', about: 'Word for word, 1898.', megabytes: 1.4, verses: 31102 },
  { ebible: 'enggnv', id: 'gnv', abbreviation: 'GNV', name: 'Geneva Bible 1599', about: 'The Reformation’s Bible, before the KJV.', megabytes: 1.4, verses: 31090 },
  { ebible: 'eng-webbe', id: 'webbe', abbreviation: 'WEBBE', name: 'World English Bible, British Edition', about: 'Modern English with British spelling.', megabytes: 3.3, verses: 31098 },
  { ebible: 'engDRA', id: 'dra', abbreviation: 'DRA', name: 'Douay-Rheims 1899', about: 'The traditional Catholic English Bible.', megabytes: 3, verses: 31438 },
  { ebible: 'eng-rv', id: 'rv', abbreviation: 'RV', name: 'Revised Version 1885', about: 'The first revision of the KJV.', megabytes: 3.2, verses: 31086 },
];

export const freeBible = (id: string) => FREE_BIBLES.find((b) => b.id === id || b.ebible === id) ?? null;
