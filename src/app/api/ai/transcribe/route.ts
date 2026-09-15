import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { resolveAiConfiguration } from "@/lib/ai/settings";
import { getCurrentUser } from "@/lib/auth";
import type { ApiResponse } from "@/types";

interface TranscribeResponse {
  text: string;
}

// Max file size: 25MB (Whisper API limit)
const MAX_FILE_SIZE = (process.env.VERCEL ? 4 : 25) * 1024 * 1024;

// Allowed audio types
const ALLOWED_TYPES = [
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
  "audio/flac",
  "audio/m4a",
];

export async function POST(
  request: NextRequest
): Promise<NextResponse<ApiResponse<TranscribeResponse>>> {
  try {
    // Authenticate user
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const aiConfig = await resolveAiConfiguration(user.tenantId);
    // Optional OpenAI transcription
    if (!aiConfig.openaiKey) {
      return NextResponse.json(
        { success: false, error: "AI transcription service not configured" },
        { status: 503 }
      );
    }

    // Parse FormData
    const formData = await request.formData();
    const audioFile = formData.get("audio");

    if (!audioFile || !(audioFile instanceof File)) {
      return NextResponse.json(
        { success: false, error: "No audio file provided" },
        { status: 400 }
      );
    }

    // Validate file type
    const fileType = audioFile.type.split(";")[0]; // Remove codec info
    if (!ALLOWED_TYPES.includes(fileType)) {
      return NextResponse.json(
        { success: false, error: `Unsupported audio format: ${audioFile.type}` },
        { status: 400 }
      );
    }

    // Validate file size
    if (audioFile.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: "Audio file exceeds the hosting audio limit (4MB on Vercel, 25MB on Node)" },
        { status: 400 }
      );
    }

    // Initialize OpenAI client
    const openai = new OpenAI({
      apiKey: aiConfig.openaiKey!,
    });

    // Call Whisper API - response_format: "text" returns a plain string
    const transcription = await openai.audio.transcriptions.create({
      file: audioFile,
      model: "whisper-1",
      language: "en", // Can be made dynamic if needed
      response_format: "text",
    });

    return NextResponse.json({
      success: true,
      data: {
        text: transcription as string,
      },
    });
  } catch (error) {


    if (error instanceof OpenAI.APIError) {
      return NextResponse.json(
        { success: false, error: "Transcription provider rejected the request. Check configuration or type your description." },
        { status: error.status || 500 }
      );
    }

    return NextResponse.json(
      { success: false, error: "Failed to transcribe audio" },
      { status: 500 }
    );
  }
}
