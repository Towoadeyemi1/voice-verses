// A sermon kept at the booth (recording-seed.cjs) with the week of devotional Write with AI drafted
// and day 7 not yet checked, trimmed to 1:58–8:10. Used by tools/e2e/online-members.cjs and
// tools/guide/capture-online-members.cjs. Public-domain KJV words, as the booth showed them.
const fs = require('fs');
const path = require('path');
const { seed } = require('./recording-seed.cjs');

// The week Write with AI drafted (public-domain KJV words, as the booth showed them)
const HEB = 'Which hope we have as an anchor of the soul, both sure and stedfast, and which entereth into that within the veil;';
const ROM = 'And hope maketh not ashamed; because the love of God is shed abroad in our hearts by the Holy Ghost which is given unto us.';
const DAYS = [
  {
    day: 1,
    title: 'An anchor in the storm',
    reference: 'Hebrews 6:19',
    verse: HEB,
    thought: 'An anchor does not stop the wind. It holds the boat.',
    today: 'Name the storm you are in, and pray about it.',
  },
  { day: 2, title: 'Sure and stedfast', reference: 'Hebrews 6:19', verse: HEB, thought: 'Hope is not a feeling; it is held.', today: 'Write down one promise of God.' },
  { day: 3, title: 'Not ashamed', reference: 'Romans 5:5', verse: ROM, thought: 'Hope in God does not put us to shame.', today: 'Thank God for one answered prayer.' },
  { day: 4, title: 'Love poured out', reference: 'Romans 5:5', verse: ROM, thought: 'The love of God is shed abroad in our hearts.', today: 'Show that love to one person.' },
  { day: 5, title: 'Held, not holding', thought: 'We hold on because we are held.', today: 'Rest for ten minutes in quiet.' },
  { day: 6, title: 'Hope for someone else', thought: 'Share the hope you have.', today: 'Call someone who is struggling.' },
  { day: 7, title: 'Rest in hope', thought: 'Sunday again: come and worship.', today: 'Bring a friend to church.' },
].map((d) => ({ ...d, checked: d.day !== 7 }));

/** Seeds the recording into a profile with its review and drafted week; returns its folder */
function seedWeek(profile) {
  const dir = seed(profile);
  const session = JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8'));
  session.review = {
    from: 118,
    to: 490,
    title: 'An anchor for the soul',
    description: 'Hope holds us when the storm does not stop.',
    writing: { summary: 'Hope is an anchor for the soul.', quotes: [], questions: [], days: DAYS, by: 'mock', at: new Date().toISOString(), checked: {} },
  };
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify(session));
  return dir;
}

module.exports = { DAYS, seedWeek };
