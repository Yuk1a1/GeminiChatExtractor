(async () => {
  function getDeepText(node) {
    let text = '';
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return '';
      
      if (node.shadowRoot) {
        text += getDeepText(node.shadowRoot) + '\n';
      }
      for (const child of node.childNodes) {
        text += getDeepText(child);
      }
      
      const display = window.getComputedStyle(node).display;
      if (display === 'block' || display === 'p' || display === 'div') {
        text += '\n';
      }
    }
    return text.replace(/\n{3,}/g, '\n\n');
  }

  function extractText(el) {
    const text = el.innerText || getDeepText(el);
    return text.trim();
  }

  // 過去の履歴をすべて読み込むためのスクロール処理
  async function loadAllHistory() {
    let previousFirstText = "";
    let unchangedCount = 0;
    const maxUnchanged = 4; // 変化がない状態が4回続けば一番上とみなす
    const scrollDelay = 1000; // 1回のスクロール待ち時間(ms)

    // スクロール可能な要素を探す
    const scrollableContainer = document.querySelector('chat-window, .conversation-container, main') || document.documentElement;

    while (unchangedCount < maxUnchanged) {
      const els = document.querySelectorAll('user-query, model-response, .query-text, .message-content, .user-message, .model-message');
      if (els.length === 0) break;

      const topElement = els[0];
      const currentFirstText = topElement.textContent.substring(0, 100); // 最初の要素のテキストで判定

      if (previousFirstText === currentFirstText) {
        unchangedCount++;
      } else {
        unchangedCount = 0;
        previousFirstText = currentFirstText;
      }

      // 要素へスクロール、またはコンテナ全体を一番上へスクロール
      topElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // コンテナ自体のスクロールトップも0にする
      if (scrollableContainer) {
        scrollableContainer.scrollTop = 0;
      }
      window.scrollTo(0, 0);

      // 読み込み待ち
      await new Promise(resolve => setTimeout(resolve, scrollDelay));
    }
  }

  function extractChat() {
    try {
      const strategies = [
        () => {
          const els = document.querySelectorAll('user-query, model-response');
          if (els.length === 0) return null;
          
          const result = [];
          for (const el of els) {
            const isUser = el.tagName.toLowerCase() === 'user-query';
            const author = isUser ? "あなた" : "Gemini";
            const text = extractText(el);
            if (text) {
              result.push({ author, text });
            }
          }
          return result;
        },
        () => {
          const els = document.querySelectorAll('.query-text, .message-content, .user-message, .model-message');
          if (els.length === 0) return null;
          
          const result = [];
          for (const el of els) {
            const isUser = el.classList.contains('query-text') || el.classList.contains('user-message');
            const author = isUser ? "あなた" : "Gemini";
            const text = extractText(el);
            if (text) {
              result.push({ author, text });
            }
          }
          return result;
        },
        () => {
          const els = document.querySelectorAll('[data-author], [data-message-author]');
          if (els.length === 0) return null;
          
          const result = [];
          for (const el of els) {
            const authorAttr = el.getAttribute('data-author') || el.getAttribute('data-message-author');
            const author = (authorAttr === 'user' || authorAttr === 'あなた') ? "あなた" : "Gemini";
            const text = extractText(el);
            if (text) {
              result.push({ author, text });
            }
          }
          return result;
        }
      ];

      let extractedMessages = null;
      for (const strategy of strategies) {
        extractedMessages = strategy();
        if (extractedMessages && extractedMessages.length > 0) {
          break;
        }
      }

      if (!extractedMessages || extractedMessages.length === 0) {
        return { error: "Geminiのチャット要素が見つかりませんでした。Googleのアップデートによりページ構造が変更された可能性があります。" };
      }

      // 「あなたのプロンプト」や「Gemini の回答」というテキストが重複して入っている場合の除去（ユーザーファイルにあった症状の改善）
      const cleanedMessages = extractedMessages.map(msg => {
        let text = msg.text;
        // 先頭にある冗長なテキストを削除
        if (msg.author === "あなた") {
          text = text.replace(/^あなたのプロンプト\s*\n*/i, '');
        } else if (msg.author === "Gemini") {
          text = text.replace(/^Gemini の回答\s*\n*/i, '');
        }
        return { author: msg.author, text: text.trim() };
      });

      return { messages: cleanedMessages };

    } catch (e) {
      return { error: `抽出中にエラーが発生しました: ${e.message}` };
    }
  }

  try {
    // まず履歴を全件読み込む
    await loadAllHistory();
    // その後に抽出を行う
    return extractChat();
  } catch (e) {
    return { error: `履歴読み込み中にエラーが発生しました: ${e.message}` };
  }
})();
