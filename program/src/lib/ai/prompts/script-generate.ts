/**
 * User-side prompt builder for script generation.
 * The authoritative SYSTEM prompt lives in the prompt registry under the
 * `script_generate` key (see src/lib/ai/prompts/registry.ts). This file
 * only builds the per-request user message so the two are not duplicated.
 */

export function buildScriptGeneratePrompt(idea: string): string {
  return `请基于下面的创意概念，写出一份完整、可直接进入漫剧生产流程的剧本：

"${idea}"

输出语言：中文。所有章节标题、角色描述、场景说明、动作、对白都必须使用中文。

严格格式要求：
- 第 1 部分“视觉风格”和第 2 部分“角色描述”必须是机器可读的 key:value 格式，使用固定中文字段名。不要使用 Markdown、项目符号或代码块。每行一个字段。
- 第 3 部分“场景”使用自由剧本文本。
- 字段名必须保持中文原文，不要改写。

内容质量要求：
- 如果用户指定了美术风格，必须遵守；否则从概念中推断最适合的风格。
- 角色部分必须覆盖每个有名字的角色，并填写全部必填字段，后续图像生成会依赖这些信息保持角色一致。
- 每个场景都要具体到可以直接生成画面，包括环境、构图、人物动作、情绪节奏和对白。
- 写得丰富、细致，不要匆忙跳过剧情。`;
}
