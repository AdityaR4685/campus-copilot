import { getSupabaseAdmin } from '../config/supabase.js';
import { notFound, serviceUnavailable } from '../utils/errors.js';

export async function createQuizRecord({
  userId,
  documentId,
  title,
  topic,
  questionCount,
  questions,
}) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('quizzes')
    .insert({
      user_id: userId,
      document_id: documentId || null,
      title,
      topic: topic || '',
      question_count: questionCount,
      questions,
    })
    .select('*')
    .single();

  if (error) {
    throw serviceUnavailable(`Failed to save generated quiz: ${error.message}`);
  }
  return data;
}

export async function getQuizById(quizId, userId) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('quizzes')
    .select('*, documents ( id, title, file_name )')
    .eq('id', quizId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw serviceUnavailable(`Failed to load quiz: ${error.message}`);
  }
  if (!data) {
    throw notFound('Quiz not found.');
  }
  return data;
}

export async function listQuizzesWithAttempts(userId) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('quizzes')
    .select(
      `
      id,
      title,
      topic,
      question_count,
      document_id,
      created_at,
      documents ( id, title, file_name ),
      quiz_attempts ( id, score, total_questions, percentage, completed_at )
    `
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw serviceUnavailable(`Failed to list quizzes: ${error.message}`);
  }

  return (data || []).map((quiz) => {
    const attempts = Array.isArray(quiz.quiz_attempts)
      ? [...quiz.quiz_attempts].sort(
          (a, b) => new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime()
        )
      : [];
    return {
      id: quiz.id,
      title: quiz.title,
      topic: quiz.topic,
      questionCount: quiz.question_count,
      documentId: quiz.document_id,
      document: quiz.documents || null,
      attemptsCount: attempts.length,
      bestScore: attempts.length
        ? Math.max(...attempts.map((a) => Number(a.percentage) || 0))
        : null,
      latestAttempt: attempts[0] || null,
      createdAt: quiz.created_at,
    };
  });
}

export async function createQuizAttemptRecord({
  quizId,
  userId,
  answers,
  score,
  totalQuestions,
  percentage,
}) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('quiz_attempts')
    .insert({
      quiz_id: quizId,
      user_id: userId,
      answers,
      score,
      total_questions: totalQuestions,
      percentage,
    })
    .select('*')
    .single();

  if (error) {
    throw serviceUnavailable(`Failed to save quiz attempt: ${error.message}`);
  }
  return data;
}

export async function listQuizAttemptsByUser(userId) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('quiz_attempts')
    .select(
      `
      id,
      quiz_id,
      score,
      total_questions,
      percentage,
      completed_at,
      quizzes ( id, title, topic, document_id, documents ( title ) )
    `
    )
    .eq('user_id', userId)
    .order('completed_at', { ascending: false });

  if (error) {
    throw serviceUnavailable(`Failed to load quiz attempts: ${error.message}`);
  }
  return data || [];
}

export async function deleteQuizRecord(quizId, userId) {
  const supabase = getSupabaseAdmin();
  const { error, count } = await supabase
    .from('quizzes')
    .delete({ count: 'exact' })
    .eq('id', quizId)
    .eq('user_id', userId);

  if (error) {
    throw serviceUnavailable(`Failed to delete quiz: ${error.message}`);
  }
  if (count === 0) {
    throw notFound('Quiz not found.');
  }
}
