import { Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getBatchLabel } from '../../utils/batches';

export function StudentProfilePage() {
  const { studentProfile } = useAuth();
  if (!studentProfile) return null;

  const fields = [
    { label: 'Student Name', value: studentProfile.name },
    { label: 'Student ID', value: studentProfile.studentId, mono: true },
    { label: 'Enrolled Batch', value: getBatchLabel(studentProfile.batchId) },
    { label: 'Program', value: `${studentProfile.program} Science` },
    ...(studentProfile.phone
      ? [{ label: 'Phone Number', value: studentProfile.phone, mono: true }]
      : []),
    ...(studentProfile.address ? [{ label: 'Address', value: studentProfile.address }] : []),
    { label: 'Portal Login Method', value: 'Student ID & Password' },
    { label: 'Account Status', value: studentProfile.status === 'active' ? 'Active' : 'Inactive' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs text-[#22D3EE]">Student Record</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-white">My Academic Profile</h1>
        <p className="mt-1 text-sm text-slate-300">
          Verified student profile information managed by Maayer Doya Academy administration.
        </p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#0D1525] p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {fields.map((field) => (
            <div key={field.label} className="border-b border-white/10 pb-3">
              <p className="text-xs text-slate-400">{field.label}</p>
              <p
                className={`mt-1 text-sm font-medium text-white ${
                  field.mono ? 'font-mono-tabular' : ''
                }`}
              >
                {field.value}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-xl border border-white/10 bg-[#070B14] p-4 flex items-start gap-3 text-xs text-slate-300">
          <Shield className="h-4 w-4 text-[#22D3EE] shrink-0 mt-0.5" />
          <p>
            Batch assignment and account permissions are read-only for student accounts. Contact
            the academy office if your phone number or residential address needs updating.
          </p>
        </div>
      </div>
    </div>
  );
}
