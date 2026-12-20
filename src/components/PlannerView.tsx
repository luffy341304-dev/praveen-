import React, { useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
} from 'lucide-react';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus';
import type { AppState, StudyTask, StudyTaskPriority, SubjectId } from '../types';
import { getTodayIso } from '../utils/storage';

interface PlannerViewProps {
  state: AppState;
  onAddTask: (task: StudyTask) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onLogStudyMinutes: (minutes: number) => void;
}

const TYPE_LABELS: Record<StudyTask['type'], string> = {
  study: 'नया अध्ययन',
  revision: 'रिवीज़न',
  mock: 'साप्ताहिक मॉक टेस्ट',
  pyq: 'PYQ अभ्यास',
};

export const PlannerView: React.FC<PlannerViewProps> = ({
  state,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onLogStudyMinutes,
}) => {
  const today = getTodayIso();
  const [filter, setFilter] = useState<'today' | 'upcoming' | 'completed' | 'all'>('today');
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState<SubjectId>('science');
  const [date, setDate] = useState(today);
  const [durationMin, setDurationMin] = useState(45);
  const [taskType, setTaskType] = useState<StudyTask['type']>('study');
  const [priority, setPriority] = useState<StudyTaskPriority>('high');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddTask({
      id: `task-${Date.now()}`,
      title: title.trim(),
      subjectId,
      date,
      durationMin,
      completed: false,
      type: taskType,
      priority,
    });
    setTitle('');
  };

  const handleAddWeeklyMocks = () => {
    const nextSun = new Date();
    nextSun.setDate(nextSun.getDate() + (7 - nextSun.getDay() || 7));
    const dateStr = nextSun.toISOString().slice(0, 10);
    onAddTask({
      id: `mock-wk-${Date.now()}`,
      title: 'साप्ताहिक मॉक टेस्ट — गणित एवं विज्ञान मूल्यांकन',
      subjectId: 'maths',
      date: dateStr,
      durationMin: 60,
      completed: false,
      type: 'mock',
      priority: 'high',
    });
  };

  const filteredTasks = state.studyTasks
    .filter((t) => {
      if (filter === 'today') return t.date === today;
      if (filter === 'upcoming') return t.date > today && !t.completed;
      if (filter === 'completed') return t.completed;
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const monthPrefix = today.slice(0, 7);
  const monthlyMinutes = state.studyLogs
    .filter((l) => l.date.startsWith(monthPrefix))
    .reduce((sum, l) => sum + l.minutes, 0);
  const monthlyCompletedTasks = state.studyTasks.filter(
    (t) => t.completed && t.date.startsWith(monthPrefix)
  ).length;
  const totalRevisions = Object.values(state.chapterProgress).reduce(
    (sum, p) => sum + (p.revisedCount || 0),
    0
  );

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            दैनिक अध्ययन योजना (Study Planner)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            दैनिक लक्ष्य, रिवीज़न रिमाइंडर, साप्ताहिक मॉक टेस्ट और मासिक प्रगति रिपोर्ट।
          </p>
        </div>
        <button
          onClick={handleAddWeeklyMocks}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A30] text-sm font-semibold text-purple-700 dark:text-purple-300 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer hover:border-purple-400"
        >
          <CalendarPlus className="w-4 h-4" />
          साप्ताहिक मॉक टेस्ट जोड़ें
        </button>
      </div>

      {/* Monthly Progress Snapshot */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/60 p-4">
          <p className="text-xs text-slate-600 dark:text-slate-400">इस माह अध्ययन</p>
          <p className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {(monthlyMinutes / 60).toFixed(1)} घंटे
          </p>
        </div>
        <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 p-4">
          <p className="text-xs text-slate-600 dark:text-slate-400">पूर्ण कार्य (माह)</p>
          <p className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {monthlyCompletedTasks}
          </p>
        </div>
        <div className="rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-900/60 p-4">
          <p className="text-xs text-slate-600 dark:text-slate-400">कुल अध्याय रिवीज़न</p>
          <p className="text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {totalRevisions}
          </p>
        </div>
      </div>

      {/* Add Task Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 p-5 space-y-4"
      >
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          नया अध्ययन लक्ष्य जोड़ें
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="जैसे: गणित अध्याय 3 के 10 प्रश्न हल करें"
            className="lg:col-span-2 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
          />
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value as SubjectId)}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
          >
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={taskType}
            onChange={(e) => setTaskType(e.target.value as StudyTask['type'])}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
          >
            {Object.entries(TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            जोड़ें
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
          <label className="inline-flex items-center gap-2">
            समय (मिनट):
            <input
              type="number"
              min={10}
              max={240}
              step={5}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value) || 30)}
              className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-sm tabular-nums"
            />
          </label>
          <label className="inline-flex items-center gap-2">
            प्राथमिकता:
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as StudyTaskPriority)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-sm"
            >
              <option value="high">उच्च</option>
              <option value="medium">मध्यम</option>
              <option value="low">सामान्य</option>
            </select>
          </label>
        </div>
      </form>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {[
          { id: 'today', label: 'आज के कार्य' },
          { id: 'upcoming', label: 'आगामी' },
          { id: 'completed', label: 'पूर्ण कार्य' },
          { id: 'all', label: 'सभी' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id as typeof filter)}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
              filter === tab.id
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-[#131A30] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Task List */}
      <div className="rounded-2xl bg-white dark:bg-[#131A30] border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
        {filteredTasks.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            इस श्रेणी में अभी कोई कार्य नहीं है।
          </p>
        ) : (
          filteredTasks.map((task) => (
            <div key={task.id} className="p-4 flex items-center justify-between gap-3">
              <button
                onClick={() => {
                  const willComplete = !task.completed;
                  onToggleTask(task.id);
                  if (willComplete) onLogStudyMinutes(task.durationMin);
                }}
                className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer"
              >
                {task.completed ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p
                    className={`text-sm font-semibold leading-snug ${
                      task.completed
                        ? 'line-through text-slate-400 dark:text-slate-500'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {task.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {SUBJECT_MAP[task.subjectId]?.name} · {TYPE_LABELS[task.type]} ·{' '}
                    {task.durationMin} मिनट · {task.date === today ? 'आज' : task.date}
                  </p>
                </div>
              </button>

              <button
                onClick={() => onDeleteTask(task.id)}
                className="min-h-[38px] min-w-[38px] rounded-xl text-slate-400 hover:text-red-600 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="कार्य हटाएँ"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
