import { z } from 'zod';
import { createTool } from '@mastra/core/tools';
import { geminiSessions } from './geminiComputerUseTool';
import path from 'path';
import fs from 'fs/promises';

const geminiResultToolInputSchema = z.object({
  sessionId: z.string().describe('Gemini session ID to check for completion and get results'),
  maxAttempts: z.number().optional().describe('Optional: number of polling attempts before returning running status (default 10, ~30秒)'),
  pollIntervalMs: z.number().optional().describe('Optional: interval in milliseconds between polling attempts (default 3000ms)'),
});

const geminiResultToolOutputSchema = z.object({
  success: z.boolean(),
  status: z.enum(['running', 'completed', 'error']).describe('Session status'),
  output: z.string().optional().describe('Agent output/result'),
  message: z.string().describe('Summary message'),
});

export const geminiResultTool = createTool({
  id: 'gemini-result',
  description: 'MANDATORY: After calling geminiComputerUseTool, you MUST call this tool with the sessionId to get the final results. Check the status field - if "running", wait and check again. If "completed", show the output to the user. If "error", report the error. Keep checking until you get "completed" or "error" status.',
  inputSchema: geminiResultToolInputSchema,
  outputSchema: geminiResultToolOutputSchema,
  execute: async ({ context }) => {
    try {
      const { sessionId } = context;
      const maxAttempts = context.maxAttempts ?? 10; // 約30秒
      const pollIntervalMs = context.pollIntervalMs ?? 3000;

      const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

      const readSession = async () => {
        const session = geminiSessions.get(sessionId);
        if (session) {
          return {
            status: session.status,
            output: session.output,
          };
        }

        try {
          const sessionFile = path.join(process.cwd(), 'public', 'gemini-sessions', `${sessionId}.json`);
          const fileContent = await fs.readFile(sessionFile, 'utf-8');
          const sessionData = JSON.parse(fileContent);
          return {
            status: sessionData.status as 'running' | 'completed' | 'error',
            output: sessionData.output as string | undefined,
          };
        } catch (fileError) {
          return null;
        }
      };

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const sessionState = await readSession();

        if (!sessionState) {
          return {
            success: false,
            status: 'error',
            output: '',
            message: `セッション ${sessionId} が見つかりません。`,
          };
        }

        const { status, output = '' } = sessionState;

        if (status === 'completed') {
          const lines = output.split('\n').filter(line => line.trim());
          const lastLines = lines.slice(-15).join('\n');
          const summary = lastLines.length > 0 ? lastLines : output;

          return {
            success: true,
            status: 'completed',
            output,
            message: `✅ ブラウザ操作が完了しました。\n\n${summary.substring(0, 1500)}${summary.length > 1500 ? '...' : ''}`,
          };
        }

        if (status === 'error') {
          return {
            success: false,
            status: 'error',
            output,
            message: `❌ エラーが発生しました: ${output || 'Unknown error'}`,
          };
        }

        // Still running - wait and poll again
        if (attempt < maxAttempts - 1) {
          await sleep(pollIntervalMs);
          continue;
        }

        // Attempts exhausted, return running status with guidance
        return {
          success: true,
          status: 'running',
          output,
          message: `⏳ ブラウザ操作を実行中です...\n\n現在の進捗:\n${output.substring(0, 800)}${output.length > 800 ? '...' : ''}\n\n※ まだ完了していないため、数秒待って再度このツールを呼び出してください。`,
        };
      }

      // Should not reach here due to loop structure
      return {
        success: true,
        status: 'running',
        output: '',
        message: '⏳ 処理が継続中です。数秒待って再度結果を確認してください。',
      };
    } catch (error) {
      return {
        success: false,
        status: 'error',
        output: '',
        message: `エラーが発生しました: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  },
});

