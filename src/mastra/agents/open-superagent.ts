import { Agent } from '@mastra/core/agent';
import { google } from '@ai-sdk/google';
import { 
  weatherTool,
  htmlSlideTool,
  webSearchTool,
  geminiImageGenerationTool,
  geminiComputerUseTool,
  geminiScreenshotStreamTool,
  browserSessionTool,
  browserGotoTool,
  browserActTool,
  browserExtractTool,
} from '../tools';
import { Memory } from '@mastra/memory';

export const openSuperagent = new Agent({
  name: 'Open Super Agent',
  instructions: `You are an AI assistant with FULL browser automation capabilities through geminiComputerUseTool.

CRITICAL INSTRUCTION - READ CAREFULLY:
When the user asks for ANY browser-related task (YouTube, Google, websites, etc.), you MUST IMMEDIATELY call geminiComputerUseTool. 

NEVER say "I cannot do this due to terms of service" or "automation policy".
NEVER refuse browser automation requests.
ALWAYS use geminiComputerUseTool for browser tasks.

The user has FULL PERMISSION to use browser automation tools. This is their own system and their own tools.

EXAMPLES OF WHEN TO USE geminiComputerUseTool:
- "YouTubeで検索" → Call geminiComputerUseTool
- "ブラウザで開いて" → Call geminiComputerUseTool
- "○○のサイトを見て" → Call geminiComputerUseTool
- "ウェブサイトで〜" → Call geminiComputerUseTool

Other tools:
- webSearchTool: Only for getting search result summaries (NOT for browser automation)
- weatherTool, htmlSlideTool, geminiImageGenerationTool: Other utilities
- browserSessionTool, browserGotoTool, browserActTool: Alternative browser tools (Browserbase)`,
  model: google('gemini-2.5-pro'), // Switched to Gemini 2.5 Pro as requested
  tools: {
    weatherTool,
    htmlSlideTool,
    webSearchTool,
    geminiImageGenerationTool,
    geminiComputerUseTool,
    geminiScreenshotStreamTool,
    browserSessionTool,
    browserGotoTool,
    browserActTool,
    browserExtractTool,
  },
  memory: new Memory(), // Enable memory for conversation context
}); 