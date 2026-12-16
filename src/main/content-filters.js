const {requestTab} = require('./tab-contents');
const {videoID} = require('./sponsorblock');

const youtubeHosts = new Set(['www.youtube.com', 'youtube.com', 'm.youtube.com']);

function setupContentFilters({ipcMain, session, tabs, adBlock, sponsorBlock, getPreferences}) {
  function contentFrame(event) {
    // IPC can arrive as a tab or its frame is being detached during navigation.
    try {
      const {sender, senderFrame} = event;
      if (!senderFrame || sender.session !== session) return null;
      const tab = requestTab(tabs.values(), sender.id);
      if (!tab) return null;
      const url = senderFrame.url;
      if (!/^https?:\/\//i.test(url)) return null;
      const main = senderFrame === sender.mainFrame;
      return {tab, url, main, topURL: main ? url : sender.getURL()};
    } catch {
      return null;
    }
  }

  function contentFilterConfig(event) {
    const frame = contentFrame(event);
    return {
      ads: !!(frame && adBlock.enabled(frame.topURL) && adBlock.enabled(frame.url)),
      visible: !!frame?.tab.contentVisible
    };
  }

  ipcMain.handle('content-filter-config', contentFilterConfig);
  ipcMain.on('content-filter-bootstrap', event => {
    event.returnValue = contentFilterConfig(event);
  });

  ipcMain.handle('youtube-content-config', event => {
    const frame = contentFrame(event);
    if (!frame?.main) return {ytContentEnabled: false};
    const url = URL.parse(frame.url);
    if (url?.protocol !== 'https:' || !youtubeHosts.has(url.hostname)) {
      return {ytContentEnabled: false};
    }
    return Object.fromEntries(Object.entries(getPreferences()).filter(([key]) => key.startsWith('ytContent')));
  });

  ipcMain.handle('content-cosmetics', (event, tokens) => {
    const frame = contentFrame(event);
    if (!frame || !adBlock.enabled(frame.topURL)) return '';
    const clean = value => Array.isArray(value)
      ? value.slice(0, 2000).filter(token => typeof token === 'string' && token.length <= 128)
      : [];
    return adBlock.cosmetics(frame.url, {classes: clean(tokens?.classes), ids: clean(tokens?.ids)});
  });

  ipcMain.handle('content-sponsor', async event => {
    const frame = contentFrame(event);
    if (!frame?.main || !videoID(frame.url)) return {enabled: false, segments: []};
    const segments = await sponsorBlock.segments(frame.url);
    return {enabled: getPreferences().sponsorBlock, segments};
  });

  ipcMain.on('content-sponsor-skipped', event => {
    const frame = contentFrame(event);
    if (frame?.main && videoID(frame.url) && getPreferences().sponsorBlock) sponsorBlock.skipped++;
  });
}

module.exports = {setupContentFilters};
