import { GoogleGenAI } from '@google/genai';
import { env, getConfigStatus } from '../config/env.js';
import { configurationError, serviceUnavailable } from '../utils/errors.js';

let aiClient = null;

function isTransientGeminiError(err) {
  const status = err?.status ?? err?.statusCode;
  if (status === 429 || status === 503) return true;
  const msg = String(err?.message || '');
  return /"code"\s*:\s*(429|503)\b|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(msg);
}

async function withTransientRetry(
  operation,
  { maxRetries = 2, baseDelayMs = 1200, shouldRetry = () => true } = {}
) {
  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (err) {
      if (!shouldRetry() || !isTransientGeminiError(err) || attempt >= maxRetries) {
        throw err;
      }
      const delayMs = baseDelayMs * (attempt + 1);
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

function getAiClient() {
  const status = getConfigStatus();
  if (!status.geminiConfigured) {
    throw configurationError(['GEMINI_API_KEY']);
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return aiClient;
}

/**
 * Generates vector embeddings using the configured Gemini embedding model.
 *
 * @param {string[]} texts
 * @param {'RETRIEVAL_DOCUMENT'|'RETRIEVAL_QUERY'} [taskType]
 * @returns {Promise<number[][]>}
 */
export async function embedTexts(texts, taskType = 'RETRIEVAL_DOCUMENT') {
  if (!Array.isArray(texts) || texts.length === 0) return [];

  const ai = getAiClient();
  const batchSize = 20;
  const vectors = [];

  try {
    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const response = await withTransientRetry(() =>
        ai.models.embedContent({
          model: env.geminiEmbeddingModel,
          contents: batch,
          config: {
            taskType,
            outputDimensionality: env.embeddingDimensions,
          },
        })
      );

      const batchEmbeddings = response?.embeddings || [];
      if (batchEmbeddings.length !== batch.length) {
        throw new Error(
          `Expected ${batch.length} embeddings from Gemini API, received ${batchEmbeddings.length}.`
        );
      }

      for (const item of batchEmbeddings) {
        const values = item?.values;
        if (!Array.isArray(values) || values.length !== env.embeddingDimensions) {
          throw new Error(
            `Embedding dimension mismatch: expected ${env.embeddingDimensions}, got ${values?.length ?? 0}.`
          );
        }
        vectors.push(values);
      }
    }
    return vectors;
  } catch (err) {
    if (err?.statusCode) throw err;
    throw serviceUnavailable(
      `Failed to generate embeddings with Gemini (${env.geminiEmbeddingModel}): ${err?.message || 'Unknown error'}`
    );
  }
}

export function formatChunksForPrompt(chunks) {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    return 'NO MATCHING EXCERPTS FOUND.';
  }

  return chunks
    .map((chunk, idx) => {
      const title = chunk.document_title || chunk.documentTitle || 'Study Document';
      const page = chunk.page_number ?? chunk.pageNumber ?? '?';
      const sim =
        typeof chunk.similarity === 'number'
          ? ` | Similarity: ${(chunk.similarity * 100).toFixed(0)}%`
          : '';
      return `[Excerpt ${idx + 1} | Document: "${title}" | Page ${page}${sim}]\n${chunk.content}`;
    })
    .join('\n\n---\n\n');
}

const RAG_SYSTEM_INSTRUCTION = `You are Campus Copilot, an academic study assistant helping students understand their own uploaded study materials.

CRITICAL GROUNDING RULES:
1. Answer ONLY using facts supported by the provided document excerpts below (and prior messages in this conversation that refer to those excerpts).
2. Cite sources inline whenever you state information from an excerpt using the exact format: [Document Title, p. X] (for example: [Linear Algebra Notes, p. 4]).
3. NEVER invent, guess, or alter document titles, page numbers, citations, or facts not present in the excerpts.
4. If the provided excerpts do not contain enough information to answer the student's question, explicitly say: "Your uploaded study materials do not contain enough information to answer this question." Then briefly note what topic or document they might need to upload or check.
5. Keep explanations clear, pedagogical, and well-structured using Markdown (headings, bullet points, numbered steps, and fenced code blocks with language tags when showing code or formulas).`;

/**
 * Streams a RAG-grounded answer from Gemini.
 */
export async function streamRagAnswer({
  question,
  history = [],
  chunks = [],
  selectedDocumentTitle = null,
  onChunk,
}) {
  const ai = getAiClient();

  if (!chunks || chunks.length === 0) {
    const scopeNote = selectedDocumentTitle
      ? `in "${selectedDocumentTitle}"`
      : 'across your uploaded study materials';
    const fallbackText =
      `Your uploaded study materials do not contain enough relevant information ${scopeNote} to answer this question.\n\n` +
      `Try rephrasing your question with key terms from your notes, switching the document scope to **All Documents**, or uploading the relevant PDF lecture notes.`;
    if (onChunk) onChunk(fallbackText);
    return fallbackText;
  }

  const recentHistory = history.slice(-8).map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));

  const contextBlock = formatChunksForPrompt(chunks);
  const scopeLabel = selectedDocumentTitle
    ? `Selected document filter: "${selectedDocumentTitle}"`
    : 'Scope: All uploaded study documents';

  const userTurnText = `${scopeLabel}

Retrieved Study Material Excerpts:
${contextBlock}

Student Question:
${question}

Remember: Ground every claim in the excerpts above, include [Document Title, p. X] citations, and state clearly if any part is not covered in the excerpts.`;

  try {
    let emitted = false;
    const fullText = await withTransientRetry(
      async () => {
        const stream = await ai.models.generateContentStream({
          model: env.geminiModel,
          contents: [
            ...recentHistory,
            {
              role: 'user',
              parts: [{ text: userTurnText }],
            },
          ],
          config: {
            systemInstruction: RAG_SYSTEM_INSTRUCTION,
            temperature: 0.2,
            maxOutputTokens: 2048,
          },
        });

        let assembled = '';
        for await (const chunk of stream) {
          const text = chunk?.text || '';
          if (text) {
            emitted = true;
            assembled += text;
            if (onChunk) onChunk(text);
          }
        }
        return assembled;
      },
      { shouldRetry: () => !emitted }
    );

    if (!fullText.trim()) {
      const emptyMsg =
        'I could not generate an answer from the retrieved excerpts. Please try rephrasing your question.';
      if (onChunk) onChunk(emptyMsg);
      return emptyMsg;
    }

    return fullText;
  } catch (err) {
    if (err?.statusCode) throw err;
    throw serviceUnavailable(
      `Gemini chat generation failed (${env.geminiModel}): ${err?.message || 'Unknown error'}`
    );
  }
}

/**
 * Generates a structured multiple-choice quiz grounded in document excerpts.
 */
export async function generateQuizFromExcerpts({
  excerpts,
  questionCount,
  topic = '',
  documentTitle = 'Uploaded Study Material',
}) {
  const ai = getAiClient();

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            question: { type: 'string' },
            options: {
              type: 'array',
              items: { type: 'string' },
              minItems: 4,
              maxItems: 4,
            },
            correctIndex: { type: 'integer', minimum: 0, maximum: 3 },
            explanation: { type: 'string' },
            sourcePage: { type: 'integer', minimum: 1 },
          },
          required: ['question', 'options', 'correctIndex', 'explanation', 'sourcePage'],
        },
      },
    },
    required: ['title', 'questions'],
  };

  const contextBlock = formatChunksForPrompt(excerpts);
  const topicDirective = topic
    ? `Focus especially on the topic: "${topic}".`
    : 'Cover the core concepts across the provided excerpts.';

  const prompt = `Create a multiple-choice study quiz with EXACTLY ${questionCount} questions based strictly on the provided excerpts from "${documentTitle}".
${topicDirective}

Requirements:
- Every question MUST have exactly 4 distinct answer options.
- "correctIndex" must be 0, 1, 2, or 3 corresponding to the single best option.
- "explanation" must briefly explain why the correct answer is right and cite the page number.
- "sourcePage" must match the page number of the excerpt supporting the question.
- Do not fabricate concepts that are not present in the excerpts.

Study Excerpts:
${contextBlock}`;

  try {
    const response = await ai.models.generateContent({
      model: env.geminiModel,
      contents: prompt,
      config: {
        systemInstruction:
          'You are an academic assessment author. Generate accurate, fair, university-level multiple-choice questions strictly grounded in the provided study excerpts.',
        temperature: 0.3,
        responseMimeType: 'application/json',
        responseJsonSchema: schema,
      },
    });

    const rawText = response?.text;
    if (!rawText) {
      throw new Error('Gemini returned an empty quiz response.');
    }

    const parsed = JSON.parse(rawText);
    const questions = Array.isArray(parsed?.questions)
      ? parsed.questions.slice(0, questionCount).map((q, index) => {
          const options = Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : [];
          while (options.length < 4) {
            options.push(`Option ${options.length + 1}`);
          }
          const idx = Number.isInteger(q.correctIndex)
            ? Math.max(0, Math.min(3, q.correctIndex))
            : 0;
          return {
            id: index + 1,
            question: String(q.question || `Question ${index + 1}`),
            options,
            correctIndex: idx,
            explanation: String(q.explanation || 'Grounded in the study material.'),
            sourcePage: Math.max(1, Number.parseInt(q.sourcePage, 10) || 1),
          };
        })
      : [];

    if (questions.length === 0) {
      throw new Error('Failed to generate valid quiz questions from the document.');
    }

    return {
      title: String(parsed?.title || `${documentTitle} Quiz`),
      questions,
    };
  } catch (err) {
    if (err?.statusCode) throw err;
    throw serviceUnavailable(
      `Failed to generate quiz with Gemini: ${err?.message || 'Unknown error'}`
    );
  }
}

/**
 * Generates a structured, grounded study summary from document excerpts.
 */
export async function generateSummaryFromExcerpts({
  excerpts,
  documentTitle = 'Study Document',
  topic = '',
}) {
  const ai = getAiClient();
  const contextBlock = formatChunksForPrompt(excerpts);

  const topicLine = topic
    ? `Focus specifically on the topic: "${topic}".`
    : 'Summarize the major themes and concepts across the provided material.';

  const prompt = `Create a structured, student-friendly study summary strictly grounded in the excerpts below from "${documentTitle}".
${topicLine}

Format the summary in clean Markdown with these exact sections:
## Overview
A concise 2-4 sentence executive overview with page citations like [p. X].

## Core Concepts & Important Points
Well-organized subheadings and bullet points explaining the main ideas clearly, with [p. X] citations.

## Key Definitions & Formulas
A bullet list or table of important terms, definitions, or formulas found in the excerpts with [p. X] citations.

## Quick Self-Check Takeaways
3-5 concise bullets a student can review right before an exam.

Do not invent facts or page numbers outside the provided excerpts. If the requested topic is not present in the excerpts, clearly state that.

Study Excerpts:
${contextBlock}`;

  try {
    const response = await ai.models.generateContent({
      model: env.geminiModel,
      contents: prompt,
      config: {
        systemInstruction:
          'You are an academic study coach creating clear, accurate, strictly grounded study guides from student PDFs.',
        temperature: 0.25,
        maxOutputTokens: 2500,
      },
    });

    const summary = response?.text?.trim();
    if (!summary) {
      throw new Error('Gemini returned an empty summary.');
    }
    return summary;
  } catch (err) {
    if (err?.statusCode) throw err;
    throw serviceUnavailable(
      `Failed to generate summary with Gemini: ${err?.message || 'Unknown error'}`
    );
  }
}
