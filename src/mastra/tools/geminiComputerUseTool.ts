import { z } from 'zod';
import { createTool } from '@mastra/core/tools';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs/promises';

// Geminiセッションの管理
export const geminiSessions = new Map<string, {
  process: any;
  sessionId: string;
  screenshots: string[];
  status: 'running' | 'completed' | 'error';
  output: string;
}>();

const geminiComputerUseToolInputSchema = z.object({
  query: z.string().describe('Natural language instruction for the browser agent'),
  initialUrl: z.string().optional().default('https://www.google.com').describe('Initial URL to load'),
  highlightMouse: z.boolean().optional().default(false).describe('Highlight mouse cursor in screenshots'),
  model: z.string().optional().default('gemini-2.5-computer-use-preview-10-2025').describe('Gemini model to use'),
});

const geminiComputerUseToolOutputSchema = z.object({
  success: z.boolean().describe('Whether the operation succeeded'),
  sessionId: z.string().describe('Gemini session ID'),
  liveViewUrl: z.string().describe('Live view URL for real-time browser viewing'),
  replayUrl: z.string().describe('Replay URL (same as liveViewUrl for Gemini)'),
  message: z.string().describe('Result message'),
  output: z.string().optional().describe('Agent output'),
});

export const geminiComputerUseTool = createTool({
  id: 'gemini-computer-use',
  description: 'AI-powered browser automation using Gemini vision model. The AI can see the screen and perform complex tasks autonomously.',
  inputSchema: geminiComputerUseToolInputSchema,
  outputSchema: geminiComputerUseToolOutputSchema,
  execute: async ({ context }) => {
    try {
      const { query, initialUrl, highlightMouse, model } = context;
      
      // Generate session ID
      const sessionId = `gemini-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
      
      console.log(`🤖 Starting Gemini Computer Use session: ${sessionId}`);
      console.log(`Query: ${query}`);
      
      // Prepare output directory for screenshots
      const outputDir = path.join(process.cwd(), 'public', 'gemini-screenshots', sessionId);
      await fs.mkdir(outputDir, { recursive: true });
      
      // Prepare Python script path - use absolute path
      const pythonScriptPath = '/Users/higataiyu/ブラウザー操作/computer-use-preview/main.py';
      const venvPython = '/Users/higataiyu/ブラウザー操作/computer-use-preview/.venv/bin/python';
      
      // Build command arguments
      const args = [
        pythonScriptPath,
        '--query', query,
        '--env', 'playwright',
        '--initial_url', initialUrl || 'https://www.google.com',
        '--model', model || 'gemini-2.5-computer-use-preview-10-2025',
      ];
      
      if (highlightMouse) {
        args.push('--highlight_mouse');
      }
      
      // スクリーンショットの保存先を環境変数で指定
      const env = {
        ...process.env,
        GEMINI_API_KEY: process.env.GEMINI_API_KEY,
        PYTHONUNBUFFERED: '1',
        GEMINI_SCREENSHOT_DIR: outputDir,
        GEMINI_SESSION_ID: sessionId,
      };
      
      // Start the Gemini agent process
      const geminiProcess = spawn(venvPython, args, {
        env,
        cwd: path.dirname(pythonScriptPath),
      });
      
      // スクリーンショットを定期的に取得して保存する（Playwrightのページに直接アクセスできないため、別の方法を検討）
      // 現在は、Pythonスクリプトの出力からスクリーンショットのパスを抽出する方法を使用
      
      let output = '';
      let errorOutput = '';
      const screenshots: string[] = [];
      
      geminiProcess.stdout?.on('data', async (data) => {
        const text = data.toString();
        output += text;
        console.log('[Gemini] ' + text.trim());
        
        // セッションの出力をリアルタイムで更新
        const session = geminiSessions.get(sessionId);
        if (session) {
          session.output = output;
          
          // ファイルシステムのセッション情報も更新（定期的に）
          if (output.length % 100 === 0) { // 100文字ごとに更新（よりリアルタイムに）
            try {
              const sessionFile = path.join(process.cwd(), 'public', 'gemini-sessions', `${sessionId}.json`);
              await fs.writeFile(sessionFile, JSON.stringify({
                sessionId,
                status: session.status,
                output: session.output,
                createdAt: new Date().toISOString(),
              }), 'utf-8');
            } catch (error) {
              // エラーは無視
            }
          }
        }
        
        // スクリーンショットのパスを抽出（実装に応じて調整）
        const screenshotMatch = text.match(/Screenshot saved: (.+)/);
        if (screenshotMatch) {
          screenshots.push(screenshotMatch[1]);
        }
      });
      
      geminiProcess.stderr?.on('data', (data) => {
        errorOutput += data.toString();
        console.error('[Gemini Error] ' + data.toString().trim());
      });
      
      // Store session info
      const sessionInfo = {
        process: geminiProcess,
        sessionId,
        screenshots,
        status: 'running' as const,
        output: '',
      };
      geminiSessions.set(sessionId, sessionInfo);
      
      // セッション情報をファイルシステムにも保存（APIルートからもアクセス可能にするため）
      try {
        const sessionFile = path.join(process.cwd(), 'public', 'gemini-sessions', `${sessionId}.json`);
        await fs.mkdir(path.dirname(sessionFile), { recursive: true });
        await fs.writeFile(sessionFile, JSON.stringify({
          sessionId,
          status: 'running',
          output: '',
          createdAt: new Date().toISOString(),
        }), 'utf-8');
        console.log(`💾 Session info saved to: ${sessionFile}`);
      } catch (error) {
        console.error('Failed to save session info to file:', error);
      }
      
      // Don't wait for completion - return immediately with live view URL
      const host = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
      const liveViewUrl = `${host}/gemini-live-view?sessionId=${sessionId}`;
      
      // Update session when process completes
      geminiProcess.on('close', async (code) => {
        const session = geminiSessions.get(sessionId);
        if (session) {
          session.status = code === 0 ? 'completed' : 'error';
          session.output = output;
          console.log(`✅ Gemini session ${sessionId} completed with code ${code}`);
          
          // ファイルシステムのセッション情報も更新
          try {
            const sessionFile = path.join(process.cwd(), 'public', 'gemini-sessions', `${sessionId}.json`);
            await fs.writeFile(sessionFile, JSON.stringify({
              sessionId,
              status: session.status,
              output: session.output,
              createdAt: new Date().toISOString(),
            }), 'utf-8');
          } catch (error) {
            console.error('Failed to update session info file:', error);
          }
        }
      });
      
      // Wait a moment to ensure process started
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      return {
        success: true,
        sessionId,
        liveViewUrl,
        replayUrl: liveViewUrl,
        message: `🤖 Gemini Computer Useエージェントを起動しました。

タスク: ${query}

🔗 ライブビュー: ${liveViewUrl}
AIがブラウザ操作を実行している様子をリアルタイムで確認できます。`,
        output: output.substring(0, 500),
      };
    } catch (error) {
      console.error('Gemini Computer Use error:', error);
      return {
        success: false,
        sessionId: '',
        liveViewUrl: '',
        replayUrl: '',
        message: `エラーが発生しました: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  },
});

