import { z } from 'zod';
import { createTool } from '@mastra/core/tools';
import { geminiSessions } from './geminiComputerUseTool';
import path from 'path';
import fs from 'fs/promises';

const geminiScreenshotStreamToolInputSchema = z.object({
  sessionId: z.string().describe('Gemini session ID'),
});

const geminiScreenshotStreamToolOutputSchema = z.object({
  success: z.boolean(),
  screenshots: z.array(z.string()).describe('Array of screenshot base64 data'),
  status: z.enum(['running', 'completed', 'error']).describe('Session status'),
  output: z.string().optional().describe('Agent output so far'),
});

export const geminiScreenshotStreamTool = createTool({
  id: 'gemini-screenshot-stream',
  description: 'Get the latest screenshots from a Gemini Computer Use session',
  inputSchema: geminiScreenshotStreamToolInputSchema,
  outputSchema: geminiScreenshotStreamToolOutputSchema,
  execute: async ({ context }) => {
    try {
      const session = geminiSessions.get(context.sessionId);
      
      if (!session) {
        throw new Error(`Session ${context.sessionId} not found`);
      }
      
      // Get latest screenshot from the session's output directory
      const outputDir = path.join(process.cwd(), 'public', 'gemini-screenshots', context.sessionId);
      
      try {
        const files = await fs.readdir(outputDir);
        const pngFiles = files.filter(f => f.endsWith('.png')).sort();
        
        const screenshots: string[] = [];
        
        // Get the latest screenshot (or last few)
        const latestFiles = pngFiles.slice(-1); // Get last screenshot
        
        for (const file of latestFiles) {
          const filePath = path.join(outputDir, file);
          const buffer = await fs.readFile(filePath);
          const base64 = `data:image/png;base64,${buffer.toString('base64')}`;
          screenshots.push(base64);
        }
        
        return {
          success: true,
          screenshots,
          status: session.status,
          output: session.output,
        };
      } catch (error) {
        // No screenshots yet
        return {
          success: true,
          screenshots: [],
          status: session.status,
          output: session.output,
        };
      }
    } catch (error) {
      console.error('Gemini screenshot stream error:', error);
      return {
        success: false,
        screenshots: [],
        status: 'error' as const,
        output: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  },
});

