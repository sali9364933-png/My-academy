import { useEffect, useState } from 'react';
import { Search, Users } from 'lucide-react';
import {
  subscribeAdminHomework,
  subscribeAdminRoutines,
  subscribeAllStudents,
} from '../../services/firestoreService';
import type { BatchId, HomeworkRecord, RoutineRecord, StudentProfile } from '../../types';
import { PREDEFINED_BATCHES } from '../../utils/batches';

export function AdminBatchesPage() {
  const [selectedProgram, setSelectedProgram] = useState<'ALL' | 'SSC' | 'HSC'>('ALL');
  const [selectedBatchId, setSelectedBatchId] = useState<BatchId>('SSC_2028');
  const [studentSearch, setStudentSearch] = useState('');

  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [homework, setHomework] = useState<HomeworkRecord[]>([]);

  useEffect(() => {
    const u1 = subscribeAllStudents(setStudents, () => {});
    const u2 = subscribeAdminRoutines(setRoutines, () => {});
    const u3 = subscribeAdminHomework(setHomework, () => {});
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  const visibleBatches = PREDEFINED_BATCHES.filter((b) =>
    selectedProgram === 'ALL' ? true : b.program === selectedProgram
  );

  const selectedBatch = PREDEFINED_BATCHES.find((b) => b.id === selectedBatchId) ?? PREDEFINED_BATCHES[0];
  const batchStudents = students.filter((s) => s.batchId === selectedBatch.id);
  const batchRoutinesCount = routines.filter((r) => r.batchId === selectedBatch.id && r.published).length;
  const batchHomeworkCount = homework.filter((h) => h.batchId === selectedBatch.id && h.published).length;

  const filteredBatchStudents = batchStudents.filter((s) => {
    if (!studentSearch.trim()) return true;
    const q = studentSearch.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#22D3EE]">Fixed Cohort Structure</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-white">
            Batch Management (16 Official Batches)
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            SSC 2028–2035 and HSC 2028–2035 are predefined system cohorts. Inspect enrolled
            students and batch statistics below.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-white/10 bg-[#0D1525] self-start">
          {(['ALL', 'SSC', 'HSC'] as const).map((prog) => (
            <button
              key={prog}
              type="button"
              onClick={() => setSelectedProgram(prog)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                selectedProgram === prog
                  ? 'bg-[#0B3D91] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {prog === 'ALL' ? 'All (16)' : `${prog} (8)`}
            </button>
          ))}
        </div>
      </div>

      {/* 16 Predefined Batch Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {visibleBatches.map((batch) => {
          const count = students.filter((s) => s.batchId === batch.id).length;
          const active = batch.id === selectedBatch.id;
          return (
            <button
              key={batch.id}
              type="button"
              onClick={() => setSelectedBatchId(batch.id)}
              className={`rounded-xl border p-3 text-left transition-colors ${
                active
                  ? 'border-[#22D3EE] bg-[#0B3D91]/40'
                  : 'border-white/10 bg-[#0D1525] hover:border-white/25'
              }`}
            >
              <p className="text-xs text-slate-400">{batch.program}</p>
              <p className="font-display text-sm font-bold text-white mt-0.5">{batch.year}</p>
              <p className="mt-1.5 font-mono-tabular text-xs text-[#22D3EE]">{count} students</p>
            </button>
          );
        })}
      </div>

      {/* Selected Batch Details */}
      <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs text-[#22D3EE]">Selected Cohort</p>
            <h2 className="mt-1 font-display text-xl font-bold text-white">
              {selectedBatch.label}
            </h2>
            <p className="mt-1 text-xs text-slate-300">{selectedBatch.description}</p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs">
            <div>
              <p className="text-slate-400">Enrolled Students</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-white">
                {batchStudents.length}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Published Routines</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[#22D3EE]">
                {batchRoutinesCount}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Published Homework</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[#A855F7]">
                {batchHomeworkCount}
              </p>
            </div>
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
            placeholder={`Search students inside ${selectedBatch.label}...`}
            className="w-full rounded-lg border border-white/15 bg-[#070B14] pl-10 pr-4 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
          />
        </div>

        {filteredBatchStudents.length === 0 ? (
          <div className="py-10 text-center">
            <Users className="h-8 w-8 text-slate-500 mx-auto" />
            <p className="mt-2 text-sm text-slate-300">
              No students currently assigned to {selectedBatch.label}.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-3 px-3 font-medium">Student ID</th>
                  <th className="py-3 px-3 font-medium">Name</th>
                  <th className="py-3 px-3 font-medium">Phone</th>
                  <th className="py-3 px-3 font-medium">Address</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredBatchStudents.map((s) => (
                  <tr key={s.uid}>
                    <td className="py-3 px-3 font-mono-tabular text-xs text-[#22D3EE] whitespace-nowrap">
                      {s.studentId}
                    </td>
                    <td className="py-3 px-3 font-medium text-white">{s.name}</td>
                    <td className="py-3 px-3 font-mono-tabular text-xs text-slate-300 whitespace-nowrap">
                      {s.phone}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-300">{s.address}</td>
                    <td className="py-3 px-3 text-xs">
                      <span className={s.status === 'active' ? 'text-[#10B981]' : 'text-rose-400'}>
                        {s.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
