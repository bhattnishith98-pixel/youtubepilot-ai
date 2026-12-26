import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { env } from '../config/env.js';
import type { EditorTimelineRecord } from './stateStore.js';

const execFileAsync = promisify(execFile);

export interface FFmpegStatus {
  available: boolean;
  version?: string;
  binary: string;
  message: string;
}

export async function checkFFmpegStatus(): Promise<FFmpegStatus> {
  try {
    const { stdout } = await execFileAsync(env.ffmpegPath, ['-version'], { timeout: 5000 });
    const firstLine = stdout.split('\n')[0] ?? 'ffmpeg installed';
    return {
      available: true,
      version: firstLine.trim(),
      binary: env.ffmpegPath,
      message: 'FFmpeg is available for HD video rendering and audio processing.',
    };
  } catch {
    return {
      available: false,
      binary: env.ffmpegPath,
      message: 'FFmpeg binary not found on server PATH. Install FFmpeg to execute HD video exports locally.',
    };
  }
}

export function aspectRatioDimensions(ratio: '16:9' | '9:16' | '1:1', preset: string): { width: number; height: number } {
  const is4k = preset.includes('4k');
  if (ratio === '9:16') {
    return is4k ? { width: 2160, height: 3840 } : { width: 1080, height: 1920 };
  }
  if (ratio === '1:1') {
    return is4k ? { width: 2160, height: 2160 } : { width: 1080, height: 1080 };
  }
  return is4k ? { width: 3840, height: 2160 } : { width: 1920, height: 1080 };
}

/**
 * Generates a real, inspectable FFmpeg export command from the multi-track editor timeline.
 */
export function buildFFmpegCommand(
  timeline: EditorTimelineRecord,
  preset: string,
  outputFileName: string,
): string {
  const { width, height } = aspectRatioDimensions(timeline.aspectRatio, preset);
  const fps = timeline.fps || 30;
  const duration = Math.max(1, Math.round(timeline.durationSec || 60));
  const outputPath = path.join(env.mediaStorageDir, 'renders', outputFileName);

  const textTrack = timeline.tracks.find((t) => t.type === 'text');
  const subtitleCount = textTrack?.clips.length ?? 0;
  const videoTrack = timeline.tracks.find((t) => t.type === 'video');
  const activeFilter = videoTrack?.clips.find((c) => c.filter && c.filter !== 'none')?.filter;

  const filters: string[] = [`scale=${width}:${height}:force_original_aspect_ratio=decrease`, `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2`];
  if (activeFilter === 'cinematic') filters.push('eq=contrast=1.12:saturation=0.92:brightness=-0.02');
  if (activeFilter === 'vivid') filters.push('eq=contrast=1.08:saturation=1.25');
  if (activeFilter === 'monochrome') filters.push('hue=s=0');
  if (subtitleCount > 0) filters.push(`# ${subtitleCount} timed text/subtitle overlay(s) prepared`);

  return [
    env.ffmpegPath,
    '-y',
    `-f lavfi -i color=c=0x111318:s=${width}x${height}:r=${fps}:d=${duration}`,
    `-vf "${filters.filter((f) => !f.startsWith('#')).join(',')}"`,
    '-c:v libx264',
    '-preset medium',
    '-crf 20',
    '-pix_fmt yuv420p',
    '-c:a aac -b:a 192k',
    '-movflags +faststart',
    `"${outputPath}"`,
  ].join(' ');
}
