import React, { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  HelpCircle,
  MapPin,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { CHAPTERS, SST_BRANCHES, SST_MAP_POINTS } from '../data/syllabus';
import type { AppState, SstBranch, SstMapPoint, SubjectId } from '../types';

interface SstSpecialViewProps {
  state: AppState;
  onOpenTeacher: (subjectId: SubjectId, chapterTitle: string, prompt?: string) => void;
  onOpenQuestions: (subjectId: SubjectId, chapterTitle: string) => void;
}

export const SstSpecialView: React.FC<SstSpecialViewProps> = ({
  state,
  onOpenTeacher,
  onOpenQuestions,
}) => {
  const [activeTab, setActiveTab] = useState<SstBranch | 'map'>('history');
  const [selectedPoint, setSelectedPoint] = useState<SstMapPoint>(SST_MAP_POINTS[0]);
  const [mapMode, setMapMode] = useState<'explore' | 'quiz'>('explore');
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<{ correct: boolean; message: string } | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('सभी');

  const branchChapters =
    activeTab === 'map'
      ? []
      : CHAPTERS.filter((c) => c.subjectId === 'sst' && c.branch === activeTab);

  const categories = ['सभी', 'इतिहास', 'खनिज', 'बंदरगाह / उद्योग', 'नदी / बाँध', 'राज्य / राजधानी'];
  const visiblePoints = SST_MAP_POINTS.filter(
    (p) => categoryFilter === 'सभी' || p.category === categoryFilter
  );

  const targetQuizPoint = SST_MAP_POINTS[quizIndex % SST_MAP_POINTS.length];

  const handlePointClick = (point: SstMapPoint) => {
    setSelectedPoint(point);
    if (mapMode === 'quiz') {
      if (point.id === targetQuizPoint.id) {
        setQuizScore((s) => s + 1);
        setQuizFeedback({
          correct: true,
          message: `बिल्कुल सही! यह ${point.name} है। ${point.fact}`,
        });
      } else {
        setQuizFeedback({
          correct: false,
          message: `यह ${point.name} है। सही उत्तर "${targetQuizPoint.name}" है (${targetQuizPoint.hint})।`,
        });
      }
    }
  };

  const nextQuiz = () => {
    setQuizIndex((i) => i + 1);
    setQuizFeedback(null);
  };

  const resetQuiz = () => {
    setQuizIndex(0);
    setQuizScore(0);
    setQuizFeedback(null);
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          सामाजिक विज्ञान विशेष अनुभाग
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
          इतिहास, भूगोल, राजनीतिक विज्ञान, अर्थशास्त्र और इंटरैक्टिव भारत मानचित्र अभ्यास।
        </p>
      </div>

      {/* SST Branch Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {SST_BRANCHES.map((branch) => {
          const active = activeTab === branch.id;
          return (
            <button
              key={branch.id}
              onClick={() => setActiveTab(branch.id)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-sm'
                  : 'bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-purple-400'
              }`}
            >
              {branch.label}
            </button>
          );
        })}
        <button
          onClick={() => setActiveTab('map')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer transition-all ${
            activeTab === 'map'
              ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-sm'
              : 'bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 text-purple-700 dark:text-purple-300 hover:border-purple-400'
          }`}
        >
          <MapPin className="w-4 h-4" />
          मानचित्र अभ्यास
        </button>
      </div>

      {/* Branch Chapter Cards */}
      {activeTab !== 'map' && (
        <div className="space-y-4">
          {(() => {
            const meta = SST_BRANCHES.find((b) => b.id === activeTab)!;
            return (
              <div className="rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/50 p-4">
                <p className="text-xs text-purple-700 dark:text-purple-300 font-medium">
                  पुस्तक: {meta.book}
                </p>
                <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5">
                  {meta.description}
                </p>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {branchChapters.map((chapter) => {
              const prog = state.chapterProgress[chapter.id];
              return (
                <div
                  key={chapter.id}
                  className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>अध्याय {chapter.number}</span>
                      <span>
                        {prog?.status === 'completed'
                          ? 'पूर्ण'
                          : prog?.status === 'in_progress'
                            ? 'जारी'
                            : 'शुरू नहीं'}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                      {chapter.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() =>
                        onOpenTeacher(
                          'sst',
                          chapter.title,
                          `सामाजिक विज्ञान के अध्याय "${chapter.title}" के मुख्य बिंदु, महत्वपूर्ण तिथियाँ/तथ्य और सरल हिंदी व्याख्या दीजिए।`
                        )
                      }
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-blue-100"
                    >
                      <Bot className="w-4 h-4" />
                      नोट्स व व्याख्या
                    </button>
                    <button
                      onClick={() => onOpenQuestions('sst', chapter.title)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-purple-100"
                    >
                      <HelpCircle className="w-4 h-4" />
                      प्रश्न व MCQ
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Stylized India Map Practice */}
      {activeTab === 'map' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  भारत मानचित्र अभ्यास (DEMO संदर्भ)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  इतिहास व भूगोल के प्रमुख स्थानों की अनुमानित स्थिति का अभ्यास करें
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  onClick={() => {
                    setMapMode('explore');
                    setQuizFeedback(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    mapMode === 'explore'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  खोजें
                </button>
                <button
                  onClick={() => {
                    setMapMode('quiz');
                    setQuizFeedback(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    mapMode === 'quiz'
                      ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  क्विज़ मोड
                </button>
              </div>
            </div>

            {mapMode === 'explore' && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-3">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border ${
                      categoryFilter === cat
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {mapMode === 'quiz' && (
              <div className="mb-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-indigo-700 dark:text-indigo-300 font-medium">
                    प्रश्न {quizIndex + 1} · स्कोर: {quizScore}
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    मानचित्र पर पहचानें: {targetQuizPoint.name}
                  </p>
                </div>
                <button
                  onClick={resetQuiz}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  रीसेट
                </button>
              </div>
            )}

            {/* Stylized Clean India Map SVG with Interactive Location Pins */}
            <div className="relative w-full aspect-[4/4.2] max-h-[430px] mx-auto rounded-2xl bg-sky-50/70 dark:bg-slate-900/70 border border-sky-100 dark:border-slate-800 overflow-hidden">
              <svg
                viewBox="0 0 100 105"
                className="w-full h-full"
                role="img"
                aria-label="भारत का इंटरैक्टिव अभ्यास मानचित्र"
              >
                {/* Soft grid */}
                <defs>
                  <pattern id="mapGrid" width="10" height="10" patternUnits="userSpaceOnUse">
                    <path
                      d="M 10 0 L 0 0 0 10"
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity="0.06"
                      strokeWidth="0.3"
                    />
                  </pattern>
                </defs>
                <rect width="100" height="105" fill="url(#mapGrid)" className="text-blue-700 dark:text-blue-300" />

                {/* Simplified recognizable silhouette of India */}
                <path
                  d="M 33 6 L 40 9 L 44 15 L 41 21 L 47 25 L 55 29 L 68 31 L 78 31 L 87 28 L 92 33 L 88 41 L 81 42 L 77 48 L 71 45 L 68 51 L 60 58 L 53 69 L 49 82 L 42 94 L 36 96 L 31 86 L 26 73 L 22 61 L 19 52 L 10 47 L 13 40 L 20 35 L 24 27 L 28 20 L 27 12 Z"
                  className="fill-white dark:fill-slate-800 stroke-blue-500/70 dark:stroke-blue-400/60"
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />

                {/* Interactive marker dots */}
                {(mapMode === 'quiz' ? SST_MAP_POINTS : visiblePoints).map((pt) => {
                  const isSelected = selectedPoint.id === pt.id && mapMode === 'explore';
                  const isCorrectHighlight =
                    mapMode === 'quiz' && quizFeedback && pt.id === targetQuizPoint.id;
                  return (
                    <g
                      key={pt.id}
                      onClick={() => handlePointClick(pt)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isSelected || isCorrectHighlight ? 4.2 : 3.2}
                        className={
                          isCorrectHighlight
                            ? 'fill-emerald-500/30'
                            : isSelected
                              ? 'fill-purple-500/30'
                              : 'fill-blue-500/15'
                        }
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isSelected || isCorrectHighlight ? 2.1 : 1.7}
                        className={
                          isCorrectHighlight
                            ? 'fill-emerald-600 stroke-white'
                            : isSelected
                              ? 'fill-purple-600 stroke-white'
                              : 'fill-blue-600 stroke-white'
                        }
                        strokeWidth="0.6"
                      />
                      {mapMode === 'explore' && (
                        <text
                          x={pt.x + 2.8}
                          y={pt.y + 1.1}
                          fontSize="2.8"
                          className="fill-slate-700 dark:fill-slate-200 font-semibold pointer-events-none"
                        >
                          {pt.name.split(' ')[0]}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Right Info & Quiz Feedback Deck */}
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col gap-4">
            {mapMode === 'quiz' && quizFeedback ? (
              <div
                className={`rounded-2xl p-4 border ${
                  quizFeedback.correct
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                    : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {quizFeedback.correct ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                    {quizFeedback.message}
                  </p>
                </div>
                <button
                  onClick={nextQuiz}
                  className="mt-3 min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  अगला प्रश्न
                </button>
              </div>
            ) : (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-4">
                <p className="text-xs text-purple-700 dark:text-purple-300 font-medium">
                  {mapMode === 'quiz' ? 'संकेत' : selectedPoint.category}
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {mapMode === 'quiz' ? targetQuizPoint.name : selectedPoint.name}
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300 mt-1.5 leading-relaxed">
                  {mapMode === 'quiz' ? targetQuizPoint.hint : selectedPoint.fact}
                </p>
              </div>
            )}

            <div className="flex-1 overflow-y-auto max-h-[290px] divide-y divide-slate-100 dark:divide-slate-800">
              {visiblePoints.map((pt) => (
                <button
                  key={pt.id}
                  onClick={() => handlePointClick(pt)}
                  className={`w-full text-left py-2.5 px-2 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    selectedPoint.id === pt.id && mapMode === 'explore'
                      ? 'bg-blue-50 dark:bg-blue-950/50'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {pt.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {pt.category}
                    </p>
                  </div>
                  <MapPin className="w-4 h-4 text-blue-500 shrink-0" />
                </button>
              ))}
            </div>

            <button
              onClick={() =>
                onOpenQuestions('sst', 'भारत मानचित्र आधारित प्रश्न (इतिहास व भूगोल)')
              }
              className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold cursor-pointer hover:opacity-95 transition-opacity"
            >
              AI से और मानचित्र प्रश्न बनाएं
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
