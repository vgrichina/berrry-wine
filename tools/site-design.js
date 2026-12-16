'use strict';

// Embedded in /design/ so searching the reference titles needs no API.
function setupSearch(entries) {
  const input = document.querySelector('#note-search');
  const list = document.querySelector('#note-results');
  const count = document.querySelector('#note-count');
  const more = document.querySelector('#more-notes');
  const normalize = text => text.toLowerCase().replace(/['’]/g, '').replace(/[-_/.:]+/g, ' ');
  const index = entries.map(([url, name]) => ({ url, name, text: normalize(name + ' ' + url) }));
  let matches = [];
  let shown = 0;
  function showNext() {
    const end = Math.min(shown + 12, matches.length);
    for (; shown < end; shown++) {
      const { url, name } = matches[shown];
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '/' + url;
      link.textContent = name;
      const path = document.createElement('small');
      path.textContent = url.replace(/\.html$/, '');
      item.append(link, path);
      list.append(item);
    }
    more.hidden = shown === matches.length;
  }
  function search() {
    const query = normalize(input.value).trim();
    list.replaceChildren();
    more.hidden = true;
    count.textContent = '';
    if (!query) return;
    const terms = query.split(/\s+/);
    matches = index.filter(entry => terms.every(term => entry.text.includes(term)));
    matches.sort((a, b) => a.url.length - b.url.length);
    count.textContent = matches.length ? matches.length + (matches.length === 1 ? ' result' : ' results')
      : 'No matching titles. Try a shorter game name or a technical term.';
    shown = 0;
    showNext();
  }
  input.addEventListener('input', search);
  more.addEventListener('click', showNext);
  input.closest('section').hidden = false;
  search();
}

const style = `
  body .wrap { max-width: 960px; }
  .intro { display: grid; grid-template-columns: 1.35fr 1fr; gap: 36px; align-items: center; margin: 36px 0; }
  .intro h1 { font-size: clamp(2rem, 5vw, 3rem); letter-spacing: -.035em; line-height: 1.06; border: 0; margin: 0; }
  .intro p { font-size: 18px; }
  .intro figure { margin: 0; }
  .intro img { display: block; width: 100%; box-shadow: 5px 5px #005c59; }
  .intro figcaption { font-size: 14px; margin-top: 12px; }
  .intro .app-launch { margin: 0 12px 0 0; background: #006663; }
  .intro .app-launch + a { display: inline-block; padding: 10px 0; }
  .lookup { padding: 18px 22px; background: #e1ede8; border-left: 4px solid #006663; }
  .lookup label { display: block; font-weight: bold; margin-bottom: 6px; }
  .lookup input { width: 100%; padding: 11px; font: inherit; border: 1px solid #597572; border-radius: 4px; }
  .lookup button { font: inherit; padding: 8px 14px; cursor: pointer; }
  .lookup ul { list-style: none; padding: 0; }
  .lookup li { padding: 6px 0; overflow-wrap: anywhere; }
  .lookup small { display: block; }
  .lookup :empty { margin: 0; }
  .lookup #note-count:not(:empty) { display: block; margin-top: 12px; }
  .topics { columns: 2; column-gap: 42px; }
  .topics section { break-inside: avoid; padding: 12px 0; }
  .topics h3 { margin: 0; color: #005c59; }
  .topics ul { padding: 0; list-style: none; }
  .topics li { line-height: 1.4; margin-bottom: 16px; }
  .topics small { color: #494943; font-size: 14px; }
  .topics a { font-weight: 600; }
  a:focus-visible, input:focus-visible, button:focus-visible { outline: 3px solid #005c59; outline-offset: 3px; }
  @media (max-width: 700px) {
    .intro { display: block; margin: 20px 0; }
    .intro figure { margin: 20px auto; max-width: 310px; }
    .topics { columns: 1; }
    .lookup { padding: 12px; }
  }
`;

function designPage(articlesBody, pages, collections) {
  const entries = pages.map(p => [p.urlPath, (p.listTitle || p.title).replace(/`/g, '')]);
  // Keep titles from Markdown out of the HTML parser's script end tags.
  const data = JSON.stringify(entries).replace(/</g, '\\u003c');
  const topics = articlesBody.trim().split(/(?=^### )/m)
    .map(group => '<section>\n\n' + group.trim() + '\n\n</section>').join('\n\n');
  const md = `
<div class="intro">
<div>
<h1>How Berrry Wine works</h1>
<p>Open Pinball and your browser runs the original Windows executable. An x86 interpreter reads its instructions, a Win32 layer handles its calls, and a renderer draws the table. All three are written in WebAssembly Text.</p>
<a class="app-launch" href="/articles/x86-interpreter-in-webassembly-text.html">Start with x86 →</a>
<a href="/story.html">Read the story</a>
</div>
<figure>
<a href="/apps/pinball.html"><img src="/screenshots/apps/pinball.png" width="622" height="459" alt="Play 3D Pinball Space Cadet in Berrry Wine"></a>
<figcaption><a href="/docs/re-notes/pinball.html">Inside Pinball</a> · <a href="/?app=pinball">Play in your browser</a></figcaption>
</figure>
</div>

<section class="lookup" hidden>
<label for="note-search">Search articles, design docs and reverse-engineering notes</label>
<input type="search" id="note-search" placeholder="Try DirectDraw, Quake or lazy flags" autocomplete="off">
<output id="note-count" for="note-search" aria-live="polite"></output>
<ul id="note-results"></ul>
<button type="button" id="more-notes" hidden>Show more results</button>
</section>

## Articles

<div class="topics">

${topics}

</div>

## Technical reference

[Memory layout](/docs/memory-map.html) · [GPU command stream](/docs/gpu-stream-v2.html) · [Browser performance](/docs/browser-perf.html) · [Tracing](/docs/tracing.html) · [Building from source](/docs/build.html)

[Browse the full documentation index](/docs/) or [look up an application’s reverse-engineering notes](/docs/re-notes/).

## Game collections

Compare the editions we tested, see screenshots and find out which games you can launch here.

${collections}
`;
  return {
    md,
    extraHead: `<style>${style}</style>
<script>document.addEventListener('DOMContentLoaded', () => (${setupSearch})(${data}));</script>`,
  };
}

module.exports = designPage;
