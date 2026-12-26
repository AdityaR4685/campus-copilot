import {
  createQuizAttemptRecord,
  createQuizRecord,
  deleteQuizRecord,
  getQuizById,
  listQuizAttemptsByUser,
  listQuizzesWithAttempts,
} from '../repositories/quizRepository.js';
import { generateQuizFromExcerpts } from '../services/geminiService.js';
import {
  getExcerptsForGeneration,
  gradeQuizSubmission,
} from '../services/ragService.js';
import { badRequest, notFound } from '../utils/errors.js';

const ALLOWED_COUNTS = new Set([5, 10, 15]);

function sanitizeQuizForAttempt(quiz) {
  return {
    id: quiz.id,
    title: quiz.title,
    topic: quiz.topic,
    questionCount: quiz.question_count,
    documentId: quiz.document_id,
    document: quiz.documents || null,
    createdAt: quiz.created_at,
    questions: (quiz.questions || []).map((q, idx) => ({
      id: q.id ?? idx + 1,
      question: q.question,
      options: q.options,
      sourcePage: q.sourcePage,
    })),
  };
}

export async function listQuizzes(req, res) {
  const [quizzes, attempts] = await Promise.all([
    listQuizzesWithAttempts(req.user.id),
    listQuizAttemptsByUser(req.user.id),
  ]);
  res.json({ quizzes, attempts });
}

export async function generateQuiz(req, res) {
  const { documentId, topic = '', questionCount = 5 } = req.body || {};
  const count = Number(questionCount);

  if (!ALLOWED_COUNTS.has(count)) {
    throw badRequest('questionCount must be 5, 10, or 15.');
  }

  if (!documentId && !String(topic || '').trim()) {
    throw badRequest('Please select a document or enter a study topic.');
  }

  const { document, excerpts } = await getExcerptsForGeneration({
    userId: req.user.id,
    documentId: documentId || null,
    topic,
    maxChunks: count === 15 ? 22 : count === 10 ? 16 : 12,
  });

  const docTitle = document?.title || excerpts[0]?.document_title || 'Study Notes';

  const generated = await generateQuizFromExcerpts({
    excerpts,
    questionCount: count,
    topic: String(topic || '').trim(),
    documentTitle: docTitle,
  });

  const saved = await createQuizRecord({
    userId: req.user.id,
    documentId: document?.id || null,
    title: generated.title,
    topic: String(topic || '').trim(),
    questionCount: generated.questions.length,
    questions: generated.questions,
  });

  res.status(201).json({
    quiz: sanitizeQuizForAttempt(saved),
  });
}

export async function getQuiz(req, res) {
  const quiz = await getQuizById(req.params.id, req.user.id);
  const attempts = await listQuizAttemptsByUser(req.user.id);
  const quizAttempts = attempts.filter((a) => a.quiz_id === quiz.id);
  res.json({
    quiz: sanitizeQuizForAttempt(quiz),
    attempts: quizAttempts,
  });
}

export async function submitQuiz(req, res) {
  const quiz = await getQuizById(req.params.id, req.user.id);
  const { answers } = req.body || {};

  if (!answers || (Array.isArray(answers) && answers.length === 0)) {
    throw badRequest('Please provide answers before submitting the quiz.');
  }

  const graded = gradeQuizSubmission(quiz.questions, answers);

  const attempt = await createQuizAttemptRecord({
    quizId: quiz.id,
    userId: req.user.id,
    answers: graded.results.map((r) => ({
      questionId: r.questionId,
      selectedIndex: r.selectedIndex,
      isCorrect: r.isCorrect,
    })),
    score: graded.score,
    totalQuestions: graded.totalQuestions,
    percentage: graded.percentage,
  });

  res.status(201).json({
    attempt,
    quizTitle: quiz.title,
    score: graded.score,
    totalQuestions: graded.totalQuestions,
    percentage: graded.percentage,
    results: graded.results,
  });
}

export async function getQuizAttemptReview(req, res) {
  const quiz = await getQuizById(req.params.id, req.user.id);
  const attempts = await listQuizAttemptsByUser(req.user.id);
  const targetAttempt = attempts.find(
    (a) => a.id === req.params.attemptId && a.quiz_id === quiz.id
  );
  if (!targetAttempt) {
    throw notFound('Quiz attempt not found.');
  }

  const graded = gradeQuizSubmission(quiz.questions, targetAttempt.answers || []);
  res.json({
    attempt: targetAttempt,
    quizTitle: quiz.title,
    score: targetAttempt.score,
    totalQuestions: targetAttempt.total_questions,
    percentage: targetAttempt.percentage,
    results: graded.results,
  });
}

export async function deleteQuiz(req, res) {
  await deleteQuizRecord(req.params.id, req.user.id);
  res.json({ deleted: true, quizId: req.params.id });
}
