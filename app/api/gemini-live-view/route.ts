import { NextRequest, NextResponse } from 'next/server';

// Gemini Computer Useのライブビューページ
export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId');
  
  if (!sessionId) {
    return new NextResponse('Missing sessionId parameter', { status: 400 });
  }

  const host = req.headers.get('host') || 'localhost:3000';
  const protocol = req.headers.get('x-forwarded-proto') || 'http';
  const streamUrl = `${protocol}://${host}/api/gemini-webrtc-signaling?sessionId=${sessionId}`;
  const signalingUrl = `${protocol}://${host}/api/gemini-webrtc-signaling`;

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
    #video {
      max-width: 100%;
      max-height: calc(100vh - 120px);
      object-fit: contain;
      border-radius: 8px;
      display: none;
      background: #000;
      width: 100%;
      height: auto;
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
      <p style="margin-top: 10px; font-size: 14px;">WebRTC動画ストリームを初期化中...</p>
    </div>
    <div class="screen-wrapper" style="display: none;">
      <img id="screen" alt="ブラウザ画面" />
      <video id="video" autoplay playsinline muted></video>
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
    const videoEl = document.getElementById('video');
    const loadingDiv = document.getElementById('loading');
    const screenWrapper = document.querySelector('.screen-wrapper');
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');
    const agentOutput = document.getElementById('agent-output');
    const outputContent = document.getElementById('output-content');
    
    const sessionId = '${sessionId}';
    const signalingUrl = '${signalingUrl}';
    const streamUrl = '${streamUrl}';
    
    let hasScreenshot = false;
    let eventSource = null;
    let canvas = null;
    let ctx = null;
    let mediaStream = null;
    let peerConnection = null;
    let frameQueue = [];
    let isProcessingFrame = false;
    
    // CanvasとMediaStreamの初期化（WebRTC動画ストリーミング用）
    function initWebRTCVideoStream() {
      try {
        // Canvasを作成
        canvas = document.createElement('canvas');
        canvas.width = 1920;
        canvas.height = 1080;
        ctx = canvas.getContext('2d', { 
          willReadFrequently: false,
          alpha: false 
        });
        
        // CanvasからMediaStreamを作成（30fps）
        mediaStream = canvas.captureStream(30);
        
        // Video要素にストリームを設定
        videoEl.srcObject = mediaStream;
        videoEl.play().then(() => {
          console.log('✅ Video stream playing');
        }).catch(err => {
          console.error('Failed to play video:', err);
        });
        
        // Video要素を表示
        videoEl.style.display = 'block';
        screenImg.style.display = 'none';
        
        console.log('✅ WebRTC video stream initialized');
        return true;
      } catch (error) {
        console.error('Failed to initialize WebRTC video stream:', error);
        return false;
      }
    }
    
    // 画像をCanvasに描画して動画フレームに変換（非同期処理）
    async function drawFrameToCanvas(imageData) {
      if (!canvas || !ctx) return;
      
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            // Canvasに画像を描画
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve();
          } catch (error) {
            console.error('Failed to draw image to canvas:', error);
            resolve();
          }
        };
        img.onerror = () => {
          console.error('Failed to load image');
          resolve();
        };
        img.src = imageData;
      });
    }
    
    // フレームキューを処理（30fpsで描画）
    async function processFrameQueue() {
      if (isProcessingFrame || frameQueue.length === 0) return;
      
      isProcessingFrame = true;
      const imageData = frameQueue.shift();
      
      if (imageData) {
        await drawFrameToCanvas(imageData);
      }
      
      isProcessingFrame = false;
      
      // 次のフレームを処理（33ms = 30fps）
      if (frameQueue.length > 0) {
        setTimeout(processFrameQueue, 33);
      } else {
        setTimeout(processFrameQueue, 16); // キューが空でも定期的にチェック
      }
    }
    
    // EventSourceを使用してリアルタイムストリーミング（WebRTC動画ストリーミング）
    function connectSSE() {
      console.log('🔗 Connecting to WebRTC video stream:', streamUrl);
      
      // WebRTC動画ストリームを初期化
      if (initWebRTCVideoStream()) {
        console.log('📹 WebRTC video streaming enabled');
        // フレーム処理ループを開始
        processFrameQueue();
      } else {
        console.warn('⚠️ WebRTC video stream initialization failed, falling back to image display');
      }
      
      eventSource = new EventSource(streamUrl);
      
      eventSource.onopen = () => {
        console.log('✅ Stream connection opened');
        statusText.textContent = '🤖 接続中...';
      };
      
      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          if (data.type === 'connected') {
            console.log('✅ Stream connected:', data.sessionId);
            statusText.textContent = '🤖 AI実行中';
          } else if (data.type === 'frame' && data.image) {
            // フレームを受信（base64エンコードされた画像）
            const imageData = 'data:image/png;base64,' + data.image;
            
            if (!hasScreenshot) {
              loadingDiv.style.display = 'none';
              screenWrapper.style.display = 'flex';
              hasScreenshot = true;
            }
            
            // WebRTC動画ストリーミングを使用している場合
            if (mediaStream && canvas) {
              // フレームをキューに追加（30fpsで処理）
              frameQueue.push(imageData);
              // キューが大きくなりすぎないように制限（最大10フレーム）
              if (frameQueue.length > 10) {
                frameQueue.shift();
              }
            } else {
              // フォールバック: 画像を直接表示
              screenImg.src = imageData;
            }
            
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
            
            // AIエージェントの出力を表示
            if (data.output) {
              agentOutput.style.display = 'block';
              outputContent.textContent = data.output;
            }
          } else if (data.type === 'screenshot' && data.image) {
            // 後方互換性: スクリーンショット形式もサポート
            const imageData = data.image;
            
            if (!hasScreenshot) {
              loadingDiv.style.display = 'none';
              screenWrapper.style.display = 'flex';
              hasScreenshot = true;
            }
            
            // WebRTC動画ストリーミングを使用している場合
            if (mediaStream && canvas) {
              // フレームをキューに追加
              frameQueue.push(imageData);
              if (frameQueue.length > 10) {
                frameQueue.shift();
              }
            } else {
              screenImg.src = imageData;
            }
            
            statusDot.style.background = '#10b981';
            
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
            
            if (data.output) {
              agentOutput.style.display = 'block';
              outputContent.textContent = data.output;
            }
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
            console.error('Stream error:', data.message);
            statusText.textContent = '❌ エラー: ' + data.message;
            statusDot.style.background = '#ef4444';
            statusDot.style.animation = 'none';
          }
        } catch (error) {
          console.error('Error parsing stream message:', error);
        }
      };
      
      eventSource.onerror = (error) => {
        console.error('Stream connection error:', error);
        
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
    
    // ストリーム接続を開始
    connectSSE();
    
    // ページを離れる際に接続を閉じる
    window.addEventListener('beforeunload', () => {
      if (eventSource) {
        eventSource.close();
      }
      if (peerConnection) {
        peerConnection.close();
      }
      if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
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

