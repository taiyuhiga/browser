import { NextRequest, NextResponse } from 'next/server';

// Gemini Computer Useのライブビューページ
export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId');
  
  if (!sessionId) {
    return new NextResponse('Missing sessionId parameter', { status: 400 });
  }

  const host = req.headers.get('host') || 'localhost:3000';
  const protocol = req.headers.get('x-forwarded-proto') || 'http';
  const streamUrl = `${protocol}://${host}/api/gemini-screenshot-stream?sessionId=${sessionId}`;

  const html = `
<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Gemini Computer Use - ライブビュー</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      height: 100vh;
      overflow: hidden;
    }
    .header {
      background: rgba(255, 255, 255, 0.95);
      padding: 12px 20px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
      display: flex;
      align-items: center;
      justify-content: space-between;
      backdrop-filter: blur(10px);
    }
    .header h1 {
      font-size: 18px;
      color: #333;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .status {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
    }
    .status-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #10b981;
      animation: pulse 2s infinite;
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.5; }
    }
    .container {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      overflow: hidden;
    }
    .screen-wrapper {
      background: white;
      border-radius: 12px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
      padding: 10px;
      max-width: 100%;
      max-height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    #screen {
      max-width: 100%;
      max-height: calc(100vh - 120px);
      object-fit: contain;
      border-radius: 8px;
      display: block;
    }
    .loading {
      text-align: center;
      color: white;
    }
    .loading-spinner {
      width: 50px;
      height: 50px;
      border: 4px solid rgba(255,255,255,0.3);
      border-top-color: white;
      border-radius: 50%;
      animation: spin 1s linear infinite;
      margin: 0 auto 20px;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    .info {
      position: absolute;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(0,0,0,0.8);
      color: white;
      padding: 8px 16px;
      border-radius: 20px;
      font-size: 12px;
      backdrop-filter: blur(10px);
    }
    .agent-output {
      position: absolute;
      top: 60px;
      right: 20px;
      max-width: 300px;
      background: rgba(255, 255, 255, 0.95);
      padding: 12px;
      border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      font-size: 12px;
      max-height: calc(100vh - 200px);
      overflow-y: auto;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>
      <span>🤖</span>
      Gemini Computer Use - ライブビュー
    </h1>
    <div class="status">
      <div class="status-dot" id="status-dot"></div>
      <span id="status-text">AIエージェント実行中...</span>
    </div>
  </div>
  
  <div class="container">
    <div id="loading" class="loading">
      <div class="loading-spinner"></div>
      <p>Gemini AIがブラウザを操作しています...</p>
      <p style="margin-top: 10px; font-size: 14px;">スクリーンショットを取得中...</p>
    </div>
    <div class="screen-wrapper" style="display: none;">
      <img id="screen" alt="ブラウザ画面" />
    </div>
  </div>

  <div class="agent-output" id="agent-output" style="display: none;">
    <div style="font-weight: 600; margin-bottom: 8px;">🤖 AIエージェントログ</div>
    <div id="output-content" style="font-family: monospace; font-size: 11px; color: #666;"></div>
  </div>

  <div class="info">
    Session ID: ${sessionId}
  </div>

  <script>
    const screenImg = document.getElementById('screen');
    const loadingDiv = document.getElementById('loading');
    const screenWrapper = document.querySelector('.screen-wrapper');
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');
    const agentOutput = document.getElementById('agent-output');
    const outputContent = document.getElementById('output-content');
    
    let hasScreenshot = false;
    let eventSource = null;
    
    // EventSourceを使用してリアルタイムストリーミング
    function connectSSE() {
      const streamUrl = '${streamUrl}';
      console.log('🔗 Connecting to SSE stream:', streamUrl);
      
      eventSource = new EventSource(streamUrl);
      
      eventSource.onopen = () => {
        console.log('✅ SSE connection opened');
        statusText.textContent = '🤖 接続中...';
      };
      
      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          if (data.type === 'connected') {
            console.log('✅ SSE connected:', data.sessionId);
            statusText.textContent = '🤖 AI実行中';
          } else if (data.type === 'screenshot' && data.image) {
            // スクリーンショットを受信
            if (!hasScreenshot) {
              loadingDiv.style.display = 'none';
              screenWrapper.style.display = 'flex';
              hasScreenshot = true;
            }
            
            // リアルタイムで画像を更新
            screenImg.src = data.image;
            statusDot.style.background = '#10b981';
            
            // ステータスを更新
            if (data.status === 'completed') {
              statusText.textContent = '✅ 完了';
              statusDot.style.background = '#3b82f6';
              statusDot.style.animation = 'none';
              if (eventSource) {
                eventSource.close();
              }
            } else if (data.status === 'error') {
              statusText.textContent = '❌ エラー';
              statusDot.style.background = '#ef4444';
              statusDot.style.animation = 'none';
              if (eventSource) {
                eventSource.close();
              }
            } else {
              statusText.textContent = '🤖 AI実行中';
            }
            
            // AIエージェントの出力を表示（非表示）
            // if (data.output) {
            //   agentOutput.style.display = 'block';
            //   outputContent.textContent = data.output;
            // }
          } else if (data.type === 'status') {
            // ステータス更新のみ
            if (data.status === 'completed') {
              statusText.textContent = '✅ 完了';
              statusDot.style.background = '#3b82f6';
              statusDot.style.animation = 'none';
              if (eventSource) {
                eventSource.close();
              }
            } else if (data.status === 'error') {
              statusText.textContent = '❌ エラー';
              statusDot.style.background = '#ef4444';
              statusDot.style.animation = 'none';
              if (eventSource) {
                eventSource.close();
              }
            }
            
            // AIエージェントログは非表示
            // if (data.output) {
            //   agentOutput.style.display = 'block';
            //   outputContent.textContent = data.output;
            // }
          } else if (data.type === 'completed') {
            // セッション完了
            statusText.textContent = '✅ 完了';
            statusDot.style.background = '#3b82f6';
            statusDot.style.animation = 'none';
            if (eventSource) {
              eventSource.close();
            }
          } else if (data.type === 'error') {
            console.error('SSE error:', data.message);
            statusText.textContent = '❌ エラー: ' + data.message;
            statusDot.style.background = '#ef4444';
            statusDot.style.animation = 'none';
          }
        } catch (error) {
          console.error('Error parsing SSE message:', error);
        }
      };
      
      eventSource.onerror = (error) => {
        console.error('SSE connection error:', error);
        
        // 404エラーの場合（セッションが見つからない）
        if (eventSource.readyState === EventSource.CLOSED) {
          statusText.textContent = '⚠️ セッションが見つかりません';
          statusDot.style.background = '#f59e0b';
          loadingDiv.innerHTML = '<div class="loading-spinner"></div><p>セッションが見つかりません</p><p style="margin-top: 10px; font-size: 14px;">セッションが終了したか、まだ開始されていません。</p>';
        } else {
          statusText.textContent = '⚠️ 接続エラー';
          statusDot.style.background = '#f59e0b';
          
          // エラー時は3秒後に再接続を試みる
          setTimeout(() => {
            if (eventSource) {
              eventSource.close();
            }
            connectSSE();
          }, 3000);
        }
      };
    }
    
    // SSE接続を開始
    connectSSE();
    
    // ページを離れる際に接続を閉じる
    window.addEventListener('beforeunload', () => {
      if (eventSource) {
        eventSource.close();
      }
    });
  </script>
</body>
</html>
  `;

  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
    },
  });
}

