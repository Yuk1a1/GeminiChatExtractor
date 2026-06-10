document.addEventListener('DOMContentLoaded', () => {
  const extractBtn = document.getElementById('extractBtn');
  const statusMessage = document.getElementById('statusMessage');

  extractBtn.addEventListener('click', async () => {
    extractBtn.disabled = true;
    statusMessage.textContent = "全履歴を読み込み中...（会話が長い場合、しばらく時間がかかります）";
    statusMessage.className = "";

    try {
      // 現在のアクティブなタブを取得
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      // 対象URLがGeminiかどうか簡単なチェック
      if (!tab.url.includes("gemini.google.com")) {
        throw new Error("Geminiのページを開いてから実行してください。");
      }

      // content scriptを実行してデータを取得
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      });

      if (!results || !results[0] || !results[0].result) {
        throw new Error("チャットの取得に失敗しました。ページが完全に読み込まれているか確認してください。");
      }

      const chatData = results[0].result;
      
      if (chatData.error) {
        throw new Error(chatData.error);
      }

      if (!chatData.messages || chatData.messages.length === 0) {
        throw new Error("チャット履歴が見つかりませんでした。");
      }

      // 取得したデータをテキスト化
      let textContent = "";
      for (const msg of chatData.messages) {
        textContent += `【${msg.author}】\n`;
        textContent += `${msg.text}\n\n`;
        textContent += `--------------------------------------------------\n\n`;
      }

      // Blobでファイルとしてダウンロード
      const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      
      // 現在の日時をファイル名にする
      const now = new Date();
      const filename = `Gemini_Chat_${now.getFullYear()}${String(now.getMonth()+1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}.txt`;

      // ダウンロードの実行
      await chrome.downloads.download({
        url: url,
        filename: filename,
        saveAs: true
      });

      statusMessage.textContent = "保存が完了しました！";
      
    } catch (error) {
      statusMessage.textContent = error.message;
      statusMessage.className = "error";
    } finally {
      extractBtn.disabled = false;
    }
  });
});
