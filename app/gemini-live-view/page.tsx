'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function GeminiLiveViewPage() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get('sessionId');
  const [currentScreenshot, setCurrentScreenshot] = useState<string>('');
  const [status, setStatus] = useState<'loading' | 'running' | 'completed' | 'error'>('loading');
  const [output, setOutput] = useState<string>('');

  useEffect(() => {
    if (!sessionId) return;

    let eventSource: EventSource | null = null;
    let reconnectAttempts = 0;
    const maxReconnectAttempts = 5;
    let reconnectTimeout: NodeJS.Timeout | null = null;

    // EventSourceを使用してリアルタイムストリーミング
    const connectSSE = () => {
      // 既存の接続を閉じる
      if (eventSource) {
        eventSource.close();
      }

      const streamUrl = `/api/gemini-screenshot-stream?sessionId=${sessionId}`;
      console.log('🔗 Connecting to SSE stream:', streamUrl);
      
      try {
        eventSource = new EventSource(streamUrl);
        
        eventSource.onopen = () => {
          console.log('✅ SSE connection opened');
          setStatus('running');
          reconnectAttempts = 0; // 接続成功したらリセット
        };
        
        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            
            if (data.type === 'connected') {
              console.log('✅ SSE connected:', data.sessionId);
              setStatus('running');
              reconnectAttempts = 0; // 接続成功したらリセット
            } else if (data.type === 'screenshot' && data.image) {
              // スクリーンショットを受信 - リアルタイムで更新（キャッシュバスター付き）
              // タイムスタンプを追加してブラウザキャッシュを回避し、常に最新画像を表示
              const timestamp = Date.now();
              setCurrentScreenshot(`${data.image}?t=${timestamp}`);
              setStatus(data.status || 'running');
              
              if (data.output) {
                setOutput(data.output);
              }
              
              // セッションが完了またはエラーの場合
              if (data.status === 'completed' || data.status === 'error') {
                setStatus(data.status);
                if (eventSource) {
                  eventSource.close();
                }
              }
          } else if (data.type === 'status') {
            // ステータス更新のみ
            const statusValue = data.status || 'running';
            setStatus(statusValue === 'waiting' ? 'loading' : statusValue);
            
            if (data.message) {
              setOutput(prev => prev ? prev + '\n' + data.message : data.message);
            }
            
            if (data.output) {
              setOutput(data.output);
            }
            
            if (data.status === 'completed' || data.status === 'error') {
              setStatus(data.status);
              if (eventSource) {
                eventSource.close();
              }
            }
            } else if (data.type === 'completed') {
              // セッション完了
              setStatus('completed');
              if (eventSource) {
                eventSource.close();
              }
            } else if (data.type === 'error') {
              console.error('SSE error:', data.message);
              setStatus('error');
              setOutput(prev => prev + '\n\nエラー: ' + (data.message || 'Unknown error'));
            }
          } catch (error) {
            console.error('Error parsing SSE message:', error);
          }
        };
        
        eventSource.onerror = (error) => {
          const readyState = eventSource?.readyState;
          console.error('SSE connection error:', {
            error,
            readyState,
            url: streamUrl,
            attempts: reconnectAttempts
          });
          
          // 接続が閉じられた場合（404エラーなど）
          if (readyState === EventSource.CLOSED) {
            reconnectAttempts++;
            
            if (reconnectAttempts >= maxReconnectAttempts) {
              console.error('Max reconnect attempts reached. Stopping reconnection.');
              setStatus('error');
              setOutput(prev => prev + '\n\n⚠️ セッションが見つかりません。セッションが終了したか、まだ開始されていません。');
              if (eventSource) {
                eventSource.close();
              }
              return;
            }
            
            // セッションが見つからない場合、少し長めに待ってから再接続
            console.log(`Retrying connection (attempt ${reconnectAttempts}/${maxReconnectAttempts})...`);
            reconnectTimeout = setTimeout(() => {
              connectSSE();
            }, 3000 * reconnectAttempts); // 指数バックオフ
          } else {
            // その他のエラーの場合
            setStatus('error');
            reconnectAttempts++;
            
            if (reconnectAttempts < maxReconnectAttempts) {
              reconnectTimeout = setTimeout(() => {
                connectSSE();
              }, 3000);
            } else {
              console.error('Max reconnect attempts reached. Stopping reconnection.');
              setStatus('error');
              if (eventSource) {
                eventSource.close();
              }
            }
          }
        };
      } catch (error) {
        console.error('Failed to create EventSource:', error);
        setStatus('error');
        setOutput(prev => prev + '\n\nエラー: EventSourceの作成に失敗しました');
      }
    };
    
    // SSE接続を開始
    connectSSE();
    
    // クリーンアップ
    return () => {
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [sessionId]);

  if (!sessionId) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-800 mb-4">セッションIDが必要です</h1>
          <p className="text-gray-600">URLにsessionIdパラメータが含まれていません。</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-gradient-to-br from-purple-500 to-purple-700">
      {/* Header */}
      <div className="bg-white/95 backdrop-blur-sm px-5 py-3 shadow-md flex items-center justify-between">
        <h1 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
          <span>🤖</span>
          Gemini Computer Use - ライブビュー
        </h1>
        <div className="flex items-center gap-2 text-sm">
          <div className={`w-2 h-2 rounded-full ${
            status === 'completed' ? 'bg-blue-500' :
            status === 'error' ? 'bg-red-500' :
            'bg-green-500 animate-pulse'
          }`} />
          <span className="text-gray-700">
            {status === 'completed' ? '✅ 完了' :
             status === 'error' ? '❌ エラー' :
             '🤖 AI実行中'}
          </span>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center p-5 overflow-hidden">
        {status === 'error' && !currentScreenshot ? (
          <div className="text-center text-white max-w-md">
            <div className="text-6xl mb-4">⚠️</div>
            <p className="text-lg font-medium mb-2">セッションが見つかりません</p>
            <p className="text-sm opacity-90 mb-4">
              セッションが終了したか、まだ開始されていません。
            </p>
            <p className="text-xs opacity-75 font-mono bg-black/30 px-3 py-2 rounded">
              Session ID: {sessionId}
            </p>
          </div>
        ) : !currentScreenshot ? (
          <div className="text-center text-white">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto mb-4" />
            <p className="text-lg font-medium">Gemini AIがブラウザを操作しています...</p>
            <p className="text-sm mt-2 opacity-90">リアルタイム映像を取得中...</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow-2xl p-2.5 max-w-full max-h-full flex items-center justify-center">
            <img
              src={currentScreenshot}
              alt="ブラウザ画面"
              className="max-w-full max-h-[calc(100vh-200px)] object-contain rounded-lg"
              key={currentScreenshot} // 強制的に再レンダリングしてリアルタイム更新を確実にする
              style={{ imageRendering: 'auto' }} // 画像レンダリングを最適化
              loading="eager" // 遅延読み込みを無効化して即座に表示
            />
          </div>
        )}
      </div>

      {/* Agent Output - 非表示 */}
      {false && output && (
        <div className="absolute top-16 right-5 max-w-xs bg-white/95 backdrop-blur-sm p-3 rounded-lg shadow-lg text-xs max-h-[calc(100vh-200px)] overflow-y-auto">
          <div className="font-semibold mb-2 text-gray-800">🤖 AIエージェントログ</div>
          <div className="font-mono text-gray-600 whitespace-pre-wrap">{output}</div>
        </div>
      )}

      {/* Session Info */}
      <div className="absolute bottom-5 left-1/2 transform -translate-x-1/2 bg-black/80 text-white px-4 py-2 rounded-full text-xs backdrop-blur-sm">
        Session ID: {sessionId}
      </div>
    </div>
  );
}

