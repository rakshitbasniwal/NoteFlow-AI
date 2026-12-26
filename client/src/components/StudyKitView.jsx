import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  HelpCircle,
  Loader2,
  RotateCcw,
  Shuffle,
  Sparkles,
  XCircle,
} from 'lucide-react';

export default function StudyKitView({ note, onGenerateStudyKit, generating, onInsertMarkdown }) {
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [order, setOrder] = useState(null);
  const [answers, setAnswers] = useState({});

  const study = note?.studyData;

  if (!study) {
    return (
      <div className="editor-scroll">
        <div className="empty-state" style={{ maxWidth: 500 }}>
          <div className="empty-icon">
            <GraduationCap size={26} />
          </div>
          <h3 style={{ margin: '0 0 8px', color: 'var(--text-primary)' }}>No Study Kit Yet</h3>
          <p style={{ margin: '0 0 20px', fontSize: 13.5, lineHeight: 1.6 }}>
            Generate structured study notes, key term definitions, interactive flip flashcards, and a self-check quiz directly from <strong>{note?.title || 'this note'}</strong>.
          </p>
          <button
            className="btn btn-primary"
            onClick={onGenerateStudyKit}
            disabled={generating}
          >
            {generating ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
            {generating ? 'Generating Study Kit...' : 'Generate Study Kit Now'}
          </button>
        </div>
      </div>
    );
  }

  const flashcards = study.flashcards || [];
  const activeOrder = order && order.length === flashcards.length ? order : flashcards.map((_, i) => i);
  const currentCard = flashcards[activeOrder[cardIdx % Math.max(1, activeOrder.length)]];

  const quiz = study.quiz || [];
  const answeredCount = Object.keys(answers).length;
  const correctCount = quiz.reduce((acc, q, i) => (answers[i] === q.answerIndex ? acc + 1 : acc), 0);

  const handlePrev = () => {
    setFlipped(false);
    setCardIdx((i) => (i - 1 + activeOrder.length) % activeOrder.length);
  };

  const handleNext = () => {
    setFlipped(false);
    setCardIdx((i) => (i + 1) % activeOrder.length);
  };

  const handleShuffle = () => {
    const shuffled = [...activeOrder].sort(() => Math.random() - 0.5);
    setOrder(shuffled);
    setCardIdx(0);
    setFlipped(false);
  };

  return (
    <div className="editor-scroll">
      <div className="study-kit">
        {/* Header Summary */}
        <div className="study-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <h3 style={{ margin: 0 }}>
              <BookOpen size={17} style={{ color: 'var(--accent)' }} />
              {study.title || `Study Kit — ${note.title}`}
            </h3>
            <div style={{ display: 'flex', gap: 8 }}>
              {study.markdown && (
                <button className="btn btn-sm btn-secondary" onClick={() => onInsertMarkdown(study.markdown)}>
                  Insert into Editor
                </button>
              )}
              <button className="btn btn-sm btn-soft" onClick={onGenerateStudyKit} disabled={generating}>
                {generating ? <Loader2 size={13} className="spin" /> : <RotateCcw size={13} />}
                Regenerate
              </button>
            </div>
          </div>
          {study.summary && (
            <p style={{ margin: '12px 0 0', color: 'var(--text-secondary)', fontSize: 13.5, lineHeight: 1.65 }}>
              {study.summary}
            </p>
          )}
        </div>

        {/* Key Concepts */}
        {(study.keyConcepts || []).length > 0 && (
          <div className="study-card">
            <h3>
              <Sparkles size={16} style={{ color: 'var(--accent)' }} />
              Key Concepts ({study.keyConcepts.length})
            </h3>
            <div className="concepts-grid">
              {study.keyConcepts.map((kc, idx) => (
                <div key={idx} className="concept-tile">
                  <div className="concept-term">{kc.term}</div>
                  <div className="concept-def">{kc.definition}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Interactive Flashcards */}
        {flashcards.length > 0 && currentCard && (
          <div className="study-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>
                <GraduationCap size={17} style={{ color: 'var(--accent)' }} />
                Flashcards ({cardIdx + 1} / {flashcards.length})
              </h3>
              <button className="btn btn-sm btn-ghost" onClick={handleShuffle}>
                <Shuffle size={13} />
                Shuffle
              </button>
            </div>

            <div className="flashcard-stage">
              <div
                role="button"
                tabIndex={0}
                className={`flashcard ${flipped ? 'flipped' : ''}`}
                onClick={() => setFlipped((v) => !v)}
                onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && setFlipped((v) => !v)}
              >
                <div className="flashcard-label">{flipped ? 'Answer' : 'Question'}</div>
                <div className="flashcard-text">{flipped ? currentCard.a : currentCard.q}</div>
                <div className="flashcard-hint">Click card to flip back to {flipped ? 'question' : 'answer'}</div>
              </div>
            </div>

            <div className="flashcard-controls">
              <button className="btn btn-secondary" onClick={handlePrev}>
                <ChevronLeft size={15} />
                Previous
              </button>
              <button className="btn btn-soft" onClick={() => setFlipped((v) => !v)}>
                {flipped ? 'Show Question' : 'Reveal Answer'}
              </button>
              <button className="btn btn-secondary" onClick={handleNext}>
                Next
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        )}

        {/* Practice Quiz */}
        {quiz.length > 0 && (
          <div className="study-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>
                <HelpCircle size={17} style={{ color: 'var(--accent)' }} />
                Practice Quiz
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {answeredCount > 0 && (
                  <span className="source-badge green">
                    Score: {correctCount} / {quiz.length}
                  </span>
                )}
                {answeredCount > 0 && (
                  <button className="btn btn-sm btn-ghost" onClick={() => setAnswers({})}>
                    <RotateCcw size={12} />
                    Reset
                  </button>
                )}
              </div>
            </div>

            {quiz.map((q, qi) => {
              const chosen = answers[qi];
              const isAnswered = chosen !== undefined;
              return (
                <div key={qi} className="quiz-question-card">
                  <div className="quiz-q-title">
                    {qi + 1}. {q.question}
                  </div>
                  <div className="quiz-options">
                    {q.options.map((opt, oi) => {
                      let cls = 'quiz-opt';
                      if (isAnswered) {
                        if (oi === q.answerIndex) cls += ' correct';
                        else if (oi === chosen) cls += ' wrong';
                      }
                      return (
                        <button
                          key={oi}
                          className={cls}
                          disabled={isAnswered}
                          onClick={() => setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {isAnswered && oi === q.answerIndex && <CheckCircle2 size={14} />}
                            {isAnswered && oi === chosen && oi !== q.answerIndex && <XCircle size={14} />}
                            {opt}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {isAnswered && q.explanation && (
                    <div className="quiz-explain">
                      <strong>Explanation:</strong> {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
