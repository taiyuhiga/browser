import { NextRequest, NextResponse } from 'next/server';
import { geminiSessions } from '@/src/mastra/tools/geminiComputerUseTool';

// 動的なレンダリングを強制
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// WebRTCシグナリング用のセッション管理
const webrtcSessions = new Map<string, {
  offer: RTCSessionDescriptionInit | null;
  answer: RTCSessionDescriptionInit | null;
  candidates: RTCIceCandidateInit[];
}>();

// WebRTCシグナリングエンドポイント
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { sessionId, type, sdp, candidate } = body;

    if (!sessionId) {
      return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });
    }

    let session = webrtcSessions.get(sessionId);
    if (!session) {
      session = {
        offer: null,
        answer: null,
        candidates: [],
      };
      webrtcSessions.set(sessionId, session);
    }

    switch (type) {
      case 'offer':
        // クライアントからのオファーを受信
        session.offer = sdp;
        return NextResponse.json({ type: 'offer-received' });

      case 'answer':
        // クライアントからのアンサーを受信
        session.answer = sdp;
        return NextResponse.json({ type: 'answer-received' });

      case 'ice-candidate':
        // ICE候補を受信
        if (candidate) {
          session.candidates.push(candidate);
        }
        return NextResponse.json({ type: 'candidate-received' });

      case 'get-offer':
        // サーバー側のオファーを取得（現在は使用しない）
        return NextResponse.json({ type: 'no-offer' });

      default:
        return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
    }
  } catch (error) {
    console.error('WebRTC signaling error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// スクリーンショットストリームエンドポイント（WebRTC用の高頻度ストリーム）
export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId');
  
  if (!sessionId) {
    return new Response('Missing sessionId parameter', { status: 400 });
  }

  // 高頻度でスクリーンショットを送信するストリーム（30fps = 33ms間隔）
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      
      const send = (data: string) => {
        controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      };
      
      send(JSON.stringify({ type: 'connected', sessionId }));
      
      console.log(`📹 Starting WebRTC screenshot stream for session ${sessionId}`);
      
      let waitForSessionAttempts = 0;
      const maxWaitAttempts = 60;
      let sessionFound = false;
      
      const interval = setInterval(async () => {
        try {
          const path = await import('path');
          const fs = await import('fs/promises');
          
          let currentSession = geminiSessions.get(sessionId);
          
          if (!currentSession) {
            try {
              const sessionFile = path.join(process.cwd(), 'public', 'gemini-sessions', `${sessionId}.json`);
              try {
                const sessionData = await fs.readFile(sessionFile, 'utf-8');
                const parsed = JSON.parse(sessionData);
                currentSession = {
                  sessionId: parsed.sessionId,
                  status: parsed.status,
                  output: parsed.output || '',
                  screenshots: [],
                  process: null,
                };
                geminiSessions.set(sessionId, currentSession);
              } catch (fileError) {
                // ファイルが見つからない場合は無視
              }
            } catch (error) {
              // エラーは無視して続行
            }
          }
          
          if (!currentSession) {
            waitForSessionAttempts++;
            if (waitForSessionAttempts < maxWaitAttempts) {
              if (waitForSessionAttempts % 4 === 0 || waitForSessionAttempts <= 3) {
                send(JSON.stringify({
                  type: 'status',
                  status: 'waiting',
                  message: `セッションの作成を待っています... (${Math.floor(waitForSessionAttempts * 0.033)}秒)`,
                }));
              }
              return;
            }
            
            send(JSON.stringify({
              type: 'error',
              message: 'Session not found',
            }));
            clearInterval(interval);
            setTimeout(() => {
              controller.close();
            }, 1000);
            return;
          }
          
          if (!sessionFound) {
            sessionFound = true;
            console.log(`✅ Session found: ${sessionId}`);
            send(JSON.stringify({
              type: 'status',
              status: 'running',
              message: 'セッションが見つかりました。動画ストリームを開始します...',
            }));
          }
          waitForSessionAttempts = 0;
          
          const outputDir = path.join(process.cwd(), 'public', 'gemini-screenshots', sessionId);
          
          try {
            const files = await fs.readdir(outputDir);
            const pngFiles = files.filter(f => f.endsWith('.png')).sort();
            
            if (pngFiles.length > 0) {
              const latestFile = pngFiles[pngFiles.length - 1];
              const filePath = path.join(outputDir, latestFile);
              const buffer = await fs.readFile(filePath);
              const base64 = buffer.toString('base64');
              
              // タイムスタンプ付きで送信（動画フレームとして）
              send(JSON.stringify({
                type: 'frame',
                image: base64,
                timestamp: Date.now(),
                status: currentSession.status,
                output: currentSession.output?.substring(0, 500),
              }));
            } else {
              send(JSON.stringify({
                type: 'status',
                status: currentSession.status,
                output: currentSession.output?.substring(0, 500),
              }));
            }
          } catch (error) {
            send(JSON.stringify({
              type: 'status',
              status: currentSession.status,
              output: currentSession.output?.substring(0, 500),
            }));
          }
          
          if (currentSession.status === 'completed' || currentSession.status === 'error') {
            send(JSON.stringify({
              type: 'completed',
              status: currentSession.status,
              output: currentSession.output,
            }));
            clearInterval(interval);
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
      }, 33); // 30fps = 33ms間隔
      
      req.signal.addEventListener('abort', () => {
        console.log(`📹 WebRTC stream closed for session ${sessionId}`);
        clearInterval(interval);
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
      'X-Accel-Buffering': 'no',
    },
  });
}

