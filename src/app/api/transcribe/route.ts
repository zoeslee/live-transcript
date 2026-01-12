import { NextRequest, NextResponse } from 'next/server';

const DEEPGRAM_API_KEY = process.env.DEEPGRAM_API_KEY;
const MAX_SEGMENT_DURATION = 180; // 3 minutes in seconds

interface Segment {
  speaker: string;
  start: number;
  end: number;
  text: string;
  confidence?: number;
  isFinal: boolean;
}

// Merge consecutive segments from the same speaker (max 3 minutes per segment)
function mergeSegments(segments: Segment[]): Segment[] {
  if (segments.length === 0) return [];

  const merged: Segment[] = [];
  let current: Segment | null = null;

  for (const segment of segments) {
    if (!current) {
      current = { ...segment };
      continue;
    }

    const sameSpeaker = current.speaker === segment.speaker;
    const withinTimeLimit = (segment.end - current.start) <= MAX_SEGMENT_DURATION;

    if (sameSpeaker && withinTimeLimit) {
      // Merge: append text and extend end time
      current.text += ' ' + segment.text;
      current.end = segment.end;
    } else {
      // Different speaker or exceeded time limit - save current and start new
      merged.push(current);
      current = { ...segment };
    }
  }

  // Don't forget the last segment
  if (current) {
    merged.push(current);
  }

  return merged;
}

export async function POST(request: NextRequest) {
  try {
    const { audioUrl, language } = await request.json();

    if (!audioUrl) {
      return NextResponse.json(
        { error: 'Missing required field: audioUrl' },
        { status: 400 }
      );
    }

    if (!DEEPGRAM_API_KEY) {
      return NextResponse.json(
        { error: 'Deepgram API key not configured' },
        { status: 500 }
      );
    }

    // Build Deepgram pre-recorded API URL
    const params = new URLSearchParams({
      model: 'nova-2',
      smart_format: 'true',
      diarize: 'true',
      punctuate: 'true',
      paragraphs: 'true',
      utterances: 'true',
    });

    // Add language parameter
    if (language) {
      params.append('language', language);
    } else {
      params.append('detect_language', 'true');
    }

    const deepgramUrl = `https://api.deepgram.com/v1/listen?${params.toString()}`;

    // Send URL to Deepgram
    const response = await fetch(deepgramUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Token ${DEEPGRAM_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url: audioUrl }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error('[Transcribe API] Deepgram error:', error);
      return NextResponse.json(
        { error: 'Transcription failed', details: error },
        { status: response.status }
      );
    }

    const result = await response.json();

    // Extract transcript data
    const channels = result.results?.channels || [];
    const utterances = result.results?.utterances || [];
    const detectedLanguage = channels[0]?.detected_language || 'unknown';

    // Format segments from utterances (better for speaker diarization)
    const segments = utterances.map((utterance: {
      speaker: number;
      start: number;
      end: number;
      transcript: string;
      confidence: number;
    }) => ({
      speaker: `Speaker ${utterance.speaker}`,
      start: utterance.start,
      end: utterance.end,
      text: utterance.transcript,
      confidence: utterance.confidence,
      isFinal: true,
    }));

    // If no utterances, fall back to paragraphs
    if (segments.length === 0 && channels.length > 0) {
      const paragraphs = channels[0]?.alternatives?.[0]?.paragraphs?.paragraphs || [];
      paragraphs.forEach((paragraph: {
        speaker: number;
        sentences: Array<{ text: string; start: number; end: number }>;
      }) => {
        paragraph.sentences?.forEach((sentence: { text: string; start: number; end: number }) => {
          segments.push({
            speaker: `Speaker ${paragraph.speaker}`,
            start: sentence.start,
            end: sentence.end,
            text: sentence.text,
            isFinal: true,
          });
        });
      });
    }

    // If still no segments, use the full transcript
    if (segments.length === 0 && channels.length > 0) {
      const transcript = channels[0]?.alternatives?.[0]?.transcript || '';
      if (transcript) {
        segments.push({
          speaker: 'Speaker 0',
          start: 0,
          end: result.metadata?.duration || 0,
          text: transcript,
          isFinal: true,
        });
      }
    }

    // Merge consecutive segments from the same speaker (max 3 minutes)
    const mergedSegments = mergeSegments(segments);

    return NextResponse.json({
      segments: mergedSegments,
      metadata: {
        duration: result.metadata?.duration || 0,
        channels: result.metadata?.channels || 1,
        detectedLanguage,
        model: result.metadata?.model_info?.name || 'nova-2',
      },
    });
  } catch (error) {
    console.error('[Transcribe API] Error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
