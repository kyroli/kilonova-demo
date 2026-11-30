(() => {
  const session = window.sessionStorage;

  // Redirect localStorage to sessionStorage so all state stays scoped to the current tab.
  Object.defineProperty(window, 'localStorage', {
    value: session,
    configurable: true
  });

  // Block cross-tab storage events from same-origin real tabs.
  window.addEventListener(
    'storage',
    (event) => {
      event.stopImmediatePropagation();
    },
    true
  );

  const IS_ZH = navigator.language.toLowerCase().startsWith('zh');
  const GITHUB_API_PREFIX = 'https://api.github.com/repos/';
  const DEMO_CONFIG = {
    owner: 'kyroli',
    repo: 'kyroli.github.io',
    token: 'demo-session-token'
  };
  const DEMO_INITIAL_SHA = 'demo-v1';
  const REMOTE_DATA_KEY = 'demo_remote_data';
  const REMOTE_SHA_KEY = 'demo_remote_sha';
  const SYNC_DELAY_MS = 350;

  if (!session.getItem('nav_cfg')) {
    session.setItem('nav_cfg', JSON.stringify(DEMO_CONFIG));
  }

  function createInitialData() {
    return {
      groups: [
        {
          id: 'demo-g-ai',
          name: 'AI',
          sites: [
            { id: 'demo-s-chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com' },
            { id: 'demo-s-claude', name: 'Claude', url: 'https://claude.ai' },
            { id: 'demo-s-gemini', name: 'Gemini', url: 'https://gemini.google.com' },
            { id: 'demo-s-deepseek', name: 'DeepSeek', url: 'https://chat.deepseek.com' }
          ]
        },
        {
          id: 'demo-g-dev',
          name: IS_ZH ? '开发与技术' : 'Developer',
          sites: [
            { id: 'demo-s-github', name: 'GitHub', url: 'https://github.com' },
            { id: 'demo-s-so', name: 'Stack Overflow', url: 'https://stackoverflow.com' },
            { id: 'demo-s-mdn', name: 'MDN Web Docs', url: 'https://developer.mozilla.org' },
            { id: 'demo-s-cloudflare', name: 'Cloudflare', url: 'https://www.cloudflare.com' }
          ]
        },
        {
          id: 'demo-g-productivity',
          name: IS_ZH ? '效率与办公' : 'Productivity',
          sites: [
            { id: 'demo-s-notion', name: 'Notion', url: 'https://www.notion.so' },
            { id: 'demo-s-figma', name: 'Figma', url: 'https://www.figma.com' },
            { id: 'demo-s-gdrive', name: 'Google Drive', url: 'https://drive.google.com' },
            { id: 'demo-s-gmail', name: 'Gmail', url: 'https://mail.google.com' }
          ]
        },
        {
          id: 'demo-g-media',
          name: IS_ZH ? '影音与娱乐' : 'Media & Entertainment',
          sites: [
            { id: 'demo-s-youtube', name: 'YouTube', url: 'https://www.youtube.com' },
            { id: 'demo-s-bilibili', name: 'Bilibili', url: 'https://www.bilibili.com' },
            { id: 'demo-s-spotify', name: 'Spotify', url: 'https://open.spotify.com' },
            { id: 'demo-s-steam', name: 'Steam', url: 'https://store.steampowered.com' }
          ]
        },
        {
          id: 'demo-g-community',
          name: IS_ZH ? '社区与百科' : 'Community & Knowledge',
          sites: [
            { id: 'demo-s-wiki', name: 'Wikipedia', url: 'https://www.wikipedia.org' },
            { id: 'demo-s-reddit', name: 'Reddit', url: 'https://www.reddit.com' },
            { id: 'demo-s-x', name: 'X', url: 'https://x.com' },
            { id: 'demo-s-discord', name: 'Discord', url: 'https://discord.com' }
          ]
        }
      ]
    };
  }

  function encodeBase64(data) {
    return new TextEncoder().encode(JSON.stringify(data, null, 2)).toBase64();
  }

  function decodeBase64(base64) {
    const bytes = Uint8Array.fromBase64(base64, { lastChunkHandling: 'loose' });
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function readRemoteSnapshot() {
    const rawData = session.getItem(REMOTE_DATA_KEY);
    const rawSha = session.getItem(REMOTE_SHA_KEY);

    if (rawData && rawSha) {
      try {
        const parsed = JSON.parse(rawData);
        if (parsed && Array.isArray(parsed.groups)) {
          return { data: parsed, sha: rawSha };
        }
      } catch {
        // Re-seed if session snapshot is corrupted.
      }
    }

    const data = createInitialData();
    session.setItem(REMOTE_DATA_KEY, JSON.stringify(data));
    session.setItem(REMOTE_SHA_KEY, DEMO_INITIAL_SHA);
    return { data, sha: DEMO_INITIAL_SHA };
  }

  function writeRemoteSnapshot(data) {
    const currentSha = session.getItem(REMOTE_SHA_KEY) || DEMO_INITIAL_SHA;
    const match = /^demo-v(\d+)$/.exec(currentSha);
    const nextNum = match ? Number(match[1]) + 1 : 2;
    const nextSha = `demo-v${nextNum}`;
    session.setItem(REMOTE_DATA_KEY, JSON.stringify(data));
    session.setItem(REMOTE_SHA_KEY, nextSha);
    return nextSha;
  }

  function delay(ms, signal) {
    if (signal?.aborted) {
      return Promise.reject(new DOMException('Aborted', 'AbortError'));
    }

    return new Promise((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  function jsonResponse(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const nativeFetch = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith(GITHUB_API_PREFIX)) {
      return nativeFetch(input, init);
    }

    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);

    if (/\/contents\/profile\.json(?:\?|$)/.test(url)) {
      if (method === 'GET') {
        const { data, sha } = readRemoteSnapshot();
        return jsonResponse({ sha, content: encodeBase64(data) });
      }

      if (method === 'PUT') {
        await delay(SYNC_DELAY_MS, signal);
        const rawBody =
          typeof init?.body === 'string'
            ? init.body
            : input instanceof Request
              ? await input.text()
              : '';
        const parsedBody = JSON.parse(rawBody);
        const nextData = decodeBase64(parsedBody.content);
        const sha = writeRemoteSnapshot(nextData);
        return jsonResponse({ content: { sha } });
      }
    }

    return jsonResponse({ message: 'Not Found' }, 404);
  };

  function mountDemoPill() {
    if (!document.body || document.getElementById('kilonova-demo-pill')) return;

    const pill = document.createElement('div');
    pill.id = 'kilonova-demo-pill';
    Object.assign(pill.style, {
      position: 'fixed',
      right: '16px',
      bottom: '16px',
      zIndex: '40',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '6px 10px',
      borderRadius: '9999px',
      backgroundColor: 'var(--color-surface)',
      border: '1px solid var(--color-border)',
      boxShadow: 'var(--shadow-float)',
      color: 'var(--color-text-dim)',
      fontSize: '12px',
      fontWeight: '700',
      lineHeight: '1',
      userSelect: 'none'
    });

    const badge = document.createElement('span');
    badge.textContent = IS_ZH ? '演示模式' : 'Demo';
    badge.style.color = 'var(--color-primary)';

    const divider = document.createElement('span');
    divider.textContent = '·';
    divider.style.opacity = '0.4';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.textContent = IS_ZH ? '重置' : 'Reset';
    Object.assign(resetBtn.style, {
      background: 'transparent',
      border: 'none',
      padding: '0',
      margin: '0',
      color: 'inherit',
      font: 'inherit',
      cursor: 'pointer'
    });
    resetBtn.addEventListener('click', () => {
      session.clear();
      location.reload();
    });

    pill.append(badge, divider, resetBtn);
    document.body.appendChild(pill);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountDemoPill, { once: true });
  } else {
    mountDemoPill();
  }
})();
