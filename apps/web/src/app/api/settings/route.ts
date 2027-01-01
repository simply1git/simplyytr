import { NextRequest } from 'next/server';
import { verifyAuth, unauthorized, prisma } from '../lib/utils';

// GET /api/settings
export async function GET() {
  try {
    let settings = await prisma.systemSettings.findUnique({ where: { id: 1 } });
    if (!settings) {
      settings = await prisma.systemSettings.create({ data: {} });
    }
    return Response.json({ settings });
  } catch (err) {
    console.error('[Settings GET] Database error:', err);
    // Return resilient default settings object so frontend never breaks
    return Response.json({
      settings: {
        id: 1,
        targetNiche: 'Motivation & Success',
        targetChannels: 'Alex Hormozi, Andrew Huberman, Raj Shamani',
        copyPasteMode: 'clone_avatar',
        defaultVideoStyle: 'PRODUCT_FIND',
        autoPilotEnabled: false,
        autoPublishOnline: false,
        autonomyMode: 'SUPERVISED',
        enableSelfLearningAI: true,
        adSafeFilterEnabled: true,
        trendJackingEnabled: true,
        renderEngine: 'HYBRID',
        useGpu: true
      },
      warning: 'Fallback settings returned due to database connection exception: ' + String(err)
    });
  }
}

// POST /api/settings
export async function POST(request: NextRequest) {
  if (!verifyAuth(request)) {
    return unauthorized();
  }
  try {
    const body = await request.json().catch(() => ({}));
    
    // Allowed fields whitelist for SystemSettings
    const allowedKeys = [
      'targetNiche', 'targetChannels', 'copyPasteMode', 'geminiTone',
      'enableSelfLearningAI', 'autoPilotEnabled', 'autoPublishOnline', 'autonomyMode', 'adSafeFilterEnabled',
      'trendJackingEnabled', 'rlyaLearningRate', 'renderEngine',
      'defaultVideoStyle', 'amazonAssociateTag', 'customAffiliatePrefix',
      'enableGlowCaptions', 'enableSplitScreen', 'enableCinematicLut',
      'voiceName', 'voiceGender', 'availableVoices', 'scrapeIntervalMinutes',
      'uploadTimes', 'videosPerDay', 'maxDownloadsPerRun', 'maxUploadsPerDay',
      'videoSpeed', 'audioBass', 'colorScramble', 'overlayText',
      'overlayPosition', 'overlayFontSize', 'replaceOriginalAudio', 'useGpu',
      'customTopicPrompt'
    ];

    const updateData: Record<string, any> = {};
    for (const key of allowedKeys) {
      if (body[key] !== undefined) {
        updateData[key] = body[key];
      }
    }

    // Autonomy policy is strictly validated; unknown values fail closed (400).
    if (updateData.autonomyMode !== undefined) {
      if (typeof updateData.autonomyMode !== 'string' || !['SUPERVISED', 'AUTONOMOUS'].includes(updateData.autonomyMode)) {
        return Response.json({
          error: 'Invalid autonomyMode: must be "SUPERVISED" or "AUTONOMOUS".'
        }, { status: 400 });
      }
    }

    // Support legacy field mappings
    if (body.niche && !updateData.targetNiche) {
      updateData.targetNiche = body.niche;
    }

    const settings = await prisma.systemSettings.upsert({
      where: { id: 1 },
      create: updateData,
      update: updateData,
    });
    
    return Response.json({ status: 'success', settings });
  } catch (err: any) {
    console.error('[Settings] Error:', err);
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }
}
