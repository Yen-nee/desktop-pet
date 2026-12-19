const CHANNEL_ID = 'UCSFCh5NL4qXrAy9u-u2lX3g';
const CHANNEL_URL = `https://www.youtube.com/channel/${CHANNEL_ID}`;
const CHECK_INTERVAL = 2 * 60 * 1000;
const API_CHECK_INTERVAL = 16 * 60 * 1000;
const validId = value => typeof value === 'string' && /^[\w-]{11}$/.test(value);

function walk(value, visit) {
  if (!value || typeof value !== 'object') return;
  visit(value);
  for (const child of Object.values(value)) walk(child, visit);
}

function titleText(value) {
  return value?.simpleText || value?.content || value?.runs?.map(run => run.text).join('') || 'Kuzuha Channel';
}

function parseStreams(html) {
  const match = html.match(/(?:var\s+ytInitialData|window\["ytInitialData"\])\s*=\s*(\{[\s\S]*?\})\s*;\s*<\/script>/);
  if (!match) throw new Error('YouTube page data unavailable');
  const data = JSON.parse(match[1]);
  const videos = new Map();
  if (!data.contents?.twoColumnBrowseResultsRenderer?.tabs) throw new Error('YouTube streams unavailable');
  const selected = data.contents.twoColumnBrowseResultsRenderer.tabs.find(tab => tab.tabRenderer?.selected)?.tabRenderer;
  if (!selected || !selected.content) throw new Error('YouTube streams unavailable');
  walk(selected.content, node => {
    const video = node.videoRenderer || node.gridVideoRenderer || node.lockupViewModel;
    const id = video?.videoId || video?.contentId;
    if (!validId(id)) return;
    let live = false;
    walk(video, part => {
      if (part.style === 'BADGE_STYLE_TYPE_LIVE_NOW' || part.style === 'LIVE' || part.isLiveNow === true ||
          part.thumbnailBadgeViewModel?.text === 'LIVE') live = true;
    });
    if (live) videos.set(id, { id, title: titleText(video.title || video.metadata?.lockupMetadataViewModel?.title) });
  });
  return [...videos.values()];
}

async function liveStreams(fetcher, apiKey) {
  const signal = AbortSignal.timeout(15000);
  if (apiKey) {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.search = new URLSearchParams({ part: 'snippet', channelId: CHANNEL_ID, type: 'video', eventType: 'live', maxResults: '10' });
    const response = await fetcher(url, { signal, headers: { 'X-Goog-Api-Key': apiKey } });
    if (!response.ok) throw new Error(`YouTube API HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.items)) throw new Error('Invalid YouTube API response');
    return data.items.filter(item => validId(item.id?.videoId)).map(item => ({ id: item.id.videoId, title: item.snippet?.title || 'Kuzuha Channel' }));
  }
  const response = await fetcher(`${CHANNEL_URL}/streams?hl=en&gl=US`, { signal, headers: { 'Accept-Language': 'en-US,en;q=0.9' } });
  if (!response.ok) throw new Error(`YouTube HTTP ${response.status}`);
  return parseStreams(await response.text());
}

module.exports = { CHANNEL_URL, CHECK_INTERVAL, API_CHECK_INTERVAL, liveStreams, parseStreams, validId };
