// A stand-in for Ollama on port 11555 for testing AI slides and Write with AI: returns fixed replies.
// Point Settings → AI at http://127.0.0.1:11555 (provider Ollama, model "mock").
const http = require('http');
http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    if (req.method === 'OPTIONS') return res.end();
    if (req.url.startsWith('/api/tags')) return res.end(JSON.stringify({ models: [{ name: 'mock' }] }));
    const r = JSON.parse(body || '{}');
    // The last request, for inspecting the prompt
    require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'mock-ollama-request.json'), body);
    const system = r.messages?.[0]?.content ?? '';
    res.setHeader('Content-Type', 'application/json');
    const reply = (content) => res.end(JSON.stringify({ message: { role: 'assistant', content: JSON.stringify(content) } }));
    // Write with AI (After the service): one quote never said and one scripture never read, which must be refused
    if (/share last Sunday's sermon/.test(system))
      return reply({
        summary: 'Hope is an anchor for the soul. From Hebrews 6 and Romans 5, the sermon shows that hope holds us in the storm and does not put us to shame.',
        quotes: ['An anchor does not stop the wind, it holds the boat', 'Faith is the substance of things hoped for and never seen'],
        questions: ['What storm are you in this week?', 'What does it mean that hope holds us?', 'Where has hope not put you to shame?', 'How can you hold on to hope today?', 'Who needs your hope this week?'],
      });
    if (/7-day devotional/.test(system))
      return reply({
        days: ['An anchor in the storm', 'Hope that holds', 'Not put to shame', 'Love poured out', 'Sure and stedfast', 'Within the veil', 'Rest in hope'].map((title, i) => ({
          title,
          reference: i === 0 ? 'Hebrews 6:19' : i === 2 ? 'Romans 5:5' : i === 3 ? 'John 3:16' : '',
          thought: `On Sunday we heard that an anchor does not stop the wind; it holds the boat. ${title}: hope is held, not felt.`,
          today: 'Name one storm and hand it to God in prayer.',
        })),
      });
    const sermon = /sermon notes/i.test(system);
    const slides = sermon
      ? [{ title: 'Rise and Walk', body: 'Pastor James' }, { title: 'Jesus sees the one', body: 'Jesus sees the one others pass by.', scripture: 'John 5:6' }, { title: 'Obedience brings the miracle', body: 'He rose and walked when he obeyed.', scripture: 'John 5:8' }]
      : [{ title: 'Youth Night', body: 'This Friday at 7pm in the main hall. Pizza provided.' }, { title: 'Baptism Sunday', body: '15 November. Sign up at the welcome desk.' }];
    reply({ slides });
  });
}).listen(11555, () => console.log('mock ollama on 11555'));
