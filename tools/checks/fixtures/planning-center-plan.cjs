// A Planning Center plan, as its API sends it (items with song, arrangement, item_notes, media and
// media.attachments included), for tools/checks/planning-center.ts and the e2e stand-in
// (tools/e2e/planning-center.cjs). Public-domain hymns and KJV only (CLAUDE.md rule 8).
const HOLY = 'VERSE 1\nHoly, holy, holy! Lord God Almighty!\nEarly in the morning our song shall rise to Thee;\n\nVERSE 2\nHoly, holy, holy! All the saints adore Thee,\nCasting down their golden crowns around the glassy sea;\n\nCHORUS\nHoly, holy, holy! Merciful and mighty!\nGod in three Persons, blessed Trinity!';
const VISION = 'Verse 1\nBe Thou my Vision, O Lord of my heart;\nNaught be all else to me, save that Thou art.\n\nVerse 2\nBe Thou my Wisdom, and Thou my true Word;\nI ever with Thee and Thou with me, Lord.';
const WELL = 'Verse 1\nWhen peace like a river attendeth my way,\nWhen sorrows like sea billows roll;\n\nRefrain\nIt is well with my soul,\nIt is well, it is well with my soul.';

function item(id, seq, attrs, rels = {}) {
  return { type: 'Item', id, attributes: { sequence: seq, service_position: 'during', length: 0, description: null, custom_arrangement_sequence: null, ...attrs }, relationships: rels };
}
const one = (type, id) => ({ data: { type, id } });
const many = (type, ids) => ({ data: ids.map((id) => ({ type, id })) });

/** The plan's items; `changed` adds a song and makes the sermon longer (a later version of the plan) */
function planItems({ changed = false, withPictures = true } = {}) {
  const data = [
    item('100', 1, { item_type: 'item', title: 'Countdown', length: 300, service_position: 'pre' }),
    item('101', 2, { item_type: 'header', title: 'Worship' }),
    item('102', 3, { item_type: 'song', title: 'Holy, Holy, Holy', length: 300 }, { song: one('Song', 's1'), arrangement: one('Arrangement', 'a1'), item_notes: many('ItemNote', []) }),
    item('103', 4, { item_type: 'song', title: 'Be Thou My Vision', length: 240 }, { song: one('Song', 's2'), arrangement: one('Arrangement', 'a2') }),
    ...(changed ? [item('110', 5, { item_type: 'song', title: 'It Is Well with My Soul', length: 240 }, { song: one('Song', 's4'), arrangement: one('Arrangement', 'a4') })] : []),
    item('104', 6, { item_type: 'song', title: 'Morning Has Broken', length: 200 }, { song: one('Song', 's3'), arrangement: one('Arrangement', 'a3') }),
    item('105', 7, { item_type: 'header', title: 'The Word' }),
    item('106', 8, { item_type: 'item', title: 'Scripture Reading: John 3:16-18', description: '<p>Read by the youth.</p>', length: 180 }),
    item('107', 9, { item_type: 'item', title: 'Hope that holds', description: 'Genesis 6 in passing', length: changed ? 2400 : 2100 }, { item_notes: many('ItemNote', ['n1']) }),
    item('108', 10, { item_type: 'header', title: 'Notices' }),
    ...(withPictures ? [item('109', 11, { item_type: 'media', title: 'Announcements', length: 120 }, { media: many('Media', ['m1']) })] : []),
    item('111', 12, { item_type: 'item', title: 'Dismissal', service_position: 'post' }),
  ];
  const included = [
    { type: 'Song', id: 's1', attributes: { title: 'Holy, Holy, Holy', author: 'Reginald Heber, John B. Dykes', copyright: 'Public Domain', ccli_number: 1156 } },
    { type: 'Song', id: 's2', attributes: { title: 'Be Thou My Vision', author: 'Traditional Irish', copyright: 'Public Domain', ccli_number: 30639 } },
    { type: 'Song', id: 's3', attributes: { title: 'Morning Has Broken', author: null, copyright: null, ccli_number: null } },
    { type: 'Song', id: 's4', attributes: { title: 'It Is Well with My Soul', author: 'Horatio Spafford, Philip Bliss', copyright: 'Public Domain', ccli_number: 25376 } },
    { type: 'Arrangement', id: 'a1', attributes: { name: 'Default', lyrics_enabled: true, lyrics: HOLY, sequence: ['Verse 1', 'Chorus 1', 'Verse 2', 'Chorus 1'] } },
    { type: 'Arrangement', id: 'a2', attributes: { name: 'Default', lyrics_enabled: true, lyrics: VISION, sequence: [] } },
    { type: 'Arrangement', id: 'a3', attributes: { name: 'Default', lyrics_enabled: true, lyrics: '', sequence: [] } },
    { type: 'Arrangement', id: 'a4', attributes: { name: 'Default', lyrics_enabled: true, lyrics: WELL, sequence: ['Verse 1', 'Refrain'] } },
    { type: 'ItemNote', id: 'n1', attributes: { category_name: 'Preacher', content: 'Three points: hope, help, home.' } },
    { type: 'Media', id: 'm1', attributes: { title: 'Announcements', media_type: 'image' }, relationships: { attachments: many('Attachment', ['f1', 'f2', 'f3']) } },
    { type: 'Attachment', id: 'f1', attributes: { filename: 'Picnic.png', display_name: 'Picnic.png', content_type: 'image/png', updated_at: '2026-11-20T10:00:00Z' } },
    { type: 'Attachment', id: 'f2', attributes: { filename: 'Choir.png', display_name: 'Choir.png', content_type: 'image/png', updated_at: '2026-11-20T10:00:00Z' } },
    { type: 'Attachment', id: 'f3', attributes: { filename: 'Welcome.mp4', display_name: 'Welcome.mp4', content_type: 'video/mp4', updated_at: '2026-11-20T10:00:00Z' } },
  ];
  return { data, included, links: {}, meta: { total_count: data.length } };
}

module.exports = { planItems };
