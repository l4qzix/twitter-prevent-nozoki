// ==UserScript==
// @name         X覗き見防止
// @namespace    https://x.com/
// @version      2.0.0
// @description  そのまんま
// @author       l4qzix
// @match        https://x.com/*
// @match        https://twitter.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // =============================
  // ログイン中アカウントを動的に収集
  // =============================

  /** AccountSwitcher パネルからユーザー名を抽出する */
  function collectLoggedInUsernames() {
    const usernames = new Set();

    // サイドバーのアカウント切替ボタン内のリンクを走査
    const switcher = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    if (switcher) {
      switcher.querySelectorAll('a[href]').forEach(a => {
        const match = a.href.match(/(?:x|twitter)\.com\/([^/?#]+)/);
        if (match && !['home', 'explore', 'notifications', 'messages', 'i'].includes(match[1].toLowerCase())) {
          usernames.add(match[1].toLowerCase());
        }
      });

      // @username テキストノードからも取得
      switcher.querySelectorAll('span').forEach(span => {
        const t = span.textContent.trim();
        if (t.startsWith('@')) usernames.add(t.slice(1).toLowerCase());
      });
    }

    // アカウント切り替えパネル（展開時）
    document.querySelectorAll('[data-testid="AccountSwitcher_List"] a[href]').forEach(a => {
      const match = a.href.match(/(?:x|twitter)\.com\/([^/?#]+)/);
      if (match) usernames.add(match[1].toLowerCase());
    });

    // aria-label="@username" 形式のボタンからも補完
    document.querySelectorAll('[aria-label]').forEach(el => {
      const m = el.getAttribute('aria-label').match(/^@(\w+)$/);
      if (m) usernames.add(m[1].toLowerCase());
    });

    return usernames;
  }

  // =============================
  // 非表示ロジック
  // =============================

  let myUsernames = new Set(); // 現在のログイン済みユーザー名セット

  function isMyProfileLink(href) {
    if (!href) return false;
    try {
      const url = new URL(href, location.origin);
      const first = url.pathname.split('/').filter(Boolean)[0]?.toLowerCase();
      return first && myUsernames.has(first);
    } catch {
      return false;
    }
  }

  function hideMyElements(root = document) {
    if (myUsernames.size === 0) return;

    // ① サイドバーのアカウント切替ボタンごと隠す
    const switcher = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    if (switcher) {
      switcher.style.opacity = '0';
      switcher.style.pointerEvents = 'none';
    }

    // ② モバイル: ヘッダーのプロフィールアイコン
    document.querySelectorAll('[data-testid="DashButton_ProfileIcon_Link"]').forEach(el => {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
    });

    // ③ 自分へのプロフィールリンク（アバター・名前）
    const queryRoot = root === document ? document : root;
    if (queryRoot.querySelectorAll) {
      queryRoot.querySelectorAll('a[href]').forEach(link => {
        if (!isMyProfileLink(link.href)) return;
        link.style.opacity = '0';
        link.style.pointerEvents = 'none';
        link.style.userSelect = 'none';
      });

      // ④ User-Name ブロック（@username を含む）
      queryRoot.querySelectorAll('[data-testid="User-Name"]').forEach(block => {
        const text = block.textContent.toLowerCase();
        if ([...myUsernames].some(u => text.includes(`@${u}`))) {
          block.style.opacity = '0';
          block.style.pointerEvents = 'none';
          block.style.userSelect = 'none';
        }
      });

      // ⑤ UserCell（通知・DMパネル）
      queryRoot.querySelectorAll('[data-testid="UserCell"]').forEach(cell => {
        const text = cell.textContent.toLowerCase();
        if ([...myUsernames].some(u => text.includes(`@${u}`))) {
          cell.style.opacity = '0';
          cell.style.pointerEvents = 'none';
        }
      });
    }
  }

  // =============================
  // 定期的にユーザー名を再収集（アカウント切り替え対応）
  // =============================

  function refresh() {
    const collected = collectLoggedInUsernames();
    if (collected.size > 0) {
      myUsernames = collected;
    }
    hideMyElements();
  }

  // 初回 & 段階的に実行（初期レンダリング完了まで待機）
  setTimeout(refresh, 100);
  setTimeout(refresh, 1000);
  setTimeout(refresh, 3000);

  // =============================
  // MutationObserver: 動的DOM対応
  // =============================

  const observer = new MutationObserver(mutations => {
    let hasNewNodes = false;
    for (const m of mutations) {
      if (m.addedNodes.length > 0) {
        hasNewNodes = true;
        m.addedNodes.forEach(node => {
          if (node.nodeType === Node.ELEMENT_NODE) hideMyElements(node);
        });
      }
    }
    // アカウント切替パネルが開いた可能性があればユーザー名も再収集
    if (hasNewNodes) {
      const newNames = collectLoggedInUsernames();
      if (newNames.size > myUsernames.size) {
        myUsernames = newNames;
        hideMyElements(); // 新しいアカウント分を全体に適用
      }
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  // =============================
  // SPA ページ遷移対応
  // =============================

  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(refresh, 300);
      setTimeout(refresh, 1200);
    }
  }).observe(document.querySelector('title') || document.head, {
    subtree: true, characterData: true, childList: true,
  });

  // アカウント切り替え後のセッション変化を拾うため定期ポーリング（30秒ごと）
  setInterval(refresh, 30_000);

})();
