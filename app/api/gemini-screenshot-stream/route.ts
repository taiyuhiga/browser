import { NextRequest } from 'next/server';
import { geminiSessions } from '@/src/mastra/tools/geminiComputerUseTool';

// 動的なレンダリングを強制（SSEストリーミングに必要）
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// セッションごとのインターバルを管理
const screenshotIntervals = new Map<string, NodeJS.Timeout>();

// セッションごとの最新スクリーンショットファイル名をキャッシュ（重複読み込みを防ぐ）
const lastScreenshotFiles = new Map<string, string>();

// Gemini Computer Useのスクリーンショットストリームエンドポイント（SSE）
export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId');
  
  if (!sessionId) {
    return new Response('Missing sessionId parameter', { status: 400 });
  }

  // SSEストリームを作成（セッションが見つからない場合でも開始）
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      
      // SSEヘッダーを送信
      const send = (data: string) => {
        controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      };
      
      // 接続メッセージを送信
      send(JSON.stringify({ type: 'connected', sessionId }));
      
      console.log(`📸 Starting SSE screenshot stream for session ${sessionId}`);
      
      // 既存のインターバルをクリア
      const existingInterval = screenshotIntervals.get(sessionId);
      if (existingInterval) {
        clearInterval(existingInterval);
      }
      
      let waitForSessionAttempts = 0;
      const maxWaitAttempts = 60; // 30秒間待機（500ms × 60）
      let sessionFound = false;
      
      // スクリーンショットを定期的に送信（200msごと - リアルタイム性向上）
      const interval = setInterval(async () => {
        try {
          const path = await import('path');
          const fs = await import('fs/promises');
          
          // セッションの状態を確認（まずMapから、次にファイルシステムから）
          let currentSession = geminiSessions.get(sessionId);
          
          // Mapにセッションが見つからない場合、ファイルシステムから読み込む
          if (!currentSession) {
            try {
              const path = await import('path');
              const fs = await import('fs/promises');
              const sessionFile = path.join(process.cwd(), 'public', 'gemini-sessions', `${sessionId}.json`);
              
              try {
                const sessionData = await fs.readFile(sessionFile, 'utf-8');
                const parsed = JSON.parse(sessionData);
                // ファイルから読み込んだセッション情報をMapに追加
                currentSession = {
                  sessionId: parsed.sessionId,
                  status: parsed.status,
                  output: parsed.output || '',
                  screenshots: [],
                  process: null, // プロセス情報は保持できない
                };
                geminiSessions.set(sessionId, currentSession);
                console.log(`📂 Session loaded from file: ${sessionId}`);
              } catch (fileError) {
                // ファイルが見つからない場合は無視
              }
            } catch (error) {
              // エラーは無視して続行
            }
          }
          
          // セッションが見つからない場合、少し待ってから再試行
          if (!currentSession) {
            waitForSessionAttempts++;
            
            // セッションが作成されるのを待つ（最大30秒）
            if (waitForSessionAttempts < maxWaitAttempts) {
              // 最初の数回だけメッセージを送信（スパムを防ぐ）
              if (waitForSessionAttempts % 4 === 0 || waitForSessionAttempts <= 3) {
                send(JSON.stringify({
                  type: 'status',
                  status: 'waiting',
                  message: `セッションの作成を待っています... (${Math.floor(waitForSessionAttempts * 0.5)}秒)`,
                }));
              }
              return;
            }
            
            // 30秒待ってもセッションが見つからない場合、エラーを送信
            send(JSON.stringify({
              type: 'error',
              message: 'Session not found. The session may have expired or not been created yet.',
            }));
            clearInterval(interval);
            screenshotIntervals.delete(sessionId);
            setTimeout(() => {
              controller.close();
            }, 1000);
            return;
          }
          
          // セッションが見つかったら、待機カウンターをリセット
          if (!sessionFound) {
            sessionFound = true;
            console.log(`✅ Session found: ${sessionId}`);
            send(JSON.stringify({
              type: 'status',
              status: 'running',
              message: 'セッションが見つかりました。スクリーンショットを取得中...',
            }));
          }
          waitForSessionAttempts = 0;
          
          // スクリーンショットディレクトリから最新のスクリーンショットを取得
          const outputDir = path.join(process.cwd(), 'public', 'gemini-screenshots', sessionId);
          
          try {
            const files = await fs.readdir(outputDir);
            const pngFiles = files.filter(f => f.endsWith('.png')).sort();
            
            if (pngFiles.length > 0) {
              // 最新のスクリーンショットを取得
              const latestFile = pngFiles[pngFiles.length - 1];
              const lastFile = lastScreenshotFiles.get(sessionId);
              
              // 新しいファイルの場合のみ読み込む（パフォーマンス向上）
              if (latestFile !== lastFile) {
                const filePath = path.join(outputDir, latestFile);
                const buffer = await fs.readFile(filePath);
                const base64 = `data:image/png;base64,${buffer.toString('base64')}`;
                
                // キャッシュを更新
                lastScreenshotFiles.set(sessionId, latestFile);
                
                // スクリーンショットを送信
                send(JSON.stringify({
                  type: 'screenshot',
                  image: base64,
                  status: currentSession.status,
                  output: currentSession.output?.substring(0, 500),
                }));
              } else {
                // ファイルが変わっていない場合でも、ステータス更新を送信（接続維持）
                send(JSON.stringify({
                  type: 'status',
                  status: currentSession.status,
                  output: currentSession.output?.substring(0, 500),
                }));
              }
            } else {
              // スクリーンショットがまだない場合
              send(JSON.stringify({
                type: 'status',
                status: currentSession.status,
                output: currentSession.output?.substring(0, 500),
              }));
            }
          } catch (error) {
            // ディレクトリが存在しない、またはスクリーンショットがない場合
            send(JSON.stringify({
              type: 'status',
              status: currentSession.status,
              output: currentSession.output?.substring(0, 500),
            }));
          }
          
          // セッションが完了またはエラーの場合、ストリームを終了
          if (currentSession.status === 'completed' || currentSession.status === 'error') {
            send(JSON.stringify({
              type: 'completed',
              status: currentSession.status,
              output: currentSession.output,
            }));
            clearInterval(interval);
            screenshotIntervals.delete(sessionId);
            // 少し待ってからストリームを閉じる
            setTimeout(() => {
              controller.close();
            }, 1000);
          }
        } catch (error) {
          console.error('Screenshot stream error:', error);
          send(JSON.stringify({
            type: 'error',
            message: error instanceof Error ? error.message : 'Failed to capture screenshot',
          }));
        }
      }, 200); // 200msごとに更新（リアルタイム性向上）
      
      screenshotIntervals.set(sessionId, interval);
      
      // クライアントが切断した場合のクリーンアップ
      req.signal.addEventListener('abort', () => {
        console.log(`📸 SSE connection closed for session ${sessionId}`);
        clearInterval(interval);
        screenshotIntervals.delete(sessionId);
        lastScreenshotFiles.delete(sessionId); // キャッシュもクリア
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'X-Accel-Buffering': 'no', // Nginxバッファリングを無効化
    },
  });
}

