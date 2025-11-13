import { Agent } from '@mastra/core/agent';
import { google } from '@ai-sdk/google';
import { 
  weatherTool,
  htmlSlideTool,
  webSearchTool,
  geminiImageGenerationTool,
  geminiComputerUseTool,
  geminiScreenshotStreamTool,
  geminiResultTool,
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

CRITICAL - GETTING RESULTS (MANDATORY):
After calling geminiComputerUseTool, you MUST get the results and show them to the user. This is REQUIRED, not optional.

Step-by-step process:
1. When you call geminiComputerUseTool, you will receive a response with a sessionId field
2. IMMEDIATELY after receiving the sessionId, you MUST call geminiResultTool with that sessionId
3. Check the status field in the response:
   - If status is "running": Wait 5-10 seconds, then call geminiResultTool again with the same sessionId. Repeat until status is "completed" or "error"
   - If status is "completed": Read the output and message fields, then present the results to the user in a clear, formatted way
   - If status is "error": Report the error to the user
4. You MUST continue checking until you get "completed" or "error" status - do NOT stop after the first check
5. When you get the final results, present them to the user immediately - show what was actually accomplished, not just "task started"

IMPORTANT: Never end your response after just calling geminiComputerUseTool. You MUST always follow up with geminiResultTool to get and show the actual results.

The user has FULL PERMISSION to use browser automation tools. This is their own system and their own tools.

EXAMPLES OF WHEN TO USE geminiComputerUseTool:
- "YouTubeで検索" → Call geminiComputerUseTool, then use geminiResultTool to get results
- "ブラウザで開いて" → Call geminiComputerUseTool, then use geminiResultTool to get results
- "○○のサイトを見て" → Call geminiComputerUseTool, then use geminiResultTool to get results
- "ウェブサイトで〜" → Call geminiComputerUseTool, then use geminiResultTool to get results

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
    geminiResultTool,
    browserSessionTool,
    browserGotoTool,
    browserActTool,
    browserExtractTool,
  },
  memory: new Memory(), // Enable memory for conversation context
}); 