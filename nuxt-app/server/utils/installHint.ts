const TOOLS = {
  cloudflared: "Cloudflare.cloudflared",
  ffmpeg: "Gyan.FFmpeg",
  "yt-dlp": "yt-dlp.yt-dlp",
} as const;

/** What to tell the host when a program the party uses is missing, for the system it runs on. */
export function missingTool(tool: keyof typeof TOOLS, platform: NodeJS.Platform = process.platform): string {
  const missing = `${tool} is not installed on this computer.`;
  if (platform === "darwin") return `${missing} In Terminal, run: brew install ${tool}`;
  if (platform === "win32") return `${missing} In PowerShell, run: winget install ${TOOLS[tool]} and then restart GAQ Party`;
  return `${missing} Install it with your package manager`;
}
